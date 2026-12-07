# Implementation status

Last updated: 7 December 2026.

## Delivered

| Area | Status | Notes |
| --- | --- | --- |
| Project foundation | Done | Next.js 15, React 19, TypeScript strict, Tailwind v4 theme, security headers |
| Data model | Done | ~40 Prisma models/enums, initial migration applied |
| Seed data | Done | Reference data, 6 guides, 3 agencies, listings, applications, offers, assignments, reviews, notifications, support ticket, audit entry |
| Authentication | Done | scrypt, database sessions, verification, reset, lockout, rate limits, guards |
| Public site (EN/TR) | Done | Home, search, guide profile, pricing, how-it-works, for-agencies, for-guides, about, contact, FAQ, legal |
| Guide workspace | Done | 11 routes: overview, profile, verification, availability, opportunities, applications, offers, assignments, messages, reviews, analytics, subscription, settings |
| Agency workspace | Done | Overview, discover, favorites, listings CRUD, applications, offers (+ create), assignments, messages, company, team, reviews, analytics, subscription, settings, export |
| Admin console | Done | 21 routes incl. moderation, plans, promotions, settings, audit, CSV exports |
| Collaboration engine | Done | Messaging, offers, conflict prevention, commission ledger, assignments, disputes, reviews |
| Notifications & account | Done | Notification centre, preferences, password change, language, data export/deletion requests |
| i18n | Done | Typed EN/TR dictionaries; `node scripts/check-i18n.mjs` reports 0 missing keys |
| Unit tests | Done | 66 Vitest tests across commission, entitlements, availability (month calendar and iCal feed), lifecycle, reviews, matching, money, and button contrast guards |
| Integration tests | Done | 10 database-backed tests (`npm run test:integration`) covering availability through `searchGuides`, the opportunity list/detail ranges, the guide calendar, the agency compare view, and the database-level assignment overlap constraint |
| Scheduled jobs | Done | `jobs:saved-search-alerts` and `jobs:expire-verifications`; cursor stored in `PlatformSetting`; a cron/worker still has to invoke them |
| SEO & discovery | Done | `sitemap.xml`, `robots.txt`, canonical + `hreflang` (EN/TR) on public pages, guide `Person`/`Service` JSON-LD |
| Availability feed | Done | Public iCal export at `/api/guides/[id]/availability.ics` built from blocks and busy assignments |
| CI & E2E | Done | GitHub Actions pipeline (typecheck, unit, build, integration, E2E); 4 Playwright public-path tests |
| Email resilience | Done | Up to three attempts for transient Resend failures; last error kept on `EmailOutbox` |
| Double-booking guard | Done | Partial GiST exclusion constraint plus a trigger that also covers `COMPLETED`; integration-tested |
| Backup script | Done | `npm run db:backup` writes a `pg_dump` custom-format archive (client tools required) |
| Production build | Done | `next build` succeeds; dashboards are dynamic, public pages prerendered |
| Documentation | Done | README, deployment, security, GDPR, conventions, this file |

## Verification performed

- `npx tsc --noEmit` — clean.
- `npx vitest run` — 9 files, 66 tests passing (unit suite; no database required).
- `npm run test:integration` — 2 files, 10 tests passing against the local PostgreSQL database. It reads `DATABASE_URL` from `.env` and requires `npm run db:start`, `npm run db:deploy` and `npm run db:seed:demo` beforehand; fixtures are created in `beforeAll` and removed in `afterAll`. Covers the completed-but-future assignment regression through search, opportunity list/detail ranges, the guide availability calendar and the agency compare view, plus the exclusion constraint and overlap trigger.
- `npm run build` — succeeds; route table includes all public, auth, dashboard and API routes.
- `npm run jobs:saved-search-alerts` and `npm run jobs:expire-verifications` — exercised against the local database with temporary fixtures; the rerun created no duplicates and expired nothing new.
- Seed executed against a UTF-8 PostgreSQL cluster; demo data present.
- Subagent route checks during implementation reported HTTP 200 for their dashboard routes in EN and TR against the seeded database (guide, agency, admin), and signed private-document delivery returned 200 for an administrator.
- Authenticated smoke script: 38 checks pass, covering public pages (EN/TR), 404s, locale redirect, signed-out redirects, guide/agency/admin dashboards, cross-role denial, message polling for a participant and 403 for a non-participant, notifications and account.
- Contact page was found returning 500 during the smoke run (a server action exported from a module without `"use server"`); fixed and re-checked.

## Not verified

- Playwright covers four public paths (home CTA contrast, EN/TR search, signed-out redirect); dashboard forms and mutations are still exercised selectively rather than exhaustively.
- The scheduled jobs were run against the local database with temporary fixtures: 2 saved-search notifications, 1 document expiry plus verification demotion, a second run producing 0/0, and full fixture cleanup. The Playwright path was also verified locally.
- Mobile layout was implemented responsively but not audited on physical devices.
- WCAG 2.2 AA was designed for (labels, focus styles, semantic landmarks, contrast tokens) but **not** audited with assistive technology or an automated axe run.
- Email delivery through Resend was not tested against a live domain; the outbox fallback was used locally.
- No load, penetration or failover testing.

## Known gaps and next steps

1. **Billing** — Stripe is not activated; no charges, webhooks or portal. Billing screens state this explicitly.
2. **Background jobs** — the two job scripts exist, but a scheduler/cron must invoke them; offer expiry, auto-completion, retention deletion and subscription renewals are still unscripted. The scripts create in-app notifications only (no email).
3. **CSP** — HSTS is now sent by the app; a nonce-based Content-Security-Policy still has to be added and tested at the proxy or in middleware.
4. **Distributed rate limiting** — current limiter is per process.
5. **Document scanning** — malware scanning for uploads is not implemented.
6. **File storage** — local disk; use object storage for multi-instance deployments.
7. **Legal review** — privacy, terms, cookies and GDPR texts describe implemented behaviour and are drafts.
8. **Email-change flow** — email is fixed after registration; support handles changes.
9. **MFA** — not implemented for administrators or agency owners.
10. **Demo data removal** — split the seed into reference-only and demo modes before commercial launch.
11. **Legacy overlapping `COMPLETED` rows** — two pre-constraint rows overlap; the trigger prevents new overlaps, but they must be reconciled before `COMPLETED` can be added to the exclusion predicate itself.
12. **Availability feed discovery** — the iCal route exists, but no link from the guide UI yet; add a copy/export button when the UI is next touched.

## Deviations from the original brief

- No PDF or repository was attached to the task; the build followed the written brief.
- PostgreSQL runs locally via `embedded-postgres` because no server/Docker was available on the machine. The Prisma schema and connection string are standard PostgreSQL and deploy unchanged.
- Payment collection is deliberately not simulated. The commission rate is snapshotted and ledgered; collection is a configurable policy.
- Testimonials on the home page are explicitly labelled illustrative, not real customer quotes.
