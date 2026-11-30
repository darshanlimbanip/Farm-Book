# Farm Book

Mobile-first PWA for Gujarati farm owners: farms, labour, attendance, payroll, accounts, fertiliser diary.

## Stack

Next.js 14, TypeScript, Tailwind, Supabase Auth/Postgres/Storage, next-intl (gu/en), IndexedDB offline queue.

## Setup

```bash
npm install
cp .env.example .env.local
# fill Supabase URL, anon key, SITE_URL, WORKER_DATA_ENCRYPTION_KEY
```

### Database

1. Run [`supabase/schema.sql`](supabase/schema.sql) for a fresh project.
2. Run migrations in order under [`supabase/migrations/`](supabase/migrations/).
3. Follow [`docs/AUTH_CUTOVER.md`](docs/AUTH_CUTOVER.md) for Auth URLs, SMTP, buckets.
4. See [`docs/MIGRATION.md`](docs/MIGRATION.md) for upgrades.

### Develop

```bash
npm run dev
```

### Verify

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Auth

Email/password signup and login. Device PIN is optional and stored locally per user. Roles: Owner, Manager, Accountant via `memberships`.

## Offline

Attendance (and fertiliser drafts when queued) sync via IndexedDB scoped to the signed-in user/business. Money, bank, and private docs require online.
