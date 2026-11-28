-- Northstar Supplier CLM v1 seed data (synthetic).
-- Run as clm_app against northstar_clm after projectschema.sql. Safe to re-run:
-- rows are keyed on email, supplier name, contract_number, (contract_id, version),
-- (contract_id, round, step), and detail->>'seed_key' for audit rows.
-- Fixed UUIDs keep test fixtures and storage paths stable across resets.

BEGIN;

-- Users: one or two per role --------------------------------------------

INSERT INTO users (id, name, email, role) VALUES
    ('11111111-0000-0000-0000-000000000001', 'Arun Kumar', 'requester1@northstar.test',  'REQUESTER'),
    ('11111111-0000-0000-0000-000000000002', 'Neha Patel', 'requester2@northstar.test',  'REQUESTER'),
    ('11111111-0000-0000-0000-000000000003', 'Dana Lee',   'procurement@northstar.test', 'PROCUREMENT'),
    ('11111111-0000-0000-0000-000000000004', 'Ravi Kumar', 'legal@northstar.test',       'LEGAL'),
    ('11111111-0000-0000-0000-000000000005', 'Maria Chen', 'finance@northstar.test',     'FINANCE'),
    ('11111111-0000-0000-0000-000000000006', 'Sam Wilson', 'auditor@northstar.test',     'AUDITOR')
ON CONFLICT (email) DO NOTHING;

-- Suppliers -------------------------------------------------------------

INSERT INTO suppliers (id, name, category, status) VALUES
    ('22222222-0000-0000-0000-000000000001', 'Apex Managed Services', 'IT_SERVICES', 'ACTIVE'),
    ('22222222-0000-0000-0000-000000000002', 'BrightPath Logistics',  'LOGISTICS',   'ACTIVE'),
    ('22222222-0000-0000-0000-000000000003', 'Cobalt Cloud Hosting',  'CLOUD',       'ACTIVE'),
    ('22222222-0000-0000-0000-000000000004', 'Delta Office Supplies', 'SUPPLIES',    'ACTIVE'),
    ('22222222-0000-0000-0000-000000000005', 'Evergreen Facilities',  'FACILITIES',  'ACTIVE')
ON CONFLICT (name) DO NOTHING;

-- Contracts: one per status, plus an Active master with one child SOW ----
-- Masters are inserted before the child so the parent FK resolves.

INSERT INTO contracts (
    id, contract_number, contract_kind, parent_contract_id, supplier_id, owner_id,
    title, contract_type, value_usd, value_ceiling_usd, changes_legal_terms,
    start_date, end_date, notice_days, auto_renew, status, round, executed_at,
    created_at, updated_at
)
SELECT v.id::uuid, v.contract_number, v.kind::contract_kind, v.parent_id::uuid,
       s.id, u.id, v.title, v.contract_type, v.value_usd, v.value_ceiling_usd,
       v.changes_legal_terms, v.start_date::date, v.end_date::date, v.notice_days,
       v.auto_renew, v.status::contract_status, v.round,
       CASE WHEN v.executed_days_ago IS NULL THEN NULL
            ELSE now() - make_interval(days => v.executed_days_ago) END,
       now() - make_interval(days => v.created_days_ago),
       now() - make_interval(days => v.updated_days_ago)
FROM (VALUES
    ('33333333-0000-0000-0000-000000001001', 'NS-1001', 'STANDALONE', NULL,
     'Delta Office Supplies', 'requester1@northstar.test',
     'Office supplies annual agreement', 'SUPPLY', 18000.00, NULL::numeric, FALSE,
     '2027-01-01', '2027-12-31', 30, FALSE, 'DRAFT', 0, NULL::int, 10, 9),
    ('33333333-0000-0000-0000-000000001002', 'NS-1002', 'STANDALONE', NULL,
     'BrightPath Logistics', 'requester1@northstar.test',
     'Regional logistics services', 'LOGISTICS', 120000.00, NULL, FALSE,
     '2027-01-01', '2028-12-31', 60, TRUE, 'PROCUREMENT_REVIEW', 1, NULL, 5, 3),
    ('33333333-0000-0000-0000-000000001003', 'NS-1003', 'STANDALONE', NULL,
     'Cobalt Cloud Hosting', 'requester2@northstar.test',
     'Cloud hosting services', 'IT_SERVICES', 95000.00, NULL, FALSE,
     '2027-02-01', '2028-01-31', 90, TRUE, 'LEGAL_FINANCE_REVIEW', 1, NULL, 8, 2),
    ('33333333-0000-0000-0000-000000001004', 'NS-1004', 'STANDALONE', NULL,
     'Evergreen Facilities', 'requester1@northstar.test',
     'Facilities maintenance agreement', 'FACILITIES', 60000.00, NULL, FALSE,
     '2027-01-01', '2027-12-31', 30, FALSE, 'APPROVED', 1, NULL, 15, 4),
    ('33333333-0000-0000-0000-000000001005', 'NS-1005', 'STANDALONE', NULL,
     'Delta Office Supplies', 'requester2@northstar.test',
     'Printer leasing agreement', 'SUPPLY', 24000.00, NULL, FALSE,
     '2026-11-01', '2027-10-31', 30, TRUE, 'ACTIVE', 1, 20, 40, 20),
    ('33333333-0000-0000-0000-000000001006', 'NS-1006', 'STANDALONE', NULL,
     'BrightPath Logistics', 'requester1@northstar.test',
     'Warehouse staffing services', 'STAFFING', 75000.00, NULL, FALSE,
     '2027-01-01', '2027-12-31', 45, FALSE, 'REJECTED', 1, NULL, 12, 6),
    ('33333333-0000-0000-0000-000000001007', 'NS-1007', 'MASTER', NULL,
     'Evergreen Facilities', 'requester2@northstar.test',
     'Evergreen facilities master agreement', 'FACILITIES', 300000.00, 300000.00, FALSE,
     '2027-04-01', '2029-03-31', 90, TRUE, 'DRAFT', 0, NULL, 2, 2),
    ('33333333-0000-0000-0000-000000001042', 'NS-1042', 'MASTER', NULL,
     'Apex Managed Services', 'requester1@northstar.test',
     'Apex Managed Services master agreement', 'MANAGED_SERVICES', 250000.00, 250000.00, FALSE,
     '2026-10-01', '2027-09-30', 60, TRUE, 'ACTIVE', 1, 30, 60, 30),
    ('33333333-0000-0000-0000-000000104201', 'NS-1042-01', 'CHILD',
     '33333333-0000-0000-0000-000000001042',
     'Apex Managed Services', 'requester1@northstar.test',
     'Q1 network support SOW', 'MANAGED_SERVICES', 40000.00, NULL, FALSE,
     '2027-01-15', '2027-03-31', 30, FALSE, 'LEGAL_FINANCE_REVIEW', 1, NULL, 6, 1)
) AS v(id, contract_number, kind, parent_id, supplier_name, owner_email,
       title, contract_type, value_usd, value_ceiling_usd, changes_legal_terms,
       start_date, end_date, notice_days, auto_renew, status, round,
       executed_days_ago, created_days_ago, updated_days_ago)
JOIN suppliers s ON s.name = v.supplier_name
JOIN users u ON u.email = v.owner_email
ORDER BY (v.kind = 'CHILD')
ON CONFLICT (contract_number) DO NOTHING;

-- Documents: one current version per contract; NS-1004 shows versioning,
-- NS-1005 has a Finance-only pricing file, NS-1006 a Legal-only opinion.

INSERT INTO contract_documents (
    contract_id, version, file_name, file_path, access_role, is_current, uploaded_by, uploaded_at
)
SELECT c.id, v.version, v.file_name,
       'storage/' || c.id || '/' || v.file_name,
       v.access_role::access_role, v.is_current, c.owner_id,
       now() - make_interval(days => v.days_ago)
FROM (VALUES
    ('NS-1001',    1, 'office_supplies_v1.pdf',     'ALL',     TRUE,  9),
    ('NS-1002',    1, 'logistics_services_v1.pdf',  'ALL',     TRUE,  5),
    ('NS-1003',    1, 'cloud_hosting_v1.pdf',       'ALL',     TRUE,  8),
    ('NS-1004',    1, 'facilities_maint_v1.pdf',    'ALL',     FALSE, 15),
    ('NS-1004',    2, 'facilities_maint_v2.pdf',    'ALL',     TRUE,  14),
    ('NS-1005',    1, 'printer_lease_pricing.pdf',  'FINANCE', TRUE,  40),
    ('NS-1006',    1, 'warehouse_staffing_v1.pdf',  'LEGAL',   TRUE,  12),
    ('NS-1007',    1, 'evergreen_master_v1.pdf',    'ALL',     TRUE,  2),
    ('NS-1042',    1, 'apex_master_v1.pdf',         'ALL',     TRUE,  60),
    ('NS-1042-01', 1, 'apex_q1_network_sow_v1.pdf', 'ALL',     TRUE,  6)
) AS v(contract_number, version, file_name, access_role, is_current, days_ago)
JOIN contracts c ON c.contract_number = v.contract_number
ON CONFLICT (contract_id, version) DO NOTHING;

-- Approvals: rows match each contract's status and round ---------------

INSERT INTO approvals (
    contract_id, round, step, approver_role, decision, comment,
    assigned_to, decided_by, created_at, decided_at
)
SELECT c.id, v.round, v.step::approval_step, v.step::user_role, v.decision::decision,
       v.comment, assignee.id, decider.id,
       now() - make_interval(days => v.created_days_ago),
       CASE WHEN v.decided_days_ago IS NULL THEN NULL
            ELSE now() - make_interval(days => v.decided_days_ago) END
FROM (VALUES
    ('NS-1002',    1, 'PROCUREMENT', 'PENDING',  NULL, NULL, NULL, 3, NULL::int),

    ('NS-1003',    1, 'PROCUREMENT', 'APPROVED', NULL, NULL, 'procurement@northstar.test', 7, 6),
    ('NS-1003',    1, 'LEGAL',       'APPROVED', NULL, NULL, 'legal@northstar.test',       6, 2),
    ('NS-1003',    1, 'FINANCE',     'PENDING',  NULL, NULL, NULL,                         6, NULL),

    ('NS-1004',    1, 'PROCUREMENT', 'APPROVED', NULL, NULL, 'procurement@northstar.test', 13, 12),
    ('NS-1004',    1, 'LEGAL',       'APPROVED', NULL, NULL, 'legal@northstar.test',       12, 6),
    ('NS-1004',    1, 'FINANCE',     'APPROVED', NULL, NULL, 'finance@northstar.test',     12, 4),

    ('NS-1005',    1, 'PROCUREMENT', 'APPROVED', NULL, NULL, 'procurement@northstar.test', 35, 34),
    ('NS-1005',    1, 'LEGAL',       'APPROVED', NULL, NULL, 'legal@northstar.test',       34, 30),
    ('NS-1005',    1, 'FINANCE',     'APPROVED', NULL, NULL, 'finance@northstar.test',     34, 28),

    ('NS-1006',    1, 'PROCUREMENT', 'APPROVED', NULL, NULL, 'procurement@northstar.test', 10, 9),
    ('NS-1006',    1, 'FINANCE',     'APPROVED', NULL, NULL, 'finance@northstar.test',     9, 8),
    ('NS-1006',    1, 'LEGAL',       'REJECTED', 'Liability cap missing in section 9',
                                                 NULL, 'legal@northstar.test',             9, 6),

    ('NS-1042',    1, 'PROCUREMENT', 'APPROVED', NULL, NULL, 'procurement@northstar.test', 55, 54),
    ('NS-1042',    1, 'LEGAL',       'APPROVED', NULL, NULL, 'legal@northstar.test',       54, 50),
    ('NS-1042',    1, 'FINANCE',     'APPROVED', NULL, NULL, 'finance@northstar.test',     54, 51),

    ('NS-1042-01', 1, 'PROCUREMENT', 'APPROVED', NULL, NULL, 'procurement@northstar.test', 4, 1),
    ('NS-1042-01', 1, 'FINANCE',     'PENDING',  NULL, 'finance@northstar.test', NULL,     1, NULL)
) AS v(contract_number, round, step, decision, comment, assigned_email, decided_email,
       created_days_ago, decided_days_ago)
JOIN contracts c ON c.contract_number = v.contract_number
LEFT JOIN users assignee ON assignee.email = v.assigned_email
LEFT JOIN users decider ON decider.email = v.decided_email
ON CONFLICT (contract_id, round, step) DO NOTHING;

-- Notifications: a few unread items -------------------------------------

INSERT INTO notifications (user_id, contract_id, type, message, created_at)
SELECT u.id, c.id, v.type::notification_type, v.message,
       now() - make_interval(days => v.days_ago)
FROM (VALUES
    ('procurement@northstar.test', 'NS-1002',    'STEP_ASSIGNED',
     'NS-1002 is waiting for your Procurement review', 3),
    ('finance@northstar.test',     'NS-1003',    'STEP_ASSIGNED',
     'NS-1003 is waiting for your Finance review', 6),
    ('requester2@northstar.test',  'NS-1003',    'STEP_APPROVED',
     'Legal approved NS-1003', 2),
    ('procurement@northstar.test', 'NS-1004',    'READY_TO_EXECUTE',
     'NS-1004 is approved and ready to execute', 4),
    ('requester1@northstar.test',  'NS-1006',    'STEP_REJECTED',
     'Legal rejected NS-1006: Liability cap missing in section 9', 6),
    ('finance@northstar.test',     'NS-1042-01', 'STEP_ASSIGNED',
     'NS-1042-01 is waiting for your Finance review', 1)
) AS v(email, contract_number, type, message, days_ago)
JOIN users u ON u.email = v.email
JOIN contracts c ON c.contract_number = v.contract_number
WHERE NOT EXISTS (
    SELECT 1 FROM notifications n
    WHERE n.user_id = u.id AND n.contract_id = c.id AND n.type = v.type::notification_type
);

-- Audit trail: history consistent with the rows above, including DENIED
-- attempts (wrong role -> ROLE_NOT_ALLOWED, wrong status -> INVALID_STATUS).

INSERT INTO audit_log (contract_id, actor_id, action, from_status, to_status, result, detail, created_at)
SELECT c.id, u.id, v.action, v.from_status::contract_status, v.to_status::contract_status,
       v.result::audit_result,
       jsonb_strip_nulls(jsonb_build_object(
           'seed_key', v.seed_key, 'step', v.step, 'comment', v.comment, 'code', v.code)),
       now() - make_interval(days => v.days_ago)
FROM (VALUES
    ('NS-1001-01', 'NS-1001', 'requester1@northstar.test', 'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 10),
    ('NS-1001-02', 'NS-1001', 'requester1@northstar.test', 'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 9),

    ('NS-1002-01', 'NS-1002', 'requester1@northstar.test', 'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 5),
    ('NS-1002-02', 'NS-1002', 'requester1@northstar.test', 'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 5),
    ('NS-1002-03', 'NS-1002', 'requester1@northstar.test', 'SUBMIT', 'DRAFT', 'PROCUREMENT_REVIEW', 'ALLOWED', NULL, NULL, NULL, 3),

    ('NS-1003-01', 'NS-1003', 'requester2@northstar.test',  'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 8),
    ('NS-1003-02', 'NS-1003', 'requester2@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 8),
    ('NS-1003-03', 'NS-1003', 'requester2@northstar.test',  'SUBMIT', 'DRAFT', 'PROCUREMENT_REVIEW', 'ALLOWED', NULL, NULL, NULL, 7),
    ('NS-1003-04', 'NS-1003', 'procurement@northstar.test', 'APPROVE', 'PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'PROCUREMENT', NULL, NULL, 6),
    ('NS-1003-05', 'NS-1003', 'legal@northstar.test',       'APPROVE', 'LEGAL_FINANCE_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'LEGAL', NULL, NULL, 2),
    ('NS-1003-06', 'NS-1003', 'requester2@northstar.test',  'APPROVE', 'LEGAL_FINANCE_REVIEW', 'LEGAL_FINANCE_REVIEW', 'DENIED', NULL, NULL, 'ROLE_NOT_ALLOWED', 1),

    ('NS-1004-01', 'NS-1004', 'requester1@northstar.test',  'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 15),
    ('NS-1004-02', 'NS-1004', 'requester1@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 15),
    ('NS-1004-03', 'NS-1004', 'requester1@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 14),
    ('NS-1004-04', 'NS-1004', 'requester1@northstar.test',  'SUBMIT', 'DRAFT', 'PROCUREMENT_REVIEW', 'ALLOWED', NULL, NULL, NULL, 13),
    ('NS-1004-05', 'NS-1004', 'procurement@northstar.test', 'APPROVE', 'PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'PROCUREMENT', NULL, NULL, 12),
    ('NS-1004-06', 'NS-1004', 'legal@northstar.test',       'APPROVE', 'LEGAL_FINANCE_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'LEGAL', NULL, NULL, 6),
    ('NS-1004-07', 'NS-1004', 'finance@northstar.test',     'APPROVE', 'LEGAL_FINANCE_REVIEW', 'APPROVED', 'ALLOWED', 'FINANCE', NULL, NULL, 4),
    ('NS-1004-08', 'NS-1004', 'legal@northstar.test',       'EXECUTE', 'APPROVED', 'APPROVED', 'DENIED', NULL, NULL, 'ROLE_NOT_ALLOWED', 3),

    ('NS-1005-01', 'NS-1005', 'requester2@northstar.test',  'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 40),
    ('NS-1005-02', 'NS-1005', 'requester2@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 40),
    ('NS-1005-03', 'NS-1005', 'requester2@northstar.test',  'SUBMIT', 'DRAFT', 'PROCUREMENT_REVIEW', 'ALLOWED', NULL, NULL, NULL, 35),
    ('NS-1005-04', 'NS-1005', 'procurement@northstar.test', 'APPROVE', 'PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'PROCUREMENT', NULL, NULL, 34),
    ('NS-1005-05', 'NS-1005', 'legal@northstar.test',       'APPROVE', 'LEGAL_FINANCE_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'LEGAL', NULL, NULL, 30),
    ('NS-1005-06', 'NS-1005', 'finance@northstar.test',     'APPROVE', 'LEGAL_FINANCE_REVIEW', 'APPROVED', 'ALLOWED', 'FINANCE', NULL, NULL, 28),
    ('NS-1005-07', 'NS-1005', 'procurement@northstar.test', 'EXECUTE', 'APPROVED', 'ACTIVE', 'ALLOWED', NULL, NULL, NULL, 20),

    ('NS-1006-01', 'NS-1006', 'requester1@northstar.test',  'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 12),
    ('NS-1006-02', 'NS-1006', 'requester1@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 12),
    ('NS-1006-03', 'NS-1006', 'requester1@northstar.test',  'SUBMIT', 'DRAFT', 'PROCUREMENT_REVIEW', 'ALLOWED', NULL, NULL, NULL, 10),
    ('NS-1006-04', 'NS-1006', 'procurement@northstar.test', 'APPROVE', 'PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'PROCUREMENT', NULL, NULL, 9),
    ('NS-1006-05', 'NS-1006', 'finance@northstar.test',     'APPROVE', 'LEGAL_FINANCE_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'FINANCE', NULL, NULL, 8),
    ('NS-1006-06', 'NS-1006', 'legal@northstar.test',       'REJECT', 'LEGAL_FINANCE_REVIEW', 'REJECTED', 'ALLOWED', 'LEGAL', 'Liability cap missing in section 9', NULL, 6),
    ('NS-1006-07', 'NS-1006', 'auditor@northstar.test',     'APPROVE', 'REJECTED', 'REJECTED', 'DENIED', NULL, NULL, 'ROLE_NOT_ALLOWED', 5),
    ('NS-1006-08', 'NS-1006', 'finance@northstar.test',     'APPROVE', 'REJECTED', 'REJECTED', 'DENIED', NULL, NULL, 'INVALID_STATUS', 5),

    ('NS-1007-01', 'NS-1007', 'requester2@northstar.test',  'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 2),
    ('NS-1007-02', 'NS-1007', 'requester2@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 2),

    ('NS-1042-01', 'NS-1042', 'requester1@northstar.test',  'CREATE', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 60),
    ('NS-1042-02', 'NS-1042', 'requester1@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 60),
    ('NS-1042-03', 'NS-1042', 'requester1@northstar.test',  'SUBMIT', 'DRAFT', 'PROCUREMENT_REVIEW', 'ALLOWED', NULL, NULL, NULL, 55),
    ('NS-1042-04', 'NS-1042', 'procurement@northstar.test', 'APPROVE', 'PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'PROCUREMENT', NULL, NULL, 54),
    ('NS-1042-05', 'NS-1042', 'finance@northstar.test',     'APPROVE', 'LEGAL_FINANCE_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'FINANCE', NULL, NULL, 51),
    ('NS-1042-06', 'NS-1042', 'legal@northstar.test',       'APPROVE', 'LEGAL_FINANCE_REVIEW', 'APPROVED', 'ALLOWED', 'LEGAL', NULL, NULL, 50),
    ('NS-1042-07', 'NS-1042', 'procurement@northstar.test', 'EXECUTE', 'APPROVED', 'ACTIVE', 'ALLOWED', NULL, NULL, NULL, 30),

    ('NS-1042-01-01', 'NS-1042-01', 'requester1@northstar.test',  'CREATE_CHILD', NULL, 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 6),
    ('NS-1042-01-02', 'NS-1042-01', 'requester1@northstar.test',  'UPLOAD_DOCUMENT', 'DRAFT', 'DRAFT', 'ALLOWED', NULL, NULL, NULL, 6),
    ('NS-1042-01-03', 'NS-1042-01', 'requester1@northstar.test',  'SUBMIT', 'DRAFT', 'PROCUREMENT_REVIEW', 'ALLOWED', NULL, NULL, NULL, 4),
    ('NS-1042-01-04', 'NS-1042-01', 'procurement@northstar.test', 'APPROVE', 'PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW', 'ALLOWED', 'PROCUREMENT', NULL, NULL, 1)
) AS v(seed_key, contract_number, actor_email, action, from_status, to_status, result,
       step, comment, code, days_ago)
JOIN contracts c ON c.contract_number = v.contract_number
JOIN users u ON u.email = v.actor_email
WHERE NOT EXISTS (SELECT 1 FROM audit_log a WHERE a.detail ->> 'seed_key' = v.seed_key)
ORDER BY v.days_ago DESC, v.seed_key;

COMMIT;
