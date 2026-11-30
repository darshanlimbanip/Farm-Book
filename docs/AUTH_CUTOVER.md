# Auth cutover guide (Farm Book V2)

## What changed

- Phone OTP and development OTP bypass are removed.
- Sign up / Log in use email + password via Supabase Auth.
- `owners.id` remains the **business** identifier.
- `memberships` links `auth.users` to a business with roles: Owner, Manager, Accountant.
- Public signup creates a new business + Owner membership.
- Accepting an email invitation joins that business (no duplicate business).

## Supabase dashboard setup

1. **Authentication → Providers → Email**: enable Email. Configure confirm email as desired.
2. **SMTP** (recommended for production): Authentication → Settings → SMTP.
3. **URL configuration**:
   - Site URL: your production origin (e.g. `https://farm-book.vercel.app`)
   - Redirect URLs allowlist:
     - `http://localhost:3000/auth/callback`
     - `http://localhost:3000/auth/reset-password`
     - `https://YOUR_DOMAIN/auth/callback`
     - `https://YOUR_DOMAIN/auth/reset-password`
4. Set app env:
   ```
   NEXT_PUBLIC_SITE_URL=https://YOUR_DOMAIN
   WORKER_DATA_ENCRYPTION_KEY=<32+ character secret>
   ```
5. Run migrations in order:
   - `supabase/migrations/001_memberships_auth.sql`
   - `supabase/migrations/002_labour_farms_private.sql`
   - `supabase/migrations/003_accounts_payroll.sql`
   - `supabase/migrations/004_fertiliser.sql`
6. Storage buckets:
   - `worker-photos` (public or signed)
   - `receipt-photos`
   - `fertiliser-photos` (private)
   - `worker-private-docs` (private; Owner-only policies)

## Phone → email bind (existing owners)

Do **not** auto-disable phone provider until verified.

1. Take a DB backup.
2. Verify the owner in person / via known phone.
3. In Supabase Auth, attach email to the same `auth.users` row (Admin API `updateUserById`) or use a trusted support flow.
4. Confirm email, set password, test login.
5. Update `owners.email`, ensure `memberships` row exists (`user_id = owners.id`, `business_id = owners.id`, role Owner) — migration 001 backfills this.
6. Resolve duplicate-email conflicts manually before binding.
7. Only then disable Phone provider if desired.

## Rollback

1. Restore DB backup taken before migrations.
2. Redeploy previous app revision.
3. Re-enable Phone provider if it was disabled.
4. Keep synthetic `@farmbook.local` accounts out of production.

## Roles

| Role | Access |
|------|--------|
| Owner | Everything; invites; private worker docs |
| Manager | Farms, labour, attendance, fertiliser |
| Accountant | Accounts, payroll, bank details (read) |

Last Owner cannot be revoked.
