-- db/migrations/0050_guest_history_indexes.sql
--
-- Speed up guest history autocomplete and company lookup. Index-only:
-- no table structure or guest data is changed. Safe to re-run.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS vendor_registrations_company_lower_idx
  ON vendor_registrations (lower(trim(company_remark)));

CREATE INDEX IF NOT EXISTS vendor_registrations_company_trgm_idx
  ON vendor_registrations USING gin (company_remark gin_trgm_ops);

CREATE INDEX IF NOT EXISTS vendor_registrations_full_name_trgm_idx
  ON vendor_registrations USING gin (full_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS vendor_registrations_id_card_trgm_idx
  ON vendor_registrations USING gin (id_card gin_trgm_ops);

CREATE INDEX IF NOT EXISTS registration_ids_name_trgm_idx
  ON registration_ids USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS registration_ids_id_no_trgm_idx
  ON registration_ids USING gin (id_no gin_trgm_ops);
