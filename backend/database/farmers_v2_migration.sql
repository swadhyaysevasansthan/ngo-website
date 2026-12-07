-- Farmers Module v2 Migration
-- Adds structured location, farm/livestock/certification fields, crops JSONB,
-- and missing Cloudinary public_id columns.

ALTER TABLE farmers
  ADD COLUMN IF NOT EXISTS profile_image_public_id TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_public_id TEXT,
  ADD COLUMN IF NOT EXISTS state VARCHAR(100),
  ADD COLUMN IF NOT EXISTS district VARCHAR(100),
  ADD COLUMN IF NOT EXISTS block VARCHAR(100),
  ADD COLUMN IF NOT EXISTS village VARCHAR(150),
  ADD COLUMN IF NOT EXISTS village_area_type VARCHAR(100),
  ADD COLUMN IF NOT EXISTS land_area VARCHAR(100),
  ADD COLUMN IF NOT EXISTS desi_cow_count VARCHAR(255),
  ADD COLUMN IF NOT EXISTS is_cow_based BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS certification_status VARCHAR(30) DEFAULT 'no',
  ADD COLUMN IF NOT EXISTS certificate_issued_by VARCHAR(255),
  ADD COLUMN IF NOT EXISTS farming_since VARCHAR(100),
  ADD COLUMN IF NOT EXISTS crops JSONB DEFAULT '[]';

-- Indexes for filtering on public directory
CREATE INDEX IF NOT EXISTS idx_farmers_state ON farmers (state);
CREATE INDEX IF NOT EXISTS idx_farmers_is_cow_based ON farmers (is_cow_based);
CREATE INDEX IF NOT EXISTS idx_farmers_certification_status ON farmers (certification_status);
CREATE INDEX IF NOT EXISTS idx_farmers_crops_gin ON farmers USING GIN (crops);
