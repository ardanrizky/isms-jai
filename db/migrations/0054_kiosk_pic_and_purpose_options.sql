-- 0054: master dropdown options for Security guest registration (PIC JAI & Purpose).
-- Empty by default; managed strictly by Admin ISMS from /kelola-pic-tujuan.

CREATE TABLE IF NOT EXISTS kiosk_guest_options (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category varchar(20) NOT NULL CHECK (category IN ('pic', 'purpose')),
  label varchar(200) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by varchar(100)
);

CREATE UNIQUE INDEX IF NOT EXISTS kiosk_guest_options_category_label_uidx
  ON kiosk_guest_options (category, lower(trim(label)));

CREATE INDEX IF NOT EXISTS kiosk_guest_options_category_idx
  ON kiosk_guest_options (category, lower(label));

