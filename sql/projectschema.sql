-- Northstar Supplier CLM v1 schema (Solution Design: 7 tables).
-- Run as clm_admin (table owner) against northstar_clm. Safe to re-run.
-- Schema changes after merge go in a new sql/NNNN_*.sql file, never an edit here.

SET client_min_messages = warning;

-- Enums ---------------------------------------------------------------

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('REQUESTER', 'PROCUREMENT', 'LEGAL', 'FINANCE', 'AUDITOR');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'supplier_status') THEN
        CREATE TYPE supplier_status AS ENUM ('ACTIVE', 'INACTIVE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contract_kind') THEN
        CREATE TYPE contract_kind AS ENUM ('STANDALONE', 'MASTER', 'CHILD');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contract_status') THEN
        CREATE TYPE contract_status AS ENUM (
            'DRAFT', 'PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW',
            'APPROVED', 'ACTIVE', 'REJECTED'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_step') THEN
        CREATE TYPE approval_step AS ENUM ('PROCUREMENT', 'LEGAL', 'FINANCE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'decision') THEN
        CREATE TYPE decision AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'access_role') THEN
        CREATE TYPE access_role AS ENUM ('ALL', 'LEGAL', 'FINANCE');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'audit_result') THEN
        CREATE TYPE audit_result AS ENUM ('ALLOWED', 'DENIED');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
        CREATE TYPE notification_type AS ENUM (
            'STEP_ASSIGNED', 'STEP_APPROVED', 'STEP_REJECTED', 'READY_TO_EXECUTE'
        );
    END IF;
END
$$;

-- Tables --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(150) NOT NULL,
    email       VARCHAR(255) NOT NULL UNIQUE,
    role        user_role    NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS suppliers (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(200)    NOT NULL UNIQUE,
    category    VARCHAR(100),
    status      supplier_status NOT NULL DEFAULT 'ACTIVE',
    created_at  TIMESTAMPTZ     NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contracts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_number     VARCHAR(20)     NOT NULL UNIQUE,
    contract_kind       contract_kind   NOT NULL DEFAULT 'STANDALONE',
    parent_contract_id  UUID REFERENCES contracts(id),
    supplier_id         UUID            NOT NULL REFERENCES suppliers(id),
    owner_id            UUID            NOT NULL REFERENCES users(id),
    title               VARCHAR(200)    NOT NULL,
    contract_type       VARCHAR(50)     NOT NULL,
    value_usd           NUMERIC(14, 2)  NOT NULL CHECK (value_usd >= 0),
    value_ceiling_usd   NUMERIC(14, 2)  CHECK (value_ceiling_usd >= 0),
    changes_legal_terms BOOLEAN         NOT NULL DEFAULT FALSE,
    start_date          DATE            NOT NULL,
    end_date            DATE            NOT NULL,
    notice_days         INTEGER         NOT NULL DEFAULT 30 CHECK (notice_days >= 0),
    auto_renew          BOOLEAN         NOT NULL DEFAULT FALSE,
    status              contract_status NOT NULL DEFAULT 'DRAFT',
    round               INTEGER         NOT NULL DEFAULT 0 CHECK (round >= 0),
    executed_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT now(),
    CONSTRAINT ck_contracts_dates CHECK (end_date >= start_date),
    CONSTRAINT ck_contracts_parent_only_for_child
        CHECK ((contract_kind = 'CHILD') = (parent_contract_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS contract_documents (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id  UUID         NOT NULL REFERENCES contracts(id),
    version      INTEGER      NOT NULL CHECK (version > 0),
    file_name    VARCHAR(255) NOT NULL,
    file_path    TEXT         NOT NULL,
    access_role  access_role  NOT NULL DEFAULT 'ALL',
    is_current   BOOLEAN      NOT NULL DEFAULT TRUE,
    uploaded_by  UUID         NOT NULL REFERENCES users(id),
    uploaded_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_contract_documents_version UNIQUE (contract_id, version)
);

CREATE TABLE IF NOT EXISTS approvals (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id    UUID          NOT NULL REFERENCES contracts(id),
    round          INTEGER       NOT NULL CHECK (round > 0),
    step           approval_step NOT NULL,
    approver_role  user_role     NOT NULL,
    decision       decision      NOT NULL DEFAULT 'PENDING',
    comment        TEXT,
    assigned_to    UUID REFERENCES users(id),
    decided_by     UUID REFERENCES users(id),
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
    decided_at     TIMESTAMPTZ,
    CONSTRAINT uq_approvals_round_step UNIQUE (contract_id, round, step),
    CONSTRAINT ck_approvals_reject_needs_comment
        CHECK (decision <> 'REJECTED' OR coalesce(btrim(comment), '') <> '')
);

CREATE TABLE IF NOT EXISTS audit_log (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    contract_id  UUID REFERENCES contracts(id),
    actor_id     UUID          NOT NULL REFERENCES users(id),
    action       VARCHAR(50)   NOT NULL,
    from_status  contract_status,
    to_status    contract_status,
    result       audit_result  NOT NULL,
    detail       JSONB         NOT NULL DEFAULT '{}'::jsonb,
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID              NOT NULL REFERENCES users(id),
    contract_id  UUID              NOT NULL REFERENCES contracts(id),
    type         notification_type NOT NULL,
    message      TEXT              NOT NULL,
    is_read      BOOLEAN           NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ       NOT NULL DEFAULT now(),
    read_at      TIMESTAMPTZ
);

-- Indexes -------------------------------------------------------------

CREATE INDEX IF NOT EXISTS ix_contracts_status ON contracts (status);
CREATE INDEX IF NOT EXISTS ix_contracts_supplier_id ON contracts (supplier_id);
CREATE INDEX IF NOT EXISTS ix_contracts_parent_contract_id ON contracts (parent_contract_id);
CREATE INDEX IF NOT EXISTS ix_approvals_assigned_to_decision ON approvals (assigned_to, decision);
CREATE INDEX IF NOT EXISTS ix_audit_log_contract_created ON audit_log (contract_id, created_at);
CREATE INDEX IF NOT EXISTS ix_notifications_user_read_created
    ON notifications (user_id, is_read, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_contract_documents_one_current
    ON contract_documents (contract_id) WHERE is_current;

-- audit_log is append-only, even for the table owner ------------------

CREATE OR REPLACE FUNCTION audit_log_block_changes() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_log is append-only: % is not allowed', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_no_update_delete ON audit_log;
CREATE TRIGGER trg_audit_log_no_update_delete
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION audit_log_block_changes();

DROP TRIGGER IF EXISTS trg_audit_log_no_truncate ON audit_log;
CREATE TRIGGER trg_audit_log_no_truncate
    BEFORE TRUNCATE ON audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION audit_log_block_changes();

-- Grants for the application user -------------------------------------

GRANT USAGE ON SCHEMA public TO clm_app;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON users, suppliers, contracts, contract_documents, approvals, notifications
    TO clm_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM clm_app;
GRANT SELECT, INSERT ON audit_log TO clm_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO clm_app;
