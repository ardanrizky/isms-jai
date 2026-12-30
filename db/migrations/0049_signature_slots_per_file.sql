-- db/migrations/0048_signature_slots_per_file.sql
--
-- A procedure_documents row can hold slots for both its main document
-- (file_path) and its attached Form Review (review_form_path). Including
-- file_path in the primary key keeps each file's QR placements isolated
-- without overwriting one another, while preserving all existing rows.
-- Also adds slot_meta on procedure_documents to record auto-detection
-- confidence ('high' | 'low') and reason per part ('document' | 'review').
-- Safe to re-run on production databases with legacy/null/duplicate rows.

ALTER TABLE procedure_documents
  ADD COLUMN IF NOT EXISTS slot_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
DECLARE
  pk_name text;
  pk_cols text[];
BEGIN
  IF to_regclass('procedure_signature_slots') IS NULL THEN RETURN; END IF;

  -- 1) Backfill any NULL/empty file_path from parent procedure_documents before NOT NULL & PK
  UPDATE procedure_signature_slots s
  SET file_path = d.file_path
  FROM procedure_documents d
  WHERE d.id = s.document_id
    AND (s.file_path IS NULL OR s.file_path = '')
    AND d.file_path IS NOT NULL;

  UPDATE procedure_signature_slots
  SET file_path = ''
  WHERE file_path IS NULL;

  UPDATE procedure_signature_slots
  SET seq = 0
  WHERE seq IS NULL;

  -- 2) Remove any duplicate (document_id, file_path, role_code, seq), keeping the latest row
  WITH ranked AS (
    SELECT ctid,
           ROW_NUMBER() OVER (
             PARTITION BY document_id, file_path, role_code, seq
             ORDER BY updated_at DESC NULLS LAST, ctid DESC
           ) AS rn
    FROM procedure_signature_slots
  )
  DELETE FROM procedure_signature_slots s
  USING ranked r
  WHERE s.ctid = r.ctid AND r.rn > 1;

  -- 3) Ensure NOT NULL on PK columns
  ALTER TABLE procedure_signature_slots
    ALTER COLUMN document_id SET NOT NULL,
    ALTER COLUMN file_path SET NOT NULL,
    ALTER COLUMN role_code SET NOT NULL,
    ALTER COLUMN seq SET NOT NULL;

  -- 4) Replace PK if not already (document_id, file_path, role_code, seq)
  SELECT c.conname,
         array_agg(a.attname::text ORDER BY u.ord)
    INTO pk_name, pk_cols
  FROM pg_constraint c
  CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord)
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum
  WHERE c.conrelid = 'procedure_signature_slots'::regclass AND c.contype = 'p'
  GROUP BY c.conname;

  IF pk_cols = ARRAY['document_id', 'file_path', 'role_code', 'seq'] THEN
    RETURN;
  END IF;

  IF pk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE procedure_signature_slots DROP CONSTRAINT %I', pk_name);
  END IF;

  DROP INDEX IF EXISTS procedure_signature_slots_role_seq;
  CREATE UNIQUE INDEX IF NOT EXISTS procedure_signature_slots_file_role_seq
    ON procedure_signature_slots (document_id, file_path, role_code, seq);

  ALTER TABLE procedure_signature_slots
    ADD CONSTRAINT procedure_signature_slots_pkey
    PRIMARY KEY USING INDEX procedure_signature_slots_file_role_seq;
END $$;
