-- Bind an admin account to a department and section (NULL/NULL = Pusat / non-departemen).
ALTER TABLE admins
  ADD COLUMN IF NOT EXISTS department_id integer REFERENCES departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS section_id integer REFERENCES sections(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS admins_department_section_idx ON admins (department_id, section_id);
