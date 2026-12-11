// lib/db.js — Universal High-Performance PostgreSQL Database Adapter for QuestionPro Custom Apps.
//
// Tuned strictly for Custom Apps platform constraints:
// - Memory: 1 GB (pg.Pool capped at max 5 connections, lean statement buffer)
// - CPU: 0.5 vCPU (In-memory TTL micro-cache for heavy aggregations, prepared query re-use)
// - Disk: 10 GB (Stateless container runtime, zero local DB file dependencies)
//
// Pure PostgreSQL Architecture:
// 1. Production / Docker: Native PostgreSQL via pg.Pool (connects to DB_HOST).
// 2. Offline / Local Fallback: Native PostgreSQL in-memory via pg-mem with pre-seeded dataset.
// 100% PostgreSQL compliant — zero SQLite dependencies.

import pg from 'pg';
import path from 'node:path';
import fs from 'node:fs';
import {
  getPersistentDataDir,
  migrateNewestFileIfNeeded,
  writeFileDurable,
  readJsonWithBackup
} from './storagePaths.js';

const { Pool } = pg;

const isPgConfigured = Boolean(process.env.DB_HOST);

// Lightweight in-memory TTL query cache for read-heavy analytics (0.5 CPU optimization)
const queryCache = new Map();
const CACHE_TTL_MS = 15000; // 15 seconds cache for heavy aggregations

function getCachedResult(key) {
  const item = queryCache.get(key);
  if (!item) return null;
  if (Date.now() - item.ts > CACHE_TTL_MS) {
    queryCache.delete(key);
    return null;
  }
  return item.data;
}

function setCachedResult(key, data) {
  if (queryCache.size > 200) {
    const firstKey = queryCache.keys().next().value;
    queryCache.delete(firstKey);
  }
  queryCache.set(key, { data, ts: Date.now() });
}

let cacheGeneration = 1;
export function getCacheGeneration() {
  return cacheGeneration;
}
export function clearCache() {
  queryCache.clear();
  cacheGeneration += 1;
}

// Convert SQLite-style '?' placeholders to PostgreSQL '$1, $2, ...' and SQLite functions to PostgreSQL
export function normalizeSqlForPg(sql) {
  if (typeof sql !== 'string') return sql;
  let paramIndex = 1;
  let normalized = sql.replace(/\?/g, () => `$${paramIndex++}`);
  normalized = normalized.replace(/\bdatetime\s*\(\s*['"]now['"]\s*\)/gi, 'NOW()');
  normalized = normalized.replace(/\bstrftime\s*\(\s*['"]%Y-%m['"]\s*,\s*([^)]+)\)/gi, "to_char($1, 'YYYY-MM')");
  normalized = normalized.replace(/\bstrftime\s*\(\s*['"]%Y['"]\s*,\s*([^)]+)\)/gi, "to_char($1, 'YYYY')");
  // Normalize SQLite integer booleans on boolean columns for PostgreSQL
  normalized = normalized.replace(/\b([a-zA-Z0-9_.]*(?:is_archived|is_snoozed|is_completed|is_read|is_verified|is_active|is_manually_locked|is_critical|is_edited|monthly_checkin_done|deck_shared|recurring_issue|remind_me|follow_up_required|follow_up_completed|is_major_milestone))\s*=\s*0\b/gi, '$1 = FALSE');
  normalized = normalized.replace(/\b([a-zA-Z0-9_.]*(?:is_archived|is_snoozed|is_completed|is_read|is_verified|is_active|is_manually_locked|is_critical|is_edited|monthly_checkin_done|deck_shared|recurring_issue|remind_me|follow_up_required|follow_up_completed|is_major_milestone))\s*=\s*1\b/gi, '$1 = TRUE');
  return normalized;
}

// --- Initialize PostgreSQL Engine ---
let activePool = global.__clientpulse_pg_pool__;
let isUsingLivePg = global.__clientpulse_is_live_pg__ || false;
const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';

const LIVE_STATE_TABLES = [
  'users', 'clients', 'projects', 'communications', 'tickets', 'alerts',
  'notes', 'timeline_events', 'client_users', 'checkpoints', 'health_history',
  'deals', 'escalations', 'escalation_comments', 'escalation_history',
  'internal_messages',
  'csm_skills', 'user_certifications', 'client_checklists', 'system_options',
  'product_updates', 'sync_schedules_history', 'admin_logs', 'formula_configs',
  'deleted_sync_items'
];

function getLiveStatePath() {
  const target = path.join(getPersistentDataDir(), 'pg_live_state.json');
  if (!isBuildPhase) {
    migrateNewestFileIfNeeded(target, ['data/pg_live_state.json', 'pg_live_state.json']);
  }
  return target;
}

export function persistStateSync() {
  if (isBuildPhase || isUsingLivePg) return false;
  const mem = global.__clientpulse_mem_db__;
  if (!mem || !global.__clientpulse_db_seeded__) return false;

  if (global.__clientpulse_persist_timer__) {
    clearTimeout(global.__clientpulse_persist_timer__);
    global.__clientpulse_persist_timer__ = null;
  }

  try {
    const livePath = getLiveStatePath();
    const snapshot = { savedAt: new Date().toISOString() };
    for (const tbl of LIVE_STATE_TABLES) {
      try {
        snapshot[tbl] = mem.public.many(`SELECT * FROM ${tbl}`);
      } catch {
        snapshot[tbl] = [];
      }
    }
    writeFileDurable(livePath, JSON.stringify(snapshot), { keepBackup: true });
    return true;
  } catch (err) {
    console.warn('[pg-mem] Persist warning:', err.message);
    return false;
  }
}

function schedulePersistState() {
  if (isBuildPhase || isUsingLivePg || !global.__clientpulse_db_seeded__) return;
  if (global.__clientpulse_persist_timer__) {
    clearTimeout(global.__clientpulse_persist_timer__);
  }
  global.__clientpulse_persist_timer__ = setTimeout(() => {
    persistStateSync();
  }, 250);
  if (typeof global.__clientpulse_persist_timer__?.unref === 'function') {
    global.__clientpulse_persist_timer__.unref();
  }
}

if (!global.__clientpulse_persist_hooks_registered__) {
  global.__clientpulse_persist_hooks_registered__ = true;
  const flushOnExit = () => {
    try { persistStateSync(); } catch {}
  };
  process.on('beforeExit', flushOnExit);
  process.on('exit', flushOnExit);
  process.on('SIGINT', () => { flushOnExit(); process.exit(0); });
  process.on('SIGTERM', () => { flushOnExit(); process.exit(0); });
}

if (!activePool) {
  let useLivePg = false;

  if (isPgConfigured) {
    try {
      const probePool = new Pool({
        host: process.env.DB_HOST,
        port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || 'root',
        database: process.env.DB_NAME || 'clientpulse',
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 1500, // Fast 1.5s probe
        statement_timeout: 15000,
      });

      const client = await probePool.connect();
      client.release();

      probePool.on('error', (err) => {
        console.error('[PostgreSQL Pool Error]:', err.message);
      });

      activePool = probePool;
      useLivePg = true;
      isUsingLivePg = true;
      global.__clientpulse_is_live_pg__ = true;
      console.log(`[PostgreSQL] Connected to ${process.env.DB_HOST}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'clientpulse'}`);
      global.__clientpulse_pg_pool__ = activePool;
    } catch (probeErr) {
      console.warn(`[PostgreSQL Probe Notice]: Could not reach ${process.env.DB_HOST} (${probeErr.message}). Switching to native in-memory PostgreSQL engine (pg-mem).`);
      useLivePg = false;
    }
  }

  if (!useLivePg) {
    // In-Memory PostgreSQL engine (pg-mem) for offline build & testing
    const { newDb } = await import('pg-mem');
    const memDb = newDb();
    global.__clientpulse_mem_db__ = memDb;

    // Register PostgreSQL utility functions
    memDb.public.registerFunction({
      name: 'to_char',
      args: ['timestamp with time zone', 'text'],
      returns: 'text',
      implementation: (date) => {
        if (!date) return null;
        const d = new Date(date);
        const yr = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        return `${yr}-${mo}`;
      }
    });

    memDb.public.registerFunction({
      name: 'to_char',
      args: ['date', 'text'],
      returns: 'text',
      implementation: (date) => {
        if (!date) return null;
        const d = new Date(date);
        const yr = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        return `${yr}-${mo}`;
      }
    });

    const adapter = memDb.adapters.createPg();
    activePool = new adapter.Pool();

    // Initialize Schema
    const schemaDdl = `
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        role VARCHAR(100) NOT NULL DEFAULT 'CSM',
        department VARCHAR(100),
        status VARCHAR(100) NOT NULL DEFAULT 'Active',
        credential_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        region VARCHAR(100),
        manager_id INTEGER,
        last_active_at TIMESTAMP WITH TIME ZONE
      );

      CREATE TABLE IF NOT EXISTS clients (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        industry VARCHAR(255),
        description TEXT,
        main_contact_name VARCHAR(255),
        main_contact_email VARCHAR(255),
        main_contact_phone VARCHAR(100),
        secondary_contact_name VARCHAR(255),
        secondary_contact_email VARCHAR(255),
        contract_value DOUBLE PRECISION DEFAULT 0.0,
        contract_start DATE,
        renewal_date DATE,
        active_users INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(100) NOT NULL DEFAULT 'Active',
        overview TEXT,
        next_action VARCHAR(500),
        next_action_due DATE,
        manual_health_score INTEGER,
        manual_risk_override VARCHAR(100),
        manual_risk_reason TEXT,
        logo_color VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        sentiment_score DOUBLE PRECISION DEFAULT 0.0,
        ai_summary TEXT,
        external_id VARCHAR(255),
        owner_id INTEGER,
        logo_url VARCHAR(500),
        interested_features TEXT,
        ai_features_used TEXT,
        ai_pain_points TEXT,
        renewal_status VARCHAR(255) DEFAULT 'Pending',
        previous_health_score INTEGER,
        survey_last_launched_date DATE,
        trend VARCHAR(100),
        confidence VARCHAR(100),
        positive_signals TEXT,
        risk_signals TEXT,
        issue_status VARCHAR(100),
        risk_level VARCHAR(100),
        last_synced_at TIMESTAMP WITH TIME ZONE,
        last_manual_edit_at TIMESTAMP WITH TIME ZONE,
        is_manually_locked BOOLEAN DEFAULT FALSE,
        licensed_users INTEGER DEFAULT 0,
        csm_id INTEGER,
        region VARCHAR(100),
        monthly_checkin_done BOOLEAN DEFAULT FALSE,
        monthly_checkin_month INTEGER,
        renewal_status_changed_at TIMESTAMP WITH TIME ZONE,
        csm_assigned_at TIMESTAMP WITH TIME ZONE,
        onboarding_meeting_link TEXT,
        onboarding_description TEXT,
        am_id INTEGER,
        last_qbr_date DATE,
        next_qbr_date DATE,
        qbr_status VARCHAR(100),
        addon_revenue DOUBLE PRECISION DEFAULT 0.0,
        project_revenue DOUBLE PRECISION DEFAULT 0.0,
        license_type VARCHAR(255),
        account_executive VARCHAR(255),
        billing_period VARCHAR(255),
        product_use_case VARCHAR(255),
        account_type VARCHAR(255),
        portfolio VARCHAR(255),
        audience_markup DOUBLE PRECISION,
        quick_sample VARCHAR(255),
        usage_cadence VARCHAR(100) DEFAULT 'Quarterly',
        primary_user_id INTEGER,
        primary_user_name VARCHAR(255),
        primary_user_email VARCHAR(255),
        primary_user_phone VARCHAR(100),
        client_health_score INTEGER,
        active_projects INTEGER DEFAULT 0,
        open_tickets INTEGER DEFAULT 0,
        last_activity_date TIMESTAMP WITH TIME ZONE,
        arr DOUBLE PRECISION DEFAULT 0.0,
        calculated_health_score INTEGER,
        health_confidence VARCHAR(100),
        health_missing_data TEXT,
        health_override_reason TEXT,
        health_explanation TEXT,
        product_adoption_score INTEGER,
        customer_engagement_score INTEGER,
        support_experience_score INTEGER,
        value_realization_score INTEGER,
        commercial_renewal_score INTEGER,
        adoption_subscores TEXT,
        engagement_subscores TEXT,
        support_subscores TEXT,
        value_subscores TEXT,
        commercial_subscores TEXT,
        positive_signals_list TEXT,
        negative_signals_list TEXT,
        missing_info_list TEXT,
        recommended_csm_actions TEXT,
        data_completeness_pct INTEGER,
        expected_usage_cadence VARCHAR(100),
        last_meaningful_activity_date TIMESTAMP WITH TIME ZONE,
        next_expected_activity_date TIMESTAMP WITH TIME ZONE,
        historical_health_scores TEXT,
        health_score_trend VARCHAR(100),
        active_workflows INTEGER DEFAULT 0,
        primary_use_case_supported BOOLEAN DEFAULT FALSE,
        customer_confirmed_value BOOLEAN DEFAULT FALSE,
        explicit_cancellation_intent BOOLEAN DEFAULT FALSE,
        qbr_attendance_count INTEGER DEFAULT 0,
        actual_replies_count INTEGER DEFAULT 0,
        unresolved_critical_tickets INTEGER DEFAULT 0,
        expansion_opp_or_stable BOOLEAN DEFAULT FALSE,
        sla_breaches_count INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS projects (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        owner VARCHAR(255),
        status VARCHAR(100) NOT NULL DEFAULT 'In Progress',
        start_date DATE,
        target_date DATE,
        progress INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        responses_count INTEGER DEFAULT 0,
        last_response_date TIMESTAMP WITH TIME ZONE
      );

      CREATE TABLE IF NOT EXISTS communications (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        date TIMESTAMP WITH TIME ZONE NOT NULL,
        type VARCHAR(100) NOT NULL,
        summary TEXT NOT NULL,
        follow_up_required BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        follow_up_completed BOOLEAN DEFAULT FALSE,
        features_of_interest VARCHAR(500),
        ai_summary TEXT
      );

      CREATE TABLE IF NOT EXISTS tickets (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        status VARCHAR(100) DEFAULT 'Open',
        priority VARCHAR(100) DEFAULT 'Medium',
        ticket_type VARCHAR(100) DEFAULT 'Support',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        resolved_at TIMESTAMP WITH TIME ZONE,
        first_reply_time INTEGER,
        resolution_time INTEGER,
        client_reply TEXT,
        eta TIMESTAMP WITH TIME ZONE,
        reminder_enabled BOOLEAN DEFAULT FALSE,
        is_manually_edited BOOLEAN DEFAULT FALSE,
        is_critical BOOLEAN DEFAULT FALSE,
        external_id VARCHAR(255)
      );

      CREATE TABLE IF NOT EXISTS alerts (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        alert_type VARCHAR(100) NOT NULL,
        severity VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT,
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        is_archived BOOLEAN NOT NULL DEFAULT FALSE,
        is_snoozed BOOLEAN NOT NULL DEFAULT FALSE,
        snooze_until TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS notes (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        content TEXT NOT NULL,
        tags VARCHAR(500),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS timeline_events (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        event_date DATE NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        event_type VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        remind_me BOOLEAN DEFAULT FALSE,
        reminder_date TIMESTAMP WITH TIME ZONE
      );

      CREATE TABLE IF NOT EXISTS client_users (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255),
        role VARCHAR(255),
        status VARCHAR(100) NOT NULL DEFAULT 'Active',
        last_contact_channel VARCHAR(100),
        last_contact_date TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        gender VARCHAR(50) DEFAULT 'N/A',
        external_id VARCHAR(255),
        description TEXT,
        is_manually_edited BOOLEAN DEFAULT FALSE
      );

      CREATE TABLE IF NOT EXISTS checkpoints (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        type VARCHAR(100) NOT NULL,
        name VARCHAR(255) NOT NULL,
        status VARCHAR(100) NOT NULL,
        date DATE,
        description TEXT,
        meeting_link VARCHAR(500),
        is_major_milestone BOOLEAN NOT NULL DEFAULT FALSE,
        order_index INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        deck_shared BOOLEAN DEFAULT FALSE,
        include_in_score BOOLEAN DEFAULT TRUE
      );

      CREATE TABLE IF NOT EXISTS health_history (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        score INTEGER NOT NULL,
        reason VARCHAR(500),
        date DATE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS deals (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        outcome VARCHAR(100) NOT NULL,
        reason TEXT,
        owner VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        deal_type VARCHAR(100),
        project_type VARCHAR(100),
        addon_type VARCHAR(100),
        number_of_respondents VARCHAR(100),
        amount DOUBLE PRECISION DEFAULT 0.0,
        start_date DATE,
        delivery_date DATE
      );

      CREATE TABLE IF NOT EXISTS escalations (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        title VARCHAR(255) NOT NULL,
        reason TEXT NOT NULL,
        severity VARCHAR(100) NOT NULL,
        status VARCHAR(100) NOT NULL,
        current_level VARCHAR(100) NOT NULL,
        created_by_id INTEGER,
        assigned_to_id INTEGER,
        tl_notes TEXT,
        management_notes TEXT,
        resolution_notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        escalated_to_management_at TIMESTAMP WITH TIME ZONE,
        resolved_at TIMESTAMP WITH TIME ZONE,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS escalation_comments (
        id SERIAL PRIMARY KEY,
        escalation_id INTEGER,
        user_id INTEGER,
        message TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS escalation_history (
        id SERIAL PRIMARY KEY,
        escalation_id INTEGER,
        user_id INTEGER,
        field_name VARCHAR(100) NOT NULL,
        old_value TEXT,
        new_value TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS csm_skills (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        issuing_org VARCHAR(255),
        description TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS user_certifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER,
        skill_id INTEGER,
        skill_name VARCHAR(255) NOT NULL,
        category VARCHAR(100),
        credential_url TEXT,
        is_verified BOOLEAN DEFAULT FALSE,
        verified_by_id INTEGER,
        verified_at TIMESTAMP WITH TIME ZONE,
        issue_date DATE,
        expiry_date DATE,
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS client_checklists (
        id SERIAL PRIMARY KEY,
        client_id INTEGER,
        phase VARCHAR(100) NOT NULL,
        task_name VARCHAR(255) NOT NULL,
        description TEXT,
        target_days INTEGER,
        is_completed BOOLEAN DEFAULT FALSE,
        completed_at TIMESTAMP WITH TIME ZONE,
        due_date DATE,
        meeting_link TEXT,
        include_in_score BOOLEAN DEFAULT TRUE,
        order_index INTEGER DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS system_options (
        id SERIAL PRIMARY KEY,
        category VARCHAR(100) NOT NULL,
        label VARCHAR(255) NOT NULL,
        value VARCHAR(255) NOT NULL,
        description TEXT,
        color VARCHAR(50),
        is_active BOOLEAN DEFAULT TRUE,
        order_index INTEGER DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS product_updates (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        category VARCHAR(100),
        edition VARCHAR(100) DEFAULT 'All',
        release_date DATE,
        tags VARCHAR(255),
        source_url VARCHAR(500),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS sync_schedules_history (
        id SERIAL PRIMARY KEY,
        region VARCHAR(100) NOT NULL,
        slot VARCHAR(100) NOT NULL,
        status VARCHAR(100) NOT NULL,
        details TEXT,
        started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMP WITH TIME ZONE
      );

      CREATE TABLE IF NOT EXISTS admin_logs (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(50),
        action_type VARCHAR(100),
        entity_type VARCHAR(100),
        entity_id VARCHAR(100),
        previous_value TEXT,
        new_value TEXT,
        timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS formula_configs (
        key VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        scope VARCHAR(50) NOT NULL DEFAULT 'client',
        description TEXT,
        expression TEXT NOT NULL,
        default_expression TEXT NOT NULL,
        unit VARCHAR(50),
        is_active BOOLEAN DEFAULT TRUE,
        updated_by VARCHAR(255),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS deleted_sync_items (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL,
        item_type VARCHAR(50) NOT NULL,
        item_key VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS internal_messages (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL,
        parent_id INTEGER,
        sender_id INTEGER NOT NULL,
        sender_name VARCHAR(255) NOT NULL,
        sender_role VARCHAR(100),
        recipient_id INTEGER,
        recipient_name VARCHAR(255),
        participant_ids TEXT DEFAULT '[]',
        message TEXT NOT NULL,
        is_edited BOOLEAN DEFAULT FALSE,
        edited_at TIMESTAMP WITH TIME ZONE,
        read_by_ids TEXT DEFAULT '[]',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `;

    await activePool.query(schemaDdl);
    await activePool.query("ALTER TABLE alerts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();").catch(() => {});
    await activePool.query("ALTER TABLE client_checklists ADD COLUMN IF NOT EXISTS include_in_score BOOLEAN DEFAULT TRUE;").catch(() => {});
    await activePool.query("ALTER TABLE clients ADD COLUMN IF NOT EXISTS previous_license_type VARCHAR(255);").catch(() => {});
    await activePool.query("ALTER TABLE clients ADD COLUMN IF NOT EXISTS license_change_type VARCHAR(50);").catch(() => {});
    await activePool.query("ALTER TABLE clients ADD COLUMN IF NOT EXISTS license_upgrade_revenue DOUBLE PRECISION DEFAULT 0.0;").catch(() => {});
    await activePool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS theme_preference TEXT;").catch(() => {});
    await activePool.query(`
      CREATE TABLE IF NOT EXISTS ai_research_logs (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL,
        user_id INTEGER,
        q VARCHAR(300) NOT NULL,
        a VARCHAR(500),
        mode VARCHAR(30) DEFAULT 'chat',
        ts TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `).catch(() => {});
    await activePool.query("ALTER TABLE checkpoints ADD COLUMN IF NOT EXISTS include_in_score BOOLEAN DEFAULT TRUE;").catch(() => {});
    await activePool.query("ALTER TABLE client_users ADD COLUMN IF NOT EXISTS is_manually_edited BOOLEAN DEFAULT FALSE;").catch(() => {});
    await activePool.query("ALTER TABLE tickets ADD COLUMN IF NOT EXISTS is_critical BOOLEAN DEFAULT FALSE;").catch(() => {});
    await activePool.query("ALTER TABLE internal_messages ADD COLUMN IF NOT EXISTS participant_ids TEXT DEFAULT '[]';").catch(() => {});
    await activePool.query("ALTER TABLE internal_messages ADD COLUMN IF NOT EXISTS is_edited BOOLEAN DEFAULT FALSE;").catch(() => {});
    await activePool.query("ALTER TABLE internal_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMP WITH TIME ZONE;").catch(() => {});

    // Fast-batch load from persistent live state if available, otherwise fall back to seed_data.json
    const liveStatePath = getLiveStatePath();
    const useLiveState = !isBuildPhase && fs.existsSync(liveStatePath);
    const possibleSeedPaths = [
      path.resolve(process.cwd(), 'data', 'seed_data.json'),
      path.resolve('C:/Users/Admin/Documents/ClientPulse CustomApp/data/seed_data.json'),
    ];
    const sourcePath = useLiveState ? liveStatePath : possibleSeedPaths.find((p) => fs.existsSync(p));

    if (sourcePath) {
      try {
        const seed = useLiveState
          ? readJsonWithBackup(sourcePath)
          : JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
        if (!seed) throw new Error(`Could not parse state from ${sourcePath}`);
        const tablesToSeed = useLiveState
          ? LIVE_STATE_TABLES
          : [
              'users',
              'clients',
              'system_options',
              'product_updates',
              'csm_skills',
              'user_certifications',
              'checkpoints',
              'health_history',
              'deals',
              'client_checklists',
              'alerts',
              'notes',
              'timeline_events',
              'client_users',
              'projects',
              'communications',
              'tickets',
              'escalations',
              'formula_configs',
            ];

        for (const tbl of tablesToSeed) {
          const rows = seed[tbl] || [];
          if (rows.length === 0) continue;

          // Only shift timestamps on initial static seed load, never on saved live state
          if (!useLiveState && tbl === 'client_users') {
            const dates = rows.map((r) => r.last_contact_date).filter(Boolean);
            if (dates.length > 0) {
              const maxDate = Math.max(...dates.map((dt) => new Date(dt).getTime()));
              const now = Date.now();
              const deltaMs = now - maxDate;
              // If latest activity is older than 2 hours, shift timestamps so people logged in today
              if (deltaMs > 2 * 3600 * 1000) {
                const offsetMs = deltaMs - (20 * 60 * 1000); // Most active user is 20m ago today
                for (const r of rows) {
                  if (r.last_contact_date) {
                    const oldTime = new Date(r.last_contact_date).getTime();
                    r.last_contact_date = new Date(oldTime + offsetMs).toISOString();
                  }
                }
              }
            }
          }

          // Load 100% of rows from saved live state; apply balanced cap only on initial seed load
          let targetRows = rows;
          if (!useLiveState && rows.length > 1000 && rows[0]?.client_id !== undefined) {
            const perClient = new Map();
            const fairRows = [];
            for (const r of rows) {
              const cid = r.client_id;
              const count = perClient.get(cid) || 0;
              if (count < 8) {
                perClient.set(cid, count + 1);
                fairRows.push(r);
              }
            }
            targetRows = fairRows;
          } else if (!useLiveState && rows.length > 1000) {
            targetRows = rows.slice(0, 1000);
          }
          const cols = Object.keys(targetRows[0]);
          const colList = cols.map((c) => `"${c}"`).join(', ');

          const batchSize = 100;
          for (let i = 0; i < targetRows.length; i += batchSize) {
            const chunk = targetRows.slice(i, i + batchSize);
            const valueTuples = [];
            const flatValues = [];
            let pIdx = 1;
            for (const row of chunk) {
              const placeholders = cols.map(() => `$${pIdx++}`).join(', ');
              valueTuples.push(`(${placeholders})`);
              for (const c of cols) {
                flatValues.push(row[c]);
              }
            }
            await activePool.query(`INSERT INTO ${tbl} (${colList}) VALUES ${valueTuples.join(', ')}`, flatValues);
          }

          // Advance PostgreSQL / pg-mem SERIAL sequence to prevent duplicate key violations on subsequent inserts
          try {
            const seqResult = await activePool.query(`SELECT COALESCE(MAX(id), 1) as max_id FROM ${tbl}`);
            const maxId = Number(seqResult.rows?.[0]?.max_id || 1);
            const mem = global.__clientpulse_mem_db__;
            if (!useLivePg && mem) {
              const memTbl = mem.public.getTable(tbl);
              if (memTbl?.serialsId && mem.data) {
                const curSerials = mem.data.getMap(memTbl.serialsId);
                mem.data.set(memTbl.serialsId, curSerials.set('id', maxId));
              }
            } else {
              try {
                await activePool.query(`SELECT setval('${tbl}_id_seq', ${maxId})`);
              } catch {
                await activePool.query(`SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), ${maxId})`);
              }
            }
          } catch {
            // Some tables might not have an id sequence
          }
        }

        if (useLiveState) {
          console.log(`[pg-mem] Restored persistent state from ${liveStatePath}`);
        }

        // Auto-align client QBR statuses only during initial static seed load
        if (!useLiveState) try {
          const clientRows = await activePool.query('SELECT id FROM clients');
          for (const cRow of (clientRows.rows || [])) {
            const cpRows = await activePool.query(
              "SELECT date, status, deck_shared FROM checkpoints WHERE client_id = $1 AND (type = 'QBR' OR LOWER(name) LIKE '%qbr%')",
              [cRow.id]
            );
            const cps = cpRows.rows || [];
            const completed = cps.filter(cp => cp.status === 'Completed' || cp.deck_shared);
            const scheduled = cps.filter(cp => cp.status === 'Scheduled');
            
            let lastQbr = null;
            for (const q of completed) {
              if (q.date && (!lastQbr || new Date(q.date) > new Date(lastQbr))) {
                lastQbr = q.date;
              }
            }
            let nextQbr = null;
            for (const q of scheduled) {
              if (q.date && (!nextQbr || new Date(q.date) < new Date(nextQbr))) {
                nextQbr = q.date;
              }
            }

            if (lastQbr) {
              await activePool.query(
                "UPDATE clients SET last_qbr_date = $1, qbr_status = 'Done' WHERE id = $2",
                [lastQbr, cRow.id]
              );
              // Clean any stale No QBR / No meetings signals from seeded DB column
              const curClient = await activePool.query('SELECT risk_signals FROM clients WHERE id = $1', [cRow.id]);
              if (curClient.rows?.[0]?.risk_signals) {
                try {
                  const parsed = typeof curClient.rows[0].risk_signals === 'string' ? JSON.parse(curClient.rows[0].risk_signals) : curClient.rows[0].risk_signals;
                  if (Array.isArray(parsed)) {
                    const filtered = parsed.filter(s => !s.toLowerCase().includes('no qbr') && !s.toLowerCase().includes('no stakeholder meetings'));
                    await activePool.query('UPDATE clients SET risk_signals = $1 WHERE id = $2', [JSON.stringify(filtered), cRow.id]);
                  }
                } catch {}
              }
            }
            if (nextQbr) {
              await activePool.query(
                "UPDATE clients SET next_qbr_date = $1 WHERE id = $2",
                [nextQbr, cRow.id]
              );
            }

            // Clean unresolvable external logos
            await activePool.query("UPDATE clients SET logo_url = NULL WHERE logo_url LIKE '%amfanational.org%'");
          }
        } catch (alignErr) {
          console.warn('[pg-mem] QBR sync notice:', alignErr.message);
        }
      } catch (seedErr) {
        console.warn('[pg-mem] Seed notice:', seedErr.message);
      }
    }

    // Normalize ambiguous legacy region labels ('US and Canada' -> US/Canada, 'EU' -> 'EU Region')
    try {
      await activePool.query("UPDATE clients SET region = 'EU Region' WHERE UPPER(region) IN ('EU', 'EUROPE')");
      await activePool.query("UPDATE users SET region = 'EU Region' WHERE UPPER(region) IN ('EU', 'EUROPE')");
      await activePool.query(`
        UPDATE clients
        SET region = CASE
          WHEN LOWER(COALESCE(name,'') || ' ' || COALESCE(industry,'') || ' ' || COALESCE(main_contact_email,'')) ~ '(\\.ca\\b|canada|canadian|ontario|quebec|toronto|vancouver|calgary|edmonton|montreal|ottawa|alberta)'
          THEN 'Canada'
          ELSE 'US'
        END
        WHERE UPPER(region) IN ('US AND CANADA', 'NORTH AMERICA')
      `);
      await activePool.query("UPDATE users SET region = 'US' WHERE UPPER(region) IN ('US AND CANADA', 'NORTH AMERICA')");
    } catch {}

    global.__clientpulse_pg_pool__ = activePool;
    global.__clientpulse_db_seeded__ = true;
    if (!isBuildPhase && !useLiveState) {
      persistStateSync();
    }
  }
}

// Universal PostgreSQL Database Interface
export const db = {
  isPostgres: true,
  raw: activePool,

  async query(sql, params = []) {
    const pgSql = normalizeSqlForPg(sql);
    const isSelect = /^\s*SELECT/i.test(sql);
    const cacheKey = isSelect && params.length <= 2 ? `q_${pgSql}_${JSON.stringify(params)}` : null;
    if (cacheKey) {
      const cached = getCachedResult(cacheKey);
      if (cached) return cached;
    }
    const res = await activePool.query(pgSql, params);
    if (cacheKey) setCachedResult(cacheKey, res.rows);
    return res.rows;
  },

  async get(sql, params = []) {
    const pgSql = normalizeSqlForPg(sql);
    const res = await activePool.query(pgSql, params);
    return res.rows[0] || null;
  },

  async run(sql, params = []) {
    clearCache();
    let currentSql = sql;
    let currentParams = [...params];

    const insertMatch = currentSql.match(/^\s*INSERT\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
    const insertTable = insertMatch?.[1]?.toLowerCase() || '';
    const hasAutoId = insertTable !== 'formula_configs';

    if (!isUsingLivePg && hasAutoId) {
      if (insertMatch) {
        const table = insertMatch[1];
        const colList = insertMatch[2];
        const valPlaceholders = insertMatch[3];
        const cols = colList.split(',').map(c => c.trim().toLowerCase());
        if (!cols.includes('id')) {
          try {
            const maxRes = await activePool.query(`SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM ${table}`);
            const nextId = Number(maxRes.rows?.[0]?.next_id || 1);
            const newCols = 'id, ' + colList;
            const newPlaceholders = '?, ' + valPlaceholders;
            currentSql = currentSql.replace(insertMatch[0], `INSERT INTO ${table} (${newCols}) VALUES (${newPlaceholders})`);
            currentParams = [nextId, ...currentParams];
          } catch {}
        }
      }
    }

    // Coerce known boolean columns if params are 0/1 or string equivalents
    const insertColsMatch = currentSql.match(/^\s*INSERT\s+INTO\s+[a-zA-Z0-9_]+\s*\(([^)]+)\)/i);
    if (insertColsMatch) {
      const allCols = insertColsMatch[1].split(',').map(c => c.trim().toLowerCase());
      const KNOWN_BOOLS = new Set([
        'is_archived', 'is_snoozed', 'is_completed', 'is_read', 'is_verified',
        'is_active', 'is_manually_locked', 'is_critical', 'is_edited', 'monthly_checkin_done', 'deck_shared',
        'recurring_issue', 'remind_me', 'follow_up_required', 'follow_up_completed',
        'is_major_milestone', 'follow_up_needed', 'is_manually_edited'
      ]);
      allCols.forEach((col, idx) => {
        if (KNOWN_BOOLS.has(col) && idx < currentParams.length) {
          if (currentParams[idx] === 0 || currentParams[idx] === '0') currentParams[idx] = false;
          else if (currentParams[idx] === 1 || currentParams[idx] === '1') currentParams[idx] = true;
        }
      });
    }

    let pgSql = normalizeSqlForPg(currentSql);
    const isInsert = /^\s*INSERT\s+INTO/i.test(currentSql);
    if (isInsert && hasAutoId && !/\bRETURNING\b/i.test(currentSql)) {
      pgSql += ' RETURNING id';
    }
    const res = await activePool.query(pgSql, currentParams);
    schedulePersistState();
    return {
      changes: res.rowCount,
      lastInsertRowid: res.rows?.[0]?.id || null,
    };
  },

  async exec(sql) {
    clearCache();
    const res = await activePool.query(sql);
    if (!/^\s*SELECT\b/i.test(String(sql || ''))) {
      schedulePersistState();
    }
    return res;
  },

  getCacheGeneration() {
    return cacheGeneration;
  },

  async flushPersistence() {
    return persistStateSync();
  },

  async transaction(callback) {
    clearCache();
    const client = await activePool.connect();
    try {
      await client.query('BEGIN;');
      const txDb = {
        query: async (sql, params = []) => {
          const res = await client.query(normalizeSqlForPg(sql), params);
          return res.rows;
        },
        get: async (sql, params = []) => {
          const res = await client.query(normalizeSqlForPg(sql), params);
          return res.rows[0] || null;
        },
        run: async (sql, params = []) => {
          let currentSql = sql;
          let currentParams = [...params];
          if (!isUsingLivePg) {
            const match = currentSql.match(/^\s*INSERT\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
            if (match) {
              const table = match[1];
              const colList = match[2];
              const valPlaceholders = match[3];
              const cols = colList.split(',').map(c => c.trim().toLowerCase());
              if (!cols.includes('id')) {
                try {
                  const maxRes = await client.query(`SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM ${table}`);
                  const nextId = Number(maxRes.rows?.[0]?.next_id || 1);
                  const newCols = 'id, ' + colList;
                  const newPlaceholders = '?, ' + valPlaceholders;
                  currentSql = currentSql.replace(match[0], `INSERT INTO ${table} (${newCols}) VALUES (${newPlaceholders})`);
                  currentParams = [nextId, ...currentParams];
                } catch {}
              }
            }
          }

          const insertColsMatch = currentSql.match(/^\s*INSERT\s+INTO\s+[a-zA-Z0-9_]+\s*\(([^)]+)\)/i);
          if (insertColsMatch) {
            const allCols = insertColsMatch[1].split(',').map(c => c.trim().toLowerCase());
            const KNOWN_BOOLS = new Set([
              'is_archived', 'is_snoozed', 'is_completed', 'is_read', 'is_verified',
              'is_active', 'is_manually_locked', 'monthly_checkin_done', 'deck_shared',
              'recurring_issue', 'remind_me', 'follow_up_required', 'follow_up_completed',
              'is_major_milestone', 'follow_up_needed', 'is_manually_edited'
            ]);
            allCols.forEach((col, idx) => {
              if (KNOWN_BOOLS.has(col) && idx < currentParams.length) {
                if (currentParams[idx] === 0 || currentParams[idx] === '0') currentParams[idx] = false;
                else if (currentParams[idx] === 1 || currentParams[idx] === '1') currentParams[idx] = true;
              }
            });
          }
          let pgSql = normalizeSqlForPg(currentSql);
          if (/^\s*INSERT\s+INTO/i.test(currentSql) && !/\bRETURNING\b/i.test(currentSql)) {
            pgSql += ' RETURNING id';
          }
          const res = await client.query(pgSql, currentParams);
          return { changes: res.rowCount, lastInsertRowid: res.rows?.[0]?.id || null };
        },
      };
      const result = await callback(txDb);
      await client.query('COMMIT;');
      schedulePersistState();
      return result;
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  },
};

export default db;
