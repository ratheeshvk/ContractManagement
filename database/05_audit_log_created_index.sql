-- US-11: GET /api/audit pages across all contracts, newest first. Run as clm_admin. Safe to re-run.

CREATE INDEX IF NOT EXISTS ix_audit_log_created ON audit_log (created_at DESC, id DESC);
