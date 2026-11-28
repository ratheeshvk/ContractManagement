-- Northstar Supplier CLM v1 indexes (Solution Design). Run as clm_admin. Safe to re-run.

CREATE INDEX IF NOT EXISTS ix_contracts_status ON contracts (status);
CREATE INDEX IF NOT EXISTS ix_contracts_supplier_id ON contracts (supplier_id);
CREATE INDEX IF NOT EXISTS ix_contracts_parent_contract_id ON contracts (parent_contract_id);
CREATE INDEX IF NOT EXISTS ix_approvals_assigned_to_decision ON approvals (assigned_to, decision);
CREATE INDEX IF NOT EXISTS ix_audit_log_contract_created ON audit_log (contract_id, created_at);
CREATE INDEX IF NOT EXISTS ix_notifications_user_read_created
    ON notifications (user_id, is_read, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_contract_documents_one_current
    ON contract_documents (contract_id) WHERE is_current;
