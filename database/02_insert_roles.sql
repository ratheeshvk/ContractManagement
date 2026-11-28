
-- 02_insert_roles.sql
-- Insert default roles for Northstar Contract Management

INSERT INTO roles (role_name)
VALUES
    ('BUSINESS_OWNER'),
    ('PROCUREMENT'),
    ('FINANCE'),
    ('LEGAL'),
    ('COMPLIANCE'),
    ('IT_SECURITY'),
    ('SIGNATORY')
ON CONFLICT (role_name) DO NOTHING;
