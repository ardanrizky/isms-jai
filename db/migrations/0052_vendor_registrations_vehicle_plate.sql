-- 0052: optional vehicle plate number (nopol) for guest registrations.
ALTER TABLE vendor_registrations
  ADD COLUMN IF NOT EXISTS vehicle_plate TEXT;

