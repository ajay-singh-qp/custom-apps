// migrate.js — Applies PostgreSQL schema migrations for QuestionPro Custom Apps deploy pipeline.
//
// The platform's deploy agent runs this as a one-off container from the new
// image (`node migrate.js`) BEFORE starting the new version of the app.
//
// When DB_HOST is set, this connects to the platform's PostgreSQL database
// and creates all required tables, columns, indexes, and initial reference data.
// If DB_HOST is not set (e.g. local offline build or test), it safely exits 0.

import pg from 'pg';
import path from 'node:path';
import fs from 'node:fs';
const { Pool } = pg;

async function main() {
  const host = process.env.DB_HOST;
  if (!host) {
    console.log('[migrate] No DB_HOST provided. Skipping PostgreSQL migration.');
    return;
  }

  console.log(`[migrate] Connecting to PostgreSQL at ${host}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME}...`);

  const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionTimeoutMillis: 10000,
  });

  const client = await pool.connect();

  try {
    console.log('[migrate] Applying schema definitions...');
    await client.query('BEGIN;');

    // 1. Users Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'CSM',
        department VARCHAR(100),
        status VARCHAR(50) NOT NULL DEFAULT 'Active',
        credential_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        region VARCHAR(50),
        manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
        last_active_at TIMESTAMP WITH TIME ZONE
      );
    `);

    // 2. Clients Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS clients (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        industry VARCHAR(255),
        description TEXT,
        main_contact_name VARCHAR(255),
        main_contact_email VARCHAR(255),
        main_contact_phone VARCHAR(50),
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
        owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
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
        csm_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        region VARCHAR(50),
        monthly_checkin_done BOOLEAN DEFAULT FALSE,
        monthly_checkin_month INTEGER,
        renewal_status_changed_at TIMESTAMP WITH TIME ZONE,
        csm_assigned_at TIMESTAMP WITH TIME ZONE,
        onboarding_meeting_link TEXT,
        onboarding_description TEXT,
        am_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        last_qbr_date DATE,
        next_qbr_date DATE,
        qbr_status VARCHAR(50),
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
        usage_cadence VARCHAR(50) DEFAULT 'Quarterly'
      );
    `);

    // 3. Projects Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        owner VARCHAR(255),
        status VARCHAR(50) NOT NULL DEFAULT 'In Progress',
        start_date DATE,
        target_date DATE,
        progress INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        responses_count INTEGER DEFAULT 0,
        last_response_date TIMESTAMP WITH TIME ZONE
      );
    `);

    // 4. Communications Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS communications (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        date TIMESTAMP WITH TIME ZONE NOT NULL,
        type VARCHAR(50) NOT NULL,
        summary TEXT NOT NULL,
        follow_up_required BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        follow_up_completed BOOLEAN DEFAULT FALSE,
        features_of_interest VARCHAR(500),
        ai_summary TEXT
      );
    `);

    // 5. Tickets Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS tickets (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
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
        external_id VARCHAR(255)
      );
    `);

    // 6. Alerts Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS alerts (
        id SERIAL PRIMARY KEY,
        client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
        alert_type VARCHAR(50) NOT NULL,
        severity VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT,
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        is_archived BOOLEAN NOT NULL DEFAULT FALSE,
        is_snoozed BOOLEAN NOT NULL DEFAULT FALSE,
        snooze_until TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // 7. Notes Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS notes (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        tags VARCHAR(500),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // 8. Timeline Events Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS timeline_events (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        event_date DATE NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        event_type VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        remind_me BOOLEAN DEFAULT FALSE,
        reminder_date TIMESTAMP WITH TIME ZONE
      );
    `);

    // 9. Client Users Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS client_users (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255),
        role VARCHAR(255),
        status VARCHAR(50) NOT NULL DEFAULT 'Active',
        last_contact_channel VARCHAR(50),
        last_contact_date TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        gender VARCHAR(10) DEFAULT 'N/A',
        external_id VARCHAR(255),
        description TEXT
      );
    `);

    // 10. Checkpoints Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS checkpoints (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        name VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL,
        date DATE,
        description TEXT,
        meeting_link VARCHAR(500),
        is_major_milestone BOOLEAN NOT NULL DEFAULT FALSE,
        order_index INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        deck_shared BOOLEAN DEFAULT FALSE
      );
    `);

    // 11. Health History Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS health_history (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        score INTEGER NOT NULL,
        reason VARCHAR(500),
        date DATE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // 12. Deals Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS deals (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        outcome VARCHAR(50) NOT NULL,
        reason TEXT,
        owner VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        deal_type VARCHAR(50),
        project_type VARCHAR(50),
        addon_type VARCHAR(50),
        number_of_respondents VARCHAR(50),
        amount DOUBLE PRECISION DEFAULT 0.0,
        start_date DATE,
        delivery_date DATE
      );
    `);

    // 13. Escalations & Escalation History
    await client.query(`
      CREATE TABLE IF NOT EXISTS escalations (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        reason TEXT NOT NULL,
        severity VARCHAR(50) NOT NULL,
        status VARCHAR(50) NOT NULL,
        current_level VARCHAR(50) NOT NULL,
        created_by_id INTEGER NOT NULL REFERENCES users(id),
        assigned_to_id INTEGER REFERENCES users(id),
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
        escalation_id INTEGER NOT NULL REFERENCES escalations(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id),
        message TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS escalation_history (
        id SERIAL PRIMARY KEY,
        escalation_id INTEGER NOT NULL REFERENCES escalations(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id),
        field_name VARCHAR(100) NOT NULL,
        old_value TEXT,
        new_value TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // 14. Skills & Certifications
    await client.query(`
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
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        skill_id INTEGER REFERENCES csm_skills(id) ON DELETE SET NULL,
        skill_name VARCHAR(255) NOT NULL,
        category VARCHAR(100),
        credential_url TEXT,
        is_verified BOOLEAN DEFAULT FALSE,
        verified_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        verified_at TIMESTAMP WITH TIME ZONE,
        issue_date DATE,
        expiry_date DATE,
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // 15. Checklists, System Options, Product Updates
    await client.query(`
      CREATE TABLE IF NOT EXISTS client_checklists (
        id SERIAL PRIMARY KEY,
        client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        phase VARCHAR(100) NOT NULL,
        task_name VARCHAR(255) NOT NULL,
        description TEXT,
        target_days INTEGER,
        is_completed BOOLEAN DEFAULT FALSE,
        completed_at TIMESTAMP WITH TIME ZONE,
        due_date DATE,
        meeting_link TEXT,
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
        region VARCHAR(50) NOT NULL,
        slot VARCHAR(50) NOT NULL,
        status VARCHAR(50) NOT NULL,
        details TEXT,
        started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMP WITH TIME ZONE
      );
    `);

    // 16. Performance Indexes (Tuned for 0.5 CPU & 1GB RAM)
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_clients_csm_id ON clients(csm_id);
      CREATE INDEX IF NOT EXISTS idx_clients_am_id ON clients(am_id);
      CREATE INDEX IF NOT EXISTS idx_clients_status ON clients(status);
      CREATE INDEX IF NOT EXISTS idx_projects_client_id ON projects(client_id);
      CREATE INDEX IF NOT EXISTS idx_comms_client_id ON communications(client_id);
      CREATE INDEX IF NOT EXISTS idx_tickets_client_id ON tickets(client_id);
      CREATE INDEX IF NOT EXISTS idx_alerts_client_id ON alerts(client_id);
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_health_history_client ON health_history(client_id);
      CREATE INDEX IF NOT EXISTS idx_checkpoints_client ON checkpoints(client_id);
    `);

    // 17. Seed Default Admin User if empty
    // Skip when a seed data file is present: seed-pg.js will insert the real
    // user rows (including an id=1 admin), and this placeholder would take
    // id=1 first, silently blocking that row via ON CONFLICT DO NOTHING.
    const seedDataPath = path.resolve(process.cwd(), 'data', 'seed_data.json');
    const usersCountRes = await client.query('SELECT count(*) as c FROM users');
    if (parseInt(usersCountRes.rows[0].c, 10) === 0 && !fs.existsSync(seedDataPath)) {
      console.log('[migrate] Seeding default admin user...');
      // Aditya / Aditya!123 bcrypt hash
      const defaultHash = '$2a$10$w1qE6u5GfWlZq7v7d/3t7ODp7XgEa4Mh5O8nL8R1Y3v2n0.4wP/2W';
      await client.query(`
        INSERT INTO users (name, email, role, department, credential_hash)
        VALUES ('Aditya', 'aditya@questionpro.com', 'Admin', 'Customer Success', $1)
      `, [defaultHash]);
    }

    await client.query('COMMIT;');
    console.log('[migrate] All PostgreSQL migrations applied successfully!');
  } catch (err) {
    await client.query('ROLLBACK;');
    console.error('[migrate] Migration error:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(`[migrate] Fatal error: ${err && err.message}`);
  process.exit(1);
});
