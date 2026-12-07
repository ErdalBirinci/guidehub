# Deployment guide

## Topology

A single Next.js 15 Node server plus PostgreSQL. The app uses server actions and route handlers, so it needs a long-running Node process (not a static export).

```
Internet → TLS reverse proxy / CDN → Next.js (next start, 127.0.0.1:3000) → PostgreSQL
                                                             └→ storage/ (documents)
```

## 1. Prerequisites

- Node.js 20.9+
- PostgreSQL 15+ (managed service recommended)
- A volume for uploaded documents, or an object-storage adapter (see “Storage”)
- Resend account for transactional email
- Off-instance backups for PostgreSQL and `storage/`

## 2. Environment

Copy `.env.example` and set at minimum:

```
DATABASE_URL="postgresql://user:pass@host:5432/guidehub?schema=public&sslmode=require"
APP_URL="https://www.guidehub.fi"
SESSION_SECRET="<48+ random bytes, base64url>"
FILE_URL_SECRET="<48+ random bytes, base64url>"
RESEND_API_KEY="re_..."
EMAIL_FROM="GuideHub <no-reply@guidehub.fi>"
```

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Never reuse the development values. Rotating `SESSION_SECRET` is currently free of side effects (sessions are database-backed and do not depend on it); rotating `FILE_URL_SECRET` invalidates outstanding signed file links only.

## 3. Database

```bash
npm ci
npx prisma migrate deploy
npm run db:seed          # reference data only: countries, cities, languages,
                         # expertise, plans, promotion and platform settings
```

`prisma migrate deploy` is the only migration command for production. `db:migrate` is for development and creates new migration files.

`npm run db:seed` is the production-safe stage: it only upserts reference data and never creates accounts. Re-running it is safe and leaves existing rows and settings untouched. **Never run `npm run db:seed:demo` against production** — that stage adds demo guides, agencies, listings, messages and reviews, and is intended for local development or a separate evaluation database.

## 4. Build and run

```bash
npm run build
npm start          # binds 127.0.0.1:3000
```

Run under a process supervisor (systemd, Docker, PM2, or the platform's runner) with:

- `NODE_ENV=production`
- a writable directory for `storage/`
- graceful restart support; sessions survive restarts because they are in PostgreSQL

Health check: `GET /api/health` returns `200 {"status":"ok","database":"up"}` when the database responds, `503` otherwise. Point the load balancer at it; do not use `/` because it redirects by locale.

## 5. Reverse proxy

Terminate TLS at the proxy and forward `Host`, `X-Forwarded-For` and `X-Forwarded-Proto`. The app relies on `X-Forwarded-For` for rate limiting. The app sends HSTS itself; keep it enabled at the proxy too. Add a CSP there or in middleware before launch (see `docs/SECURITY.md`).

Server action body limit is 8 MB (`next.config.ts`); keep the proxy limit at least as high. Set request timeouts of 30–60 seconds.

## 6. Storage

Documents are written to `storage/` and served through `/api/files/[id]`, never from `public/`. Requirements:

- persistent volume mounted at the application's `storage/` path;
- include it in backups;
- restrict filesystem permissions to the app user.

For multi-instance deployments set `STORAGE_DRIVER=s3` with the `S3_*` variables, or `STORAGE_DRIVER=vercel-blob` with a connected Vercel Blob store; `src/lib/files.ts` supports S3-compatible buckets (AWS S3, Cloudflare R2, B2, MinIO) and keeps the same authorization checks. Do not make the bucket public: files are streamed only after the ownership/signature check. Vercel requires this because its functions have an ephemeral filesystem; see `docs/VERCEL.md`.

## 7. Email

With `RESEND_API_KEY` set, transactional email is sent through Resend. Verify the sending domain (SPF, DKIM, DMARC) first. Without a key, messages are written to `EmailOutbox` and verification/reset links are logged **only in development**; production users would not receive mail. Monitor the outbox and failed sends.

## 8. Billing status

Stripe is **not implemented**. The schema, plan entitlements and billing screens exist, but no charge is created, no webhook is handled and no payment is simulated. The billing screen explicitly states that payment processing is not configured.

Before enabling paid plans:

1. Create Stripe products/prices for the plans in `SubscriptionPlan`.
2. Add Checkout/Billing Portal routes.
3. Implement the webhook with signature verification, idempotency and event replay handling.
4. Map subscription status to entitlements server-side; never trust the client.
5. Test upgrades, downgrades, failed payments, grace periods and cancellation in Stripe test mode.
6. Update the pricing page and terms with the real collection mechanism.

Commission collection is configured as `manual_invoice` and recorded in `CommissionLedgerEntry`. No money movement is implemented; do not describe it as automated.

## 9. Scheduled work

There is no job runner in the app. Required periodic tasks:

| Task | Suggested cadence | Notes |
| --- | --- | --- |
| Expire offers past `expiresAt` | hourly | `offerIsExpired` already hides actions; a job should set `EXPIRED` and notify |
| Auto-complete stale assignments | daily | `assignments.autoCompleteAfterDays` setting exists |
| Message/audit retention | daily | see `docs/GDPR.md` |
| Subscription renewal / grace handling | daily | only relevant once billing is live |
| Saved-search match alerts | hourly/daily | `npm run jobs:saved-search-alerts` |
| Verification document expiry | daily | `npm run jobs:expire-verifications` |
| Backup verification | daily | restore test monthly |

Implement these as SQL/cron jobs or a separate worker using the same database. Do not add them to request handlers. The two scripts are safe to re-run: saved-search alerts keep a cursor in `PlatformSetting`, and expiry only matches documents that are still approved. Neither sends email; run them behind a worker if email notifications are required.

## 10. Backups and recovery

- PostgreSQL: point-in-time recovery or daily snapshots, encrypted, tested restores. `npm run db:backup` writes a custom-format archive to `backups/` (keeps 14 by default; set `BACKUP_DIR`/`BACKUP_KEEP`). It requires `pg_dump` from the PostgreSQL client tools on `PATH`, or `PG_DUMP=/full/path`. Restore with `pg_restore --clean --if-exists --dbname "$DATABASE_URL" <file>`.
- `storage/`: versioned backups; verify that file metadata in the database and objects stay consistent.
- Document the RPO/RTO and who can restore.

## 11. Release checklist

- [ ] `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run build`, `npm run test:e2e` pass
- [ ] Cron/worker invokes `jobs:saved-search-alerts` and `jobs:expire-verifications`
- [ ] Migrations reviewed and applied
- [ ] Production secrets set; `.env` not committed
- [ ] HTTPS, HSTS, CSP in place
- [ ] `APP_URL` matches the public origin
- [ ] Email domain verified; test verification and reset emails
- [ ] Document upload/download tested with a non-admin account
- [ ] Admin account created with a strong password; demo accounts removed
- [ ] Backups configured and a restore tested
- [ ] Legal pages reviewed by counsel
- [ ] Monitoring: health endpoint, error tracking, failed email/outbox alerts
- [ ] Rate limiting strategy for multi-instance deployment
