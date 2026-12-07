# GuideHub.fi

B2B marketplace that connects professional tour guides with travel agencies. Guides publish verifiable profiles, agencies search and compare them, and both sides agree work through structured offers and recorded assignments.

Built with Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Prisma and PostgreSQL.

## What is implemented

- **Public site** (EN/TR): home, guide search with explainable ranking, public guide profiles, pricing from the database, how-it-works, for-agencies, for-guides, about, contact, FAQ and legal documents.
- **Authentication**: email + password with scrypt hashing, opaque database-backed sessions in an httpOnly cookie, email verification, password reset, login lockout and per-IP rate limits.
- **Guide workspace**: profile editor, verification document upload, weekly availability and date blocks, opportunity search, applications, structured offers, assignments, reviews, analytics, subscription and settings.
- **Agency workspace**: guide discovery, favorites, recruitment listings, applications, offers, assignments, team management, reviews, analytics, subscription, settings and a company data export.
- **Admin console**: users, guides, verification queue, agencies, listings, applications, offers, assignments, reviews moderation, support tickets, plans, promotions, settings, audit log and CSV exports.
- **Marketplace engine**: messaging, reports, offers with commission snapshot, assignment conflict prevention, completion, cancellation, disputes, two-sided reviews gated on completed assignments, notification preferences and GDPR export/deletion requests.

## Requirements

- Node.js 20.9 or newer
- npm 10+
- No external PostgreSQL is required for local development: `embedded-postgres` is included and managed by the scripts below.

## Quick start

```bash
npm install
cp .env.example .env      # then set SESSION_SECRET / FILE_URL_SECRET
npm run db:start          # starts local PostgreSQL on 127.0.0.1:5433
npm run db:deploy        # applies migrations
npm run db:seed:demo     # reference data + labelled demo records (local/evaluation)
npm run dev              # http://127.0.0.1:3000
```

The first request to `/` redirects to `/en` (or `/tr` based on cookie / `Accept-Language`).

### Demo accounts

All seeded accounts use the password `GuideHubDemo1!`:

| Role | Email |
| --- | --- |
| Guide | `aino@demo.guidehub.fi` |
| Agency owner | `agency@demo.guidehub.fi` |
| Administrator | `admin@demo.guidehub.fi` |

The demo dataset is **sample data**, clearly labelled in the UI where it is surfaced. It is not a claim about real customers, reviews or transactions. `npm run db:seed` loads only reference data (countries, cities, languages, expertise, plans, promotion and settings) and is safe for production.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server on `127.0.0.1:3000` |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit suite (no database needed) |
| `npm run test:integration` | Vitest suites against the local PostgreSQL database (see [Tests](#tests)) |
| `npm run test:e2e` | Playwright browser tests (requires a production build and database) |
| `npm run db:start` / `db:stop` | Start/stop the embedded PostgreSQL instance |
| `npm run db:deploy` | Apply committed Prisma migrations |
| `npm run db:migrate` | Create a migration during development |
| `npm run db:seed` | Seed reference data only (idempotent, production-safe) |
| `npm run db:seed:demo` | Reference data + demo users, guides, agencies and listings (never production) |
| `npm run db:backup` | `pg_dump` backup into `backups/` (keeps the last 14) |
| `npm run deploy:check -- --production` | Validate production environment variables before deploying |
| `npm run jobs:saved-search-alerts` | Notify users about new matches for their saved searches |
| `npm run jobs:expire-verifications` | Expire documents and re-open verification past their expiry date |
| `npm run db:studio` | Prisma Studio |
| `node scripts/check-i18n.mjs` | Report translation keys used in code but missing from EN/TR |

## Architecture

```
src/
  app/[locale]/            route segment for EN/TR
    (site)/                public pages + notifications, account
    (auth)/                login, register, verification, password reset
    dashboard/             guide, agency and admin workspaces
  app/api/                 file delivery, health, message polling, data exports, iCal availability
  components/              UI primitives, forms and domain components
  lib/
    actions/               server actions (all mutations)
    auth/                  password hashing, sessions, tokens, guards
    domain/                pure business logic (commission, matching, lifecycle, …)
    queries/               read layer
    i18n/                  typed dictionaries and helpers
    settings.ts            admin-configurable platform settings
prisma/                    schema, migrations and seed
tests/unit/                Vitest suite for pure domain logic
tests/integration/         database-backed query and constraint tests (local PostgreSQL required)
tests/e2e/                 Playwright critical-path browser tests
```

- **Mutations** are server actions returning a translated `FormState`; forms use `useActionState` for progressive enhancement.
- **Authorization** is enforced in every page/action via `requireAuth`, `requireGuide`, `requireAgency` and `requireAdmin`; middleware only provides a coarse redirect for signed-out users.
- **Money** is integer cents (EUR) everywhere. Commission uses basis points and snapshots the rate on the assignment's ledger entry.
- **Configuration** that a business might change (prices, limits, commission, promotion, matching weights, support contacts) lives in `PlatformSetting` with typed defaults in `src/lib/settings.ts`.
- **Search ranking** is a weighted score with a per-result explanation. Featured placement is labelled and does not masquerade as organic ranking.
- **Files** are stored under `storage/` (never in `public/`) and served through `/api/files/[id]` after an owner/admin check or a short-lived HMAC signature.
- **Email** uses Resend when `RESEND_API_KEY` is set, retrying transient failures (network, 429, 5xx) up to three times and recording the last error on the `EmailOutbox` row. Without a key messages stay in the outbox and, in development, the action link is logged. Nothing pretends to have been delivered.

## Configuration

Environment variables are documented in `.env.example`. The most important:

- `DATABASE_URL` — PostgreSQL connection string.
- `APP_URL` — public origin used in emails and absolute links.
- `SESSION_SECRET`, `FILE_URL_SECRET` — long random values; rotate only with a plan for existing sessions/links.
- `RESEND_API_KEY`, `EMAIL_FROM` — transactional email.
- `STORAGE_DRIVER` — `local` for development, `vercel-blob` or `s3` for production; S3 also needs the `S3_*` values.
- `STRIPE_*` — reserved for the billing integration described in `docs/DEPLOYMENT.md`. Stripe is **not** activated: the billing screens state that payment processing is not configured and never simulate a successful payment.

Platform settings can be changed in the admin console; defaults are in `src/lib/settings.ts`.

## Tests

```bash
npm test                   # unit suite, no database needed
npm run test:integration   # query paths against the local database
```

The unit suite covers commission arithmetic and rounding, entitlement limits and promo grants, availability precedence and conflict detection (including the month calendar and iCal feed), offer/assignment transition rules, review eligibility, matching scores and hard filters, money parsing/formatting, and button contrast guards.

The integration suite lives in `tests/integration/` and runs the real Prisma query paths. It reads `DATABASE_URL` from `.env`, so the local database must be running, migrated and seeded first (the fixtures reuse a seeded agency and city):

```bash
npm run db:start
npm run db:deploy
npm run db:seed:demo
npm run test:integration
```

The suite creates its own temporary user, guide profile, offer and assignment in `beforeAll` and deletes them in `afterAll`, so it does not depend on — or permanently alter — the demo records. The availability regression tests prove that a completed-but-future assignment keeps the guide busy through `searchGuides`, the opportunity list/detail ranges, the guide availability calendar and the agency compare view, not just through the date-overlap helper.

The integration suite is excluded from `npm test` so the unit suite never needs PostgreSQL. One suite also proves the database-level double-booking guarantee: a partial exclusion constraint plus a trigger reject overlapping busy assignments even if application checks are bypassed.

A small Playwright suite in `tests/e2e/` covers the public critical paths: the home page (including that the guide-registration CTA is visible and has sufficient contrast), guide search in EN and TR, and the signed-out dashboard redirect.

```bash
npm run build
npm run test:e2e   # starts the production server itself
```

## Documentation

- `docs/DEPLOYMENT.md` — production deployment, migrations, storage, email, billing status.
- `docs/VERCEL.md` — step-by-step Vercel + managed PostgreSQL + S3/R2 deployment.
- `docs/SECURITY.md` — authentication, authorization, file access, headers, known gaps.
- `docs/GDPR.md` — data map, lawful bases, retention, rights handling.
- `docs/PROGRESS.md` — implementation status and open items.
- `docs/CONVENTIONS.md` — coding conventions used across the codebase.

## Limitations

- No payment collection or escrow. Agency commission is recorded in a ledger and its collection is a configurable business policy (default: manual invoice).
- Local filesystem storage is not suitable for multi-instance deployments without a shared volume or object storage.
- Rate limiting is in-process; a multi-instance deployment needs a shared store.
- No background job runner: subscription renewals, offer expiry notifications and document retention are modelled but require an operator/scheduler.
- Legal documents are technical drafts describing implemented behaviour and require review by qualified counsel before commercial launch.

## License

This project is proprietary. All rights reserved; no license is granted. Copying,
modifying, distributing or using it commercially requires GuideHub's prior written
permission. See [LICENSE](LICENSE) for the full terms.
