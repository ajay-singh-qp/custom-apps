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

---

## Migration notes (calcite `apps/clientpulse`)

- Commands are unchanged from the original project: `npm run dev`, `npm run build`, `npm start`,
  `npm run db:create`, `npm run db:migrate` (`node migrate.js`, raw idempotent SQL), `npm run db:seed`.
  `npm run db:generate` (drizzle) no longer exists; this app does not use Drizzle.
- Local env: `.env.development` (DB_*), `.env.local` (platform OAuth placeholders, untouched),
  `.env.development.local` (git-ignored secrets: JWT, AI keys). With Postgres unreachable, `lib/db.js`
  falls back to in-memory pg-mem seeded from `data/seed_data.json`.
- Platform OAuth (`lib/oauth/*` except `cookieVault.js`, `app/api/oauth`, `app/api/logout`, `middleware.ts`) is the
  platform template, intentionally untouched. It stays off until it replaces the email/password login.
  `lib/oauth/cookieVault.js` is the app's own MCP/HubSpot cookie store, not QuestionPro OAuth.
