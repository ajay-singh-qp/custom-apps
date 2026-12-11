# ClientPulse — Comprehensive Developer Documentation & Architectural Guide

## 1. Executive Summary & Architecture Overview

**ClientPulse** is an enterprise-grade Customer Success Management (CSM) platform migrated from a hybrid Python/FastAPI backend to a unified **Next.js 15 (App Router)** fullstack architecture running on **Node.js 22/24**. 

The application provides real-time health score tracking, customer risk categorization, timeline event tracing, communications auditing, contract renewal forecasting, and bi-directional external integrations with **QuestionPro MCP** and **HubSpot CRM**.

```mermaid
flowchart TD
    subgraph ClientLayer["Frontend Presentation (Next.js 15 / React 19)"]
        UI_Dash["Dashboard (Home, Manager, Admin)"]
        UI_Profile["Client Profile & Dynamic Tabs"]
        UI_Sidebar["LeftSidebar (MCP & HubSpot Handshake)"]
    end

    subgraph ServerLayer["Server Architecture (Next.js App Router API)"]
        API_Auth["/api/auth (JWT / Bcrypt)"]
        API_Clients["/api/clients (RBAC Scoped CRUD)"]
        API_MCP["/api/mcp (QP MCP Bridge)"]
        API_HubSpot["/api/mcp/hubspot (HubSpot OAuth & Sync)"]
        API_Analytics["/api/analytics & /api/escalations"]
    end

    subgraph LogicLayer["Core Services & Algorithms"]
        HS_Engine["Health Score Calculation Engine (lib/healthScore.js)"]
        MCP_Client["MCP Protocol Orchestrator (lib/mcp.js)"]
        HS_Client["HubSpot Integration Client (lib/hubspot.js)"]
        Auth_Sec["Auth & Security Guard (lib/auth.js / security.js)"]
    end

    subgraph StorageLayer["Data & Persistence Layer"]
        DB[(data/clientpulse.db — SQLite with WAL)]
        AuthStore[(".mcp_auth & .hubspot_auth Tokens")]
    end

    subgraph ExternalServices["External Providers (Read-Only Policy)"]
        QP_Server["QuestionPro MCP Server (SSE / Admin2)"]
        HS_Server["HubSpot API (api.hubapi.com)"]
    end

    UI_Dash --> ServerLayer
    UI_Profile --> ServerLayer
    UI_Sidebar --> ServerLayer

    API_Clients --> Auth_Sec
    API_Clients --> DB
    API_Clients --> HS_Engine

    API_MCP --> MCP_Client
    API_HubSpot --> HS_Client

    MCP_Client --> DB
    MCP_Client --> AuthStore
    MCP_Client --> QP_Server

    HS_Client --> DB
    HS_Client --> AuthStore
    HS_Client --> HS_Server
```

---

## 2. Technology Stack & Key Dependencies

| Layer | Technology | Version | Purpose / Responsibilities |
| :--- | :--- | :--- | :--- |
| **Runtime** | Node.js | v22+ / v24 | JavaScript server runtime with native `node:sqlite` and native `fetch` |
| **Framework** | Next.js | v15.5+ | App Router fullstack framework serving React Server & Client Components |
| **Language** | ECMAScript Modules (ESM) | ES2024 | Modern JavaScript modules (`"type": "module"`) |
| **Database** | SQLite 3 via `node:sqlite` | Built-in | Single-file persistent zero-latency relational storage (`data/clientpulse.db`) |
| **UI Components** | React 19 / Tailwind CSS 4 | 19.0.0 / 4.0.0 | High-performance responsive presentation layer |
| **Iconography** | Lucide React | ^1.16.0 | Semantic iconography across navigation, badges, and modals |
| **Animations** | Motion (Framer Motion) | ^12.40.0 | Fluid tab transitions and modal animations |
| **Charts** | Recharts | ^3.8.1 | Analytical health trend, usage distribution, and financial charts |
| **Security** | `jsonwebtoken` & `bcryptjs` | ^9.0.2 / ^3.0.2 | HMAC-SHA256 bearer tokens and password hashing |
| **External Protocol** | Model Context Protocol (MCP) | RFC SSE | Server-Sent Events MCP bridge via Python 3.11 helper (`mcp` SDK) |

---

## 3. Database Schema & Storage Model (`data/clientpulse.db`)

ClientPulse utilizes an embedded SQLite database configured with:
- **Write-Ahead Logging (WAL)** (`PRAGMA journal_mode = WAL;`)
- **Busy Timeout**: 10,000ms (`PRAGMA busy_timeout = 10000;`)
- **Synchronous Mode**: Normal (`PRAGMA synchronous = NORMAL;`)
- **Foreign Key Enforcement**: Active (`PRAGMA foreign_keys = ON;`)

```mermaid
erDiagram
    USERS ||--o{ CLIENTS : "assigned as CSM or AM"
    USERS ||--o{ ESCALATIONS : "assigned or created"
    CLIENTS ||--o{ PROJECTS : "has"
    CLIENTS ||--o{ COMMUNICATIONS : "logs"
    CLIENTS ||--o{ TICKETS : "tracks"
    CLIENTS ||--o{ NOTES : "contains"
    CLIENTS ||--o{ TIMELINE_EVENTS : "records"
    CLIENTS ||--o{ CHECKPOINTS : "schedules"
    CLIENTS ||--o{ DEALS : "holds"
    CLIENTS ||--o{ CLIENT_USERS : "employs"
    CLIENTS ||--o{ ALERTS : "generates"
    CLIENTS ||--o{ HEALTH_HISTORY : "measures"
    CLIENTS ||--o{ ESCALATIONS : "undergoes"
    ESCALATIONS ||--o{ ESCALATION_COMMENTS : "has"
    ESCALATIONS ||--o{ ESCALATION_HISTORY : "logs"

    USERS {
        int id PK
        string email UK
        string name
        string role
        string password_hash
        string region
        int manager_id FK
        datetime created_at
    }

    CLIENTS {
        int id PK
        string name
        string external_id "QuestionPro Org ID"
        string industry
        string main_contact_name
        string main_contact_email
        float contract_value
        date contract_start
        date renewal_date
        string status "Active / Churned / Inactive"
        string risk_level "LOW / MEDIUM / HIGH / Churned"
        string trend "Improving / Stable / Declining"
        string confidence "HIGH / MEDIUM / LOW"
        int csm_id FK
        int am_id FK
        string region
        datetime last_synced_at
        datetime last_manual_edit_at
    }

    TICKETS {
        int id PK
        int client_id FK
        string external_id "qp_id or hs_id"
        string title
        string description
        string status "Open / Closed / In Progress"
        string priority "High / Medium / Low"
        string ticket_type "Support / Bug / Feature"
        datetime created_at
    }

    CLIENT_USERS {
        int id PK
        int client_id FK
        string name
        string email
        string role
        string status "Active / Inactive"
        datetime last_contact_date
        string external_id "QP User ID"
    }

    COMMUNICATIONS {
        int id PK
        int client_id FK
        datetime date
        string type "Email / Meeting / Phone Call / Internal Note"
        string summary
        boolean follow_up_required
    }

    TIMELINE_EVENTS {
        int id PK
        int client_id FK
        datetime event_date
        string title
        string description
        string event_type "Deal / Milestone / Renewal"
    }
```

---

## 4. Authentication, Security & RBAC Scoping

### Role Hierarchy & Access Boundaries
All authorization logic is centralized in [`lib/auth.js`](file:///c:/Users/Admin/Documents/ClientPulse%20Next.js/lib/auth.js). Tokens are passed as `Authorization: Bearer <JWT>` and decoded to extract user identity.

| Role | Access Scope | Clients Visible | Actions Permitted |
| :--- | :--- | :--- | :--- |
| **Admin** | System-Wide | All 175+ Clients | Full administrative control, user provisioning, hard deletions, system configuration. |
| **Manager** | Organization-Wide | All Clients | Global analytics, cross-regional filtering, reassigning CSMs/AMs. |
| **Team Lead** | Regional / Team Scope | Subordinate CSMs + Region | Can view and trigger sync for team members and accounts within their designated region. |
| **CSM** | Account Assigned | `csm_id == user.id` OR `csm_id IS NULL` | Management of assigned portfolio, checkpoint tracking, sync single client. |
| **Account Manager** | Account Assigned | `am_id == user.id` OR `am_id IS NULL` | Commercial expansion, deal management, pipeline forecasting. |

### Security Headers & Standards
The server automatically injects strict HTTP headers via Next.js middleware and API response helpers:
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

---

## 5. Health Score Algorithm Specification

The calculation engine resides in [`lib/healthScore.js`](file:///c:/Users/Admin/Documents/ClientPulse%20Next.js/lib/healthScore.js) and computes a deterministic score from $0$ to $100$.

### Core Metric Weights & Formulas

$$\text{Health Score} = \sum (\text{Component Weight} \times \text{Component Health})$$

| Component | Standard Weight | Evaluation Logic |
| :--- | :---: | :--- |
| **Usage Health** | **25%** | Evaluates active user engagement, logins in the last 30 days, and license utilization ratio. |
| **Communication Health** | **20%** | Recency and frequency of touchpoints (emails, meetings, calls). Drops significantly if no contact in $>45$ days. |
| **Resolution / Support Health** | **15%** | Ratio of closed vs. open support tickets, resolution durations, and pending high-priority bugs. |
| **Product Health** | **15%** | Deployment progress across projects, feature usage depth, and active modules. |
| **Renewal Health** | **15%** | Days remaining until renewal date, historical contract trends, and upcoming check-ins. |
| **Relationship Health** | **10%** | Sentiment scores from notes, NPS/CSAT survey responses, and multi-threaded contact engagement. |

### Classification Tiers
- **Green (Healthy)**: Score $\ge 70 \implies \text{Risk Level: LOW}$
- **Yellow (Attention Needed)**: Score $40 - 69 \implies \text{Risk Level: MEDIUM}$
- **Red (At Risk)**: Score $< 40 \implies \text{Risk Level: HIGH}$
- **Inactive / Churned**: Score $= 0 \implies \text{Risk Level: Churned}$

---

## 6. MCP & External Integration Architecture

```mermaid
sequenceDiagram
    autonumber
    actor User as CSM / User
    participant Browser as Browser Popup Handshake
    participant NextAPI as Next.js API (/api/mcp)
    participant MCPBridge as lib/mcp.js & scripts/qp_mcp_fetch.py
    participant QPServer as QuestionPro MCP (SSE)
    participant DB as SQLite (data/clientpulse.db)

    User->>NextAPI: GET /api/mcp/sso-url
    NextAPI->>MCPBridge: getAuthUrl(redirectUri)
    MCPBridge-->>NextAPI: Returns OAuth 2.1 URL + PKCE (S256)
    NextAPI-->>Browser: Opens Popup window

    User->>QPServer: Authenticates & Authorizes
    QPServer->>NextAPI: Redirects to /api/mcp/auth/callback?code=...
    NextAPI->>MCPBridge: Exchange code + verifier for tokens
    MCPBridge-->>DB: Persists tokens in .mcp_auth/tokens.json
    NextAPI-->>Browser: postMessage({ type: 'mcp-auth-success' }) & window.close()

    User->>NextAPI: POST /api/mcp/sync/client/5 ("Sync Data")
    NextAPI->>MCPBridge: syncClientData(clientId=5)
    MCPBridge->>QPServer: fetch_client_data("Clearview Research")
    QPServer-->>MCPBridge: Returns tickets, users, org details
    MCPBridge->>DB: Ingests tickets & client_users
    MCPBridge->>DB: Recalculates Health Score & updates last_synced_at
    NextAPI-->>User: Returns updated client payload (Score: 97, LOW Risk)
```

### A. QuestionPro MCP Integration (`lib/mcp.js`)
- **Endpoint**: `https://mcp.questionpro.com/admin2` (Streamable HTTP / Server-Sent Events)
- **Token Mechanism**: OAuth 2.1 with SHA-256 PKCE (`code_challenge` / `code_verifier`).
- **33 Active Tools**:
  - `get_org_details`, `get_org_by_id`, `search_organizations`
  - `get_ticket_by_id`, `search_tickets`
  - `get_user_by_id`, `search_users`, `search_global`
  - `get_survey_by_id`, `search_surveys`
  - `list_customer_success_managers`, `list_account_managers`, etc.
- **Authoritative Resolution Strategy**: Direct numeric `external_id` check executes first ($\sim 200\text{ms}$), falling back to corporate email domain search, eliminating redundant multi-datacenter latency.

### B. HubSpot MCP Integration (`lib/hubspot.js`)
- **Strict Read-Only Policy**: External CRM records are inspected for deal amounts, meeting dates, inbound/outbound emails, and support tickets. Mutations to HubSpot are prohibited.
- **Token Management**: Auto-refreshes expired access tokens via `https://api.hubapi.com/oauth/v1/token`.
- **Deduplication Engine**: Uses markers like `[HubSpot Deal] <DealName>` and `[HS-<EmailID>]` in `timeline_events` and `communications` to prevent duplication on repeated syncs.

---

## 7. API Route Reference

### Authentication Routes
| Method | Route | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `POST` | `/api/auth/login` | Authenticates user credentials, returns JWT bearer token | No |
| `GET` | `/api/auth/me` | Retrieves current authenticated profile & RBAC permissions | Yes |

### Client Management Routes
| Method | Route | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `GET` | `/api/clients` | List clients with RBAC scoping, search, and region filters | Yes |
| `POST` | `/api/clients` | Create client record | Yes (Admin/CSM) |
| `GET` | `/api/clients/[id]` | Full client aggregate (checkpoints, tickets, timeline, etc.) | Yes |
| `PUT` | `/api/clients/[id]` | Update client details | Yes |
| `DELETE` | `/api/clients/[id]` | Delete client record | Yes (Admin only) |
| `POST` | `/api/clients/[id]/toggle-checkin` | Toggle monthly CSM check-in status | Yes |
| `POST` | `/api/clients/[id]/draft-checkin` | Generates polite check-in email draft (CSM tone) | Yes |

### QuestionPro MCP Routes
| Method | Route | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `GET` | `/api/mcp/status` | Current QP MCP connection status and available tool catalog | Yes |
| `POST` | `/api/mcp/connect` | Establishes connection session with stored credentials | Yes |
| `POST` | `/api/mcp/disconnect` | Invalidates active session | Yes |
| `GET` | `/api/mcp/sso-url` | Generates OAuth 2.1 authorization URL with PKCE | Yes |
| `GET` | `/api/mcp/auth/callback` | OAuth redirect receiver; closes popup via `postMessage` | No |
| `POST` | `/api/mcp/sync/trigger` | Triggers background portfolio sync (role/region aware) | Yes |
| `GET` | `/api/mcp/sync/status` | Polls batch sync progress and global last sync timestamp | Yes |
| `POST` | `/api/mcp/sync/client/[id]` | Syncs single client live data and recalculates health | Yes |

### HubSpot MCP Routes
| Method | Route | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `GET` | `/api/mcp/hubspot/status` | Connection status and verification of READ-ONLY mode | Yes |
| `POST` | `/api/mcp/hubspot/connect` | Verifies and initializes HubSpot token connection | Yes |
| `POST` | `/api/mcp/hubspot/disconnect` | Disconnects HubSpot session | Yes |
| `GET` | `/api/mcp/hubspot/sso-url` | Generates HubSpot OAuth URL | Yes |
| `POST` | `/api/mcp/hubspot/config` | Stores custom client credentials (`client_id` / `client_secret`) | Yes |
| `GET` | `/api/mcp/hubspot/auth/callback` | OAuth callback returning HTML `postMessage` bridge | No |
| `POST` | `/api/mcp/hubspot/sync/trigger` | Triggers background CRM sync across clients | Yes |
| `GET` | `/api/mcp/hubspot/sync/status` | Polls HubSpot synchronization progress | Yes |

---

## 8. Frontend Component Architecture

```
components/
├── layout/
│   ├── LeftSidebar.jsx          # Collapsible navigation, QP & HubSpot connection indicators
│   ├── TopNavbar.jsx            # User profile, search bar, alerts indicator
│   └── Header.jsx               # Universal title and action header
├── dashboard/
│   ├── HomeDashboard.jsx        # CSM view: personal accounts, quick stats, check-in badges
│   ├── ManagerDashboard.jsx     # Executive view: NRR, churn risks, regional filters
│   └── StatCard.jsx             # Metric cards with trend indicators
├── client/
│   ├── ClientProfile.jsx        # Tabbed container, live "Sync Data" trigger
│   ├── ClientForm.jsx           # Client creation and editing modal
│   └── ClientOverview.jsx       # Health metrics, ACV, renewal status, contacts
├── escalations/
│   ├── EscalationsTab.jsx       # Incident tracking table and status transitions
│   └── EscalationModal.jsx      # Creation and management-escalation modal
└── common/
    └── NavigationShim.jsx       # Next.js 15 compatible route navigation shims
```

### OAuth Popup Protocol Handshake
Popup windows communicate back to the primary dashboard via the standard HTML5 `window.postMessage` API:
- **QuestionPro Success**: `{ type: 'mcp-auth-success' }`
- **QuestionPro Error**: `{ type: 'mcp-auth-error', error: string }`
- **HubSpot Success**: `{ type: 'hubspot-auth-success' }`
- **HubSpot Error**: `{ type: 'hubspot-auth-error', error: string }`

---

## 9. Development, Testing & Operational Runbook

### Prerequisites
- Node.js 22.0.0+ or 24.0.0+
- Python 3.11+ (with `mcp`, `httpx`, `anyio` packages installed)

### Local Development Commands
```bash
# 1. Install dependencies
npm install

# 2. Build production assets
npm run build

# 3. Start production server
npm run start -p 3000

# 4. Or start development server with hot reload
npm run dev
```

### Automated Test Suites
The codebase includes 3 dedicated verification suites:

```bash
# Core API & Route Integrity Suite (17 tests)
node scripts/test-app.js

# End-to-End Business Workflows Suite (8 tests)
node scripts/test-workflows.js

# Comprehensive MCP & HubSpot Integration Suite (27 tests)
node scripts/test-mcp-hubspot.js
```

### Production Maintenance & DB Backup
Because SQLite is running in **WAL mode**, live backups can be safely performed without stopping the Next.js process:
```bash
# Online safe backup
node -e "
import('./lib/db.js').then(({ db }) => {
  db.raw.exec('VACUUM INTO \"data/backup_clientpulse.db\";');
  console.log('Online backup complete.');
});
"
```
