# Custom App

This Next.js app was set up by the Custom Apps platform with a PostgreSQL
database (Prisma). It lives in the calcite monorepo under `apps/<slug>/`
and is deployed from the platform UI.

## Run it locally

You need Node 24+ and Docker.

```bash
docker compose -f docker-compose.dev.yml up -d   # shared local Postgres
npm install                                      # first time: commit the package-lock.json it creates
npm run db:create                                # creates this app's database (safe to re-run)
npm run dev                                      # http://localhost:3000
```

The home page shows a database probe: "Connected to `<your db>`" means
everything is wired up.

### Where the settings come from

| File               | What it holds                                                                |
| ------------------ | ---------------------------------------------------------------------------- |
| `.env.development` | `DB_*` for your laptop. The platform wrote it with this app's database name. |
| `.env.local`       | OAuth / session placeholders. It holds no `DB_*`.                            |

`next dev`, and `npm run db:create` all read these files the same
way. In a deploy, the platform injects its own `DB_*`, and neither file is
used.

## Tests

```bash
npm test   # backend (jest) + frontend (vitest)
```

The database tests start their own throwaway Postgres with testcontainers, so
Docker must be running. They never touch your local database.

`npm run docker:smoke` builds the production image and boots it the way a
deploy does: first the migrations container, then the app with the
`/api/health` healthcheck. It runs against a throwaway database on the local
Postgres, and needs `NPM_TOKEN` set.

## Troubleshooting

- **Port 5432 is already in use.** Another Postgres is running on your
  machine. Stop it, or change the port mapping in `docker-compose.dev.yml` and
  `DB_PORT` in `.env.development` together.
- **"container name custom-apps-postgres-dev is already in use".** You
  already started the shared Postgres from another app or from the platform
  repo. That's fine: every Custom App shares this one container. Skip the
  `docker compose` step.
- **`database "…" does not exist`.** Run `npm run db:create`.
- **Start over with an empty database.** Run
  `docker exec custom-apps-postgres-dev dropdb -U root <DB_NAME>`, then
  `npm run db:create && npm run db:migrate`. To wipe every app's local data,
  run `docker compose -f docker-compose.dev.yml down -v`.

## Login (QuestionPro OAuth) is off by default

Until the platform can register a QuestionPro callback URL for each app,
login is disabled. Every page is public and the header shows no account menu.
`/api/oauth`, `/api/oauth/callback` and `/api/logout` answer `404`.

To turn login on, set these in the project's App env on the platform, then
redeploy:

- `QUESTIONPRO_OAUTH_ENABLED=true` (exactly `true`; any other value leaves it off)
- `QUESTIONPRO_OAUTH_CLIENT_ID`, `QUESTIONPRO_OAUTH_ENCRYPTION_KEY`,
  `QUESTIONPRO_OAUTH_HOST_URL`
- `QUESTIONPRO_OAUTH_SUCCESS_REDIRECT_URL` and `QUESTIONPRO_OAUTH_REDIRECT_URI`,
  both pointing at the deployed app's address. The redirect URI must be
  registered on the OAuth client.
- `SESSION_PASSWORD` (at least 32 characters: `openssl rand -hex 32`)

The app shell (`ClientAppShell`) renders in the browser only. wick-ui's header
reads `window` while it renders, so it can't be server-rendered.

## Deploying

1. Push your changes to `main` in calcite.
2. In the platform, click **Deploy** on the project. The deploy runs these
   steps:
   - **Database:** the first deploy creates your app's own database and user.
     The **Database** tab then shows the connection details.
   - **Build:** a GitHub Actions run in calcite builds this folder's
     `Dockerfile` and pushes the image. Use **View build logs** to follow it
     live. If this folder hasn't changed since the last build, the image is
     reused and the build is skipped.
   - **Migrate:** `node migrate.js` is a no-op (schema managed by Prisma).
   - **Start + healthcheck:** the new version starts next to the running one
     and takes traffic once `GET /api/health` answers. Only then is the old
     version stopped.
3. The app is served at `https://<subdomain>.customapps.questionpro.com`.

A failed deploy never takes your running app down. The previous version keeps
serving, and the platform shows the failing step, its error and the last log
lines.

### Rules the build enforces

The build checks this folder's `Dockerfile` before building:

- The base images must be on the allowlist (`node:24-alpine`,
  `node:24-bookworm-slim`).
- The final stage must run as a non-root `USER`.
- No `ARG`/`ENV` may be named like a secret.
- `ADD` may not fetch a URL.
- The image must expose port `3000` and keep `GET /api/health` public (it is
  listed in `PUBLIC_ROUTES`).
- `migrate.js` must stay in the image. A deploy fails with
  `migrate_script_missing` without it.

The platform sets CPU, memory, network and privilege limits at runtime, so
nothing in this Dockerfile can change them.

### Migrations must be backward compatible

Migrations run **before** the new version starts. The previous version is
still serving at that point, against the same database. Rolling back never
reverts the schema either: there are no down-migrations, so an older version
simply runs on the newer schema. So:

- **Safe in one deploy:** adding a table, or adding a nullable or defaulted
  column.
- **Needs two deploys:** renaming or dropping a column or table, or adding a
  `NOT NULL` column without a default. First deploy code that stops using the
  old shape, then drop or rename it in a **later** deploy.

Migrations only apply migrations newer than the latest one it has already
recorded. A migration generated on an old branch and merged after a newer one
is **silently skipped**, so regenerate it on top of `main`.

### Don't edit `.github/` in calcite

The platform owns `.github/workflows/build-app.yml` and `.github/scripts/`,
and rewrites them whenever a project is created. Your changes there are
overwritten, and they affect every app's build.

---

# Legacy ClientPulse notes

# ClientPulse — QuestionPro Custom App

> **Platform:** QuestionPro Custom Apps (`calcite` monorepo: `apps/<slug>/`)  
> **Target URL:** `https://<subdomain>.customapps.questionpro.com`  
> **Runtime Engine:** Next.js 15 Standalone (Node.js 24 Alpine)  
> **Database:** PostgreSQL (with embedded SQLite fallback)  
> **Resource Constraints:** 1GB Memory • 0.5 vCPU • 10GB Disk  

---

## 1. Resource Constraints & Architecture Optimizations

This codebase is specifically engineered to operate reliably and fast within the QuestionPro Custom Apps infrastructure limits:

| Resource | Platform Limit | How We Comply & Optimize |
| :--- | :---: | :--- |
| **Memory** | **1 GB** | • `NODE_OPTIONS="--max-old-space-size=768"` triggers garbage collection at 768MB, preventing Linux kernel OOM killer (`exit 137`) with 250MB buffer overhead.<br>• Next.js `output: 'standalone'` traces and packages only required runtime files (~80MB runtime memory footprint).<br>• PostgreSQL connection pool is strictly capped at `max: 5` (`lib/db.js`). |
| **CPU** | **0.5 vCPU** | • **Lightweight Micro-Cache**: High-cost analytics (NRR Cohort, Health Score trend distributions) use a 15-second TTL in-memory cache, preventing CPU spikes when multiple CSMs/AMs refresh dashboards concurrently.<br>• Comprehensive B-Tree indexes on all foreign keys and filter columns (`csm_id`, `am_id`, `status`, `client_id`).<br>• Fully asynchronous non-blocking event loop. |
| **Disk** | **10 GB** | • Multi-stage Docker build (`node:24-alpine`) discards build toolchains and caches, resulting in a lean container image (< 250MB total footprint), leaving > 9.7 GB free disk space. |

---

## 2. Dual-Engine Database (`lib/db.js`)

The app automatically adapts to its execution environment:

1. **QuestionPro Custom Apps Production Mode (PostgreSQL):**
   - When `DB_HOST` is set by the platform, the app connects to the provisioned PostgreSQL instance using `pg.Pool`.
   - Before traffic routing, the platform deploy agent executes `node migrate.js` which creates all 22 relational tables, indexes, and initial reference data.
   - Run `npm run db:seed` to import existing clients and history from SQLite into PostgreSQL.

2. **Local Standalone Mode (SQLite):**
   - When `DB_HOST` is unset, the app uses Node.js built-in `node:sqlite` against `data/clientpulse.db`.
   - Unified API (`query`, `get`, `run`, `transaction`) works identically across both engines.
   - SQLite `?` placeholders are dynamically converted to `$1, $2, ...` in Postgres.

---

## 3. QuestionPro OAuth & Authentication

- **Health Probe:** Mandatory deploy agent healthcheck `GET /api/health` answers `200 { status: "ok" }` and is exempted from authentication.
- **QuestionPro Global OAuth:** Configurable via `QUESTIONPRO_OAUTH_ENABLED=true` in `.env.local` or platform App Env. Handles `/api/oauth`, `/api/oauth/callback`, and `/api/logout` with AES-256-GCM state encryption and `iron-session`.
- **Direct Login (Internal):** Dual login support with JWT (`/api/auth/login`) remains fully active for CSMs and AMs with role-based permissions (Admin, Manager, Team Lead, CSM, Account Manager).

---

## 4. Local Development & Testing

### Running with Local SQLite (No Docker needed)
```bash
npm install
npm run dev
# Open http://localhost:3000
```

### Running with PostgreSQL (Custom Apps dev simulation)
```bash
# 1. Start local Postgres container
docker run -d --name custom-apps-postgres-dev -e POSTGRES_PASSWORD=root -p 5432:5432 postgres:16-alpine

# 2. Configure environment
set DB_HOST=localhost
set DB_PORT=5432
set DB_USER=postgres
set DB_PASSWORD=root
set DB_NAME=clientpulse

# 3. Create database & run migrations
npm run db:create
npm run db:migrate

# 4. (Optional) Seed existing 481 clients from SQLite into PostgreSQL
npm run db:seed

# 5. Start dev server
npm run dev
```

---

## 5. Deploying to QuestionPro Custom Apps

1. Place this directory in the `calcite` monorepo under `apps/<slug>/` (e.g., `apps/clientpulse/`).
2. Commit and push changes to `main`.
3. In the QuestionPro Custom Apps platform UI:
   - Click **Deploy**.
   - The platform will:
     1. Build the production Docker container using `Dockerfile`.
     2. Run `node migrate.js` against the provisioned PostgreSQL database.
     3. Start the container and verify `GET /api/health`.
     4. Seamlessly route live traffic to `https://<slug>.customapps.questionpro.com`.
