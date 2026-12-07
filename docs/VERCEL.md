# Vercel + managed PostgreSQL deployment

GuideHub is a long-running Next.js application with PostgreSQL, server actions
and API routes, so it needs a Node host. Vercel runs the app; a managed
PostgreSQL provider stores the data; an S3-compatible bucket stores uploads,
because Vercel's filesystem is ephemeral and read-only.

The repository already contains:

- `vercel.json` — Next.js framework, `npm run build`, `npm ci`.
- `scripts/deploy-check.mjs` — preflight for required production variables.
- `src/lib/files.ts` — `local` and `s3` storage drivers.
- `.github/workflows/jobs-*.yml` — scheduled saved-search and expiry jobs.

## 1. PostgreSQL

Create a database on Neon, Supabase or another managed PostgreSQL provider in
the same region as the Vercel functions (Stockholm for `arn1`).

- App connection string: use the **pooled** URL. For PgBouncer-based poolers add
  `?pgbouncer=true&connection_limit=1`.
- Migrations: use the **direct** (non-pooled) URL. The Prisma schema only reads
  `DATABASE_URL`, so override it for the migration command:

```bash
DATABASE_URL="postgresql://...direct..." npx prisma migrate deploy
```

Run migrations before the first deployment and after every schema change.
Then load reference data:

```bash
DATABASE_URL="postgresql://...direct..." npm run db:seed
```

`db:seed` only upserts countries, cities, languages, expertise, plans, the
launch promotion and platform settings; it is idempotent and creates no
accounts. **Never run `npm run db:seed:demo` against production** — that adds
demo users, profiles, listings and reviews. Use a separate database if you need
a demo environment.

## 2. Object storage

Choose one of two options. The store must be private either way: files are
streamed through `/api/files/[id]` only after the ownership/signature check.

**Vercel Blob (fastest, no external account):**

```bash
vercel storage create guidehub-files --type blob --access private
vercel storage connect guidehub-files --yes
# then set STORAGE_DRIVER=vercel-blob
```

Connected stores use OIDC: Vercel injects `BLOB_STORE_ID` and a rotating token,
so there is no static secret to manage. The app uses `put()`/`get()` from
`@vercel/blob` with `access: "private"`.

**S3-compatible bucket (Cloudflare R2, AWS S3, B2, MinIO):**

```
STORAGE_DRIVER=s3
S3_BUCKET=guidehub-files
S3_REGION=auto
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_FORCE_PATH_STYLE=true
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```

Create the credentials with object read/write permission limited to this
bucket. `S3_FORCE_PATH_STYLE=true` is required for R2 and MinIO; AWS S3 can keep
it `false`.

## 3. Vercel project

1. Import `ErdalBirinci/guidehub` at <https://vercel.com/new>.
2. Framework preset: **Next.js**. Build command and install command come from
   `vercel.json`; leave the output directory empty.
3. If your plan allows region selection, choose the **Frankfurt/Stockholm** region closest to the database. On plans with a fixed region, keep the default and place the database in that region instead.
4. Add the environment variables below for **Production** (and Preview if you
   use preview deployments).

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Pooled PostgreSQL URL, `sslmode=require` |
| `APP_URL` | yes | Exact HTTPS origin, no trailing slash |
| `SESSION_SECRET` | yes | 48+ random bytes, base64url |
| `FILE_URL_SECRET` | yes | Separate 48+ random bytes |
| `STORAGE_DRIVER` | yes | `vercel-blob` (connected store) or `s3` |
| `BLOB_STORE_ID` | Blob | Injected automatically when a Blob store is connected |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | S3 only | Bucket and credentials |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE` | R2/MinIO | Endpoint and path-style addressing |
| `RESEND_API_KEY`, `EMAIL_FROM` | recommended | Without them verification/reset emails are only written to the outbox |
| `STRIPE_*` | optional | Billing remains disabled while empty |
| `LISTING_MODERATION`, `GUIDE_VERIFICATION_REQUIRED_FOR_LISTING` | optional | Feature flags |

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Before deploying, run the preflight locally with the production values loaded:

```bash
npm run deploy:check -- --production
```

## 4. First deployment and verification

1. Deploy. The build runs `prisma generate` through `postinstall` and
   `next build`; the sitemap tolerates a temporarily unavailable database.
2. Open `/api/health` — it must return `{"status":"ok","database":"up"}`.
3. Register a test guide, upload a profile photo and a verification document,
   and confirm both load through `/api/files/[id]` after a redeploy. This proves
   object storage, not the local disk, is being used.
4. Sign in, open both dashboards, and confirm locale switching.
5. Request a password reset and confirm the email arrives (requires Resend).

### GitHub Actions ile otomatik dağıtım (Git bağlantısı olmadan)

Vercel projesini GitHub deposuna bağlamak yerine, `.github/workflows/deploy.yml`
CI başarılı olduktan sonra test edilen commit'i Vercel'e dağıtır. Bu yol, Vercel
hesabında GitHub OAuth bağlantısı yoksa da çalışır ve yalnızca bir Vercel erişim
token'ı gerektirir.

1. <https://vercel.com/account/tokens> → **Create Token**. Ad olarak
   `guidehub-github-actions` seçin, takım kapsamını `erdalbirincis-projects`
   yapın ve bir son kullanma tarihi belirleyin.
2. Token yalnızca oluşturulduğu anda gösterilir, sonrasında arayüzde maskelenir.
   Değeri kopyalayın ve secret'a yazmadan **önce** Vercel'e karşı doğrulayın;
   geçerliyse yazan şu tek satırı kullanın:

```bash
read -rs T; npx --yes vercel@68.7.0 whoami --token "$T" && printf '%s' "$T" | gh secret set VERCEL_TOKEN --repo ErdalBirinci/guidehub && echo SECRET_YAZILDI; unset T
```

   `whoami` kullanıcı adını yazdırmıyorsa token geçersizdir ve secret'a hiçbir
   şey yazılmaz. Değeri sohbete, commit'e veya bir dosyaya yazmayın. Maskeleme
   nedeniyle arayüzde görünen `***` metnini kopyalamak, secret'a token yerine
   `***` yazar.

3. Proje kimliklerini repository variable olarak tanımlayın (bu değerler gizli
değildir, `.vercel/project.json` içinden gelir):

```bash
gh variable set VERCEL_ORG_ID --repo ErdalBirinci/guidehub --body team_NtpyusucTyllalAGFAxqKZfW
gh variable set VERCEL_PROJECT_ID --repo ErdalBirinci/guidehub --body prj_skUcArNTNR0cn91zC013Br1qsYiO
```

4. `main` dalına push edin. CI tamamlandığında `Deploy production` workflow'u
   `vercel deploy --prod --project <proje-id> --json` çalıştırır; dağıtım URL'si
   JSON çıktısındaki `url` alanından alınır, derleme Vercel'de yapılır ve
   ardından bu URL'deki `/api/health` endpoint'i kontrol edilir. Workflow yalnızca `main` dalına yapılan push sonrası başarılı CI
   çalışmasıyla tetiklenir; PR ve fork CI'ları production dağıtımı başlatmaz.

   Dağıtımdan önce `Verify Vercel token` adımı secret'ı denetler: boş değer,
   maskeli `***` yer tutucusu, secret'ın kendi değişken adı ve biçimsel olarak
   geçersiz değerler Vercel'e hiç gidilmeden ayrı `::error::` mesajlarıyla
   durdurulur; kalan durumda `vercel whoami` token'ı Vercel'e doğrulatır. Bu
   kontrol, yanlış bir secret'ın "Not authorized" gibi belirsiz bir hatayla
   fark edilmeden geçmesini engeller.

   Dağıtım, `.git` içermeyen bir `git archive` kopyasından yapılır. Bunun nedeni
   Vercel CLI'ın normal checkout'ta commit yazarı metadata'sı göndermesi ve bu
   hesapta `TEAM_ACCESS_REQUIRED` hatasına yol açmasıdır; token, dağıtımı zaten
   yetkilendirir.

Token yalnızca dağıtım içindir; repoya commit etmeyin. Token takım kapsamlıdır,
yani yalnızca bu projeye değil takımdaki tüm projelere erişir. Değer bir sohbete,
log'a veya ekran görüntüsüne düştüyse sızmış sayın: <https://vercel.com/account/tokens>
üzerinden iptal edin, yeni bir token oluşturun ve yukarıdaki doğrulamalı tek
satırla secret'ı güncelleyin.

## 5. Scheduled jobs

Vercel functions are not a job runner. The repository includes two GitHub
Actions workflows:

- `jobs-saved-search.yml` — hourly saved-search alerts.
- `jobs-expiry.yml` — daily verification expiry.

Add a repository secret **`DATABASE_URL`** containing the **direct** database
URL (Settings → Secrets and variables → Actions). The workflows run
`npm ci`, generate Prisma and execute the scripts. They can also be started
manually from the Actions tab. Until the secret exists they fail fast.

## 6. Domain, email and billing

- Add the custom domain in Vercel, then set `APP_URL` to that exact origin and
  redeploy so absolute links and signed file URLs match.
- Verify the sending domain in Resend (SPF, DKIM, DMARC) before relying on
  verification or reset emails.
- Billing stays disabled until Stripe products, webhooks and `STRIPE_*` values
  exist; see `docs/DEPLOYMENT.md` section 8.

## 7. Operations

- **Logs:** Vercel → Project → Logs. Failed emails are stored on `EmailOutbox`
  with the provider error.
- **Migrations:** run the direct-URL command from section 1 before deploying a
  schema change, then redeploy.
- **Backups:** managed PostgreSQL snapshots plus bucket versioning. The
  `npm run db:backup` script needs `pg_dump` and is intended for operator
  machines/CI, not the Vercel runtime.
- **Rollback:** Vercel can promote a previous deployment; database migrations
  are forward-only, so roll back code only when the schema is compatible.

## Known deployment gaps

- The rate limiter is per process; serverless instances each keep their own
  counters, so add edge/WAF rate limiting before heavy public traffic.
- No CSP yet; HSTS is sent by the app.
- `Deploy production` içindeki `/api/health` kontrolü dağıtımın benzersiz URL'sine
  gider. Bu URL Vercel Authentication ile korunduğu için dönen `302`, `curl
  --fail` tarafından başarı sayılır; yani adım uygulamanın sağlığını kanıtlamaz.
  Gerçek kontrol production alias'ı (`https://guidehub-gamma.vercel.app/api/health`)
  üzerinden 200 beklenerek yapılmalıdır.
- Uploads have no malware scanning.
