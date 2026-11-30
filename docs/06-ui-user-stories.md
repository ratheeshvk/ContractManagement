# Northstar Supplier CLM v1 — UI User Stories (US-20 to US-24)

Five UI tickets, one per team member. They build on the APIs that already exist (US-01 to US-05, US-07, US-08, US-10, US-11), follow the UX design in [`05-ux-design.md`](05-ux-design.md), and use the colour theme on the `feature/ui-color-theme` branch (`frontend/src/theme/tokens.css`).

Each ticket owns one area of the app end to end, so people work on separate screens and folders. Each ticket is split into parts (A, B, C); deliver **one pull request per part** to keep reviews small.

## See the screens (interactive wireframes)

Every screen in these tickets has a clickable wireframe built with the real theme and mock data. Use it as the visual reference while you build.

```bash
git fetch origin
git checkout feature/ui-color-theme   # until it is merged to main
cd frontend
npm install
npm run dev
# open http://localhost:5173/wireframes
```

- **View as** switches the signed-in user (Requester, Procurement, Legal, Finance, Auditor).
- **Screen** switches the page; **Contract** picks the sample contract on the detail page.
- The right-hand panel shows the APIs each screen calls, the ticket that owns it, and a **Why this view** table explaining every shown, hidden or disabled action.
- Use the sun/moon button to check light and dark mode.
- Source: `frontend/src/wireframes/` (`data.ts` sample data, `rules.ts` role rules, `screens.tsx` screens). It is reference only: don't import from it in real screens. It is removed once US-20 to US-24 ship.

## Team and assignments

| ID | Ticket | Owner | Parts | Points | Depends on |
| --- | --- | --- | --- | --- | --- |
| US-20 | App foundation: shell, API client, login and navigation | Ratheesh (@ratheeshvk) | A shell + API client, B login + navigation | 6 | Theme branch |
| US-21 | Shared components and contracts list | Saravana (@Saravanakumar16) | A shared components, B contracts list | 10 | Theme branch; US-20 for B |
| US-22 | Contract detail and reviewer actions | Saran (@sarankm2610-png) | A header, tracker, details; B permissions + approve, reject, execute | 13 | US-20 A, US-21 A |
| US-23 | Requester flow: create, documents, submit | Mydhili (@Mydhili-GP) | A documents tab, B create and edit form, C delete and submit | 13 | US-22 A for A; US-22 B for C |
| US-24 | Work queues and audit | Rajesh (@vagrajesh) | A My approvals, B audit trail tab, C audit log | 8 | US-20 B; US-22 A for B |

Load: Ratheesh 6 points (smallest, because the foundation must land first and Ratheesh also reviews and integrates), Rajesh 8, Saravana 10, Saran 13, Mydhili 13.

### Order of work

```mermaid
flowchart LR
    T[Theme branch merged] --> A20[US-20 A<br/>Shell + API client<br/>Ratheesh]
    T --> A21[US-21 A<br/>Shared components<br/>Saravana]
    A20 --> B20[US-20 B<br/>Login + nav<br/>Ratheesh]
    A20 --> A22[US-22 A<br/>Detail + tracker<br/>Saran]
    A21 --> A22
    B20 --> B21[US-21 B<br/>Contracts list<br/>Saravana]
    A22 --> B22[US-22 B<br/>Action bar<br/>Saran]
    A22 --> A23[US-23 A<br/>Documents tab<br/>Mydhili]
    A23 --> B23[US-23 B<br/>Contract form<br/>Mydhili]
    B22 --> C23[US-23 C<br/>Delete + submit<br/>Mydhili]
    B20 --> A24[US-24 A<br/>My approvals<br/>Rajesh]
    A22 --> B24[US-24 B<br/>Audit trail tab<br/>Rajesh]
    B20 --> C24[US-24 C<br/>Audit log<br/>Rajesh]
```

- **Day 1:** Ratheesh publishes the typed `api.ts` function signatures and response types (US-20 A), so everyone can build against them while the implementation lands.
- **Week 1:** US-20 A and B, US-21 A. Saran starts US-22 A; Mydhili starts the form in US-23 B (it only needs the shell and shared components); Rajesh starts US-24 C (audit log is a standalone page).
- **Week 2:** US-21 B, US-22 B, US-23 A, US-24 A and B.
- **Week 3:** US-23 C, then end-to-end checks with every seeded user; Ratheesh runs the final integration pass.

### Definition of done (every part)

- Every acceptance criterion passes against the real backend with the seeded users (`make db-reset` first).
- Colours, spacing and radii come from the semantic tokens in `tokens.css`; no hex values in components.
- Works in light and dark mode, and at 768 px width.
- Keyboard reachable, with a visible focus ring; status is never shown by colour alone.
- Component tests (Vitest + React Testing Library, added in US-20 A) cover the acceptance criteria marked **[test]**.
- `npm run build` and `npm run lint` pass; PR from a `feature/us-2x-<part>-…` branch (e.g. `feature/us-22-a-contract-detail`), reviewed by one teammate.
- Screenshots in light and dark mode attached to the PR.

### Shared conventions

- **Seeded users:** Arun Kumar and Neha Patel (Requester), Dana Lee (Procurement), Ravi Kumar (Legal), Maria Chen (Finance), Sam Wilson (Auditor); emails in the README.
- **Visibility:** a Requester sees only contracts they own (and children of masters they own); other roles see all. The UI renders whatever the API returns and never filters for security.
- **Errors:** the API always returns `{ "error": { "code", "message", "status" } }`. Show `message`; use `code` for special cases (see US-20 A).
- **Buttons:** hidden when the role can never take the action; shown disabled with a reason when only a precondition is missing (UX principle 4).
- **Folders:** each ticket owns its folder to avoid merge conflicts: US-20 `src/layout`, `src/auth`, `src/api.ts`; US-21 `src/components` (shared) and `src/pages/ContractsPage.tsx`; US-22 `src/components/contract` (except the files below) and `src/permissions.ts`; US-23 `src/components/contract/Documents*`, `ContractForm*`, `src/validation`; US-24 `src/pages/ApprovalsPage.tsx`, `src/pages/AuditLogPage.tsx`, `src/components/contract/AuditTrailTab.tsx`.

---

## US-20 App foundation: shell, API client, login and navigation

**Owner:** Ratheesh (@ratheeshvk) · **Points:** 6 · **Depends on:** theme branch

**As** the team, **we want** one app shell, router, API client and sign-in flow, **so that** every screen is built the same way, handles authentication and errors consistently, and each role sees only the navigation it can use.

> **See your screens:** `cd frontend && npm install && npm run dev`, then open http://localhost:5173/wireframes.
> - Screen **Login**: the user picker and where each role lands after sign-in.
> - Switch **View as** between all six users and watch the sidebar change (My approvals only for reviewers, Audit log only for the Auditor, New contract only for Requesters).
> - Also replace the temporary path switch in `frontend/src/main.tsx` with a real `/wireframes` route.

### Part A: shell, routing and API client

**UX design.** Navy sidebar on the left, white (raised navy in dark mode) top bar with the theme toggle and user chip, content on `--bg`. UX design sections 3 and 5.1.

```
┌──────────────┬──────────────────────────────────────────────────────┐
│ [N] Northstar│                               ◐ Dark   Ravi · Legal │
│              ├──────────────────────────────────────────────────────┤
│ Contracts    │                                                      │
│ My approvals │   <route content>                                    │
│ Audit log    │                                                      │
│              │                                                      │
│ Sign out     │                                                      │
└──────────────┴──────────────────────────────────────────────────────┘
```

**Acceptance criteria**

- **Given** the app loads, **when** I open `/`, `/login`, `/contracts`, `/contracts/:id`, `/contracts/new`, `/contracts/:id/edit`, `/approvals` or `/audit`, **then** the matching page component renders inside the shell (`/login` renders without it). **[test]**
- **Given** an unknown URL, **when** I open it, **then** I see a "Page not found" page with a link to Contracts.
- **Given** a stored token, **when** any API function is called, **then** the request carries `Authorization: Bearer <token>`. **[test]**
- **Given** the API returns `{ "error": { "code", "message", "status" } }`, **when** the call fails, **then** an `ApiError` is thrown with `status`, `code` and `message` from that body. **[test]**
- **Given** any call returns 401 (including `TOKEN_EXPIRED`), **when** the response arrives, **then** the token is cleared and the browser goes to `/login?next=<current path>` with "Your session expired, please sign in again." **[test]**
- **Given** the network is down, **when** a call fails, **then** an `ApiError` with status 0 and "Can't reach the server" is thrown.

### Part B: mock login, session and role-aware navigation

**UX design.** UX design section 6.1 (login) and section 3 (navigation).

```
┌──────────────────────────────────────────────┐
│  [N] Northstar CLM                           │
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

| Nav item | Requester | Procurement | Legal | Finance | Auditor |
| --- | --- | --- | --- | --- | --- |
| Contracts | ✓ | ✓ | ✓ | ✓ | ✓ |
| My approvals (with count) | — | ✓ | ✓ | ✓ | — |
| Audit log | — | — | — | — | ✓ |

**Acceptance criteria**

- **Given** I am signed out, **when** I open any page, **then** I am sent to `/login`. **[test]**
- **Given** the login page, **when** I pick a seeded user card or type a seeded email, **then** `POST /api/auth/login` is called, the token is stored and I land on my role's home: Requester → `/contracts`, Procurement/Legal/Finance → `/approvals`, Auditor → `/audit`; a `?next=` URL wins. **[test]**
- **Given** an unknown email, **when** I sign in, **then** the API message appears under the email field and I stay on the page.
- **Given** I am signed in, **when** the shell renders, **then** the top bar shows my name and role from `GET /api/me` and the sidebar shows only the items in the table above. **[test]**
- **Given** my role can't use a page (e.g. a Requester typing `/approvals` or `/audit`), **when** I open it, **then** I am redirected to my home page. **[test]**
- **Given** I click Sign out, **when** it completes, **then** the token is cleared and I am on `/login`.
- **Given** I reload the page with a valid token, **when** the app starts, **then** I stay signed in.

### Tech details

- **Packages:** add `react-router-dom`; add `vitest`, `@testing-library/react`, `@testing-library/user-event` and `jsdom` with an `npm test` script.
- **Files:** `src/router.tsx`, `src/layout/AppShell.tsx` (moves the sidebar and top bar out of `App.tsx`), `src/api.ts`, `src/type.ts`, `src/pages/LoginPage.tsx`, `src/auth/AuthProvider.tsx` (`useAuth()` → `user`, `signIn`, `signOut`), `src/auth/RequireRole.tsx`.
- **API client:** replace the current `detail`-based error parsing in `api.ts` with the `{ error }` body; drop `credentials: 'include'`; token in `sessionStorage` under `clm-token`.
- **Publish on day 1** the typed function signatures: `login`, `getMe`, `listContracts`, `getContract`, `getTracker`, `listDocuments`, `uploadDocument`, `downloadDocument`, `createContract`, `updateContract`, `deleteContract`, `submitContract`, `approveContract`, `rejectContract`, `executeContract`, `listPendingApprovals`, `getContractAudit`, `searchAudit`, `listSuppliers`. Types mirror `backend/*/models.py` (the tracker and list return holders under the key `with`).
- The seeded-users list on the login page is a static array (no "list users" endpoint). The Theme preview page moves to `/theme`. The My approvals badge count comes from US-24 A.

---

## US-21 Shared components and contracts list

**Owner:** Saravana (@Saravanakumar16) · **Points:** 10 · **Depends on:** theme branch; US-20 B for Part B

**As** the team, **we want** a small set of themed, accessible components; **as** any signed-in user, **I want** a list of the contracts I may see with status, holder and waiting time, **so that** screens look and behave the same and I know where each contract is without asking anyone.

> **See your screens:** `cd frontend && npm install && npm run dev`, then open http://localhost:5173/wireframes.
> - Screen **Contracts**: compare **View as** Arun (Requester, own contracts only, no "My contracts" toggle) with Dana (Procurement, all contracts, "Needs you" on NS-1002, NS-1004, NS-1007).
> - Try the status, kind and search filters, the empty state (search for "zzz") and the amber/red waiting days.
> - Shared components to extract: pills, table, pager, empty state, waiting days, banners, the reject dialog (on Contract detail as Ravi · Legal, NS-1003).

### Part A: shared UI components

**UX design.** Built on the existing classes in `index.css` (`.btn-*`, `.pill-*`, `.card`, `.table`, `.input`, `.skeleton`). UX design sections 5, 6.4 and 8.

```
 Dialog                              Toast (bottom-right, 4 s)
┌─────────────────────────────┐      ┌──────────────────────────────┐
│ Reject the Legal step       │      │ ✓ Legal step approved         │
│ for NS-1003            [×]  │      └──────────────────────────────┘
│ ─────────────────────────── │      Banner (top of page)
│ <body slot>                 │      ┌──────────────────────────────────────┐
│                             │      │ ! This contract changed since you     │
│          [Cancel] [Confirm] │      │   opened it.               [Refresh] │
└─────────────────────────────┘      └──────────────────────────────────────┘
```

**Acceptance criteria**

- **Given** a `Dialog` is open, **when** I press Tab, **then** focus stays inside it; **when** I press Esc or Cancel, **then** it closes and focus returns to the button that opened it. **[test]**
- **Given** a `ConfirmDialog` whose action is running, **when** the request is in flight, **then** both buttons are disabled and confirm shows "Working…", so a double click can't send twice. **[test]**
- **Given** `toast.success(msg)` or `toast.error(msg)`, **when** called anywhere, **then** a toast appears bottom-right, is announced to screen readers (`role="status"`) and disappears after 4 seconds.
- **Given** a `Banner` with tone `warning`, `danger` or `info`, **when** it renders, **then** it shows an icon, the message and an optional action button, using only theme tokens.
- **Given** a `DataTable` with `loading`, **when** data is loading, **then** it shows 5 skeleton rows; empty rows show `emptyMessage`; clickable rows are keyboard focusable and Enter opens them. **[test]**
- **Given** a `Pager` with `offset`, `limit` and the current page size, **when** fewer than `limit` rows came back, **then** Next is disabled; at offset 0 Prev is disabled. **[test]**
- **Given** a `WaitingDays` value, **when** it is 3–6 or 7+, **then** it renders amber or red in bold; `null` renders "—". **[test]**
- **Given** `/theme`, **when** I open it, **then** each new component is shown in light and dark mode.

### Part B: contracts list

**UX design.** UX design section 6.2.

```
┌ Contracts ───────────────────────────────────────────── [+ New contract] ┐  ← Requester only
│ Status [All ▾]  Kind [All ▾]  [☐ My contracts]           Search [______] │  ← toggle hidden for Requester
├──────────┬──────────────────────┬───────────┬──────────────┬─────────────┬─────────┬───────┬──────────┤
│ Number   │ Title / Supplier     │ Value     │ Status       │ With        │ Waiting │ Owner │          │
├──────────┼──────────────────────┼───────────┼──────────────┼─────────────┼─────────┼───────┼──────────┤
│ NS-1003  │ Data analytics       │ $84,000   │ ● L&F review │ Legal       │ 3 d     │ Neha  │ Needs you│
│ STANDAL. │ Insight Co           │           │              │             │         │       │          │
└──────────┴──────────────────────┴───────────┴──────────────┴─────────────┴─────────┴───────┴──────────┘
                                                                     ‹ Prev  1–50  Next ›
```

**Acceptance criteria**

- **Given** I open `/contracts`, **when** the list loads, **then** each row shows number, kind, title, supplier, value (`$84,000`, right-aligned, tabular figures), status pill, With (step names from `with`), waiting days and owner first name. **[test]**
- **Given** I am a Requester, **when** the list loads, **then** I see only my own contracts, no "My contracts" toggle, and a "+ New contract" button. **[test]**
- **Given** I choose a status or kind, **when** the filter changes, **then** `GET /api/contracts?status=&kind=` is called with offset 0 and the filters appear in the URL (`/contracts?status=REJECTED`). **[test]**
- **Given** I open a URL with `?status=…`, **when** the page loads, **then** the filter is preselected and applied.
- **Given** 50 rows came back, **when** I click Next, **then** offset increases by 50; Next is disabled when fewer than 50 came back.
- **Given** I type in Search, **when** text matches number, title or supplier on the loaded page, **then** only matching rows show (client-side in v1).
- **Given** I am Procurement, Legal or Finance, **when** I hold a pending step on a row, or I am Procurement and the row is Approved, **then** the row shows a "Needs you" tag. **[test]**
- **Given** I click or press Enter on a row, **when** it opens, **then** I go to `/contracts/:id`.
- **Given** a Requester with no contracts, **when** the list is empty, **then** I see "No contracts yet. Create your first contract request." with the New contract button; other empty results show "No contracts match these filters."

### Tech details

- **Files (A):** `src/components/Dialog.tsx`, `ConfirmDialog.tsx`, `Toast.tsx` (provider + `useToast`), `Banner.tsx`, `DataTable.tsx`, `Pager.tsx`, `EmptyState.tsx`, `WaitingDays.tsx`, `PageHeader.tsx`. `StatusPill` and `DecisionPill` already exist. No new UI library; use the native `<dialog>` element or a small focus-trap helper.
- **Files (B):** `src/pages/ContractsPage.tsx`, `src/hooks/useContracts.ts`. **API:** `GET /api/contracts?status=&kind=&limit=50&offset=`.
- "Needs you" uses `canDecide` / `canExecute` from `src/permissions.ts` (US-22 B). Until that merges, use a stub with the same function names.

---

## US-22 Contract detail and reviewer actions

**Owner:** Saran (@sarankm2610-png) · **Points:** 13 · **Depends on:** US-20 A, US-21 A

**As** any user who can see a contract, **I want** one page with its status, who has it now, how long it has waited and every approval step; **as** a reviewer, **I want** Approve, Reject and Mark Executed to appear only when it's my turn, **so that** nobody chases approvals by email and only the authorized person can change the status.

> **See your screens:** `cd frontend && npm install && npm run dev`, then open http://localhost:5173/wireframes.
> - Screen **Contract detail**, contract **NS-1003**: as Ravi (Legal) you get Approve / Reject; as Maria (Finance) you get only a status line; as Sam (Auditor) it is read-only.
> - **NS-1004** as Dana (Procurement): Mark Executed. **NS-1006**: rejected banner. **NS-1008**: round 2 with "Earlier rounds".
> - **NS-1002** as Neha: "Contract not found" (404).
> - The **Why this view** panel lists every rule; `frontend/src/wireframes/rules.ts` is a starting point for `permissions.ts`.

### Part A: header, tracker and details

**UX design.** UX design section 6.3.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ ← Contracts                                                               │
│ NS-1003 · Data analytics services                 ● Legal & Finance review │
│ STANDALONE · Insight Co · $84,000 · Owner: Neha Patel · Round 1           │
├───────────────────────────────────────────────────────────────────────────┤
│ ACTION BAR (Part B)                       With: Legal · waiting 3 d       │
├───────────────────────────────────────────────────────────────────────────┤
│ [ Tracker ]  [ Details ]  [ Documents ]  [ Audit trail ]                  │
├───────────────────────────────────────────────────────────────────────────┤
│  ●────────●────────◐────────○────────○                                    │
│  Draft   Procure.  L & F   Approved  Active                               │
│                    Legal pending · Finance approved                       │
│  Step         Decision     By            When           Comment           │
│  Procurement  ✓ Approved   Dana Lee      27 Nov 10:12                     │
│  Legal        ◷ Pending    —             —                                │
│  Finance      ✓ Approved   Maria Chen    28 Nov 14:03                     │
│  ▸ Earlier rounds                                                         │
└───────────────────────────────────────────────────────────────────────────┘
```

**Acceptance criteria**

- **Given** a contract I can see, **when** I open `/contracts/:id`, **then** the header shows number, title, kind, supplier, value, owner, round and status pill from `GET /api/contracts/{id}`. **[test]**
- **Given** pending steps, **when** the page loads, **then** the action bar area shows "With: <steps> · waiting N d" from `GET /api/contracts/{id}/tracker`, using `WaitingDays`.
- **Given** the Tracker tab, **when** it renders, **then** a stepper shows Draft → Procurement → Legal & Finance → Approved → Active, with completed steps filled, the current step highlighted, and the Legal & Finance node listing each parallel step's decision. **[test]**
- **Given** a Rejected contract, **when** the stepper renders, **then** the rejecting step is red, and a red banner above the tabs shows "Rejected by <step> (<name>) on <date>" with the reason. **[test]**
- **Given** the current round, **when** the step table renders, **then** only the steps that exist are shown (a standard child SOW has no Legal row), each with a decision pill, decider, time and comment. **[test]**
- **Given** earlier rounds exist (`history`), **when** I expand "Earlier rounds", **then** they are listed newest first, grouped by round.
- **Given** a Draft with no steps, **when** the Tracker tab renders, **then** it says "Not submitted yet, so there are no approval steps."
- **Given** the Details tab, **when** I open it, **then** I see contract type, value, ceiling (masters), start and end dates, notice days, auto-renew and executed date.
- **Given** a child SOW, **when** the header renders, **then** it shows "Under master NS-xxxx" linking to the parent.
- **Given** a 404, **when** the page loads, **then** I see "Contract not found or you don't have access" with a link back to Contracts. **[test]**
- **Given** the browser tab regains focus, **when** I return, **then** the contract and tracker are refetched.

### Part B: permissions and action bar (approve, reject, execute)

**UX design.** UX design sections 4.2, 6.3 (action bar variants) and 6.4 (dialogs).

```
 Legal, own step pending            Legal, own step already decided
┌──────────────────────────────┐   ┌───────────────────────────────────────────┐
│ [Approve Legal step][Reject…]│   │ You approved on 28 Nov. Waiting on Finance.│
└──────────────────────────────┘   └───────────────────────────────────────────┘
 Procurement, status Approved       Auditor, any status
┌──────────────────────────────┐   ┌───────────────────────────────────────────┐
│ [Mark Executed]              │   │ Read-only: Auditors can view but not       │
└──────────────────────────────┘   │ change contracts.                          │
                                   └───────────────────────────────────────────┘
 Reject dialog
┌──────────────────────────────────────────────┐
│ Reject the Legal step for NS-1003            │
│ The contract becomes Rejected and returns to │
│ Neha Patel, who will see your reason.        │
│ Reason (required) [______________________]   │
│                     [Cancel] [Reject contract]│  ← disabled until reason has text
└──────────────────────────────────────────────┘
```

| Who | Status | Action bar |
| --- | --- | --- |
| Procurement | Procurement review | Approve, Reject… |
| Legal / Finance | Legal & Finance review, own step pending | Approve, Reject… (own step only) |
| Legal / Finance | Own step decided | "You approved on <date>. Waiting on <steps>." |
| Legal / Finance | Procurement review | "Not with <role> yet. It reaches you after Procurement approves." |
| Procurement | Approved | Mark Executed |
| Anyone | Active | "Active since <date>." |
| Auditor | Any | "Read-only: Auditors can view but not change contracts." |
| Requester (owner) | In review | "With <steps> · waiting N days." |

**Acceptance criteria**

- **Given** `src/permissions.ts`, **when** it is called with the signed-in user, contract and tracker, **then** `canEdit`, `canDelete`, `canUpload`, `canSubmit` (with a disabled reason), `canDecide`, `canExecute`, `canRevise` and `canSeeAudit` return the rules in UX design section 4.2. **[test]** (one test per rule and role)
- **Given** a holder in the tracker's `with` whose `role` equals my role and whose `user` is empty or my name, **when** the action bar renders, **then** I see "Approve <step> step" and "Reject…"; otherwise I don't. **[test]**
- **Given** I click Approve and confirm, **when** the call succeeds, **then** `POST /api/contracts/{id}/approve` was sent, a toast says "<Step> step approved", and the contract and tracker are refetched. **[test]**
- **Given** I click Reject…, **when** the dialog opens, **then** Reject stays disabled until the reason has non-whitespace text; on confirm `POST /reject` is sent with `{ "comment": "…" }` and the page refetches. **[test]**
- **Given** I am Procurement and the contract is Approved, **when** I click Mark Executed and confirm, **then** `POST /api/contracts/{id}/execute` is called and the status becomes Active with the executed date. **[test]**
- **Given** no action is available to me, **when** the bar renders, **then** I see the context message from the table above. **[test]**
- **Given** the server answers 409, **when** the response arrives, **then** a warning banner says "This contract changed since you opened it." with Refresh, and the page refetches. **[test]**
- **Given** the server answers 403, **when** the response arrives, **then** an error toast shows the server message and the page refetches.
- **Given** I am a Requester or Auditor, **when** I open any contract, **then** no Approve, Reject or Mark Executed button ever renders. **[test]**

### Tech details

- **Route:** `/contracts/:id`, active tab in `?tab=` so links can open a tab directly.
- **API:** `GET /api/contracts/{id}` and `GET /api/contracts/{id}/tracker` in parallel; `POST /api/contracts/{id}/approve`, `/reject` (`{ comment }`), `/execute`.
- **Files:** `src/pages/ContractDetailPage.tsx`, `src/components/contract/ContractHeader.tsx`, `TrackerTab.tsx`, `ApprovalStepper.tsx`, `StepTable.tsx`, `DetailsTab.tsx`, `ActionBar.tsx`, `RejectDialog.tsx`; `src/permissions.ts` (pure functions, no React).
- **Hand-offs:** expose a `refresh()` function and tab slots for Documents (US-23 A) and Audit trail (US-24 B); the action bar accepts extra owner buttons from US-23 C. Revise (US-06) is shown disabled with "Available once revise ships".

---

## US-23 Requester flow: create, documents, submit

**Owner:** Mydhili (@Mydhili-GP) · **Points:** 13 · **Depends on:** US-22 A for Part A, US-22 B for Part C

**As a** Requester, **I want** to create and edit a Draft, upload its documents and submit it; **as** a reviewer, **I want** to download the current document and earlier versions, **so that** the approval process starts without email and everyone reviews the right file.

> **See your screens:** `cd frontend && npm install && npm run dev`, then open http://localhost:5173/wireframes.
> - **View as** Arun (Requester), screen **New contract**: the form, the inline end-date error and the disabled Save until it's valid.
> - Screen **Contract detail**, **NS-1001** (Draft, no document): Submit is disabled with its reason; Edit, Upload and Delete draft are shown.
> - **Documents** tab on **NS-1003**: as Ravi (Legal) the Legal-only v1 is listed; as Maria (Finance) it is hidden.

### Part A: documents tab

**UX design.** UX design section 6.3 (Documents tab).

```
 [ Upload new version ]  Access: (•) All  ( ) Legal  ( ) Finance   PDF, DOC, DOCX   ← owner + Draft only
 ┌─────────┬────────────────────────┬─────────────┬────────────┬────────────────┬──────────┐
 │ Version │ File                   │ Access      │ Status     │ Uploaded       │          │
 ├─────────┼────────────────────────┼─────────────┼────────────┼────────────────┼──────────┤
 │ v2      │ acme-msa-v2.pdf        │ All         │ ● Current  │ Arun · 22 Nov  │ Download │
 │ v1      │ acme-msa.pdf           │ All         │ Superseded │ Arun · 20 Nov  │ Download │  ← muted
 │ v1      │ nda-redlines.docx [L]  │ Legal only  │ Superseded │ Neha · 24 Nov  │ Download │
 └─────────┴────────────────────────┴─────────────┴────────────┴────────────────┴──────────┘
```

**Acceptance criteria**

- **Given** a contract I can see, **when** I open the Documents tab, **then** `GET /api/contracts/{id}/documents` is listed newest version first, the current one tagged "Current" and older ones muted and tagged "Superseded". **[test]**
- **Given** a Legal-only or Finance-only version, **when** it is listed, **then** it shows a lock icon and "Legal only" / "Finance only" (users without that role never receive it).
- **Given** I click Download, **when** the request succeeds, **then** the file downloads with its original name (use `fetch` + blob, since the request needs the bearer token). **[test]**
- **Given** I am the owner of a Draft, **when** the tab renders, **then** I see "Upload new version" and the access choice (All, Legal, Finance; default All); nobody else sees upload. **[test]**
- **Given** a file that is not PDF, DOC or DOCX, **when** I select it, **then** "Only PDF, DOC and DOCX files can be uploaded" appears and nothing is sent. **[test]**
- **Given** a valid file, **when** I upload, **then** `POST /api/contracts/{id}/documents` is sent as multipart (`file`, `access_role`), a progress state shows, and on success the list refreshes and a toast says "v<N> uploaded". **[test]**
- **Given** the server refuses (`FILE_TOO_LARGE`, `FILE_EMPTY`, `NOT_DRAFT`), **when** the response arrives, **then** its message is shown next to the upload button.
- **Given** documents load, **when** the tab label renders, **then** it reads "Documents (<count>)".
- **Given** a Draft with no documents, **when** the owner opens the tab, **then** it says "No documents yet. Upload the contract document before submitting."

### Part B: create and edit form

**UX design.** UX design section 6.5.

```
 New contract
 Kind        (•) Standalone  ( ) Master
 Supplier    [ Acme Cloud            ▾ ]
 Title       [_____________________________]
 Type        [ Services ▾ ]
 Value (USD) [ 250,000.00 ]   Ceiling (Master only) [ ____ ]
 Start date  [ 2026-12-01 ]   End date [ 2027-11-30 ]
 Notice days [ 30 ]           [☐] Auto-renew
                                [Cancel] [Save draft]
```

**Acceptance criteria**

- **Given** I am a Requester, **when** I click "+ New contract", **then** `/contracts/new` opens with suppliers from `GET /api/suppliers`, kind defaulting to Standalone, and the ceiling field shown only for Master. **[test]**
- **Given** a required field is empty, value is negative, title is over 200 characters, notice days are outside 0–3650, or the end date is before the start date, **when** I leave the field or click Save, **then** the error appears under that field and nothing is sent. **[test]**
- **Given** a valid form, **when** I click Save draft, **then** `POST /api/contracts` is sent and I land on the new contract's Documents tab with "Next: upload the contract document, then submit." **[test]**
- **Given** the server answers 400 or 422, **when** the response arrives, **then** each error is shown under its field (or at the top if it has no field).
- **Given** I own a Draft, **when** I click Edit, **then** `/contracts/:id/edit` opens prefilled; Save sends `PUT /api/contracts/{id}` and returns to the detail page with a toast "Changes saved". **[test]**
- **Given** I am not the owner, or the contract is not a Draft, **when** I open `/contracts/:id/edit`, **then** I am sent back to the detail page with "Only the owner can edit a Draft."
- **Given** unsaved changes, **when** I click Cancel or navigate away, **then** I am asked to confirm leaving.

### Part C: delete and submit

**UX design.** UX design section 6.4 and flow 7.1.

```
 Owner's Draft action bar
┌────────────────────────────────────────────┐
│ [Submit for approval] [Edit] [Upload…]  ⋯  │   ⋯ menu → Delete draft (never-submitted only)
│  Upload a contract document first          │   ← when there is no current document
└────────────────────────────────────────────┘
```

**Acceptance criteria**

- **Given** I own a Draft with round 0, **when** I choose Delete draft and confirm in a red dialog, **then** `DELETE /api/contracts/{id}` is sent and I return to the list with a toast "Draft deleted"; Delete is not offered once submitted. **[test]**
- **Given** I own a Draft without a current document, **when** the action bar renders, **then** Submit for approval is disabled with "Upload a contract document first". **[test]**
- **Given** a Draft with a current document, **when** I click Submit and confirm ("Once submitted you can't edit until it's returned."), **then** `POST /api/contracts/{id}/submit` is sent, the status becomes Procurement review, and the tracker shows "With Procurement · waiting 0 d". **[test]**
- **Given** I upload the first document, **when** the upload finishes, **then** Submit enables without a page reload.

### Tech details

- **Routes:** `/contracts/new`, `/contracts/:id/edit` (Requester only, via `RequireRole`); Documents tab at `/contracts/:id?tab=documents`.
- **API:** `GET /api/contracts/{id}/documents`, `POST /api/contracts/{id}/documents` (multipart: `file`, `access_role` = `ALL | LEGAL | FINANCE`), `GET /api/documents/{doc_id}/download`, `GET /api/suppliers`, `POST /api/contracts`, `PUT /api/contracts/{id}` (sends every editable field), `DELETE /api/contracts/{id}`, `POST /api/contracts/{id}/submit`.
- **Files:** `src/components/contract/DocumentsTab.tsx`, `UploadDocument.tsx`, `src/pages/ContractFormPage.tsx`, `src/components/contract/ContractForm.tsx`, `src/validation/contract.ts` (mirrors `ContractCreate` in `backend/contracts/models.py`). Draft buttons use `canEdit`, `canDelete`, `canSubmit` from US-22's `permissions.ts` and plug into its `ActionBar`; call the detail page's `refresh()` after upload, edit and submit.

---

## US-24 Work queues and audit

**Owner:** Rajesh (@vagrajesh) · **Points:** 8 · **Depends on:** US-20 B; US-22 A for Part B

**As** Procurement, Legal or Finance, **I want** one list of contracts waiting on me; **as an** Auditor, **I want** to search every recorded action and see each contract's trail; **as** a contract owner, **I want** to see my contract's trail, **so that** nothing stalls in a queue and decisions can be proven.

> **See your screens:** `cd frontend && npm install && npm run dev`, then open http://localhost:5173/wireframes.
> - Screen **My approvals** as Dana (Procurement): the queue plus "Ready to execute"; as Ravi or Maria: their own step only.
> - Screen **Audit log** as Sam (Auditor): filters, tinted DENIED rows, and contract numbers that open the detail page.
> - **Audit trail** tab on Contract detail: visible to the owner (Arun on NS-1002) and Sam; hidden for reviewers.

### Part A: My approvals

**UX design.** UX design section 6.6.

```
┌ My approvals  (3) ────────────────────────────────────────────────────┐
│ Number   │ Title             │ Supplier    │ Step     │ Round │ Waiting │
│ NS-1002  │ Cloud hosting MSA │ Acme Cloud  │ Procure. │ 1     │ 8 d     │  ← red
│ NS-1007  │ Laptop refresh    │ TechSource  │ Procure. │ 1     │ 1 d     │
└───────────────────────────────────────────────────────────────────────┘
┌ Ready to execute ─────────────────────────────────────────────────────┐  ← Procurement only
│ NS-1004  │ Logistics agreement │ ShipFast │ $61,000 │ ● Approved       │
└───────────────────────────────────────────────────────────────────────┘
```

**Acceptance criteria**

- **Given** I am Procurement, Legal or Finance, **when** I open `/approvals`, **then** I see my pending steps from `GET /api/approvals/pending`, oldest first, with number, title, supplier, step, round and waiting days (computed from `created_at`). **[test]**
- **Given** I am Legal, **when** the list loads, **then** it contains only Legal steps (the server filters; the UI shows what it returns).
- **Given** I click a row, **when** the detail page opens, **then** the action bar is scrolled into view and focused.
- **Given** I approve or reject and come back, **when** the list reloads, **then** that contract is gone. **[test]**
- **Given** I am Procurement, **when** the page loads, **then** a "Ready to execute" section lists Approved contracts from `GET /api/contracts?status=APPROVED`.
- **Given** I am a reviewer, **when** the sidebar renders, **then** "My approvals" shows a count badge that updates after each decision and when the window regains focus. **[test]**
- **Given** my queue is empty, **when** the page loads, **then** I see "You're all caught up."
- **Given** I am a Requester or Auditor, **when** the app renders, **then** `GET /api/approvals/pending` is never called (it would return 403 and log a denied audit entry). **[test]**

### Part B: contract audit trail tab

**UX design.** UX design section 6.3 (Audit trail tab).

```
 [ Tracker ] [ Details ] [ Documents ] [ Audit trail ]       ← tab shown to owner and Auditor only
 29 Nov 11:20  Ravi Kumar   APPROVE   L&F REVIEW → L&F REVIEW   Allowed   ▸ step LEGAL
 28 Nov 11:15  Arun Kumar   APPROVE   PROC. REVIEW → —           Denied    ▸ ROLE_NOT_ALLOWED   ← tinted red
 22 Nov 09:30  Arun Kumar   SUBMIT    DRAFT → PROC. REVIEW       Allowed
```

**Acceptance criteria**

- **Given** I am the owner or an Auditor, **when** I open a contract, **then** an "Audit trail" tab shows `GET /api/contracts/{id}/audit` as a timeline: when, who, action, from → to status, Allowed/Denied, with details (comment, error code) expandable. **[test]**
- **Given** I am Procurement, Legal or Finance and not the owner, **when** I open a contract, **then** the tab is not shown and the endpoint is not called. **[test]**
- **Given** a Denied entry, **when** it renders, **then** it is tinted with the rejected status colours and reads "Denied". **[test]**

### Part C: audit log (Auditor)

**UX design.** UX design section 6.7.

```
┌ Audit log ───────────────────────────────────────────────────────────────────┐
│ From [2026-11-01]  To [2026-11-30]  Result [All ▾]  Contract [NS-____]       │
├──────────────┬────────────┬──────────┬──────────┬──────────────────┬─────────┤
│ When         │ Actor      │ Action   │ Contract │ From → To        │ Result  │
│ 29 Nov 09:02 │ Dana Lee   │ EXECUTE  │ NS-1005  │ APPROVED → ACTIVE│ Allowed │
│ 28 Nov 11:15 │ Arun Kumar │ APPROVE  │ NS-1002  │ PROC. REVIEW → — │ Denied  │ ← tinted red
└──────────────────────────────────────────────────────────────────────────────┘
                                                            ‹ Prev  Next ›
```

**Acceptance criteria**

- **Given** I am an Auditor, **when** I open `/audit`, **then** `GET /api/audit` lists entries newest first, 50 per page, with Prev/Next. **[test]**
- **Given** I set From, To, Result or Contract number, **when** I apply them, **then** the request uses `from`, `to`, `result` and `contract_id`, offset resets to 0, and the filters are kept in the URL.
- **Given** From is after To, **when** I apply, **then** "From must be on or before To" appears and nothing is sent. **[test]**
- **Given** I click a contract number, **when** it opens, **then** I land on that contract's Audit trail tab.
- **Given** I am not an Auditor, **when** I go to `/audit`, **then** I am redirected to my home page.

### Tech details

- **Routes:** `/approvals` (reviewers only), `/audit` (Auditor only), contract tab `?tab=audit`.
- **API:** `GET /api/approvals/pending`, `GET /api/contracts?status=APPROVED`, `GET /api/contracts/{id}/audit`, `GET /api/audit?from=&to=&result=&contract_id=&limit=50&offset=`.
- The contract-number filter needs an id: resolve it from the number with `GET /api/contracts` (Auditors see all), or accept a pasted id.
- **Files:** `src/pages/ApprovalsPage.tsx`, `src/hooks/usePendingApprovals.ts` (shared with the sidebar badge in `AppShell`), `src/pages/AuditLogPage.tsx`, `src/components/contract/AuditTrailTab.tsx`, `src/components/AuditEntryRow.tsx`.

---

## Not in this set

These screens depend on backend stories that aren't built yet and get their own UI tickets when the APIs land: Revise after rejection (US-06), Dashboard (US-12), Notifications (US-13), child SOWs and the master's Children panel (US-14 to US-16).
