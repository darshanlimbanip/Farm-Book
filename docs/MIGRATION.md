# Database migrations

## Fresh install

1. Create Supabase project.
2. Run `supabase/schema.sql` (baseline tables).
3. Run migrations `001` → `005` in `supabase/migrations/`.
4. Create storage buckets listed in `AUTH_CUTOVER.md`.

If login shows **permission denied for table owners**, run `005_grants.sql` alone in the SQL Editor.

## Existing project upgrade

1. Backup the database.
2. Run migrations in order (additive; income/expense rows map into `transactions` with unique `source_table,source_id`).
3. Reconcile:

```sql
-- Counts by owner
SELECT owner_id, COUNT(*) FROM income GROUP BY 1;
SELECT owner_id, COUNT(*) FROM transactions WHERE source_table = 'income' GROUP BY 1;

SELECT owner_id, COUNT(*) FROM expenses GROUP BY 1;
SELECT owner_id, COUNT(*) FROM transactions WHERE source_table = 'expenses' GROUP BY 1;
```

4. Do **not** drop `income` / `expenses` in this release.
5. Do **not** disable phone auth automatically.

## Rollback

Restore the pre-cutover backup. Application code for this branch expects memberships; roll back the app deploy together with the DB.
