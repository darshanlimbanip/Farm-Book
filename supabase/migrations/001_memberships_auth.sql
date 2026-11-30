-- Phase 1: memberships, invitations, nullable phone, membership-based RLS
-- Additive / safe to re-run memberships backfill

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Owners: phone optional, email optional
ALTER TABLE owners ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE owners ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE owners ADD COLUMN IF NOT EXISTS default_farm_id UUID REFERENCES farms(id) ON DELETE SET NULL;

CREATE TYPE membership_role AS ENUM ('owner', 'manager', 'accountant');
CREATE TYPE membership_status AS ENUM ('active', 'invited', 'revoked');

CREATE TABLE IF NOT EXISTS memberships (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  role membership_role NOT NULL DEFAULT 'owner',
  status membership_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, business_id)
);

CREATE TABLE IF NOT EXISTS invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role membership_role NOT NULL DEFAULT 'manager',
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, email)
);

CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_business ON memberships(business_id);
CREATE INDEX IF NOT EXISTS idx_invitations_token ON invitations(token);
CREATE INDEX IF NOT EXISTS idx_invitations_email ON invitations(email);

-- Backfill: existing owners become Owner members of their own business
INSERT INTO memberships (user_id, business_id, role, status)
SELECT o.id, o.id, 'owner'::membership_role, 'active'::membership_status
FROM owners o
WHERE NOT EXISTS (
  SELECT 1 FROM memberships m
  WHERE m.user_id = o.id AND m.business_id = o.id
);

-- Helpers
CREATE OR REPLACE FUNCTION public.is_business_member(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.business_id = p_business_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(p_business_id UUID, p_roles membership_role[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.business_id = p_business_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
      AND m.role = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.current_business_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.business_id FROM memberships m
  WHERE m.user_id = auth.uid() AND m.status = 'active';
$$;

-- RLS: memberships / invitations
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own memberships" ON memberships;
CREATE POLICY "Users can view own memberships"
  ON memberships FOR SELECT
  USING (user_id = auth.uid() OR is_business_member(business_id));

DROP POLICY IF EXISTS "Owners manage memberships" ON memberships;
CREATE POLICY "Owners manage memberships"
  ON memberships FOR ALL
  USING (has_role(business_id, ARRAY['owner']::membership_role[]))
  WITH CHECK (has_role(business_id, ARRAY['owner']::membership_role[]));

DROP POLICY IF EXISTS "Users can insert own owner membership on signup" ON memberships;
CREATE POLICY "Users can insert own owner membership on signup"
  ON memberships FOR INSERT
  WITH CHECK (user_id = auth.uid() AND role = 'owner' AND status = 'active');

DROP POLICY IF EXISTS "Owners manage invitations" ON invitations;
CREATE POLICY "Owners manage invitations"
  ON invitations FOR ALL
  USING (has_role(business_id, ARRAY['owner']::membership_role[]))
  WITH CHECK (has_role(business_id, ARRAY['owner']::membership_role[]));

DROP POLICY IF EXISTS "Invitee can read own invitation" ON invitations;
CREATE POLICY "Invitee can read own invitation"
  ON invitations FOR SELECT
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Replace owners policies for membership access
DROP POLICY IF EXISTS "Users can view own owner record" ON owners;
DROP POLICY IF EXISTS "Users can insert own owner record" ON owners;
DROP POLICY IF EXISTS "Users can update own owner record" ON owners;

CREATE POLICY "Members can view business"
  ON owners FOR SELECT
  USING (is_business_member(id) OR id = auth.uid());

CREATE POLICY "Users can create business on signup"
  ON owners FOR INSERT
  WITH CHECK (id = auth.uid());

CREATE POLICY "Owners can update business"
  ON owners FOR UPDATE
  USING (has_role(id, ARRAY['owner']::membership_role[]) OR id = auth.uid());

-- Farms / workers / expenses / income: membership instead of auth.uid() = owner_id
DROP POLICY IF EXISTS "Owners can manage own farms" ON farms;
CREATE POLICY "Members manage farms"
  ON farms FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (
    has_role(owner_id, ARRAY['owner', 'manager']::membership_role[])
  );

DROP POLICY IF EXISTS "Owners can manage own workers" ON workers;
CREATE POLICY "Members manage workers"
  ON workers FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (
    has_role(owner_id, ARRAY['owner', 'manager']::membership_role[])
  );

DROP POLICY IF EXISTS "Owners can manage worker farm assignments" ON worker_farm_assignments;
CREATE POLICY "Members manage worker farm assignments"
  ON worker_farm_assignments FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = worker_farm_assignments.worker_id
        AND is_business_member(w.owner_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = worker_farm_assignments.worker_id
        AND has_role(w.owner_id, ARRAY['owner', 'manager']::membership_role[])
    )
  );

DROP POLICY IF EXISTS "Owners can manage attendance for own workers" ON attendance;
CREATE POLICY "Members manage attendance"
  ON attendance FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = attendance.worker_id AND is_business_member(w.owner_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = attendance.worker_id
        AND has_role(w.owner_id, ARRAY['owner', 'manager']::membership_role[])
    )
  );

DROP POLICY IF EXISTS "Owners can manage advances for own workers" ON advances;
CREATE POLICY "Members manage advances"
  ON advances FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = advances.worker_id AND is_business_member(w.owner_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = advances.worker_id
        AND has_role(w.owner_id, ARRAY['owner', 'accountant']::membership_role[])
    )
  );

DROP POLICY IF EXISTS "Owners can manage own expenses" ON expenses;
CREATE POLICY "Members manage expenses"
  ON expenses FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (
    has_role(owner_id, ARRAY['owner', 'accountant']::membership_role[])
  );

DROP POLICY IF EXISTS "Owners can manage own income" ON income;
CREATE POLICY "Members manage income"
  ON income FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (
    has_role(owner_id, ARRAY['owner', 'accountant']::membership_role[])
  );
