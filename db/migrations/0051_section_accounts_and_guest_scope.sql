-- 0051: role section, akun per departemen/section, dan penanda asal section pada kunjungan.
ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_role_check;
ALTER TABLE admins ADD CONSTRAINT admins_role_check
  CHECK (role IN ('ism_admin', 'lobby', 'security', 'approver', 'it', 'section'));

ALTER TABLE vendor_registrations
  ADD COLUMN IF NOT EXISTS department_id integer REFERENCES departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS section_id integer REFERENCES sections(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS guest_type varchar(20);

CREATE INDEX IF NOT EXISTS vendor_registrations_section_idx
  ON vendor_registrations (department_id, section_id);

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'vendor_registrations'::regclass
      AND conname = 'vendor_registrations_guest_type_check'
  ) THEN
    ALTER TABLE vendor_registrations ADD CONSTRAINT vendor_registrations_guest_type_check
      CHECK (guest_type IS NULL OR guest_type IN ('visitor', 'vendor', 'affiliate'));
  END IF;
END $$;

-- Akun yang sudah terikat ke departemen + section dari task 01 dijadikan role section.
UPDATE admins SET role = 'section'
WHERE role IN ('lobby', 'security') AND department_id IS NOT NULL AND section_id IS NOT NULL;

-- Akun per section (password unik per akun, ganti setelah login pertama).
INSERT INTO admins (username, email, password_hash, role, current_password, department_id, section_id)
SELECT v.username, NULL, v.password_hash, 'section', v.password, d.id, s.id
FROM (VALUES
  ('section.pga.ir', 'pga', 'ir', 'Sec#bzRMF6Xn', '$2b$10$cM455S.5ivLnzLH8WCy2NuGBRRL/upDbV6sdCLaaCjwwY6AKwO7rG'),
  ('section.pga.hr', 'pga', 'hr', 'Sec#KMxxyxLy', '$2b$10$/3Zo/IsEr/qDbVkW.f6HQu2JaB3LgiDXqx4PwaunzQm9lHXLDpfC.'),
  ('section.pga.qsa', 'pga', 'qsa', 'Sec#iBXz45ae', '$2b$10$r5KJxyVce7WDmqPvgHjuJ.17/Xwo.5Vtk7.AN0eb/RWShLKuxfw0O'),
  ('section.pga.purchs', 'pga', 'purchs', 'Sec#wWYaiMTJ', '$2b$10$Z0xg0iWFK64VPOzT8yvFNO4Py68LrtwvePuTCYUvL/zaDLE9BnjP6'),
  ('section.pga.gags', 'pga', 'gags', 'Sec#ux4x29sN', '$2b$10$gZanx5wfka7CENcJeqUu1.T4BEp0ztOhMJDSNktZ/wVYEF6pZTy2C'),
  ('section.fatp-exim.fatp', 'fatp-exim', 'fatp', 'Sec#NDvGBfmw', '$2b$10$VEbO9D.mSSmbNutxHSdK5eHd0Zt/Jh8s37C4ibdlvQqIMGdSfbG1.'),
  ('section.fatp-exim.exim', 'fatp-exim', 'exim', 'Sec#UfbfjC6A', '$2b$10$sLzDbGxfSkkMv3outURLI.acjhQZWVtrA4ChpgAr7eG3dli8fWbLy'),
  ('section.ppic.whs', 'ppic', 'whs', 'Sec#fUJrXXud', '$2b$10$RTgy4lC8fJHa2AAlxtJrheEO4xbnbsi4FeLpwFjjeHKDyK8gfAdgm'),
  ('section.ppic.ppc-ic', 'ppic', 'ppc-ic', 'Sec#MiLvXn2f', '$2b$10$nahLcj6We8VP1MTb3STjy.LEcYNhU0nsnrLSOPeS/Rf/nmex8PTU6'),
  ('section.produksi.trn', 'produksi', 'trn', 'Sec#VEMwrXwM', '$2b$10$n7rNEsCWo4Wc8MwAxvGZ3uwU5iaQ.C3/w2/Wbkecci1qyUIk8v.Qq'),
  ('section.produksi.psp', 'produksi', 'psp', 'Sec#FApEL6g5', '$2b$10$VOP9uXE.BNLTAjmfQM1ZluB/lJB8.mNBGtUWsZfnInIQPlcrYjdR6'),
  ('section.produksi.prod', 'produksi', 'prod', 'Sec#fHEsCwBW', '$2b$10$kpuZRLgpyHhW2EWvNOqt7eYXMX4N0N72WXPb43i2lAKRiFvyQtjm2'),
  ('section.pp-nys.it', 'pp-nys', 'it', 'Sec#aeJegkDj', '$2b$10$01GoXLOy0mFGEcw.TXIZRO7tw7Xin/Mp6F8LdFubVBVYIP9yTK9eW'),
  ('section.pp-nys.de', 'pp-nys', 'de', 'Sec#duxtants', '$2b$10$udyP84ArQrPVEjmKdzmuI.x8dAn8xrmJ4JITK1Hb6fePKRJainN8q'),
  ('section.pp-nys.nys-pp', 'pp-nys', 'nys-pp', 'Sec#mdcSrk3s', '$2b$10$mAkPD5roBmcBow/zr2i7iOWXAtZnWtM1S.j6BOI5Wk2PCQeUw8qp6'),
  ('section.me.pe', 'me', 'pe', 'Sec#BczZk2H9', '$2b$10$r4PMS5adQ61W04t7VzUtqe0yY7sm.PCvc7buht1EdD664CHXHrZqS'),
  ('section.me.pd', 'me', 'pd', 'Sec#GUByJsqy', '$2b$10$rEjWOST.ztIhvH2uhweoMuP9c8SmyvQgVyggseFxBLbe6/ezjPbRS'),
  ('section.me.mtc', 'me', 'mtc', 'Sec#km4JjHq4', '$2b$10$hClVId0rDGkmG26W0f8imOQPvUD.9jVkiqWQoL4dk041mTIF8Q5jq')
) AS v(username, dept_slug, section_slug, password, password_hash)
JOIN departments d ON d.slug = v.dept_slug
JOIN sections s ON s.department_id = d.id AND s.slug = v.section_slug
ON CONFLICT (username) DO NOTHING;
