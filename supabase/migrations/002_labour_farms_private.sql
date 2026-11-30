-- Phase 2: farm archive, labour categories, worker private/bank/opening balance

ALTER TABLE farms ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE farms ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS labour_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, name)
);

ALTER TABLE workers ADD COLUMN IF NOT EXISTS labour_category_id UUID REFERENCES labour_categories(id) ON DELETE SET NULL;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS opening_balance_direction TEXT NOT NULL DEFAULT 'we_owe'
  CHECK (opening_balance_direction IN ('we_owe', 'worker_owes'));
ALTER TABLE workers ADD COLUMN IF NOT EXISTS opening_balance_date DATE;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS wage_effective_from DATE;

-- Encrypted / sensitive fields — ciphertext only in DB
CREATE TABLE IF NOT EXISTS worker_private (
  worker_id UUID PRIMARY KEY REFERENCES workers(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  aadhaar_cipher TEXT,
  aadhaar_last4 TEXT,
  pan_cipher TEXT,
  pan_last4 TEXT,
  aadhaar_doc_path TEXT,
  pan_doc_path TEXT,
  bank_holder_name TEXT,
  bank_account_cipher TEXT,
  bank_account_last4 TEXT,
  bank_ifsc TEXT,
  bank_name TEXT,
  bank_address TEXT,
  upi_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS worker_wage_rates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  worker_id UUID NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  daily_wage NUMERIC(12, 2) NOT NULL,
  effective_from DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (worker_id, effective_from)
);

ALTER TABLE attendance ADD COLUMN IF NOT EXISTS wage_rate NUMERIC(12, 2);

CREATE INDEX IF NOT EXISTS idx_labour_categories_owner ON labour_categories(owner_id);
CREATE INDEX IF NOT EXISTS idx_worker_private_owner ON worker_private(owner_id);
CREATE INDEX IF NOT EXISTS idx_farms_archived ON farms(owner_id, is_archived);

ALTER TABLE labour_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_private ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_wage_rates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members manage labour categories" ON labour_categories;
CREATE POLICY "Members manage labour categories"
  ON labour_categories FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (has_role(owner_id, ARRAY['owner', 'manager']::membership_role[]));

DROP POLICY IF EXISTS "Owner only worker private" ON worker_private;
CREATE POLICY "Owner only worker private"
  ON worker_private FOR ALL
  USING (has_role(owner_id, ARRAY['owner']::membership_role[]))
  WITH CHECK (has_role(owner_id, ARRAY['owner']::membership_role[]));

DROP POLICY IF EXISTS "Accountant can read bank for payroll" ON worker_private;
CREATE POLICY "Accountant can read bank for payroll"
  ON worker_private FOR SELECT
  USING (has_role(owner_id, ARRAY['owner', 'accountant']::membership_role[]));

DROP POLICY IF EXISTS "Members manage wage rates" ON worker_wage_rates;
CREATE POLICY "Members manage wage rates"
  ON worker_wage_rates FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = worker_wage_rates.worker_id AND is_business_member(w.owner_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workers w
      WHERE w.id = worker_wage_rates.worker_id
        AND has_role(w.owner_id, ARRAY['owner', 'manager']::membership_role[])
    )
  );

-- Seed default labour categories per business (idempotent-ish)
INSERT INTO labour_categories (owner_id, name)
SELECT o.id, c.name
FROM owners o
CROSS JOIN (VALUES ('Permanent'), ('Seasonal'), ('Harvesting')) AS c(name)
WHERE NOT EXISTS (
  SELECT 1 FROM labour_categories lc
  WHERE lc.owner_id = o.id AND lc.name = c.name
);
