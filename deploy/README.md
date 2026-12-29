# Deploy (free tier)

Frontend: Cloudflare Workers (OpenNext). Backend: Docker on an Oracle Cloud Always Free VM behind Caddy (auto HTTPS).

## 1. Backend on Oracle
1. Create an Always Free VM (Ubuntu). Note its public IP and add your SSH public key.
2. In the OCI console, open ingress TCP 80 and 443 in the VCN security list.
3. Point a DNS record `api.<your-domain>` to the VM IP. (Caddy needs a real domain for HTTPS.)
   No domain? Use the free wildcard DNS sslip.io: for IP `1.2.3.4` set `API_DOMAIN=api.1-2-3-4.sslip.io` (no signup; Caddy gets a
   Let's Encrypt cert for it). Then `API_URL` = `https://api.1-2-3-4.sslip.io`. Reserve the IP in OCI so it does not change.
4. On the VM: `bash setup-vm.sh` (copy it up first), then log out and in.
5. Create `/opt/study-english/.env` from `deploy/oracle/.env.example`.
6. GitHub repo secrets: `ORACLE_HOST`, `ORACLE_USER` (e.g. `ubuntu`), `ORACLE_SSH_KEY` (private key).
7. After the first workflow run, make the GHCR package readable by the VM or keep it private
   (the workflow logs in on each deploy).

## 1b. Database (Supabase or Neon)
The backend only needs a Postgres connection string, so either provider works. Pick one; Auth (section "Auth and rate limit")
stays on Supabase Auth in both cases, so with Neon you still need a Supabase project for login (it can be left without data).

| | Supabase (free) | Neon (free) |
|---|---|---|
| Idle behaviour | Project **pauses after ~1 week** without activity; resume it in the dashboard | Compute **suspends after ~5 min** and wakes on the next query; never needs a manual resume |
| First query after idle | Slow only after a resume | Adds a short cold start (hundreds of ms to ~1 s) |
| Backups | None automatic | Short point-in-time history only; still export data you care about |
| Auth / storage included | Yes | No (Postgres only) |

Common rules for both:
- Do not append `?sslmode=` (or `channel_binding=`) to the URL: the app enables TLS itself and `pg` would let the URL override it.
  Neon's copied string ends with `?sslmode=require&channel_binding=require`; delete that suffix.
- `DATABASE_URL` goes in the VM's `.env` (runtime). `DIRECT_URL` is used by `prisma migrate deploy`; the workflow reads it from
  the GitHub secret `DIRECT_URL` (the old name `SUPABASE_DIRECT_URL` still works). The deploy stops while neither secret exists, unless the repo variable `SKIP_MIGRATIONS=true` says there is no database.
- The app verifies the server certificate (public CAs plus the bundled Supabase root, valid until April 2031). For another provider
  with a private CA, `DATABASE_SSL=no-verify` encrypts without checking. This covers the API; `prisma migrate` has its own TLS handling.
- Without `DATABASE_URL` the API still starts but keeps data in memory only.
- Free tiers have small storage (~0.5 GB). Keep audio out of the database (store files in object storage such as Cloudflare R2).

### Option A: Supabase
1. Create a Supabase project (free plan). Note the database password.
2. Project > Connect > **Session pooler** string (port 5432, IPv4-compatible). The direct host is IPv6-only on the free plan and
   will not work from the Oracle VM.
3. Use that string for both `DATABASE_URL` (VM `.env`) and the `DIRECT_URL` secret.
4. `.github/workflows/health-check.yml` queries the database every 6 hours so the project does not pause. Export data you care about.

### Option B: Neon
1. Create a Neon project (pick the region closest to the VM). Create/choose the database and role.
2. In **Connect**, copy two strings and strip the query suffix from both:
   - **Pooled connection** (host contains `-pooler`) -> `DATABASE_URL` in the VM's `.env`. Runtime traffic goes through PgBouncer.
   - **Direct connection** (host without `-pooler`) -> the `DIRECT_URL` secret. Migrations need a direct connection because
     the pooler does not support everything Prisma migrate uses.
3. Neon wakes automatically, so no keep-alive ping is needed. If the first request after idle times out, retry once or raise the
   client timeout; `/health/ready` may be slow on a cold compute.
4. For e2e tests (`TEST_DATABASE_URL`) create a throwaway **branch** of the project and delete it afterwards instead of
   sharing the main database.

### Switching providers
Create the new database, run `prisma migrate deploy` against its direct URL, copy data if you need it
(`pg_dump` / `pg_restore`), then update `DATABASE_URL` in the VM `.env` and the `DIRECT_URL` secret and redeploy.
No code change is required.

### Supabase Data API
Supabase can serve every table in `public` to anyone holding the anon key, which is public. The migrations therefore enable
row level security on all tables, with no policies. The backend is unaffected because it connects as the table owner: run the
migrations and the app with the same database role. This app never uses the Data API, so also turn it off in the project's API settings.

Health endpoints: `GET /health` (liveness, used by Docker) and `GET /health/ready` (also checks the database).

### Auth and rate limit
`/assessments/pronunciation` requires a Supabase Auth access token (`Authorization: Bearer ...`) once `SUPABASE_URL`
(project URL, verified via JWKS) or `SUPABASE_JWT_SECRET` (legacy HS256) is set. With `SPEECH_ASSESSMENT_PROVIDER=azure`
the API refuses to start without one of them. Limit: `RATE_LIMIT_MAX` requests per `RATE_LIMIT_WINDOW_SECONDS`
per user (per IP if anonymous); counters are in memory, so run a single backend instance.
On top of that `ASSESSMENT_DAILY_LIMIT` (default 100, 0 = off) caps calls to the speech engine per user in any 24 hours, counted in the database.
Anyone can sign up more than once, so also set a budget alert on the Azure subscription.

### Rollback
Each deploy writes `IMAGE_TAG=<commit sha>` to the VM's `.env`. To go back, set it to an earlier commit and run
`docker compose up -d` in `/opt/study-english` (images are kept for a week). Migrations are not rolled back.

## 2. Frontend on Cloudflare
1. GitHub repo variable `API_URL` = your API URL (e.g. `https://api.<your-domain>`). It is inlined at build time
   as `NEXT_PUBLIC_API_URL`; the workflow fails early if it is missing.
2. GitHub repo variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` (public values from Supabase > Project settings > API),
   inlined as `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The same `SUPABASE_URL` goes in the VM's `.env`
   so the backend verifies the tokens the frontend obtains. Leave both empty only for dev mode (no login).
   In Supabase > Authentication, set the Site URL to the Worker URL and decide whether email confirmation is required.
3. GitHub repo secrets: `CLOUDFLARE_API_TOKEN` (Workers edit permission), `CLOUDFLARE_ACCOUNT_ID`.
4. Push to `main`, or run locally:
   `cd frontend && NEXT_PUBLIC_API_URL=https://api.<your-domain> npx wrangler login && npm run deploy`.

## 3. CORS
Set `CORS_ORIGIN` in the VM's `.env` to the frontend origin(s), comma-separated. When unset, browsers
cannot call the API cross-origin.

## Known audit findings (2026-12-29)
`npm audit fix` has been applied to both apps. What is left only offers breaking changes:
- backend `effect` and `mysql2`, via the `prisma` CLI: used for migrations, not by the running API. Goes away with Prisma 8.
- backend `undici` and `tmp`, via development tools (`@nestjs/mau`, `@nestjs/cli`): not in the Docker image.
- frontend `terser`, via `@opennextjs/cloudflare`: build tooling, not in the deployed bundle.
