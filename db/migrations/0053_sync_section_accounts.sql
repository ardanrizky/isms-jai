-- 0053: synchronize official departments, sections, and section accounts
-- and set unified password ('section123') for all accounts with role 'section'.

-- 1. Ensure official departments exist with matching slugs/names.
INSERT INTO departments (name, slug)
VALUES
  ('PGA', 'pga'),
  ('FATP - EXIM', 'fatp-exim'),
  ('PPIC', 'ppic'),
  ('QA', 'qa'),
  ('PRODUKSI', 'produksi'),
  ('PP - NYS', 'pp-nys'),
  ('ME', 'me')
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name;

-- 2. Ensure official sub-sections exist under each department (QA stands alone without sub-sections).
INSERT INTO sections (department_id, name, slug)
SELECT d.id, v.sec_name, v.sec_slug
FROM (VALUES
  ('pga', 'GAGS', 'gags'),
  ('pga', 'PURCH', 'purch'),
  ('pga', 'IR', 'ir'),
  ('pga', 'HR', 'hr'),
  ('pga', 'QSA', 'qsa'),
  ('fatp-exim', 'EXIM', 'exim'),
  ('fatp-exim', 'FATP', 'fatp'),
  ('ppic', 'WHS', 'whs'),
  ('ppic', 'PPC-IC', 'ppc-ic'),
  ('produksi', 'TRN', 'trn'),
  ('produksi', 'PSP', 'psp'),
  ('produksi', 'PROD', 'prod'),
  ('pp-nys', 'IT', 'it'),
  ('pp-nys', 'DE', 'de'),
  ('pp-nys', 'NYS - PP', 'nys-pp'),
  ('me', 'PE', 'pe'),
  ('me', 'PD', 'pd'),
  ('me', 'MTC', 'mtc')
) AS v(dept_slug, sec_name, sec_slug)
JOIN departments d ON d.slug = v.dept_slug
ON CONFLICT (department_id, slug) DO UPDATE SET name = EXCLUDED.name;

-- 3. Align legacy typo username section.pga.purchs -> section.pga.purch if present.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM admins WHERE username = 'section.pga.purchs') THEN
    IF NOT EXISTS (SELECT 1 FROM admins WHERE username = 'section.pga.purch') THEN
      UPDATE admins SET username = 'section.pga.purch' WHERE username = 'section.pga.purchs';
    ELSE
      DELETE FROM admins WHERE username = 'section.pga.purchs';
    END IF;
  END IF;
END $$;

-- 4. Upsert all 18 sub-section accounts bound to their department + section.
INSERT INTO admins (username, email, password_hash, role, current_password, department_id, section_id)
SELECT
  v.username,
  NULL,
  '$2b$10$OrGOMqcFFEEckrISJhYPS.Nd7Y48Xgv6N60yXGSG5j.jGorrmvExK',
  'section',
  'section123',
  d.id,
  s.id
FROM (VALUES
  ('section.pga.gags', 'pga', 'gags'),
  ('section.pga.purch', 'pga', 'purch'),
  ('section.pga.ir', 'pga', 'ir'),
  ('section.pga.hr', 'pga', 'hr'),
  ('section.pga.qsa', 'pga', 'qsa'),
  ('section.fatp-exim.exim', 'fatp-exim', 'exim'),
  ('section.fatp-exim.fatp', 'fatp-exim', 'fatp'),
  ('section.ppic.whs', 'ppic', 'whs'),
  ('section.ppic.ppc-ic', 'ppic', 'ppc-ic'),
  ('section.produksi.trn', 'produksi', 'trn'),
  ('section.produksi.psp', 'produksi', 'psp'),
  ('section.produksi.prod', 'produksi', 'prod'),
  ('section.pp-nys.it', 'pp-nys', 'it'),
  ('section.pp-nys.de', 'pp-nys', 'de'),
  ('section.pp-nys.nys-pp', 'pp-nys', 'nys-pp'),
  ('section.me.pe', 'me', 'pe'),
  ('section.me.pd', 'me', 'pd'),
  ('section.me.mtc', 'me', 'mtc')
) AS v(username, dept_slug, section_slug)
JOIN departments d ON d.slug = v.dept_slug
JOIN sections s ON s.department_id = d.id AND s.slug = v.section_slug
ON CONFLICT (username) DO UPDATE
SET role = 'section',
    department_id = EXCLUDED.department_id,
    section_id = EXCLUDED.section_id;

-- 5. Upsert department-level account for QA (no sub-sections: section_id = NULL).
INSERT INTO admins (username, email, password_hash, role, current_password, department_id, section_id)
SELECT
  'section.qa',
  NULL,
  '$2b$10$OrGOMqcFFEEckrISJhYPS.Nd7Y48Xgv6N60yXGSG5j.jGorrmvExK',
  'section',
  'section123',
  d.id,
  NULL
FROM departments d
WHERE d.slug = 'qa'
ON CONFLICT (username) DO UPDATE
SET role = 'section',
    department_id = EXCLUDED.department_id,
    section_id = NULL;

-- 6. Unify password for ALL section accounts to 'section123'.
UPDATE admins
SET password_hash = '$2b$10$OrGOMqcFFEEckrISJhYPS.Nd7Y48Xgv6N60yXGSG5j.jGorrmvExK',
    current_password = 'section123'
WHERE role = 'section';

