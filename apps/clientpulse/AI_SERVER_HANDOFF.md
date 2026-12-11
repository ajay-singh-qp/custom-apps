# ClientPulse — AI & Server Engineering Handoff Guide

## 1. Workspaces & Runtime Paths
- **Primary Deployable Workspace:** `ClientPulse CustomApp/` (Next.js 15 App Router, standalone output in `.next/standalone/server.js`)
- **Mirror Dev Workspace:** `ClientPulse Next.js/` (keep synced whenever editing `ClientPulse CustomApp/`)
- **Archived Local-Only Scripts (Not for Production Deploy):** `../ClientPulse_Local_Archive/` (`ollama.js`, `scratch*`, DB backups)
- **Live Persistent State (when running without external Postgres):** `CLIENTPULSE_DATA_DIR/data/pg_live_state.json` (default `C:\Users\Admin\.clientpulse\data\pg_live_state.json`)

---

## 2. Architecture & Environment (`test-db` Platform Standard)
- **Framework:** Next.js 15 (`output: 'standalone'`), React 19, Tailwind CSS v4 (`app/globals.css` with `@custom-variant dark (&:where(.dark, .dark *));`)
- **Database (`lib/db.js`):**
  - Uses PostgreSQL (`pg` Pool) when `DB_HOST` is configured (QuestionPro Custom Apps platform injects `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`).
  - Falls back to `pg-mem` with JSON state persistence (`pg_live_state.json`) when `DB_HOST` is unset.
  - **CRITICAL `db.js` / `pg-mem` gotchas:**
    - Always call `await db.flushPersistence?.()` after mutations so `pg_live_state.json` persists immediately.
    - Actual `clients` columns for health & risk are `calculated_health_score`, `manual_health_score`, `client_health_score`, `risk_level`, and `manual_risk_override` (NOT `health_score` or `churn_risk` in raw SQL `SELECT`s — alias them with `COALESCE(...)`).
    - When restoring `pg_live_state.json`, `lib/db.js` advances `SERIAL` sequences to `MAX(id)` so inserts do not collide.
- **Healthcheck (`app/api/health/route.js`):** Public liveness probe returning `{ status: "ok", app: "ClientPulse", version: "1.0.0" }`.
- **Platform OAuth (`middleware.js`, `lib/oauth/`):** Controlled by `QUESTIONPRO_OAUTH_ENABLED=true`, `SESSION_PASSWORD` (32+ chars), and `QUESTIONPRO_OAUTH_*` env vars.

---

## 3. Authentication, Security & Secrets
- **JWT + Bcrypt (`lib/auth.js`):**
  - Uses `bcryptjs` (`verifyPassword`) and `jsonwebtoken` (`JWT_SECRET` / `SECRET_KEY` / `SESSION_PASSWORD`, with ephemeral runtime fallback if unset in dev).
  - Never reintroduce hardcoded demo passwords or fallback secret strings.
  - Use `requireAuth(request)` or `requireRole(request, [...])` on every non-public API route.
- **Encrypted Per-User OAuth Cookie Vault (`lib/oauth/cookieVault.js`):**
  - Stores per-user QuestionPro MCP (`cp_qp_oauth`) and HubSpot (`cp_hs_oauth`) tokens in `AES-256-GCM` chunked `HttpOnly` cookies (30-day TTL).
  - Transaction cookies (`cp_qp_tx`, `cp_hs_tx`) hold OAuth `state` and PKCE `codeVerifier`.
- **Docker Hygiene (`.dockerignore`, `Dockerfile`):**
  - `.env`, `.env.*`, `.mcp_auth`, `.hubspot_auth`, `scratch*`, `_live_backup`, and `*.pptx` are excluded from Docker builds.

---

## 4. Key Subsystems & Where to Debug

| Subsystem | Key Files | What to Check / Debug |
| :--- | :--- | :--- |
| **QuestionPro MCP Sync** | `lib/mcp.js`, `app/api/mcp/**` | `resolveOrganizationForClient` matches exact primary contact email first, then CSM/AM verification (never random same-domain orgs). `external_id` locks once established (Admin-only override in `app/api/clients/[id]/route.js`). `active_users` uses a 60-day login threshold. Bulk `syncAll` skips `Churned`/`Inactive` accounts; `POST /api/mcp/sync/stop` cancels mid-sync. |
| **HubSpot OAuth & Email Sync** | `lib/hubspot.js`, `app/api/mcp/hubspot/**`, `app/api/communications/[id]/raw/route.js`, `components/communications/CommunicationEntry.jsx` | Uses **PKCE (S256)** (`code_challenge`, `code_verifier`). Strips email signatures, unsubscribe footers, and quoted replies; formats as `[Inbound]/[Outbound] From: ... To: ... \| Subject: ...\nContent: ...`; skips already-synced `[HS-<id>]` emails. `GET /api/communications/[id]/raw` fetches unstripped HubSpot email on 1 click. `POST /api/mcp/hubspot/sync/stop` stops sync midway. |
| **Health Score Engine** | `lib/healthScore.js`, `lib/clientHealthSync.js` | 5-pillar model (Adoption 40, Engagement 20, Support 15, Value 15, Commercial 10). Uses 60-day active user threshold, survey creation/cadence, and Activity Log sentiment. |
| **AI Provider (Gemini Only)** | `lib/ai.js` | Routes to Gemini (`AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-2.5-flash-lite`) or Vertex (`AI_PROVIDER=vertex`). Local Ollama code has been removed (`ClientPulse_Local_Archive/ollama.js`). |
| **AI Researcher & Logs** | `app/api/clients/[id]/research/route.js`, `components/client/AICompanyResearcher.jsx` | Context includes Activity Logs (`comms`). Enforces org-only scope and blocks explicit/NSFW queries. `inFlightRef` prevents duplicate clicks. Compact logs stored in `ai_research_logs` (`q` ≤ 240 chars, `a` ≤ 360 chars). |
| **Account Overview & AI Analysis** | `lib/overviewGenerator.js`, `lib/aiAnalysis.js`, `lib/clientInsights.js` | Churned/Inactive accounts get past-tense archived overviews and detailed Churn Post-Mortem analysis (using Activity Logs, `internal_messages`, `notes`, `escalations`, `tickets`), with `next_action = null`. `synthesizeHealthHistory` starts clean from Dec 2026 baseline. |
| **NRR, Expansion & Churn Counts** | `app/api/analytics/route.js`, `app/api/admin/formulas/route.js`, `components/dashboard/HomeDashboard.jsx`, `StatDetailView.jsx`, `ManagerDashboard.jsx` | `New ACV` counts clients created or assigned to a CSM on/after `2026-12-10T00:00:00.000Z`. `Expansion` includes `addon_revenue`, `project_revenue`, `won_deals_acv`, and `license_upgrade_revenue`. `Churned` / `Upgraded` counts check both `status`, `renewal_status`, and `license_change_type`. |
| **Calendar QBRs & Checkpoints** | `features/checkpoints/utils/helpers.js`, `features/checkpoints/components/CheckpointsTab.jsx` | Standard calendar quarters: `QBR 1 (Jan–Mar)`, `QBR 2 (Apr–Jun)`, `QBR 3 (Jul–Sep)`, `QBR 4 (Oct–Dec)` irrespective of license expiry. |
| **Alerts Generator** | `app/api/alerts/generate/route.js`, `app/api/alerts/route.js`, `components/alerts/AlertsCenter.jsx` | Generates `Renewal` (`-30d` to `+60d`), `Risk`, `Bug`, `NonUsage` (90+d), and `CommBlackout` (60+d) for CSM/AM; Escalations & Expansion for TL/Manager. Triggered automatically when opening `/alerts`. |
| **Themes & UI** | `context/ThemeContext.jsx`, `app/api/auth/me/route.js`, `components/layout/LeftSidebar.jsx`, `components/client/ClientProfile.jsx` | Per-user `theme_preference` (`dark`/`light` + accent color) saved to `users.theme_preference`. Bottom-right floating sync toast (`#sync-floating-toast-stack`) auto-dismisses after 5s. |

---

## 5. Build, Run & Verification Commands
```powershell
# 1. Production build (includes postbuild-standalone.mjs)
npm run build

# 2. Run standalone server
cd .next/standalone
$env:PORT="3000"; $env:HOSTNAME="0.0.0.0"
node server.js

# 3. Verify healthcheck
Invoke-RestMethod http://127.0.0.1:3000/api/health
```
- **Admin Tracking Reset:** `POST /api/admin/reset-tracking` (Admin role) clears `health_history`, `checkpoints`, `internal_messages`, `escalations`, `alerts`, and client check-in/QBR flags while preserving clients, users, surveys, tickets, Activity Logs, and deals.
