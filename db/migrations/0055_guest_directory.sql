-- 0055: direktori perusahaan dan tamu untuk autocomplete.
-- Sumber saran autocomplete tidak lagi hanya baris kunjungan aktif: data
-- perusahaan, tamu utama, dan anggota rombongan disimpan di tabel direktori,
-- sehingga saran tetap ada walaupun pendaftaran kunjungan dihapus.
-- Isi awal diambil dari data kunjungan yang sudah ada. Aman dijalankan ulang.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS guest_companies (
  name_key text PRIMARY KEY,
  name character varying(255) NOT NULL,
  visits integer NOT NULL DEFAULT 0,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_visit_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guest_people (
  person_key text PRIMARY KEY,
  name character varying(255) NOT NULL,
  id_card character varying(255) NOT NULL DEFAULT '-',
  company_remark character varying(255) NOT NULL DEFAULT '-',
  pic_jai character varying(255) NOT NULL DEFAULT '-',
  vehicle_plate character varying(50),
  visits integer NOT NULL DEFAULT 0,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_visit_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS guest_companies_name_lower_idx
  ON guest_companies (lower(name));
CREATE INDEX IF NOT EXISTS guest_companies_name_trgm_idx
  ON guest_companies USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS guest_people_name_lower_idx
  ON guest_people (lower(name));
CREATE INDEX IF NOT EXISTS guest_people_name_trgm_idx
  ON guest_people USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS guest_people_id_card_trgm_idx
  ON guest_people USING gin (id_card gin_trgm_ops);

-- Isi awal direktori perusahaan dari kunjungan yang sudah tercatat.
INSERT INTO guest_companies (name_key, name, visits, first_seen_at, last_visit_at)
SELECT lower(trim(company_remark)),
       (array_agg(trim(company_remark) ORDER BY registered_at DESC, id DESC))[1],
       count(*)::int,
       min(registered_at),
       max(registered_at)
FROM vendor_registrations
WHERE company_remark IS NOT NULL AND trim(company_remark) NOT IN ('', '-')
GROUP BY lower(trim(company_remark))
ON CONFLICT (name_key) DO UPDATE SET
  name = EXCLUDED.name,
  visits = GREATEST(guest_companies.visits, EXCLUDED.visits),
  first_seen_at = LEAST(guest_companies.first_seen_at, EXCLUDED.first_seen_at),
  last_visit_at = GREATEST(guest_companies.last_visit_at, EXCLUDED.last_visit_at);

-- Isi awal direktori tamu (tamu utama + anggota rombongan).
WITH people AS (
  SELECT full_name AS name, id_card, company_remark, pic_jai, vehicle_plate, registered_at
  FROM vendor_registrations
  WHERE full_name IS NOT NULL AND trim(full_name) <> ''
  UNION ALL
  SELECT c.name, c.id_no, vr.company_remark, vr.pic_jai, vr.vehicle_plate, vr.registered_at
  FROM registration_ids c
  JOIN vendor_registrations vr ON vr.id = c.registration_id
  WHERE c.name IS NOT NULL AND trim(c.name) <> ''
)
INSERT INTO guest_people (person_key, name, id_card, company_remark, pic_jai, vehicle_plate, visits, first_seen_at, last_visit_at)
SELECT lower(trim(name)) || '|' || lower(COALESCE(NULLIF(trim(id_card), ''), '-')),
       (array_agg(trim(name) ORDER BY registered_at DESC))[1],
       (array_agg(COALESCE(NULLIF(trim(id_card), ''), '-') ORDER BY registered_at DESC))[1],
       (array_agg(COALESCE(NULLIF(trim(company_remark), ''), '-') ORDER BY registered_at DESC))[1],
       (array_agg(COALESCE(NULLIF(trim(pic_jai), ''), '-') ORDER BY registered_at DESC))[1],
       (array_agg(vehicle_plate ORDER BY registered_at DESC) FILTER (WHERE vehicle_plate IS NOT NULL))[1],
       count(*)::int,
       min(registered_at),
       max(registered_at)
FROM people
GROUP BY lower(trim(name)) || '|' || lower(COALESCE(NULLIF(trim(id_card), ''), '-'))
ON CONFLICT (person_key) DO UPDATE SET
  name = EXCLUDED.name,
  id_card = EXCLUDED.id_card,
  company_remark = EXCLUDED.company_remark,
  pic_jai = EXCLUDED.pic_jai,
  vehicle_plate = COALESCE(EXCLUDED.vehicle_plate, guest_people.vehicle_plate),
  visits = GREATEST(guest_people.visits, EXCLUDED.visits),
  first_seen_at = LEAST(guest_people.first_seen_at, EXCLUDED.first_seen_at),
  last_visit_at = GREATEST(guest_people.last_visit_at, EXCLUDED.last_visit_at);

-- Simpan otomatis setiap kunjungan baru ke direktori. DELETE tidak menyentuh
-- direktori, sehingga saran tetap tersedia setelah pendaftaran dihapus.
CREATE OR REPLACE FUNCTION sync_guest_directory_from_registration() RETURNS trigger AS $$
DECLARE
  v_visits integer := CASE WHEN TG_OP = 'INSERT' THEN 1 ELSE 0 END;
  v_company text := NULLIF(trim(NEW.company_remark), '');
  v_name text := NULLIF(trim(NEW.full_name), '');
  v_id text := COALESCE(NULLIF(trim(NEW.id_card), ''), '-');
  v_pic text := COALESCE(NULLIF(trim(NEW.pic_jai), ''), '-');
  v_at timestamptz := COALESCE(NEW.registered_at, now());
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.full_name IS NOT DISTINCT FROM OLD.full_name
     AND NEW.id_card IS NOT DISTINCT FROM OLD.id_card
     AND NEW.company_remark IS NOT DISTINCT FROM OLD.company_remark
     AND NEW.pic_jai IS NOT DISTINCT FROM OLD.pic_jai
     AND NEW.vehicle_plate IS NOT DISTINCT FROM OLD.vehicle_plate THEN
    RETURN NEW;
  END IF;

  IF v_company IS NOT NULL AND v_company <> '-' THEN
    INSERT INTO guest_companies (name_key, name, visits, first_seen_at, last_visit_at)
    VALUES (lower(v_company), v_company, GREATEST(v_visits, 1), v_at, v_at)
    ON CONFLICT (name_key) DO UPDATE SET
      name = EXCLUDED.name,
      visits = guest_companies.visits + v_visits,
      first_seen_at = LEAST(guest_companies.first_seen_at, EXCLUDED.first_seen_at),
      last_visit_at = GREATEST(guest_companies.last_visit_at, EXCLUDED.last_visit_at);
  END IF;

  IF v_name IS NOT NULL THEN
    INSERT INTO guest_people (person_key, name, id_card, company_remark, pic_jai, vehicle_plate, visits, first_seen_at, last_visit_at)
    VALUES (lower(v_name) || '|' || lower(v_id), v_name, v_id, COALESCE(v_company, '-'), v_pic, NEW.vehicle_plate, GREATEST(v_visits, 1), v_at, v_at)
    ON CONFLICT (person_key) DO UPDATE SET
      name = EXCLUDED.name,
      id_card = EXCLUDED.id_card,
      company_remark = CASE WHEN EXCLUDED.company_remark <> '-' THEN EXCLUDED.company_remark ELSE guest_people.company_remark END,
      pic_jai = CASE WHEN EXCLUDED.pic_jai <> '-' THEN EXCLUDED.pic_jai ELSE guest_people.pic_jai END,
      vehicle_plate = COALESCE(EXCLUDED.vehicle_plate, guest_people.vehicle_plate),
      visits = guest_people.visits + v_visits,
      first_seen_at = LEAST(guest_people.first_seen_at, EXCLUDED.first_seen_at),
      last_visit_at = GREATEST(guest_people.last_visit_at, EXCLUDED.last_visit_at);
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION sync_guest_directory_from_companion() RETURNS trigger AS $$
DECLARE
  v_company text;
  v_pic text;
  v_plate varchar(50);
  v_at timestamptz;
  v_name text := NULLIF(trim(NEW.name), '');
  v_id text := COALESCE(NULLIF(trim(NEW.id_no), ''), '-');
BEGIN
  IF v_name IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT NULLIF(trim(company_remark), ''), COALESCE(NULLIF(trim(pic_jai), ''), '-'), vehicle_plate, COALESCE(registered_at, now())
    INTO v_company, v_pic, v_plate, v_at
  FROM vendor_registrations
  WHERE id = NEW.registration_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  INSERT INTO guest_people (person_key, name, id_card, company_remark, pic_jai, vehicle_plate, visits, first_seen_at, last_visit_at)
  VALUES (lower(v_name) || '|' || lower(v_id), v_name, v_id, COALESCE(v_company, '-'), v_pic, v_plate, 1, v_at, v_at)
  ON CONFLICT (person_key) DO UPDATE SET
    name = EXCLUDED.name,
    id_card = EXCLUDED.id_card,
    company_remark = CASE WHEN EXCLUDED.company_remark <> '-' THEN EXCLUDED.company_remark ELSE guest_people.company_remark END,
    pic_jai = CASE WHEN EXCLUDED.pic_jai <> '-' THEN EXCLUDED.pic_jai ELSE guest_people.pic_jai END,
    vehicle_plate = COALESCE(EXCLUDED.vehicle_plate, guest_people.vehicle_plate),
    visits = guest_people.visits + 1,
    first_seen_at = LEAST(guest_people.first_seen_at, EXCLUDED.first_seen_at),
    last_visit_at = GREATEST(guest_people.last_visit_at, EXCLUDED.last_visit_at);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS vendor_registrations_guest_directory ON vendor_registrations;
CREATE TRIGGER vendor_registrations_guest_directory
AFTER INSERT OR UPDATE ON vendor_registrations
FOR EACH ROW EXECUTE FUNCTION sync_guest_directory_from_registration();

DROP TRIGGER IF EXISTS registration_ids_guest_directory ON registration_ids;
CREATE TRIGGER registration_ids_guest_directory
AFTER INSERT ON registration_ids
FOR EACH ROW EXECUTE FUNCTION sync_guest_directory_from_companion();
