
-- =====================================================
-- NORTHSTAR CONTRACT MANAGEMENT
-- File: 01_create_tables.sql
-- Purpose: Create core database tables
-- Database: northstar_contract_db
-- =====================================================

-- 1. USERS
CREATE TABLE users (
    user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. ROLES
CREATE TABLE roles (
    role_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. USER ROLES
CREATE TABLE user_roles (
    user_id BIGINT NOT NULL REFERENCES users(user_id),
    role_id BIGINT NOT NULL REFERENCES roles(role_id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id)
);

-- 4. SUPPLIERS
CREATE TABLE suppliers (
    supplier_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_name VARCHAR(200) NOT NULL,
    contact_person VARCHAR(150),
    email VARCHAR(255),
    phone VARCHAR(30),
    address TEXT,
    supplier_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (supplier_status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. CONTRACTS
CREATE TABLE contracts (
    contract_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supplier_id BIGINT NOT NULL REFERENCES suppliers(supplier_id),
    contract_name VARCHAR(200) NOT NULL,
    contract_type VARCHAR(100),
    owner_user_id BIGINT NOT NULL REFERENCES users(user_id),
    start_date DATE,
    expiry_date DATE NOT NULL,
    notice_period_days INTEGER CHECK (notice_period_days >= 0),
    notice_deadline DATE,
    contract_status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (contract_status IN (
            'DRAFT',
            'UNDER_REVIEW',
            'APPROVED',
            'ACTIVE',
            'RENEWAL_PENDING',
            'EXPIRED',
            'TERMINATED'
        )),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (start_date IS NULL OR start_date <= expiry_date)
);

-- 6. CONTRACT VERSIONS
CREATE TABLE contract_versions (
    version_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    contract_id BIGINT NOT NULL REFERENCES contracts(contract_id),
    version_number INTEGER NOT NULL CHECK (version_number > 0),
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    version_status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (version_status IN (
            'DRAFT',
            'IN_REVIEW',
            'APPROVED',
            'SUPERSEDED',
            'REJECTED'
        )),
    uploaded_by BIGINT NOT NULL REFERENCES users(user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (contract_id, version_number)
);

-- 7. WORKFLOW TASKS
CREATE TABLE workflow_tasks (
    task_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    contract_id BIGINT NOT NULL REFERENCES contracts(contract_id),
    version_id BIGINT REFERENCES contract_versions(version_id),
    task_type VARCHAR(50) NOT NULL,
    assigned_user_id BIGINT REFERENCES users(user_id),
    assigned_role_id BIGINT REFERENCES roles(role_id),
    task_status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (task_status IN (
            'PENDING',
            'IN_PROGRESS',
            'COMPLETED',
            'RETURNED',
            'CANCELLED'
        )),
    due_date DATE,
    comments TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    CHECK (
        assigned_user_id IS NOT NULL
        OR assigned_role_id IS NOT NULL
    )
);

-- 8. APPROVALS
CREATE TABLE approvals (
    approval_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    contract_id BIGINT NOT NULL REFERENCES contracts(contract_id),
    version_id BIGINT NOT NULL REFERENCES contract_versions(version_id),
    approver_user_id BIGINT NOT NULL REFERENCES users(user_id),
    approval_type VARCHAR(50) NOT NULL,
    approval_status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (approval_status IN (
            'PENDING',
            'APPROVED',
            'REJECTED',
            'RETURNED'
        )),
    comments TEXT,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 9. RENEWAL REVIEWS
CREATE TABLE renewal_reviews (
    renewal_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    contract_id BIGINT NOT NULL REFERENCES contracts(contract_id),
    version_id BIGINT REFERENCES contract_versions(version_id),
    review_status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (review_status IN (
            'PENDING',
            'IN_PROGRESS',
            'COMPLETED',
            'CANCELLED'
        )),
    decision VARCHAR(20)
        CHECK (decision IN ('RENEW', 'EXIT', 'RETURN')),
    decision_by BIGINT REFERENCES users(user_id),
    decision_date TIMESTAMPTZ,
    comments TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10. AUDIT LOGS
CREATE TABLE audit_logs (
    audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT REFERENCES users(user_id),
    contract_id BIGINT REFERENCES contracts(contract_id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id BIGINT,
    old_values JSONB,
    new_values JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- END OF CORE DATABASE TABLE CREATION
-- =====================================================
