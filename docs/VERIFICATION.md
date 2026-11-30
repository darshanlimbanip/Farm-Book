# Verification report — feat/farm-book-v2

## Automated (run locally)

| Check | Result |
|-------|--------|
| `npm run lint` | Pass |
| `npm run typecheck` | Pass |
| `npm test` | Pass (6 tests: settlement + roles) |
| `npm run build` | Pass |

## Manual / owner still required

1. Run SQL migrations `001`–`004` on Supabase.
2. Configure Email auth, Site URL, redirect allowlist (see `AUTH_CUTOVER.md`).
3. Create storage buckets: `worker-photos`, `receipt-photos`, `fertiliser-photos`, `worker-private-docs`.
4. Set `WORKER_DATA_ENCRYPTION_KEY` and `NEXT_PUBLIC_SITE_URL` in `.env.local`.
5. Smoke: signup → email confirm (if enabled) → login → all nine menu items in `gu` and `en`.
6. Smoke: bank dialog on new worker, archive farm, offline attendance mark + reconnect sync.
7. Smoke: logout with pending queue clears IndexedDB; second user cannot replay prior queue.
8. Phone→email bind for legacy owners — manual, documented; phone provider not auto-disabled.
9. Lighthouse / PWA installability on production build after icons are present.

## Not dropped

- Legacy `income` / `expenses` tables retained.
- Production phone sign-in not disabled by this branch.
