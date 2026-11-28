
-- 03_sample_data.sql
-- Northstar Supplier Contract Management
-- Sample users, suppliers and role assignments

BEGIN;

-- 1. Insert sample users
INSERT INTO users
    (full_name, email, is_active, created_at, updated_at)
VALUES
    ('Arun Kumar', 'arun.owner@northstar.test', TRUE, NOW(), NOW()),
    ('Priya Sharma', 'priya.procurement@northstar.test', TRUE, NOW(), NOW()),
    ('Rahul Menon', 'rahul.finance@northstar.test', TRUE, NOW(), NOW()),
    ('Divya Iyer', 'divya.legal@northstar.test', TRUE, NOW(), NOW()),
    ('Karthik Raj', 'karthik.compliance@northstar.test', TRUE, NOW(), NOW()),
    ('Meena Das', 'meena.security@northstar.test', TRUE, NOW(), NOW()),
    ('Vikram Rao', 'vikram.signatory@northstar.test', TRUE, NOW(), NOW())
ON CONFLICT (email) DO NOTHING;


-- 2. Insert sample suppliers
INSERT INTO suppliers
    (supplier_name, contact_person, email, phone, address,
     supplier_status, created_at, updated_at)
VALUES
    ('ABC Technologies', 'Ramesh Kumar',
     'contact@abctech.test', '9876543210',
     'Chennai, Tamil Nadu', 'ACTIVE', NOW(), NOW()),

    ('Global Office Solutions', 'Suresh Raj',
     'contact@globaloffice.test', '9876543211',
     'Bengaluru, Karnataka', 'ACTIVE', NOW(), NOW()),

    ('Secure Cloud Services', 'Anita Sharma',
     'contact@securecloud.test', '9876543212',
     'Hyderabad, Telangana', 'ACTIVE', NOW(), NOW());


-- 3. Assign roles to users
INSERT INTO user_roles (user_id, role_id, assigned_at)
SELECT u.user_id, r.role_id, NOW()
FROM (VALUES
    ('arun.owner@northstar.test', 'BUSINESS_OWNER'),
    ('priya.procurement@northstar.test', 'PROCUREMENT'),
    ('rahul.finance@northstar.test', 'FINANCE'),
    ('divya.legal@northstar.test', 'LEGAL'),
    ('karthik.compliance@northstar.test', 'COMPLIANCE'),
    ('meena.security@northstar.test', 'IT_SECURITY'),
    ('vikram.signatory@northstar.test', 'SIGNATORY')
) AS assignments(email, role_name)
JOIN users u ON u.email = assignments.email
JOIN roles r ON r.role_name = assignments.role_name
ON CONFLICT (user_id, role_id) DO NOTHING;

COMMIT;


-- =========================================
-- 4. INSERT SAMPLE CONTRACTS
-- =========================================

INSERT INTO contracts (
    supplier_id,
    contract_name,
    contract_type,
    owner_user_id,
    start_date,
    expiry_date,
    notice_period_days,
    notice_deadline,
    contract_status,
    created_at,
    updated_at
)
SELECT
    s.supplier_id,
    v.contract_name,
    v.contract_type,
    u.user_id,
    v.start_date,
    v.expiry_date,
    v.notice_period_days,
    v.notice_deadline,
    v.contract_status,
    NOW(),
    NOW()
FROM (
    VALUES
    ('ABC Technologies', 'Software Development Agreement',
     'SERVICE', DATE '2026-01-01', DATE '2027-12-31',
     90, DATE '2027-10-02', 'ACTIVE',
     'arun.owner@northstar.test'),

    ('Global Office Solutions', 'Office Equipment Supply Agreement',
     'SUPPLY', DATE '2026-03-01', DATE '2027-03-31',
     60, DATE '2027-01-30', 'ACTIVE',
     'arun.owner@northstar.test'),

    ('Secure Cloud Services', 'Cloud Hosting Agreement',
     'IT_SERVICE', DATE '2026-02-01', DATE '2027-01-31',
     90, DATE '2026-11-02', 'RENEWAL_PENDING',
     'arun.owner@northstar.test')
) AS v(
    supplier_name, contract_name, contract_type,
    start_date, expiry_date, notice_period_days,
    notice_deadline, contract_status, owner_email
)
JOIN suppliers s ON s.supplier_name = v.supplier_name
JOIN users u ON u.email = v.owner_email;


-- =========================================
-- 5. INSERT CONTRACT VERSIONS
-- =========================================

INSERT INTO contract_versions (
    contract_id,
    version_number,
    file_name,
    file_path,
    version_status,
    uploaded_by,
    created_at
)
SELECT
    c.contract_id,
    v.version_number,
    v.file_name,
    v.file_path,
    v.version_status,
    u.user_id,
    NOW()
FROM (
    VALUES
    ('Software Development Agreement', 1,
     'software_agreement_v1.pdf',
     '/contracts/software/agreement_v1.pdf', 'SUPERSEDED'),

    ('Software Development Agreement', 2,
     'software_agreement_v2.pdf',
     '/contracts/software/agreement_v2.pdf', 'APPROVED'),

    ('Office Equipment Supply Agreement', 1,
     'office_supply_v1.pdf',
     '/contracts/office/supply_v1.pdf', 'APPROVED'),

    ('Cloud Hosting Agreement', 1,
     'cloud_hosting_v1.pdf',
     '/contracts/cloud/hosting_v1.pdf', 'IN_REVIEW')
) AS v(
    contract_name, version_number,
    file_name, file_path, version_status
)
JOIN contracts c ON c.contract_name = v.contract_name
JOIN users u ON u.email = 'arun.owner@northstar.test';


-- =========================================
-- 6. INSERT WORKFLOW TASKS
-- =========================================

INSERT INTO workflow_tasks (
    contract_id,
    version_id,
    task_type,
    assigned_user_id,
    assigned_role_id,
    task_status,
    due_date,
    comments,
    created_at
)
SELECT
    c.contract_id,
    cv.version_id,
    v.task_type,
    u.user_id,
    r.role_id,
    v.task_status,
    v.due_date,
    v.comments,
    NOW()
FROM (
    VALUES
    ('Software Development Agreement', 2,
     'LEGAL_REVIEW', 'divya.legal@northstar.test',
     'LEGAL', 'COMPLETED', DATE '2026-12-01',
     'Legal review completed'),

    ('Office Equipment Supply Agreement', 1,
     'FINANCE_REVIEW', 'rahul.finance@northstar.test',
     'FINANCE', 'PENDING', DATE '2026-12-05',
     'Pending finance review'),

    ('Cloud Hosting Agreement', 1,
     'RENEWAL_REVIEW', 'priya.procurement@northstar.test',
     'PROCUREMENT', 'IN_PROGRESS', DATE '2026-12-03',
     'Renewal review in progress')
) AS v(
    contract_name, version_number, task_type,
    assigned_email, role_name, task_status,
    due_date, comments
)
JOIN contracts c ON c.contract_name = v.contract_name
JOIN contract_versions cv
    ON cv.contract_id = c.contract_id
   AND cv.version_number = v.version_number
JOIN users u ON u.email = v.assigned_email
JOIN roles r ON r.role_name = v.role_name;
