# Security notes

This document describes the controls that are implemented and the ones that are still open. It is written for the engineer operating the deployment, not as a marketing claim.

## Authentication

- Passwords are hashed with Node's `scrypt` (per-user random salt, constant-time comparison). No plaintext or reversible storage.
- Sessions are opaque random tokens (32 bytes, base64url). Only the SHA-256 hash is stored in `Session.tokenHash`, so a database leak does not expose usable session cookies.
- The cookie is `gh_session`: `httpOnly`, `SameSite=Lax`, `Secure` in production, 30-day expiry, path `/`.
- `getCurrentUser()` validates expiry and account status on every request and is memoised per request with React `cache`.
- Email verification and password reset use single-use, hashed tokens with a short TTL. Issuing a new token invalidates earlier unused tokens of the same type.
- Failed logins increment a counter per account; after `auth.maxFailedLogins` (default 8) the account is locked for `auth.lockoutMinutes` (default 15). Successful login clears the counter.
- Password reset revokes all sessions for the account.
- Login, registration, password reset and contact submissions are rate limited per IP. **The limiter is in-memory**, so it is per process; a multi-instance deployment needs Redis or a database-backed limiter.

## Authorization

Guards live in `src/lib/auth/guards.ts` and are called by every protected page and mutation:

| Guard | Rule |
| --- | --- |
| `requireAuth` | Valid session; optional `verified` requirement |
| `requireGuide` | Role `GUIDE` with a guide profile |
| `requireAgency(locale, role)` | Role `AGENCY`/`ADMIN` with a company membership at or above the minimum role |
| `requireAdmin` | Role `ADMIN` |

Agency roles are ranked `OWNER > ADMIN > OPERATIONS > BOOKING > STAFF`; mutations that change company data require `OPERATIONS` or higher and team/billing changes require `ADMIN`/`OWNER`. Middleware only redirects signed-out users away from `/dashboard`, `/notifications` and `/account`; it is not the authorization boundary.

Object-level checks are done in each action, for example:

- conversations are only readable by their participants (`getConversationForUser`);
- offers can only be answered by the guide they were sent to;
- assignments can only be completed/cancelled/disputed by the two parties;
- reviews are only accepted from the matching party of a `COMPLETED` assignment, once per direction;
- overlapping busy assignments are rejected by the database itself: a partial GiST exclusion constraint covers `ACCEPTED`/`CONFIRMED`/`IN_PROGRESS`, and a trigger extends the same rule to `COMPLETED` rows and to updates;
- agency data exports and admin CSV exports are scoped by the authenticated account.

## CSRF and request integrity

- All mutations are server actions invoked from same-origin forms. Next.js validates action IDs and origins.
- Route handlers that mutate or return private data check the session; the message polling endpoint returns `403` for non-participants.
- `isSameOrigin(request)` is available for route handlers and rejects a foreign `Origin`.
- State-changing GET requests are not used.

## File uploads and delivery

- Uploads are validated by size, declared type and magic bytes before being written.
- Files are stored under `storage/` (outside `public/`) with random names in development, or in a private S3-compatible bucket (`STORAGE_DRIVER=s3`) in production. The bucket is never public.
- Delivery goes through `/api/files/[id]`, which requires either the owner, an administrator, or a valid short-lived HMAC signature (`FILE_URL_SECRET`) for the specific file and purpose.
- Responses set `Cache-Control: private, no-store` for private documents.
- Verification documents are never linked from public pages.
- **Open:** malware scanning of uploads is not implemented. Add a scanner (for example ClamAV or a cloud scanning service) before accepting documents from untrusted users at scale.

## Headers

`next.config.ts` sets:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `poweredByHeader: false`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`

**Open:**

- No Content-Security-Policy yet. Next.js requires a nonce/hash strategy for its inline bootstrap scripts; add it at the proxy or with middleware before launch and test it against every page.
- HSTS must be set by the TLS terminator (the app should run behind HTTPS).
- No WAF/bot protection; add rate limiting at the edge for public endpoints.

## Secrets and logging

- Secrets are read from environment variables; none are committed. `.env` is gitignored and `.env.example` contains placeholders only.
- Session tokens, password hashes and reset tokens are never logged. Email fallback logs action links **only in development**; production requires Resend.
- Administrative and security-relevant actions write to the audit log with actor, action, entity and metadata.
- GDPR export and deletion requests are recorded and reviewed before execution.

## Known gaps / hardening backlog

1. CSP and HSTS.
2. Shared rate-limit store and edge throttling.
3. Malware scanning for uploaded documents.
4. MFA for administrators and agency owners.
5. Email change flow with re-verification (currently email is fixed after registration; support handles changes).
6. Automated dependency and container scanning in CI.
7. Penetration test before commercial launch, covering IDOR, file access and privilege escalation.
8. Session management UI (list/revoke individual sessions) — reset and logout-all exist.
