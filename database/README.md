# Northstar Supplier CLM v1 – Database

PostgreSQL schema and seed data for the v1 approval workflow, following the Solution Design
(7 tables). Database name: `northstar_clm`.

## Scripts

Run in order (or `make db-setup` from the repository root). Every script is safe to re-run.

| File | Runs as | Description |
|---|---|---|
| `00_create_database.sql` | superuser | Roles `clm_admin` (table owner) and `clm_app` (API), database `northstar_clm` |
| `01_create_tables.sql` | `clm_admin` | Enums, the 7 tables with keys and checks, contract number sequence, append-only trigger on `audit_log` |
| `02_create_indexes.sql` | `clm_admin` | Indexes from the Solution Design, plus one current document per contract |
| `03_grants.sql` | `clm_admin` | `clm_app` gets full access except `audit_log`, which is SELECT and INSERT only |
| `04_sample_data.sql` | `clm_app` | Synthetic users, suppliers, contracts, documents, approvals, notifications and audit history |
| `05_audit_log_created_index.sql` | `clm_admin` | US-11: index for the newest-first audit search across contracts |

## Tables

| Table | Purpose |
|---|---|
| `users` | Seeded users with one role each: REQUESTER, PROCUREMENT, LEGAL, FINANCE, AUDITOR |
| `suppliers` | Supplier master data |
| `contracts` | STANDALONE, MASTER or CHILD contract; status, round, owner; children point to an Active master |
| `contract_documents` | Versioned files; one current version per contract; access ALL, LEGAL or FINANCE |
| `approvals` | One row per review step per round (PROCUREMENT, LEGAL, FINANCE) |
| `audit_log` | One row per attempted action, ALLOWED or DENIED, with status before and after; insert-only |
| `notifications` | In-app notifications, one row per recipient |

## Seed data

- 6 users: `requester1@`, `requester2@`, `procurement@`, `legal@`, `finance@`, `auditor@northstar.test`
- 5 suppliers
- 9 contracts: one in each status, plus Active master `NS-1042` with child SOW `NS-1042-01`

## Changing the schema

Never edit a script that is already merged. Add a new numbered file (for example
`05_add_supplier_contact.sql`) and add it to the `db-migrate` target in the `Makefile`.
