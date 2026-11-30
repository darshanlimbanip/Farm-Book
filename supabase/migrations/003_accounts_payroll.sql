-- Phase 3: accounts, financial categories, transactions, payouts

CREATE TYPE transaction_type AS ENUM ('income', 'expense', 'transfer', 'reversal', 'adjustment');
CREATE TYPE financial_category_kind AS ENUM ('income', 'expense');

CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  opening_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  is_legacy_unassigned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, name)
);

CREATE TABLE IF NOT EXISTS financial_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  kind financial_category_kind NOT NULL,
  name TEXT NOT NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, kind, name)
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  type transaction_type NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  account_id UUID NOT NULL REFERENCES accounts(id),
  category_id UUID REFERENCES financial_categories(id),
  farm_id UUID REFERENCES farms(id) ON DELETE SET NULL,
  note TEXT,
  photo_url TEXT,
  created_by UUID REFERENCES auth.users(id),
  operation_id TEXT,
  reverses_id UUID REFERENCES transactions(id),
  source_table TEXT,
  source_id UUID,
  worker_id UUID REFERENCES workers(id) ON DELETE SET NULL,
  payroll_kind TEXT CHECK (payroll_kind IS NULL OR payroll_kind IN ('advance', 'payout')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, source_table, source_id),
  UNIQUE (owner_id, operation_id)
);

CREATE TABLE IF NOT EXISTS worker_ledger_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  worker_id UUID NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('opening', 'wage', 'advance', 'payout', 'adjustment')),
  amount NUMERIC(12, 2) NOT NULL,
  note TEXT,
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  attendance_id UUID REFERENCES attendance(id) ON DELETE SET NULL,
  operation_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, operation_id)
);

CREATE INDEX IF NOT EXISTS idx_accounts_owner ON accounts(owner_id);
CREATE INDEX IF NOT EXISTS idx_fin_cats_owner ON financial_categories(owner_id);
CREATE INDEX IF NOT EXISTS idx_transactions_owner_date ON transactions(owner_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_worker_date ON worker_ledger_entries(worker_id, date);

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_ledger_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members manage accounts"
  ON accounts FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (has_role(owner_id, ARRAY['owner', 'accountant']::membership_role[]));

CREATE POLICY "Members manage fin categories"
  ON financial_categories FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (has_role(owner_id, ARRAY['owner', 'accountant']::membership_role[]));

CREATE POLICY "Members manage transactions"
  ON transactions FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (has_role(owner_id, ARRAY['owner', 'accountant']::membership_role[]));

CREATE POLICY "Members manage ledger"
  ON worker_ledger_entries FOR ALL
  USING (is_business_member(owner_id))
  WITH CHECK (has_role(owner_id, ARRAY['owner', 'accountant']::membership_role[]));

-- Default accounts + categories per business
INSERT INTO accounts (owner_id, name, is_legacy_unassigned)
SELECT o.id, 'Unassigned legacy account', TRUE
FROM owners o
WHERE NOT EXISTS (
  SELECT 1 FROM accounts a WHERE a.owner_id = o.id AND a.is_legacy_unassigned
);

INSERT INTO accounts (owner_id, name)
SELECT o.id, 'Cash'
FROM owners o
WHERE NOT EXISTS (
  SELECT 1 FROM accounts a WHERE a.owner_id = o.id AND a.name = 'Cash'
);

INSERT INTO financial_categories (owner_id, kind, name)
SELECT o.id, k.kind::financial_category_kind, k.name
FROM owners o
CROSS JOIN (
  VALUES
    ('income', 'Pomegranate Payment'),
    ('income', 'Pankaj Namkin'),
    ('income', 'Pak Dhiran'),
    ('income', 'Other Income'),
    ('expense', 'Petrol'),
    ('expense', 'Labour'),
    ('expense', 'Bills'),
    ('expense', 'Fuel'),
    ('expense', 'Fertilizer'),
    ('expense', 'Seeds'),
    ('expense', 'Equipment'),
    ('expense', 'Other Labor'),
    ('expense', 'Misc')
) AS k(kind, name)
WHERE NOT EXISTS (
  SELECT 1 FROM financial_categories fc
  WHERE fc.owner_id = o.id AND fc.kind = k.kind::financial_category_kind AND fc.name = k.name
);

-- Migrate legacy income → transactions (resumable via unique source)
INSERT INTO transactions (
  owner_id, date, type, amount, account_id, category_id, farm_id, note, photo_url,
  source_table, source_id, created_at
)
SELECT
  i.owner_id,
  i.date,
  'income'::transaction_type,
  i.amount,
  a.id,
  (
    SELECT fc.id FROM financial_categories fc
    WHERE fc.owner_id = i.owner_id AND fc.kind = 'income'
      AND (fc.name = i.source_text OR fc.name = 'Other Income')
    ORDER BY CASE WHEN fc.name = i.source_text THEN 0 ELSE 1 END
    LIMIT 1
  ),
  i.farm_id,
  COALESCE(i.note, i.source_text),
  NULL,
  'income',
  i.id,
  i.created_at
FROM income i
JOIN accounts a ON a.owner_id = i.owner_id AND a.is_legacy_unassigned = TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM transactions t
  WHERE t.source_table = 'income' AND t.source_id = i.id
);

-- Migrate legacy expenses
INSERT INTO transactions (
  owner_id, date, type, amount, account_id, category_id, farm_id, note, photo_url,
  source_table, source_id, created_at
)
SELECT
  e.owner_id,
  e.date,
  'expense'::transaction_type,
  e.amount,
  a.id,
  (
    SELECT fc.id FROM financial_categories fc
    WHERE fc.owner_id = e.owner_id AND fc.kind = 'expense'
      AND fc.name = CASE e.category::text
        WHEN 'fuel' THEN 'Fuel'
        WHEN 'fertilizer' THEN 'Fertilizer'
        WHEN 'seeds' THEN 'Seeds'
        WHEN 'equipment' THEN 'Equipment'
        WHEN 'labor_other' THEN 'Other Labor'
        ELSE 'Misc'
      END
    LIMIT 1
  ),
  e.farm_id,
  e.note,
  e.photo_url,
  'expenses',
  e.id,
  e.created_at
FROM expenses e
JOIN accounts a ON a.owner_id = e.owner_id AND a.is_legacy_unassigned = TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM transactions t
  WHERE t.source_table = 'expenses' AND t.source_id = e.id
);
