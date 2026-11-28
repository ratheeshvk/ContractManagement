# Northstar Supplier CLM v1 — Business Case & User Stories

_As of Nov 27, 2026 · Rajesh Vagella_

## Business case

Northstar should replace email- and tracker-based contract approvals with one controlled approval workflow, so every supplier contract has a visible status, a known owner of the next step, and an auditable decision record.

### Problem today

Supplier contracts live across folders, email threads and side trackers, coordinated by Procurement with Legal, Finance and business owners. Nobody can reliably answer three questions about a contract: where it is, who must act next, and which version is current.

| Pain point | Business impact |
| --- | --- |
| No single status view | Requesters and Procurement chase email to find where a contract is stuck |
| Approvals by email | No reliable record of who approved what and when; audit requests take manual effort |
| Unclear current version | Risk of approving or signing an outdated draft |
| Inconsistent document access | Pricing and legal terms seen by the wrong people, or hidden from the right ones |
| Sequential, informal reviews | Legal and Finance wait on each other, adding delay |

### Proposed solution

A supplier contract approval system where a Requester submits a contract, Procurement reviews it first, and Legal and Finance then review in parallel. The contract is approved only when both agree, and any rejection returns it to the Requester with a reason. Once a master agreement is Active, child SOWs can be raised under it and follow a lighter path: Procurement, then Finance, with Legal only if the SOW changes legal terms. A dashboard shows in-app notifications of every approval, rejection and assignment, and a live tracker shows each contract's status, who holds it, and each approver's decision. AI, RAG and MCP features are planned for phase 2.

### Why approval workflow first (v1)

- It addresses the problems the business named first: unclear status, unclear ownership and missing approval records.
- Every later capability, including renewals, depends on a trustworthy approval chain and audit trail.
- It can be built and demonstrated end to end in the available time; renewal management follows as v2.

## Scope

v1 delivers one end-to-end approval workflow, from request to Active, on synthetic data in a local environment.

| In v1 | Simulated in v1 | Deferred |
| --- | --- | --- |
| Contract request with supplier, value and dates | E-signature (Procurement marks Executed) | Renewal alerts, renewal and termination reviews (v2) |
| Master agreements, and child SOWs under an Active master | Suppliers, users and contracts are synthetic | Child end date and value limits against the master (designed for) |
| Document upload with versions and a current marker | — | Redlining and clause library |
| Procurement review, then Legal and Finance in parallel; child SOW: Procurement then Finance (Legal if legal terms change) | — | Delegation and value-based routing |
| Reject with reason, revise and resubmit | — | ERP and supplier-master integration |
| Dashboard with in-app notifications, count tiles and My pending approvals | — | Email and Slack notifications |
| Contract tracker, including a master's children | — | Obligation tracking |
| Role-based access to contracts and documents; full audit trail | — | AI, RAG and MCP (phase 2); audit export; production deployment |

## Users and roles

Five roles use v1; each sees and does only what its role allows.

| Role | Goal | Can do | Cannot do |
| --- | --- | --- | --- |
| Requester (business owner) | Get a supplier contract approved quickly | Create contracts and child SOWs under an Active master, upload documents, submit, revise after rejection, track own contracts, see notifications | Approve any step |
| Procurement | Control supplier commitments | Approve or reject Procurement Review; mark Executed; notified when a contract is ready to execute | Approve Legal or Finance steps |
| Legal | Protect the company's legal position | Approve or reject Legal Review on masters, standalone contracts and SOWs that change legal terms | Approve the Finance step |
| Finance | Protect budget and pricing | Approve or reject Finance Review on every contract | Approve the Legal step |
| Auditor | Verify decisions were controlled | Read contracts, tracker and audit trail | Change anything |

## Story map

Seventeen stories across seven epics for v1, starting with US-00 database setup; document Q&A moves to phase 2.

| ID | Epic | Story | Role | Priority |
| --- | --- | --- | --- | --- |
| US-00 | Foundation | Set up the base database with a script | Build team | Must (first) |
| US-01 | Intake | Create a contract request | Requester | Must |
| US-02 | Intake | Upload and version contract documents | Requester | Must |
| US-03 | Intake | Submit a contract for approval | Requester | Must |
| US-04 | Approval | Review a contract as Procurement | Procurement | Must |
| US-05 | Approval | Review in parallel as Legal and Finance | Legal, Finance | Must |
| US-06 | Approval | Reject with a reason, then revise and resubmit | All approvers, Requester | Must |
| US-07 | Approval | Mark an approved contract Executed | Procurement | Must |
| US-08 | Visibility | See a contract's status, holder and approvals | All roles | Must |
| US-09 | Visibility | See my pending approvals | Approvers | Must |
| US-10 | Control | Restrict actions and documents by role | All roles | Must |
| US-11 | Control | Review the audit trail | Auditor | Should |
| US-12 | Dashboard | See a dashboard of my work | All roles | Must |
| US-13 | Dashboard | Get notified of approvals, rejections and assignments | All roles | Must |
| US-14 | Master and child | Create a child SOW under an Active master | Requester | Must |
| US-15 | Master and child | Approve a child SOW on its own path | Procurement, Finance, Legal | Must |
| US-16 | Master and child | See a master's children and their approvals | All roles | Must |

## User stories and acceptance criteria

Each story is done when every acceptance criterion passes and each state change appears in the audit trail. Tech details tell the build team what to change in the UI, API, data and logic, and which tests prove it; endpoints and tables match the Solution Design.

### US-00 Set up the base database

**As the** build team, **I want** one script that creates the database schema and loads seed data, **so that** every developer starts from the same database and the other stories can begin.

- **Given** a fresh machine with Docker, **when** a developer runs the setup command, **then** PostgreSQL starts and all seven tables are created with their keys, constraints and indexes.
- **Given** the schema exists, **when** the seed step runs, **then** users for every role, suppliers and sample contracts in each status — including an Active master with a child SOW — are loaded.
- **Given** setup has already run, **when** it runs again, **then** it finishes without errors or duplicate rows.
- **Given** a developer wants a clean start, **when** they run the reset command, **then** the database is dropped, recreated and reseeded.
- **Given** a later story needs a schema change, **when** it is added, **then** it is a new migration, never an edit to an earlier one.

**Tech details**

- **Tooling:** PostgreSQL 16 in Docker Compose; SQLAlchemy models as the single definition of the schema; Alembic for migrations.
- **Commands:** `make db-up` (start Postgres), `make db-migrate` (`alembic upgrade head`), `make db-seed` (`python -m app.seed`), `make db-reset` (drop, migrate, seed). `make db-setup` runs up, migrate and seed in order.
- **Schema (migration 0001):** `users`, `suppliers`, `contracts`, `contract_documents`, `approvals`, `audit_log`, `notifications`, with enums for role, contract_kind, status, step, decision, access_role, audit result and notification type; foreign keys; unique contract_number, (contract_id, version) and (contract_id, round, step); check end_date ≥ start_date; check parent_contract_id is set only for CHILD; indexes as in the Solution Design.
- **Access:** the application's database user can INSERT and SELECT on `audit_log` but not UPDATE or DELETE.
- **Seed data (idempotent, keyed on email, supplier name and contract_number):** 6 users (2 Requesters, Procurement, Legal, Finance, Auditor); 5 suppliers; about 8 contracts covering DRAFT, PROCUREMENT_REVIEW, LEGAL_FINANCE_REVIEW, APPROVED, ACTIVE and REJECTED, plus an Active master with one child SOW; matching approval rows, a few notifications and placeholder document files.
- **Config:** `DATABASE_URL` in `.env`; commit only `.env.example` with no real secrets.
- **Tests:** `pytest tests/test_db_setup.py` checks that all tables exist, constraints reject bad rows (end before start, duplicate step in a round, parent on a non-child), seed counts are right, and a second run adds no rows.

### US-01 Create a contract request

**As a** Requester, **I want** to create a contract request for a supplier, **so that** Procurement has the details it needs to start review.

- **Given** I am signed in as a Requester, **when** I enter supplier, title, contract type, value, start date and end date and save, **then** a contract is created in Draft with me as owner.
- **Given** a required field is missing or the end date is before the start date, **when** I save, **then** I see which field is wrong and nothing is saved.
- **Given** a contract is in Draft, **when** I edit and save it, **then** the changes are kept and recorded in the audit trail.

**Tech details**

- **UI:** "New contract" form on the contract list: supplier dropdown (from `GET /api/suppliers`), title, type, value, start and end dates, notice days, auto-renew, and kind (Standalone or Master).
- **API:** `POST /api/contracts` → 201; `PUT /api/contracts/{id}` for Draft edits; `DELETE /api/contracts/{id}` only for a Draft never submitted.
- **Data:** insert into `contracts` with status DRAFT, round 0, owner_id = caller and a generated contract_number (NS-####); one `audit_log` row per create or edit.
- **Logic:** Pydantic validates required fields and end_date ≥ start_date (400); the workflow service checks owner and Draft status before edit or delete (403 / 409).
- **Tests:** valid create returns 201; missing title returns 400; end before start returns 400; edit after submit returns 409.

### US-02 Upload and version contract documents

**As a** Requester, **I want** to upload contract documents with versions, **so that** reviewers always see the current version.

- **Given** a contract in Draft, **when** I upload a document, **then** it is stored as version 1 and marked current.
- **Given** a current version exists, **when** I upload a new one, **then** it becomes the current version and earlier versions remain viewable but are labelled superseded.
- **Given** a document is marked as Legal-only or Finance-only, **when** a user without that role opens the contract, **then** the document is not shown or downloadable.

**Tech details**

- **UI:** documents panel on the contract detail: upload button, access selector (All, Legal, Finance), version list tagged Current or Superseded.
- **API:** `POST /api/contracts/{id}/documents` (multipart); `GET /api/contracts/{id}/documents`; `GET /api/documents/{doc_id}/download`.
- **Data:** insert into `contract_documents` with version = last + 1 and is_current = true, and set the previous version's is_current = false in the same transaction; file saved to local storage under the contract id.
- **Logic:** the document service filters by access_role against the caller's role on both list and download (403), not only in the UI.
- **Tests:** first upload is v1 and current; second upload supersedes v1; a Legal user downloading a Finance-only file gets 403.

### US-03 Submit a contract for approval

**As a** Requester, **I want** to submit my contract, **so that** the approval process starts without email.

- **Given** a Draft contract with at least one current document, **when** I submit, **then** its status becomes Procurement Review and a Pending approval is assigned to Procurement.
- **Given** a Draft contract with no document, **when** I submit, **then** submission is refused with a clear message.
- **Given** a contract is submitted, **when** I try to edit it, **then** editing is blocked until it returns to Draft.

**Tech details**

- **UI:** Submit button on a Draft, shown to the owner and disabled until a current document exists.
- **API:** `POST /api/contracts/{id}/submit`.
- **Data:** contracts status DRAFT → PROCUREMENT_REVIEW and round + 1; insert an `approvals` row (round, PROCUREMENT, PENDING); STEP_ASSIGNED `notifications` for Procurement users; `audit_log` SUBMIT.
- **Logic:** `workflow.submit()` checks owner, Draft status and a current document (400 NO_DOCUMENT), all in one transaction.
- **Tests:** submit succeeds; no document returns 400; non-owner returns 403; PUT after submit returns 409.

### US-04 Review a contract as Procurement

**As** Procurement, **I want** to review a contract first, **so that** only commercially sound contracts reach Legal and Finance.

- **Given** a contract in Procurement Review, **when** Procurement approves, **then** the status becomes Legal and Finance Review and Pending approvals are created for Legal and for Finance at the same time.
- **Given** a contract in Procurement Review, **when** Procurement rejects with a reason, **then** the status becomes Rejected and the reason is visible to the Requester.
- **Given** a reject action without a reason, **when** Procurement submits it, **then** it is refused.

**Tech details**

- **UI:** My approvals list opens the contract detail with Approve and Reject buttons; Reject opens a comment dialog. Buttons show only when the caller holds the pending step.
- **API:** `POST /api/contracts/{id}/approve`; `POST /api/contracts/{id}/reject` with `{ "comment": "…" }`.
- **Data:** update the Procurement `approvals` row (decision, decided_by, decided_at); on approve, status → LEGAL_FINANCE_REVIEW and insert the next rows for the path; notifications to the new assignees and the Requester; `audit_log` row.
- **Logic:** `workflow.decide()` locks the contract row (`SELECT … FOR UPDATE`), finds the caller's PENDING step in the current round (403 if none), and requires a comment on reject (400).
- **Tests:** approve on a master creates Legal and Finance rows; reject sets REJECTED with the comment; reject without comment returns 400; a Finance user on the Procurement step returns 403.

### US-05 Review in parallel as Legal and Finance

**As** Legal or Finance, **I want** to review at the same time as the other function, **so that** neither waits on the other.

- **Given** a contract in Legal and Finance Review, **when** Legal approves and Finance has not decided, **then** the status stays Legal and Finance Review and the tracker shows Legal Approved, Finance Pending.
- **Given** both Legal and Finance have approved, in either order, **when** the second approval is saved, **then** the status becomes Approved.
- **Given** either Legal or Finance rejects with a reason, **when** the rejection is saved, **then** the status becomes Rejected, even if the other already approved.
- **Given** a Legal user, **when** they try to approve the Finance step (or the reverse), **then** the action is refused with 403 and logged as denied.

**Tech details**

- **UI:** the tracker shows both steps side by side; each approver sees buttons only for their own step.
- **API:** `POST /api/contracts/{id}/approve` and `/reject`, same as US-04.
- **Data:** update the caller's `approvals` row; contracts → APPROVED when every required row in the round is APPROVED, or → REJECTED on any rejection.
- **Logic:** after each decision the workflow recomputes the status inside the locked transaction; on APPROVED it adds a READY_TO_EXECUTE notification for Procurement.
- **Tests:** both approval orders end in APPROVED; one approves and the other rejects ends in REJECTED; two simultaneous approvals give one correct status; Legal on the Finance step returns 403.

### US-06 Reject, revise and resubmit

**As a** Requester, **I want** to fix a rejected contract and resubmit it, **so that** a rejection does not mean starting over.

- **Given** a Rejected contract I own, **when** I choose Revise, **then** it returns to Draft with the rejection reason still visible.
- **Given** a revised contract, **when** I resubmit, **then** it goes to Procurement Review and all earlier approvals are reset to Pending (assumption to confirm).
- **Given** a Rejected contract, **when** an approver tries to approve it, **then** the action is refused and nothing changes.

**Tech details**

- **UI:** a Rejected banner with the reviewer and reason; a Revise button for the owner opens the edit form, then Submit again.
- **API:** `POST /api/contracts/{id}/reject`; `POST /api/contracts/{id}/revise`; `POST /api/contracts/{id}/submit`.
- **Data:** REJECTED → DRAFT on revise; the next submit increments round and inserts fresh PENDING `approvals` rows; earlier rounds' rows stay as history.
- **Logic:** revise only by the owner and only from REJECTED (403 / 409); any approve on a REJECTED contract finds no pending step and returns 409.
- **Tests:** revise and resubmit creates round 2 with all steps PENDING; round 1 decisions are still visible in history; approving a Rejected contract returns 409.

### US-07 Mark an approved contract Executed

**As** Procurement, **I want** to mark an approved contract as executed, **so that** everyone knows it is in force.

- **Given** an Approved contract, **when** Procurement marks it Executed, **then** the status becomes Active with the execution date recorded.
- **Given** a contract that is not Approved, **when** anyone tries to mark it Executed, **then** the action is refused with a clear message.
- **Given** a user who is not Procurement, **when** they try to mark it Executed, **then** the action is refused with 403 and logged as denied.

**Tech details**

- **UI:** Mark Executed button on Approved contracts, shown to Procurement only.
- **API:** `POST /api/contracts/{id}/execute`.
- **Data:** contracts APPROVED → ACTIVE with executed_at = now; `audit_log` EXECUTE.
- **Logic:** requires role PROCUREMENT (403) and status APPROVED (409).
- **Tests:** execute succeeds on Approved; execute during review returns 409; a Legal user returns 403.

### US-08 See a contract's status, holder and approvals

**As** any user, **I want** to see where a contract is and who must act next, **so that** I don't have to chase people by email.

- **Given** a contract I am allowed to see, **when** I open it, **then** I see its status, who it is with now (role and person), and how long it has been waiting.
- **Given** a contract in review, **when** I open it, **then** each approval step shows Approved, Pending or Rejected with the person's name and time; a rejection also shows its reason.
- **Given** the contract list, **when** I filter by status, **then** I see each contract's status, current holder and pending approvers in one row.
- **Given** an approver decides, **when** I refresh the contract, **then** the tracker reflects the decision immediately.

**Tech details**

- **UI:** tracker component on the contract detail (status pill, With, waiting days, step table with decision pills); the contract list shows the same facts per row with a status filter.
- **API:** `GET /api/contracts/{id}/tracker`; `GET /api/contracts?status=&kind=`; `GET /api/contracts/{id}`.
- **Data:** read-only query joining `contracts`, current-round `approvals` and `users`.
- **Logic:** "With" = PENDING rows in the current round; waiting days = now minus the oldest pending row's created_at; results filtered by what the caller may see.
- **Tests:** the tracker changes right after each decision; list filtered by status matches the tracker statuses.

### US-09 See my pending approvals

**As** an approver, **I want** one list of contracts waiting on me, **so that** nothing stalls in my queue.

- **Given** I am Legal, **when** I open My approvals, **then** I see only contracts with a Pending Legal step, oldest first, with days waiting.
- **Given** I approve or reject a contract, **when** the list refreshes, **then** that contract is removed from it.

**Tech details**

- **UI:** My approvals page and the matching dashboard panel, oldest first, with days waiting.
- **API:** `GET /api/approvals/pending`.
- **Data:** `approvals` where decision = PENDING in the current round and assigned_to = caller, or assigned_to is empty and approver_role = caller's role; index on (assigned_to, decision).
- **Logic:** only contracts in a review status are returned.
- **Tests:** a Legal user sees only Legal items; an item disappears after the decision.

### US-10 Restrict actions and documents by role

**As** the business owner, **I want** every action checked against the user's role on the server, **so that** no one can bypass an approval.

- **Given** any user calls an action their role does not allow, **when** the request reaches the server, **then** it is refused with 403, the status is unchanged and a denied entry is written to the audit trail.
- **Given** an action that does not match the contract's status (such as approving a Rejected contract), **when** it is attempted, **then** it is refused with 409 and a clear message.
- **Given** any future AI assistant or MCP tool (phase 2), **when** it is used, **then** it cannot approve, reject, submit or execute a contract.

**Tech details**

- **UI:** login page to pick a seeded user; buttons hidden when an action isn't allowed (convenience only, not security).
- **API:** `POST /api/auth/login` returns a token carrying user id and role; `GET /api/me`; a FastAPI dependency (`get_current_user`, `require_role`) on every route.
- **Data:** seeded `users`; one DENIED `audit_log` row for every refused workflow action.
- **Logic:** every permission and status check runs in the workflow service on the server; all errors use one body: `{ "error": { "code", "message", "status" } }`.
- **Tests:** no token returns 401; Requester approve returns 403 and writes a DENIED row; approving a Rejected contract returns 409.

### US-11 Review the audit trail

**As an** Auditor, **I want** a complete record of decisions, **so that** I can prove approvals were controlled.

- **Given** any contract, **when** I open its audit trail, **then** every action shows who, what, when, the status before and after, and whether it was allowed or denied.
- **Given** I am an Auditor, **when** I try to change a contract, **then** the action is refused.
- **Given** audit entries, **when** any user tries to edit or delete one, **then** it is not possible.

**Tech details**

- **UI:** audit view with filters for contract, date range and result (allowed or denied).
- **API:** `GET /api/contracts/{id}/audit`; `GET /api/audit?from=&to=&result=`.
- **Data:** `audit_log` is insert-only: the application's database user has no UPDATE or DELETE on it.
- **Logic:** Auditor is read-only everywhere; no endpoint edits audit rows.
- **Tests:** each action writes exactly one row; an UPDATE on `audit_log` fails; an Auditor calling approve gets 403.

### US-12 See a dashboard of my work

**As** any user, **I want** one dashboard with my notifications and work, **so that** I know what changed and what needs me without searching.

- **Given** I sign in, **when** the dashboard opens, **then** I see my notifications (unread first), count tiles by status, My pending approvals and recently updated contracts.
- **Given** the count tiles, **when** I compare them with the contract list filtered by status, **then** the numbers match.
- **Given** a tile or a pending item, **when** I select it, **then** I go to the matching contracts or the contract itself.

**Tech details**

- **UI:** dashboard as the landing page after login: notifications panel, count tiles by status, My pending approvals and recent contracts; each tile links to the list filtered by that status.
- **API:** `GET /api/dashboard`.
- **Data:** read-only: count of visible contracts grouped by status; the US-09 pending query; the 10 most recently updated contracts; unread notification count.
- **Logic:** uses the same visibility rules as the contract list, so numbers always match.
- **Tests:** tile counts equal the filtered list totals; My pending equals `GET /api/approvals/pending`.

### US-13 Get notified of approvals, rejections and assignments

**As** any user, **I want** in-app notifications when something needs me or changes my contract, **so that** I don't have to check every contract.

- **Given** I am the Requester, **when** any step on my contract is approved or rejected, **then** I get a notification; a rejection includes the reason.
- **Given** a step is assigned to me (or to my role, if no one is named), **when** the contract reaches that step, **then** I get a notification.
- **Given** a contract becomes Approved, **when** the last approval is saved, **then** Procurement gets a ready-to-execute notification.
- **Given** an unread notification, **when** I open or mark it read, **then** it shows as read and the unread count drops.
- **Given** v1, **when** a notification is created, **then** it appears only in the app; no email is sent.

**Tech details**

- **UI:** notification panel with an unread badge; clicking an item opens the contract and marks it read; "Mark all read". The app refreshes notifications periodically (no live push in v1).
- **API:** `GET /api/notifications?unread=`; `POST /api/notifications/{id}/read`; `POST /api/notifications/read-all`.
- **Data:** `notifications` rows (one per recipient) inserted in the same transaction as submit, approve and reject; reading sets is_read and read_at.
- **Logic:** notification service rules: STEP_ASSIGNED to the named assignee, or every user in the role; STEP_APPROVED and STEP_REJECTED to the owner, with the reason in the message; READY_TO_EXECUTE to Procurement.
- **Tests:** a rejection creates an owner notification with the reason; marking read lowers the unread count; marking another user's notification returns 403.

### US-14 Create a child SOW under an Active master

**As a** Requester, **I want** to raise a SOW under an approved master agreement, **so that** work under the master is contracted without repeating the full review.

- **Given** a master agreement that is Active, **when** I create a child SOW with supplier, title, value and dates, **then** it is saved in Draft and linked to the master.
- **Given** a master that is not Active, **when** I try to create a child, **then** it is refused with a clear message.
- **Given** a child SOW, **when** I try to create a child under it, **then** it is refused; only one level is allowed.
- **Given** a child SOW in Draft, **when** I create it, **then** I can mark whether it changes legal terms.
- **Given** v1, **when** a child is created, **then** its value and end date are not checked against the master (planned later).

**Tech details**

- **UI:** "New SOW" button on an Active master's detail page; the form takes the supplier from the master and adds a "Changes legal terms" checkbox.
- **API:** `POST /api/contracts/{id}/children`.
- **Data:** insert into `contracts` with contract_kind CHILD, parent_contract_id = master, supplier_id from the master, changes_legal_terms, and a contract_number based on the master's (NS-1042-01).
- **Logic:** the parent must be a MASTER (409 CHILD_CANNOT_HAVE_CHILDREN for a child, 404 if missing) and ACTIVE (409 MASTER_NOT_ACTIVE); then `check_child_limits()` runs and always passes in v1.
- **Tests:** create under an Active master returns 201; under a Draft master returns 409; under a child returns 409.

### US-15 Approve a child SOW on its own path

**As** Procurement and Finance, **I want** child SOWs reviewed on a shorter path, **so that** routine SOWs move faster under an approved master.

- **Given** a submitted child SOW that does not change legal terms, **when** Procurement approves, **then** only a Finance step is created, and Finance approval makes it Approved.
- **Given** a child SOW marked as changing legal terms, **when** Procurement approves, **then** Legal and Finance review in parallel, as for a master.
- **Given** a child SOW, **when** any reviewer rejects with a reason, **then** it becomes Rejected and the Requester is notified.

**Tech details**

- **UI:** the same approval screens; the tracker shows only the steps the child's path requires.
- **API:** `POST /api/contracts/{id}/submit`, `/approve` and `/reject`; no separate endpoints for children.
- **Data:** after Procurement approves a CHILD, insert a FINANCE row only, or LEGAL and FINANCE rows when changes_legal_terms is true.
- **Logic:** `workflow.required_steps(contract)` returns LEGAL and FINANCE for MASTER and STANDALONE, FINANCE for a CHILD, plus LEGAL when the flag is set; approval completion checks those steps only.
- **Tests:** a standard child is Approved after Finance alone; a flagged child needs both Legal and Finance; a Legal user acting on a standard child gets 403.

### US-16 See a master's children and their approvals

**As** any user, **I want** to see every SOW under a master, **so that** I know which are approved and which are waiting.

- **Given** a master I can see, **when** I open its tracker, **then** each child SOW shows its status, who holds it, and its approved, pending and rejected steps.
- **Given** a child's decision changes, **when** I refresh the master, **then** the child's row reflects it.
- **Given** a child SOW, **when** I open it, **then** I see which master it belongs to, with a link.

**Tech details**

- **UI:** a Children panel on the master's detail page listing each SOW with status, With and approvals summary; a child's page shows "Under master NS-1042" with a link.
- **API:** `GET /api/contracts/{id}/children`; `GET /api/contracts/{id}/tracker` returns a `children` array for a master.
- **Data:** `contracts` where parent_contract_id = master id, plus each child's current-round `approvals`; index on parent_contract_id.
- **Logic:** children are filtered by what the caller may see; a non-master id returns 404 for `/children`.
- **Tests:** a child's decision shows on the master's tracker; the child page links back to its master.

### Phase 2 (not in this build)

- **Ask questions of authorized documents** with cited sources, filtered by role.
- **Read-only MCP tool** for contract status and pending approvals.
- **LLM features** that call the same API with the user's token and can never approve, reject, submit or execute.

## Success measures

v1 succeeds if every contract's status and next owner are visible without email, and no approval can be bypassed. Baselines and targets marked TBD are to be agreed with the business owner.

| Measure | How it is measured | v1 target |
| --- | --- | --- |
| Contracts with a visible status and current holder | Share of open contracts in the tracker | 100% of contracts created in v1 |
| Approval cycle time | Submit to Approved, from the audit trail | Baseline TBD; target TBD |
| Child SOW cycle time vs. master | Submit to Approved for SOWs and masters | Baseline TBD; SOWs expected faster |
| Time saved by parallel review | Legal + Finance stage time vs. sequential baseline | Baseline TBD |
| Approvals waiting more than N days | Pending-approvals list | N and threshold TBD |
| Decisions that produced a notification | Notifications vs. decisions in the audit trail | 100% |
| Unauthorized actions completed | Audit entries with an allowed action by the wrong role | 0 |
| Decisions with a complete audit record | Who, what, when, before/after status | 100% |

## Assumptions, risks and decisions needed

The items below need the client's confirmation before or during the build.

### Decisions needed

- [ ] After a rejection and resubmission, do all reviewers review again? Assumed yes
- [ ] Who signs, and is signing separate from approving? Assumed Procurement marks Executed
- [ ] Which documents are Legal-only or Finance-only? Assumed pricing is Finance-only, legal opinions Legal-only
- [ ] Is Compliance an approver in v1? Assumed no
- [ ] Who sets a child SOW's "changes legal terms" flag? Assumed the Requester at creation
- [ ] Baselines and targets for cycle time and approval waiting time

### Decided

- Approval order: Procurement first, then Legal and Finance in parallel; both must approve.
- No value threshold: every master and standalone contract follows the same path.
- Child SOWs: only under an Active master; Procurement then Finance; Legal only if legal terms change; one level only.
- Child limits: none in v1; end date and value checks against the master designed for later.
- Notifications: in-app, on the dashboard; email in the backlog.
- Renewal management is deferred to v2.
- AI, RAG and MCP are phase 2, outside this build.

### Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Synthetic data does not reflect real contract variety | Gaps found late | Review sample contracts, masters and SOWs with the client early |
| Parallel approvals create race conditions | Wrong status after near-simultaneous decisions | Server-side transaction on each decision; tested with both orders |
| A SOW that changes legal terms skips Legal | Legal exposure | Flag shown to Procurement during review; tested both paths |
| AI criteria not shown in this build | Lower score on AI and integration | Deliberate phase 2 plan; API designed so AI inherits the same controls |
| Scope creep into renewals or child limits | v1 not finished | Both held in the backlog, with the data model ready |
