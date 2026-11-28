-- Northstar Supplier CLM v1: database and roles.
-- Run with psql as a superuser against the "postgres" database:
--   psql "$SUPERUSER_DATABASE_URL" -f database/00_create_database.sql
-- Safe to re-run. Passwords are local-only and must match .env.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'clm_admin') THEN
        CREATE ROLE clm_admin LOGIN PASSWORD 'change-me-locally';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'clm_app') THEN
        CREATE ROLE clm_app LOGIN PASSWORD 'change-me-too';
    END IF;
END
$$;

SELECT 'CREATE DATABASE northstar_clm OWNER clm_admin'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'northstar_clm')
\gexec

GRANT CONNECT ON DATABASE northstar_clm TO clm_app;
