
-- ============================================
-- NORTHSTAR CONTRACT MANAGEMENT
-- 04_create_indexes.sql
-- ============================================

-- 1. CONTRACTS TABLE
-- Search contracts by supplier
CREATE INDEX IF NOT EXISTS idx_contracts_supplier_id
ON contracts(supplier_id);

-- Search contracts by owner
CREATE INDEX IF NOT EXISTS idx_contracts_owner_user_id
ON contracts(owner_user_id);

-- Filter contracts by status
CREATE INDEX IF NOT EXISTS idx_contracts_status
ON contracts(contract_status);

-- Find contracts approaching expiry
CREATE INDEX IF NOT EXISTS idx_contracts_expiry_date
ON contracts(expiry_date);

-- Find contracts by notice deadline
CREATE INDEX IF NOT EXISTS idx_contracts_notice_deadline
ON contracts(notice_deadline);


-- 2. CONTRACT VERSIONS TABLE
-- Retrieve versions belonging to a contract
CREATE INDEX IF NOT EXISTS idx_contract_versions_contract_id
ON contract_versions(contract_id);

-- Search versions by uploader
CREATE INDEX IF NOT EXISTS idx_contract_versions_uploaded_by
ON contract_versions(uploaded_by);


-- 3. WORKFLOW TASKS TABLE
-- Find tasks belonging to a contract
CREATE INDEX IF NOT EXISTS idx_workflow_tasks_contract_id
ON workflow_tasks(contract_id);

-- Find tasks assigned to a user
CREATE INDEX IF NOT EXISTS idx_workflow_tasks_assigned_user
ON workflow_tasks(assigned_user_id);

-- Find tasks assigned to a role
CREATE INDEX IF NOT EXISTS idx_workflow_tasks_assigned_role
ON workflow_tasks(assigned_role_id);

-- Find pending tasks by status
CREATE INDEX IF NOT EXISTS idx_workflow_tasks_status
ON workflow_tasks(task_status);

-- Find tasks by due date
CREATE INDEX IF NOT EXISTS idx_workflow_tasks_due_date
ON workflow_tasks(due_date);


-- 4. APPROVALS TABLE
CREATE INDEX IF NOT EXISTS idx_approvals_contract_id
ON approvals(contract_id);

CREATE INDEX IF NOT EXISTS idx_approvals_approver_user_id
ON approvals(approver_user_id);

CREATE INDEX IF NOT EXISTS idx_approvals_status
ON approvals(approval_status);


-- 5. RENEWAL REVIEWS TABLE
CREATE INDEX IF NOT EXISTS idx_renewal_reviews_contract_id
ON renewal_reviews(contract_id);

CREATE INDEX IF NOT EXISTS idx_renewal_reviews_status
ON renewal_reviews(review_status);


-- 6. AUDIT LOGS TABLE
CREATE INDEX IF NOT EXISTS idx_audit_logs_contract_id
ON audit_logs(contract_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
ON audit_logs(user_id);


-- 7. USER ROLES TABLE
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id
ON user_roles(role_id);


-- ============================================
-- END OF INDEX CREATION
-- ============================================
