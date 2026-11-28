# Northstar Supplier CLM — Current State & MVP Proposal

_As of Nov 27, 2026 · Rajesh Vagella_

## Problem statement

Northstar's supplier contracts are scattered across folders, email and trackers. No one can reliably see a contract's status, who acts next, which version is current, or when it renews.

**MVP in one line (v1):** one controlled approval workflow for supplier contracts — request → Procurement → Legal + Finance in parallel → Approved → Active — including child SOWs under an Active master agreement, with role-enforced approvals, a dashboard with in-app notifications, a live tracker and a full audit trail. Renewals (v2) and AI, RAG and MCP (phase 2) come later.

**Users:** Requester (business owner), Procurement, Legal, Finance, Auditor (read-only).

## Current state (as-is)

Contract work runs on folders, email threads and side trackers, coordinated by Procurement with Finance, Legal, Compliance and business owners. Confirm the details below with Babu.

| Pain point | Business impact |
| --- | --- |
| No single status view | People chase email to learn where a contract sits and who acts next |
| Unclear current version | Risk of signing or relying on an outdated draft |
| Renewal and notice dates tracked manually | Missed opt-outs, unwanted auto-renewals |
| Inconsistent document access | Confidential terms visible to the wrong people, or hidden from the right ones |
| Approvals by email | No reliable record of who approved what and when |
| Duplicate trackers | Duplicate contracts and re-entered data |

## Market review

Leading CLM tools share one core: a request intake, conditional approval routing, a searchable repository and renewal alerts. The MVP takes that core and leaves the heavy features to the backlog.

| Capability | Seen in market | MVP decision |
| --- | --- | --- |
| Request, create, approve, store, search, report | Gartner's mandatory CLM feature set ([Gartner](https://www.gartner.com/reviews/market/contract-life-cycle-management)) | In: request, approve, store, search |
| Conditional approval routing by type, value or risk | Ironclad, Agiloft, DocuSign CLM ([Ironclad](https://ironcladapp.com/resources/articles/what-is-contract-management-software)) | In: role-based routing (Procurement, then Legal + Finance) |
| Renewal alerts before notice deadlines | Ironclad, ContractSafe, Juro ([Ironclad](https://ironcladapp.com/resources/articles/procurement-ai-contracting-applications)) | v2 (deferred) |
| Audit of alerts and approvals | Ironclad guidance on alert audit and access limits | In: audit log for every action |
| AI Q&A over contracts | Ironclad Assistant, Icertis | Phase 2 (out of this build) |
| AI obligation extraction, redlining, e-signature, ERP sync | Ironclad, Icertis, Sirion | Backlog |

## MVP scope

The v1 MVP is one end-to-end supplier contract approval workflow, including child SOWs under an Active master agreement, demoed with a $250K managed-services master agreement and one child SOW. Renewals (v2) and AI, RAG and MCP (phase 2) are outside this build.

| Area | Real | Simulated | Backlog |
| --- | --- | --- | --- |
| Contract intake | Create a standalone or master contract; create a child SOW under an Active master | — | Request forms per contract type |
| Documents | Upload, version, mark current | — | Redlining, clause library |
| Approvals | Procurement first, then Legal and Finance in parallel; child SOW: Procurement then Finance, with Legal only if it changes legal terms; reject with comment | — | Delegation, value-based routing |
| Tracker | Status, current holder, each approver's decision; a master lists its children | — | — |
| Notifications | In-app, on the dashboard: decisions, step assignments, ready to execute | — | Email / Slack notifications |
| Dashboard | Unread and read notifications, count tiles by status, My pending approvals, recently updated contracts | — | Analytics |
| Child limits | — | — | Child end date and total value checked against the master (data model ready) |
| Execution | Status moves to Active | E-signature (Mark Executed button) | DocuSign / Adobe Sign |
| Renewals | — | — | v2: renewal alerts, owner decision, renewal and termination reviews |
| Audit | Every action logged with user and time | — | Audit export |
| AI | — | — | Phase 2: RAG Q&A, MCP tool, LLM features |
| Data | PostgreSQL | Synthetic suppliers, users, contracts | ERP / supplier master sync |

## Design

The server owns the state machine: only the role assigned to the current step can move a contract forward, and every transition writes an audit row.

### Approval flow

```mermaid
flowchart LR
    Draft --> Submitted --> PR[Procurement Review]
    PR -->|approve| LFR
    subgraph LFR[Legal and Finance Review - parallel]
        L[Legal approves]
        F[Finance approves]
    end
    LFR -->|both approved| Approved
    Approved -->|marked Executed| Active
    PR -->|rejects, with reason| Rejected
    LFR -->|either rejects| Rejected
    Rejected -.->|requester revises| Draft
```

Procurement approves first. Legal and Finance then review in parallel, and the contract moves to Approved only when both have approved; while either is pending it stays in review. Any rejection moves it to Rejected, and the Requester may revise it back to Draft.

### Master and child contracts

A master agreement is approved through the flow above. Once it is Active, the Requester can create child SOWs under it.

- **Child path:** Procurement Review, then Finance Review. The master already covers the legal terms, so Legal is skipped.
- **Legal when needed:** if the Requester marks that the child changes legal terms, Legal reviews in parallel with Finance, exactly as for a master.
- **One level only:** a child cannot have children, and a child can only be created under an Active master.
- **No limits in v1:** a child's end date and value are not checked against the master yet. The data model holds a value ceiling on the master and the workflow service has a child-limit check point, so these rules can be switched on later without a redesign.

### Notifications and dashboard

Notifications appear in the app, on the dashboard; there is no email in v1. Each is created in the same transaction as the action that causes it.

| Event | Who is notified |
| --- | --- |
| A step is approved or rejected | The Requester, with the reason for a rejection |
| A step is assigned | The assigned approver, or everyone in that role if no one is named |
| A contract becomes Approved | Procurement, as ready to execute |

The dashboard shows unread and read notifications, count tiles by status, My pending approvals and recently updated contracts.

### Contract tracker

Every contract shows, at any moment, its status, who holds it now, and each approver's decision with name and time.

Example (sample data):

| Step | Decision | By / with | When |
| --- | --- | --- | --- |
| Procurement | Approved | Dana Lee | Nov 30, 10:14 |
| Legal | Pending | Ravi Kumar | assigned Dec 1, 16:02 |
| Finance | Approved | Maria Chen | Dec 2, 09:30 |

Status: Legal and Finance Review · With: Legal · Ravi Kumar · Waiting: 2 days

The contract list shows the same information in one row per contract, so Procurement can see every open item at a glance.

| Column | Shows |
| --- | --- |
| Contract | Title, supplier, value, and kind (standalone, master, or child of a named master) |
| Status | Current status from the flow above |
| With | Role and person who must act next (both Legal and Finance while in parallel review) |
| Approved | Approvers who have approved, with dates |
| Pending | Approvers still to decide, and days waiting |
| Rejected | Approver who rejected, with comment |
| Last action | Latest decision or upload, with who and when |
| Children (masters only) | Each child SOW with its status, holder, and approved and pending steps |

The tracker is derived from data, not typed: when a contract enters a review status, the system creates one approval row per required step with decision = Pending and an assignee. Each decision updates that row and writes an audit entry. `GET /contracts/{id}/tracker` returns the status, current holders, every approval row and, for a master, a summary of each child.

### Roles and permissions

| Role | Can do | Cannot do |
| --- | --- | --- |
| Requester | Create standalone or master contracts; create a child SOW under an Active master and mark whether it changes legal terms; upload docs, submit, revise; see own contracts and notifications | Approve anything |
| Procurement | Approve/reject Procurement Review, mark Executed; notified when a contract is ready to execute | Approve Legal or Finance steps |
| Legal | Approve/reject Legal Review (masters, standalone contracts, children that change legal terms); view legal docs | Approve Finance step |
| Finance | Approve/reject Finance Review on every contract; view pricing docs | Approve Legal step |
| Auditor | Read contracts, tracker and audit log | Change anything |

### Data model

| Table | Key columns |
| --- | --- |
| users | id, name, email, role |
| suppliers | id, name, category, status |
| contracts | id, contract_number, contract_kind (STANDALONE / MASTER / CHILD), parent_contract_id (FK contracts, children only), supplier_id, title, type, value_usd, value_ceiling_usd (masters, unused in v1), changes_legal_terms (children), owner_id, status, round, start_date, end_date, notice_days, auto_renew (stored for v2), executed_at |
| contract_documents | id, contract_id, version, file_path, is_current, access_role, uploaded_by |
| approvals | id, contract_id, round, step, approver_role, assigned_to, decision (Pending/Approved/Rejected), comment, decided_by, created_at, decided_at |
| audit_log | id, contract_id, actor_id, action, from_status, to_status, result (allowed/denied), at |
| notifications | id, user_id, contract_id, type (STEP_ASSIGNED / STEP_APPROVED / STEP_REJECTED / READY_TO_EXECUTE), message, is_read, created_at |

### API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /contracts | Create a standalone or master contract in Draft |
| POST | /contracts/{id}/children | Create a child SOW in Draft under an Active master |
| GET | /contracts/{id}/children | List a master's children with status and holder |
| POST | /contracts/{id}/documents | Upload a new version |
| POST | /contracts/{id}/submit | Draft → Procurement Review (also resubmits a revised contract) |
| POST | /contracts/{id}/approve | Approve the caller's pending step (role-checked) |
| POST | /contracts/{id}/reject | Reject with comment → Rejected |
| POST | /contracts/{id}/revise | Rejected → Draft (Requester only) |
| POST | /contracts/{id}/execute | Approved → Active |
| GET | /contracts?status=&kind= | List and filter contracts |
| GET | /approvals/pending | Approvals waiting on the caller |
| GET | /contracts/{id}/tracker | Status, current holders, every approval row, and children for a master |
| GET | /contracts/{id}/audit | Audit trail |
| GET | /dashboard | Count tiles, My pending, recent contracts, unread count |
| GET | /notifications?unread=true | The caller's notifications |
| POST | /notifications/{id}/read | Mark one notification read |

## Phase 2: AI, RAG and MCP

RAG over authorized documents, the MCP tool and LLM features are out of scope for this build and planned as phase 2. When added, they will call the same API with the user's token, so they inherit the same role checks and can never approve, reject, submit or execute. This is a deliberate trade-off against the brief's AI and integration criteria, made to finish a reliable core workflow.

## Verification plan

Each test maps to an assessment criterion in the brief; all must pass before the demo.

| # | Test | Expected result | Brief criterion |
| --- | --- | --- | --- |
| 1 | Happy path for a master: create → submit → Procurement → Legal + Finance (parallel) → execute → Active | Status reaches Active; tracker shows each approver's decision at every step; 6+ audit rows | Working system |
| 2 | Legal approves while Finance is pending, then Finance rejects | Stays in review until both decide; execute is blocked; Finance rejection moves it to Rejected | Engineering design |
| 3 | Requester calls /approve | 403; audit row with result = denied | Security |
| 4 | Legal approves the Finance step | 403; status unchanged | Security |
| 5 | Approve an already rejected contract | 409 with a clear message; no state change | Failed-action handling |
| 6 | Create a child under a master that is not Active | 409; no child created | Failed-action handling |
| 7 | Child SOW without the legal-terms flag | Procurement → Finance → Approved; no Legal step created | Engineering design |
| 8 | Child SOW with the legal-terms flag | Legal and Finance review in parallel, as for a master | Engineering design |
| 9 | Create a child under a child | Refused; one level only | Failed-action handling |
| 10 | Open the master's tracker | Each child listed with status, holder, and approved and pending steps | Working system |
| 11 | Legal rejects; Procurement approves another contract | Requester gets an unread notification with the reason; Legal and Finance users get assignment notifications | Working system |
| 12 | Contract becomes Approved | Procurement gets a ready-to-execute notification; marking it read clears the unread count | Working system |
| 13 | Dashboard | Count tiles match the contract list; My pending matches /approvals/pending | Working system |
| 14 | Requester revises a Rejected contract and resubmits | Rejected → Draft → Procurement Review; all approvals reset to Pending | Working system |
| 15 | Audit log review | Every decision shows who, what, when | Auditability |

## Team split and weekend plan

Five owners, one workflow; integration starts Sunday morning so Sunday afternoon is for testing and the demo.

| Owner | Saturday | Sunday |
| --- | --- | --- |
| Backend | FastAPI state machine with the parallel join and the child path, role checks, workflow APIs | Error handling, audit on denied actions |
| Data | Postgres schema with parent/child and notifications; seed suppliers, users, masters and children | Tracker and dashboard queries |
| Frontend | Contract list, contract detail with approve/reject, create child SOW | Dashboard, tracker with children, audit view |
| Notifications and dashboard | Notification rules and service, created in the same transaction as each action | Dashboard API, read/unread |
| QA / Lead | Test cases, architecture diagram, README skeleton | Run all verification tests, capture evidence, demo script |

## Open questions and assumptions

These are assumptions until Babu confirms them; Saturday's new constraints may change them.

- [ ] After a rejection and resubmission, do all reviewers review again? Assumed yes
- [ ] Can a Rejected contract be revised and resubmitted? Assumed yes, back to Draft
- [ ] Who may see pricing and legal documents — assumed role-restricted per document
- [ ] Who signs, and is signing separate from approving? Assumed Procurement marks Executed
- [ ] Is Compliance an approver in the MVP? Assumed no
- [ ] Who sets a child's "changes legal terms" flag? Assumed the Requester at creation; Procurement sees it during review
- [x] Approval order — decided: Procurement first, then Legal and Finance in parallel, no value threshold
- [x] Child contracts — decided: only under an Active master; Procurement then Finance; Legal only if legal terms change; one level only
- [x] Child limits — decided: none in v1; end date and value ceiling checks designed for later
- [x] Notifications — decided: in-app on the dashboard; email in the backlog
- [x] AI, RAG and MCP — decided: phase 2
- [x] Renewal management — decided: deferred to v2

## Sources

- [Gartner: Contract Life Cycle Management reviews](https://www.gartner.com/reviews/market/contract-life-cycle-management)
- [Ironclad: What is contract management software](https://ironcladapp.com/resources/articles/what-is-contract-management-software)
- [Ironclad: AI contracting applications in procurement](https://ironcladapp.com/resources/articles/procurement-ai-contracting-applications)
- Testleaf FDE Supplier CLM Learner Discovery Brief (26 Nov 2026)
