-- Phase 4: fertiliser diary

CREATE TABLE IF NOT EXISTS fertiliser_applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  applied_on DATE NOT NULL DEFAULT CURRENT_DATE,
  product_name TEXT,
  crop_plot TEXT,
  quantity NUMERIC(12, 3),
  unit TEXT,
  note TEXT,
  photo_path TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fertiliser_farm_date
  ON fertiliser_applications(farm_id, applied_on DESC);
CREATE INDEX IF NOT EXISTS idx_fertiliser_owner
  ON fertiliser_applications(owner_id, applied_on DESC);

ALTER TABLE fertiliser_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members manage fertiliser"
  ON fertiliser_applications FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (
    has_role(owner_id, ARRAY['owner', 'manager']::membership_role[])
  );
