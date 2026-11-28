-- Grants for the application user clm_app. Run as clm_admin. Safe to re-run.
-- audit_log gets SELECT and INSERT only: the trail is append-only.

GRANT USAGE ON SCHEMA public TO clm_app;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON users, suppliers, contracts, contract_documents, approvals, notifications
    TO clm_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM clm_app;
GRANT SELECT, INSERT ON audit_log TO clm_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO clm_app;
