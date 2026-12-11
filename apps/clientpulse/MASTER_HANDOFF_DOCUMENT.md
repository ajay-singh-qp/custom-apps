# ClientPulse Next.js — Master Handoff & Continuity Document

> **Target Audience:** Next Antigravity Instance / Software Engineer  
> **Repository:** `c:\Users\Admin\Documents\ClientPulse Next.js`  
> **Original Conversation ID:** `9a1884a7-dc1a-4cb1-9d9d-d76cfe30abdd`  
> **Handoff Date:** 06 November 2026  
> **Pendrive Backup Path:** `D:\Antigravity_ClientPulse_Handoff`

---

## 1. Executive Summary & Context

ClientPulse is a full-stack Customer Success & Account Management (CSM & AM) platform tailored for **QuestionPro**. 
The system was completely migrated from a legacy Python/FastAPI codebase to a unified, high-performance **Next.js 14 App Router** application running on an embedded **SQLite** database (`better-sqlite3`).

### Key Highlights & Current State:
1. **Tech Stack:** Next.js 14 (App Router), React 18, Tailwind CSS, Lucide React, SQLite (`better-sqlite3`), JWT Authentication (`bcryptjs`, `jsonwebtoken`).
2. **Dual-Role Platform:** Serves both Customer Success Managers (CSMs) and Account Managers (AMs). Accounts track assigned CSMs, AMs, portfolio metrics, checkpoints, and certification matrix.
3. **QuestionPro Customer Health Score (CHS):** Enterprise 100-point model across 5 categories, cadence-normalized (Monthly, Quarterly, Half-yearly, Annually, Ad hoc), with confidence metrics and separate risk overrides.
4. **Verified NRR & Revenue Metrics:** Cohort Net Revenue Retention (NRR) strictly separates existing customer performance from newly acquired customers (New ACV is excluded from Cohort NRR and calculated separately in Total Company Ending ACV).
5. **Dynamic Check-in Email Generator:** Pulls real QuestionPro product updates, respects customer license tiers (no higher-tier boilerplate), handles custom CSM/AM prompt directives, and dynamically re-generates based on check-in type.
6. **Universal Date Format:** Standardized across all tables, cards, timelines, and modals to `DD Month YYYY` (e.g., `05 Nov 2026`), with legacy date sanitization.

---

## 2. Architecture & File Structure

```
ClientPulse Next.js/
├── app/
│   ├── api/
│   │   ├── auth/                  # Login, verify, logout, password change
│   │   ├── clients/               # Client CRUD, filtering, sync, health recalculation
│   │   │   └── [id]/
│   │   │       ├── checkin/       # Checkpoints and check-in timeline
│   │   │       ├── draft-checkin/ # AI-driven check-in email generator
│   │   │       └── research/      # AI Researcher & domain intelligence
│   │   ├── certifications/        # CSM/AM certification tracking & matrix
│   │   ├── analytics/             # Revenue analytics (NRR, GRR, Logo Retention)
│   │   ├── hubspot/               # HubSpot sync & communication logs
│   │   └── questionpro/           # QuestionPro sync & usage ingestion
│   ├── clients/                   # Client profile & account pages
│   ├── dashboard/                 # CSM & AM operational dashboard
│   ├── analytics/                 # Financial & retention analytics
│   └── layout.jsx                 # Root layout with ThemeProvider & Navigation
├── components/
│   ├── client/                    # ClientProfile, HealthBreakdownModal, DraftCheckinModal
│   ├── dashboard/                 # HealthTrends, PortfolioOverview, MetricCards
│   ├── analytics/                 # NRRBreakdownModal, RetentionCharts
│   └── ui/                        # Reusable UI primitives (Button, Modal, Badge, Tooltip)
├── data/
│   └── clientpulse.db             # Primary SQLite database
├── features/
│   ├── checkpoints/               # Checkpoint timeline & deliverables
│   └── research/                  # AI Researcher client insights
├── lib/
│   ├── db.js                      # better-sqlite3 database connection & helpers
│   ├── auth.js                    # JWT token creation & cookie validation
│   └── healthScore.js             # QuestionPro 100-point CHS calculation engine
├── utils/
│   ├── formatters.js              # Universal date formatters (DD Month YYYY) & currency
│   └── calculations.js            # Metric calculation utilities
├── START.bat                      # Production startup script (checks .next\BUILD_ID)
├── DEV.bat                        # Development startup script
└── package.json                   # Dependencies and scripts
```

---

## 3. Core Formulas & Business Logic

### A. Net Revenue Retention (NRR) & Retention Metrics
* **Cohort Definition:** Only customers active at the start of the measurement period.
* **Cohort NRR Formula:**
  $$\text{NRR (\%)} = \left(\frac{\text{Starting ACV} + \text{Expansion ACV} - \text{Contraction ACV} - \text{Churned ACV}}{\text{Starting ACV}}\right) \times 100$$
  > [!IMPORTANT]
  > **New ACV must be completely excluded from Cohort NRR!**

* **Cohort Ending ACV:**
  $$\text{Cohort Ending ACV} = \text{Starting ACV} + \text{Expansion} - \text{Contraction} - \text{Churn}$$

* **Total Company Ending ACV (Separately Displayed):**
  $$\text{Total Ending ACV} = \text{Starting ACV} + \text{Expansion} + \text{New ACV} - \text{Contraction} - \text{Churn}$$

* **Logo Retention (%):**
  $$\text{Logo Retention (\%)} = \left(\frac{\text{Starting Cohort Retained Customers}}{\text{Total Starting Cohort Customers}}\right) \times 100$$
  *(Excludes new logos acquired during the period).*

* **Gross Revenue Retention (GRR %):**
  $$\text{GRR (\%)} = \left(\frac{\text{Starting ACV} - \text{Contraction} - \text{Churn}}{\text{Starting ACV}}\right) \times 100$$

---

### B. QuestionPro Customer Health Score (CHS — 100 Points)
Implemented in [`lib/healthScore.js`](file:///c:/Users/Admin/Documents/ClientPulse%20Next.js/lib/healthScore.js).

| Category | Points | Sub-metrics & Weightings |
| :--- | :---: | :--- |
| **1. Product Adoption** | **40 pts** | - Cadence-normalized survey creation (15 pts)<br>- Survey launch activity (10 pts)<br>- Feature adoption depth (5 pts)<br>- Active projects/workflows (5 pts)<br>- Usage trend vs baseline (5 pts) |
| **2. Customer Engagement** | **20 pts** | - Actual customer replies (not opens/sends) (5 pts)<br>- Meetings attended (5 pts)<br>- QBR / executive business reviews (4 pts)<br>- Responses to critical requests (3 pts)<br>- Training & enablement participation (3 pts) |
| **3. Support Experience** | **15 pts** | - Zero unresolved critical/high-priority tickets (5 pts)<br>- SLA compliance rate (4 pts)<br>- Absence of recurring technical issues (3 pts)<br>- Positive CSAT / ticket feedback (3 pts) |
| **4. Value Realization** | **15 pts** | - Primary business use case actively supported (4 pts)<br>- Customer achieves documented goals (4 pts)<br>- Regular reports and dashboards usage (3 pts)<br>- Customer-confirmed business value (4 pts) |
| **5. Commercial & Renewal Health** | **10 pts** | - No cancellation or non-renewal intent (4 pts)<br>- Positive renewal progress milestone (3 pts)<br>- No known budget/procurement blocker (2 pts)<br>- Expansion pipeline or stable multi-year contract (1 pt) |

#### Critical Rules for Health Scoring:
1. **Cadence Normalization:** Clients are assigned an expected usage cadence (`Monthly`, `Quarterly`, `Half-yearly`, `Annually`, `Ad hoc`). Do **not** penalize a quarterly customer for lack of daily logins.
2. **No Response Volume Assumptions:** Survey response counts/rates are **not** tracked by QuestionPro API at this level; do not penalize clients for missing response counts.
3. **Unknown vs Zero:** Missing data fields are designated as `Unknown` and reduce the **Confidence Score (%)**, rather than dropping the raw score to zero.
4. **Risk Overrides:** If a client has explicit cancellation intent or critical technical blockers, an override banner is shown (e.g., `OVERRIDE: AT RISK`), while preserving the underlying category calculation for auditability.
5. **Hover Tooltips:** Every category and sub-metric displays an explainable text breakdown on hover explaining exactly why points were awarded or deducted.

---

### C. Check-In Email Generator
Located in [`app/api/clients/[id]/draft-checkin/route.js`](file:///c:/Users/Admin/Documents/ClientPulse%20Next.js/app/api/clients/[id]/draft-checkin/route.js):
- Reads active features and QuestionPro edition from client record (`Research`, `Enterprise`, `Workforce`, `Customer Experience`).
- Pulls authentic updates from the `product_updates` table (synced from `questionpro.com/updates`).
- Tailors content for CSM vs AM focus:
  - CSM: Product adoption, milestone achievement, upcoming training, workflow improvements.
  - AM: Commercial check-in, contract renewals, license utilization, multi-year benefits.
- Dynamic check-in types: `Regular Check-in`, `Executive QBR`, `Renewal Milestone`, `Support Escalation Follow-up`.
- Custom instructions: CSM/AM custom prompt input is seamlessly injected into the draft synthesis.

---

### D. Universal Date Formatting
Standard: `DD Month YYYY` (e.g., `05 Nov 2026`).  
Implemented in [`utils/formatters.js`](file:///c:/Users/Admin/Documents/ClientPulse%20Next.js/utils/formatters.js):
- Function: `formatUniversalDate(dateInput)`
- Handles ISO strings, Unix timestamps (seconds & milliseconds), and SQL datetime strings.
- Automatically handles legacy corrupt dates (< 1970) and invalid values safely without crashing React components.

---

## 4. Chronological Trajectory of User Requests (Turns 1 – 70)

| Turn Range | Primary User Requests | Implemented Solution |
| :--- | :--- | :--- |
| **Turns 1–10** | Tech stack migration from Python to Next.js; Password changes (`Aditya!123`); Dev documentation and initial security audits. | Next.js 14 App Router scaffolding; SQLite DB schema creation; JWT authentication; Dev Docs and Security Audit reports. |
| **Turns 11–20** | MCP & HubSpot sync latency; Background process handling; Checkpoints UI revamp; Concurrent user sync handling. | Background queue processing; Region-wise sync schedule (APAC 5AM IST, EU 12PM IST, US 5PM IST); Checkpoints timeline. |
| **Turns 21–30** | Account lists reassignment; Correct CSM & AM mapping; Churn & revenue modals; Certification matrix by role (Admin/Manager/TL). | Role-based certification visibility; Correct account assignment queries; Starting ACV and churn data tracking. |
| **Turns 31–40** | Clean naming conventions (remove "Team Edition Sub Account"); Email templates; 4-month data cutoff rule; Removing filler/hallucinations. | Cleanup of license edition labels; Removal of dummy data; Real QuestionPro update integration; 4-month data recency window. |
| **Turns 41–50** | Dual CSM & AM workflow; Custom instructions prompt for check-in email; AI summary improvements (who said what). | Shared AM/CSM architecture; Customization text prompt for emails; Sender-attributed communication summaries. |
| **Turns 51–60** | Ticket ID format (`qp_{number}` to plain number); Distinction between Support vs Billing tickets; Package size reduction to ~450MB. | Ticket parser normalization; Separate classification for payment/support; Optimization of dependencies and build output. |
| **Turns 61–70** | Human-readable meeting summaries; Universal date formatting (`DD Month YYYY`); Correct NRR formula excluding New ACV; CHS 100-pt formula. | Verified NRR formula and breakdown modal; QuestionPro CHS implementation; Removal of redundant badges; Build validation in `START.bat`. |

---

## 5. How to Run and Verify the Application

### Starting the Production Server
```cmd
cd "c:\Users\Admin\Documents\ClientPulse Next.js"
START.bat
```
`START.bat` checks if `.next\BUILD_ID` exists:
- If missing: automatically triggers `npm run build`.
- Then launches `npm run start` on `http://localhost:3000`.

### Starting in Development Mode
```cmd
cd "c:\Users\Admin\Documents\ClientPulse Next.js"
DEV.bat
```
*(Runs `npm run dev` on port 3000).*

### Database Access & Verification
Primary SQLite database: `data/clientpulse.db`
```cmd
node -e "const db = require('better-sqlite3')('data/clientpulse.db'); console.log('Client count:', db.prepare('SELECT count(*) as c FROM clients').get().c);"
```

---

## 6. Files Stored on Pendrive (`D:\Antigravity_ClientPulse_Handoff`)

1. **`MASTER_HANDOFF_DOCUMENT.md`**: This complete technical manual and handoff brief.
2. **`CONVERSATION_HISTORY_FULL.md`**: Full transcript of all 70 user turns and agent responses.
3. **`conversation_transcript.json`**: Structured JSON array of all conversation events.
4. **`raw_logs/`**: Exact copies of `transcript.jsonl` (11.7 MB) and `transcript_full.jsonl` (14.9 MB).
5. **`antigravity_brain_9a1884a7-dc1a-4cb1-9d9d-d76cfe30abdd/`**: Full backup of the Antigravity conversation brain directory including all artifacts, uploaded media, and execution steps.
6. **`CONTINUE_PROMPT.txt`**: One-line prompt ready for the next Antigravity session.

---

## 7. Instructions for Next Antigravity Instance

When a new Antigravity session starts, prompt it with:
```
I am continuing the ClientPulse Next.js project. 
Please read D:\Antigravity_ClientPulse_Handoff\MASTER_HANDOFF_DOCUMENT.md and resume from Turn 70.
The application is located at c:\Users\Admin\Documents\ClientPulse Next.js.
```
Everything is tested, verified, and ready for immediate continuity.
