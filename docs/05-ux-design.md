# Northstar Supplier CLM v1 — UX Design

UX for the React app, built on the APIs that exist today (US-01 to US-05, US-07, US-08, US-10, US-11) and leaving room for the stories still to come (US-06 revise, US-12 dashboard, US-13 notifications, US-14 to US-16 master and child).

## 1. Principles

1. **Everyone can look; only the right person can act.** Every signed-in user gets the same contract list, contract detail and tracker for the contracts they may see: all contracts for Procurement, Legal, Finance and Auditor, and their own contracts for a Requester. Action buttons appear only for the user who may take that action, in that status, right now.
2. **The server decides; the UI only reflects.** Hiding a button is a convenience, not security (US-10). Every action can still return 403 or 409, and the UI must handle that gracefully (see section 8).
3. **"Where is it and who has it?" answered at a glance.** Status, *With* (current holder) and *waiting days* appear together on every list row and at the top of every contract page.
4. **Hide, don't tease.** If a role can *never* do an action (an Auditor approving), the control is not shown. If the user *could* do it but a precondition is missing (Submit before a document is uploaded), the control is shown **disabled with a reason**.
5. **One place to act.** Approve, Reject, Submit and Execute all live in a single **Action bar** on the contract page, so users never hunt for them.

## 2. Roles and seeded users

| Role | Seeded user | Primary job in the UI | Landing page |
| --- | --- | --- | --- |
| Requester | Arun Kumar (`requester1@`), Neha Patel (`requester2@`) | Create, document and submit contracts; follow them through review | Contracts (My contracts filter on) |
| Procurement | Dana Lee (`procurement@`) | First review; mark Approved contracts Executed | My approvals |
| Legal | Ravi Kumar (`legal@`) | Legal review in parallel with Finance | My approvals |
| Finance | Maria Chen (`finance@`) | Finance review in parallel with Legal | My approvals |
| Auditor | Sam Wilson (`auditor@`) | Read everything; search the audit trail | Audit log |

Once US-12 is built, every role lands on the Dashboard instead.

## 3. Navigation

A left sidebar (or top navigation bar) with role-aware items. Items a role can never use are not rendered.

```mermaid
flowchart LR
    Login --> Shell[App shell]
    Shell --> Contracts[Contracts list]
    Shell --> Approvals[My approvals]
    Shell --> Audit[Audit log]
    Shell --> New[New contract]
    Contracts --> Detail[Contract detail]
    Approvals --> Detail
    Audit --> Detail
    Detail --> Tracker[Tracker tab]
    Detail --> Docs[Documents tab]
    Detail --> Info[Details tab]
    Detail --> Trail[Audit trail tab]
    Detail --> Edit[Edit draft]
```

| Nav item | Requester | Procurement | Legal | Finance | Auditor | API |
| --- | --- | --- | --- | --- | --- | --- |
| Contracts | ✓ | ✓ | ✓ | ✓ | ✓ | `GET /api/contracts` |
| + New contract (primary button) | ✓ | — | — | — | — | `POST /api/contracts` |
| My approvals (with count badge) | — | ✓ | ✓ | ✓ | — | `GET /api/approvals/pending` |
| Audit log | — | — | — | — | ✓ | `GET /api/audit` |
| Dashboard *(US-12, later)* | ✓ | ✓ | ✓ | ✓ | ✓ | `GET /api/dashboard` |
| Notifications bell *(US-13, later)* | ✓ | ✓ | ✓ | ✓ | ✓ | `GET /api/notifications` |

The header always shows the signed-in user's name and a **role chip** (e.g. `Dana Lee · Procurement`), from `GET /api/me`, plus Sign out.

## 4. Who can do what (UI rules)

### 4.1 Viewing

| What | Requester | Procurement / Legal / Finance | Auditor |
| --- | --- | --- | --- |
| Contract list and detail | Own contracts (and children of masters they own); others are 404 | All contracts | All contracts |
| Tracker (status, With, steps, history) | ✓ | ✓ | ✓ |
| Documents with access **All** | ✓ | ✓ | ✓ |
| Documents with access **Legal** / **Finance** | Hidden | Only the matching role | Hidden (server filters) |
| Contract audit trail tab | Own contracts only | Hidden (403 from server) | ✓ |
| Audit log search | — | — | ✓ |

### 4.2 Actions (what changes the status)

The frontend computes each button's visibility from `me` (`GET /api/me`), the contract (`GET /api/contracts/{id}`) and the tracker (`GET /api/contracts/{id}/tracker`). `isOwner` means `me.id === contract.owner.id`.

| Action | Shown when | Disabled (with reason) when | API |
| --- | --- | --- | --- |
| Edit | Requester, `isOwner`, status `DRAFT` | — | `PUT /api/contracts/{id}` |
| Delete | Requester, `isOwner`, `DRAFT`, `round === 0` | — | `DELETE /api/contracts/{id}` |
| Upload document | Requester, `isOwner`, `DRAFT` | — | `POST /api/contracts/{id}/documents` |
| Submit for approval | Requester, `isOwner`, `DRAFT` | No current document: "Upload a contract document first" | `POST /api/contracts/{id}/submit` |
| Approve / Reject | Role is Procurement, Legal or Finance **and** a tracker `with` entry has `role === me.role` (and `user` is empty or is me) | — | `POST /api/contracts/{id}/approve`, `/reject` |
| Mark Executed | Procurement, status `APPROVED` | — | `POST /api/contracts/{id}/execute` |
| Revise *(US-06, later)* | Requester, `isOwner`, `REJECTED` | — | `POST /api/contracts/{id}/revise` |
| New SOW *(US-14, later)* | Requester, contract is an `ACTIVE` `MASTER` | — | `POST /api/contracts/{id}/children` |

Everyone else sees the same page **without** the Action bar buttons. Instead they see a one-line context message, for example:

- Requester on a contract in review: *"With Procurement (Dana Lee) · waiting 3 days. You'll be able to act again if it's rejected."*
- Legal on a contract still in Procurement Review: *"Not with Legal yet. It reaches you after Procurement approves."*
- Auditor anywhere: *"Read-only: Auditors can view but not change contracts."*

Keep all of these rules in one frontend module (e.g. `permissions.ts`, exporting `canEdit`, `canSubmit`, `canDecide`, `canExecute`...) so the rules aren't scattered across components and stay easy to keep in step with the server.

## 5. Status visual language

One `StatusPill` component, used everywhere.

| Status | Label | Colour | Meaning for the user |
| --- | --- | --- | --- |
| `DRAFT` | Draft | Grey | Owner is still preparing it |
| `PROCUREMENT_REVIEW` | Procurement review | Blue | With Procurement |
| `LEGAL_FINANCE_REVIEW` | Legal & Finance review | Purple | With Legal and/or Finance in parallel |
| `APPROVED` | Approved · ready to execute | Teal | Waiting for Procurement to execute |
| `ACTIVE` | Active | Green | In force (shows executed date) |
| `REJECTED` | Rejected | Red | Shows reviewer and reason |

Approval step decisions use a smaller `DecisionPill`: **Pending** (amber, clock icon), **Approved** (green, check), **Rejected** (red, cross). Waiting days turn amber at 3 or more days and red at 7 or more.

### 5.1 Colour theme

Deep teal on navy, in light and dark mode. The tokens live in `frontend/src/theme/tokens.css`, in two layers:

- **Primitives** (`--navy-*`, `--teal-*`, `--slate-*`): the raw palette. Components never use them directly.
- **Semantic tokens**: `--bg`, `--surface`, `--surface-sunken`, `--border`, `--text`, `--text-muted`, `--accent`, `--accent-soft`, `--danger`, `--danger-text`, `--sidebar-*` and one `--status-<name>-bg` / `--status-<name>-fg` pair per status. Light and dark mode map the same names to different primitives under `[data-theme]`.

Rules:

- Teal (`--accent`) is reserved for primary actions, the active navigation item, links and focus rings. Everything else stays neutral, so status colours and "Needs you" tags stand out.
- The sidebar is navy in both modes; content sits on white cards (light) or raised navy cards (dark), with a 1px border and a soft shadow.
- Dark mode follows the operating-system setting until the user picks one with the header toggle; the choice is stored in `localStorage` (`clm-theme`). An inline script in `index.html` applies it before React loads, so the page doesn't flash the wrong theme.
- Body text keeps a contrast ratio of at least 4.5:1 in both modes. Never hardcode a hex value in a component; add a semantic token instead.

## 6. Screens

### 6.1 Login (`/login`)

Mock login (US-10): a list of the six seeded users as cards (name, email, role), plus a free-text email field. Choosing one calls `POST /api/auth/login`, stores the token in `sessionStorage`, then routes to the role's landing page.

```
┌──────────────────────────────────────────────┐
│  Northstar CLM                               │
│  Sign in as…                                 │
│  ┌──────────────┐ ┌──────────────┐           │
│  │ Arun Kumar   │ │ Neha Patel   │           │
│  │ Requester    │ │ Requester    │           │
│  └──────────────┘ └──────────────┘           │
│  ┌──────────────┐ ┌──────────────┐ ┌───────┐ │
│  │ Dana Lee     │ │ Ravi Kumar   │ │ Maria │ │
│  │ Procurement  │ │ Legal        │ │Finance│ │
│  └──────────────┘ └──────────────┘ └───────┘ │
│  ┌──────────────┐                            │
│  │ Sam Wilson   │   or email [__________] →  │
│  │ Auditor      │                            │
│  └──────────────┘                            │
└──────────────────────────────────────────────┘
```

### 6.2 Contracts list (`/contracts`)

Every role. Answers *"what exists, where is it, who has it?"*

```
┌ Contracts ───────────────────────────────────────────── [+ New contract] ┐  ← Requester only
│ Status [All ▾]  Kind [All ▾]  [☐ My contracts]           Search [______] │
├──────────┬──────────────────────┬───────────┬───────────┬────────────────┬─────────┬───────┤
│ Number   │ Title / Supplier     │ Value     │ Status    │ With           │ Waiting │ Owner │
├──────────┼──────────────────────┼───────────┼───────────┼────────────────┼─────────┼───────┤
│ NS-1042  │ Cloud hosting MSA    │ $250,000  │ ◉ L&F rev │ Legal · Ravi K │ 2 d     │ Arun  │
│  MASTER  │ Acme Cloud           │           │           │ Finance        │         │       │
│ NS-1043  │ Office supplies      │ $12,000   │ ◉ Draft   │ —              │ —       │ Neha  │
└──────────┴──────────────────────┴───────────┴───────────┴────────────────┴─────────┴───────┘
                                                                  ‹ Prev  1–50  Next ›
```

- Data: `GET /api/contracts?status=&kind=&limit=50&offset=` → `ContractSummary[]` (`with`, `waiting_days`, `owner`).
- Filters live in the URL (`/contracts?status=REJECTED`) so the dashboard tiles can link here later.
- "My contracts" filters on the client by `owner.id === me.id`. It is not shown to Requesters, whose list already contains only their own contracts.
- A row the user can act on (they hold a pending step, or it's an Approved contract and they're Procurement) gets a small **"Needs you"** tag.
- Search filters the loaded page by number, title or supplier on the client (there is no server search in v1).
- Paging: Next is disabled when fewer than `limit` rows come back.
- Empty states: *"No contracts yet. Create your first contract request."* (Requester), *"No contracts match these filters."* (others).

### 6.3 Contract detail (`/contracts/:id`)

The heart of the app. The same layout for everyone, but the Action bar changes by role and status.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ ← Contracts                                                               │
│ NS-1042 · Cloud hosting MSA                       ◉ Legal & Finance review │
│ MASTER · Acme Cloud · $250,000 · Owner: Arun Kumar · Round 1              │
├───────────────────────────────────────────────────────────────────────────┤
│ ACTION BAR                                                                │
│  With: Legal (Ravi Kumar), Finance · waiting 2 days                       │
│  [ Approve ]  [ Reject… ]                    ← only Legal/Finance holder  │
├───────────────────────────────────────────────────────────────────────────┤
│ [ Tracker ]  [ Details ]  [ Documents (2) ]  [ Audit trail ]              │
├───────────────────────────────────────────────────────────────────────────┤
│ TRACKER                                                                   │
│  ●────────●────────◐────────○────────○                                    │
│  Draft   Procure.  L & F   Approved  Active                               │
│                                                                           │
│  Current round (1)                                                        │
│  ┌──────────────┬────────────┬──────────────┬──────────────┬───────────┐  │
│  │ Step         │ Decision   │ By           │ When         │ Comment   │  │
│  ├──────────────┼────────────┼──────────────┼──────────────┼───────────┤  │
│  │ Procurement  │ ✓ Approved │ Dana Lee     │ 27 Nov 10:12 │           │  │
│  │ Legal        │ ◷ Pending  │ —            │ —            │           │  │
│  │ Finance      │ ✓ Approved │ Maria Chen   │ 28 Nov 14:03 │           │  │
│  └──────────────┴────────────┴──────────────┴──────────────┴───────────┘  │
│  ▸ Earlier rounds (history)                    ← collapsed, newest first  │
└───────────────────────────────────────────────────────────────────────────┘
```

**Header**: `GET /api/contracts/{id}` (number, title, kind, supplier, value, owner, round, status). For a CHILD, show *"Under master NS-1042 →"* from `parent`.

**Action bar variants**

| Who is looking | Status | Action bar shows |
| --- | --- | --- |
| Owner (Requester) | Draft | `Edit` `Upload document` `Submit for approval` (disabled until a current document exists), plus `Delete` in an overflow menu if never submitted |
| Owner | In review | Read-only line: With whom, waiting days |
| Owner | Rejected | Red banner: *"Rejected by Legal (Ravi Kumar) on 28 Nov: 'Liability cap missing.'"* plus `Revise` once US-06 ships |
| Procurement | Procurement review | `Approve` `Reject…` |
| Legal / Finance | Legal & Finance review, own step pending | `Approve` `Reject…` (only for their own step; the other step is shown but has no buttons) |
| Legal / Finance | Own step already decided | *"You approved on 28 Nov. Waiting on Finance."* |
| Procurement | Approved | `Mark Executed` (primary) |
| Anyone | Active | Green line: *"Active since 29 Nov 2026."* |
| Auditor | Any | *"Read-only"* line, never any buttons |

**Tracker tab**: `GET /api/contracts/{id}/tracker`.
- Progress stepper across the main path. `REJECTED` turns the current node red; `LEGAL_FINANCE_REVIEW` draws Legal and Finance as **two parallel sub-nodes** so a partial approval ("Legal Approved, Finance Pending") is visible.
- Steps table for the current round: only the steps that exist are shown (a standard child SOW has no Legal row).
- History accordion for earlier rounds (`history`).
- For a MASTER, a Children panel (US-16, later).

**Details tab**: every field from `ContractDetail`: type, value, ceiling, start and end dates, notice days, auto-renew, executed at, created and updated.

**Documents tab**: `GET /api/contracts/{id}/documents`.
```
 [ Upload new version ]  Access: (•) All  ( ) Legal  ( ) Finance     ← owner + Draft only
 ┌────┬──────────────────────┬─────────┬────────────┬──────────────┬──────────┐
 │ v2 │ msa-acme-v2.pdf      │ All     │ CURRENT    │ Arun · 26 Nov│ Download │
 │ v1 │ msa-acme.pdf         │ All     │ Superseded │ Arun · 25 Nov│ Download │
 └────┴──────────────────────┴─────────┴────────────┴──────────────┴──────────┘
```
- Accepts PDF, DOC and DOCX only; validate the file type on the client before upload and still show the server's message.
- Superseded rows are greyed but still downloadable (`GET /api/documents/{doc_id}/download`, sent with the bearer token, saved as a blob).
- Legal-only or Finance-only rows get a lock icon and access label. Users without access never receive them from the server.

**Audit trail tab**: `GET /api/contracts/{id}/audit`. Shown only to the owner and to Auditors. Timeline of *who · action · from → to status · Allowed/Denied · when*, with `detail` (comment, error code) expandable. Denied rows are tinted red.

### 6.4 Decision dialogs

- **Approve**: lightweight confirm: *"Approve the Legal step for NS-1042? This can't be undone."* → `POST /approve`. On success, show a toast and refetch contract and tracker (the status may jump to Approved if this was the last step).
- **Reject…**: modal with a **required** reason textarea (the Reject button stays disabled until the reason has non-whitespace text; the server enforces `COMMENT_REQUIRED` too). Explain the consequence: *"The contract returns to the requester as Rejected and they will see your reason."*
- **Mark Executed**: confirm, showing the execution date that will be recorded (now).
- **Submit for approval**: confirm: *"Once submitted you can't edit until it's returned."*
- **Delete draft**: destructive confirm (red button).

Every dialog disables its buttons while the request is in flight, so a double click can't send the action twice.

### 6.5 New / edit contract (`/contracts/new`, `/contracts/:id/edit`)

Requester only; edit only for the owner of a Draft (any other user who opens the URL is redirected to the detail page with a notice).

```
 Kind        (•) Standalone  ( ) Master
 Supplier    [ Acme Cloud            ▾ ]     ← GET /api/suppliers
 Title       [_____________________________]
 Type        [ Services ▾ ]
 Value (USD) [ 250,000.00 ]   Ceiling (Master only) [ ________ ]
 Start date  [ 2026-12-01 ]   End date [ 2027-11-30 ]
 Notice days [ 30 ]           [☐] Auto-renew
                                       [ Cancel ]  [ Save draft ]
```

- Inline validation that mirrors the Pydantic rules: required fields, value ≥ 0, title ≤ 200 characters, end date ≥ start date. On a server 400 or 422, map the errors back to the matching fields.
- After a create, go to the new contract's **Documents** tab with a hint: *"Next: upload the contract document, then submit."* This guides the Draft → upload → submit path.

### 6.6 My approvals (`/approvals`)

Procurement, Legal and Finance only. `GET /api/approvals/pending`, oldest first.

```
┌ My approvals (3) ─────────────────────────────────────────────────────┐
│ Number   │ Title             │ Supplier    │ Step     │ Round │ Waiting │
│ NS-1039  │ Logistics SOW     │ ShipFast    │ Finance  │ 2     │ 🔴 8 d  │
│ NS-1042  │ Cloud hosting MSA │ Acme Cloud  │ Finance  │ 1     │ 🟠 3 d  │
└───────────────────────────────────────────────────────────────────────┘
```

- Clicking a row opens the contract detail with the **Action bar in focus**.
- After a decision, the item disappears on return. A "Next in queue →" link on the detail page speeds up working through the backlog.
- The nav badge shows the count. Refetch it after each decision and when the window regains focus.
- Empty state: *"You're all caught up."*

### 6.7 Audit log (`/audit`)

Auditor only. `GET /api/audit?from=&to=&result=&contract_id=&limit=&offset=`.
- Filters: date range (from and to, both inclusive), result (All / Allowed / Denied), contract number.
- Table: when, actor, action, contract (link), from → to status, result pill, details (expand).
- Validate `from ≤ to` on the client before calling.
- Paging the same way as the contracts list. Export is out of scope for v1.

### 6.8 Dashboard (`/`, US-12, later)

Placeholder now. When built: count tiles by status (each links to `/contracts?status=…`), the My approvals panel, recently updated contracts, and the notifications panel.

## 7. Key flows

### 7.1 Requester: draft to submitted

```mermaid
sequenceDiagram
    actor R as Requester
    participant UI
    participant API
    R->>UI: New contract
    UI->>API: GET /api/suppliers
    R->>UI: Fill form, Save draft
    UI->>API: POST /api/contracts
    API-->>UI: 201 DRAFT
    UI-->>R: Documents tab, "Next: upload"
    R->>UI: Upload file (access All)
    UI->>API: POST /contracts/{id}/documents
    UI-->>R: Submit enabled
    R->>UI: Submit for approval (confirm)
    UI->>API: POST /contracts/{id}/submit
    API-->>UI: PROCUREMENT_REVIEW
    UI-->>R: Tracker: With Procurement, waiting 0 d
```

### 7.2 Reviewer: decide from the queue

```mermaid
flowchart LR
    A[My approvals] --> B[Contract detail<br/>Action bar focused]
    B -->|Approve| C[Confirm] --> D[POST approve] --> E[Toast + refetch tracker]
    B -->|Reject| F[Reason modal<br/>required] --> G[POST reject] --> E
    E --> H{More in queue?}
    H -->|yes| B
    H -->|no| I[All caught up]
```

### 7.3 Lifecycle and who moves it

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Requester creates
    DRAFT --> PROCUREMENT_REVIEW: Owner submits
    PROCUREMENT_REVIEW --> LEGAL_FINANCE_REVIEW: Procurement approves
    PROCUREMENT_REVIEW --> REJECTED: Procurement rejects
    LEGAL_FINANCE_REVIEW --> APPROVED: Legal and Finance both approve
    LEGAL_FINANCE_REVIEW --> REJECTED: Legal or Finance rejects
    REJECTED --> DRAFT: Owner revises (US-06, later)
    APPROVED --> ACTIVE: Procurement executes
```

## 8. System states and errors

All errors arrive as `{ "error": { "code", "message", "status" } }`. Show `message` to the user; use `code` for special handling.

| Response | UX |
| --- | --- |
| 401 (any code, including `TOKEN_EXPIRED`) | Clear the token and redirect to `/login?next=<current path>` with *"Your session expired, please sign in again."* |
| 403 `ROLE_NOT_ALLOWED`, `NOT_OWNER` | Error toast with the server message, then refetch the page. This means the UI showed a button it shouldn't have, so log it to the console. |
| 404 `CONTRACT_NOT_FOUND` | Full-page *"Contract not found or you don't have access"* with a link back to Contracts |
| 409 (`NOT_DRAFT`, `CONTRACT_CHANGED`, status conflicts) | Yellow banner: *"This contract changed since you opened it."* plus `Refresh`; refetch automatically |
| 400 / 422 validation (`COMMENT_REQUIRED`, `NO_DOCUMENT`, `FILE_TYPE_NOT_ALLOWED`, field errors) | Show inline next to the related field or control |
| Network failure | Non-blocking banner with Retry; keep the form input intact |
| Loading | Skeleton rows for lists, skeleton header and tracker for the detail page; never a blank screen |

**Freshness:** after any action, refetch the contract and the tracker. Refetch the detail page and My approvals when the browser tab regains focus (no live push in v1).

## 9. Accessibility and responsiveness

- Status and decision pills always carry a text label, never colour alone.
- All dialogs trap focus, close on Esc and return focus to the button that opened them; the Reject reason has a visible label.
- Tables become stacked cards below 768 px; the Action bar sticks to the bottom of the screen on mobile.
- Dates are shown in the user's local time zone and kept as ISO strings in the data.

## 10. Decisions

### Decided

- **Requester visibility.** A Requester sees only their own contracts (and the children of masters they own), as the backend does today and the business case states. Procurement, Legal, Finance and Auditor see all contracts.
- **Action rules live in the frontend for now.** The UI computes which buttons to show in `permissions.ts` from `me`, the contract and the tracker; the API does not return an `allowed_actions` list in v1.

### Open

| # | Decision | Why it matters | Recommendation |
| --- | --- | --- | --- |
| D2 | Should reviewers (Procurement, Legal, Finance) see a contract's audit trail? They currently get 403. | Decides whether the Audit trail tab is hidden for them. | Keep hidden in v1, as the design assumes. |
| D4 | Still to build for the planned screens: `POST /revise` (US-06), `/children` (US-14, US-16), `/dashboard` (US-12), `/notifications` (US-13). | The UI marks these "later" and won't show the buttons until they exist. | Build the UI shell now and fill these in as each story lands. |
| D5 | `with[].user` is a name, not a user id. | Matching "is this step assigned to me?" by name is fragile. | Return `user_id` as well; until then match on `role` and treat an empty `user` as "anyone in the role". |
