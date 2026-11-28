# Northstar Contract Management – Database

## Overview
This folder contains the PostgreSQL database setup scripts for the Northstar Contract Management project.

Database name: `northstar_contract_db`

## Database Scripts

| File | Description |
|---|---|
| 01_create_tables.sql | Creates the database tables, primary keys, foreign keys and constraints. |
| 02_insert_roles.sql | Inserts the application roles. |
| 03_sample_data.sql | Inserts sample users, suppliers, contracts, contract versions and workflow tasks. |
| 04_create_indexes.sql | Creates indexes to improve query performance. |

## Database Tables

The database contains 10 tables:

1. users
2. roles
3. user_roles
4. suppliers
5. contracts
6. contract_versions
7. workflow_tasks
8. approvals
9. renewal_reviews
10. audit_logs

## Setup Instructions

1. Create a PostgreSQL database named `northstar_contract_db`.
2. Open pgAdmin 4 and connect to the database.
3. Execute the SQL scripts in the following order:
   - `01_create_tables.sql`
   - `02_insert_roles.sql`
   - `03_sample_data.sql`
   - `04_create_indexes.sql`

## Technology
- PostgreSQL
- pgAdmin 4