-include .env
export

PSQL := psql -v ON_ERROR_STOP=1 -q

.PHONY: db-create db-migrate db-seed db-setup db-reset db-verify db-test

db-create:
	$(PSQL) "$(SUPERUSER_DATABASE_URL)" -f database/00_create_database.sql

db-migrate:
	$(PSQL) "$(ADMIN_DATABASE_URL)" -f database/01_create_tables.sql \
		-f database/02_create_indexes.sql -f database/03_grants.sql \
		-f database/05_audit_log_created_index.sql

db-seed:
	$(PSQL) "$(DATABASE_URL)" -f database/04_sample_data.sql
	@psql "$(DATABASE_URL)" -Atc "SELECT file_path FROM contract_documents" | while read -r path; do \
		mkdir -p "$$(dirname "$$path")"; \
		[ -f "$$path" ] || printf 'Placeholder document: %s\n' "$$path" > "$$path"; \
	done

db-setup: db-create db-migrate db-seed

db-reset:
	$(PSQL) "$(SUPERUSER_DATABASE_URL)" -c "DROP DATABASE IF EXISTS northstar_clm WITH (FORCE)"
	rm -rf storage/*/
	$(MAKE) db-setup

db-verify:
	psql "$(DATABASE_URL)" -c "\dt" \
		-c "SELECT role, count(*) FROM users GROUP BY role ORDER BY role" \
		-c "SELECT status, contract_kind, count(*) FROM contracts GROUP BY 1, 2 ORDER BY 1, 2"

db-test:
	cd backend && pytest tests/test_db_setup.py -q --no-cov
