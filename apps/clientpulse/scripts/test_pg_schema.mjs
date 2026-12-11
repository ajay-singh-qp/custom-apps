import { newDb } from 'pg-mem';

const mem = newDb();
const { Pool } = mem.adapters.createPg();
const pool = new Pool();

async function run() {
  await pool.query(`
    CREATE TABLE users (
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
      manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      last_active_at TIMESTAMP WITH TIME ZONE
    );

    CREATE TABLE clients (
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
      status VARCHAR(50) NOT NULL DEFAULT 'Active',
      overview TEXT,
      next_action VARCHAR(500),
      next_action_due DATE,
      manual_health_score INTEGER,
      manual_risk_override VARCHAR(50),
      manual_risk_reason TEXT,
      logo_color VARCHAR(7),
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
      renewal_status VARCHAR(50) DEFAULT 'Pending',
      previous_health_score INTEGER,
      survey_last_launched_date DATE,
      trend VARCHAR(50),
      confidence VARCHAR(50),
      positive_signals TEXT,
      risk_signals TEXT,
      issue_status VARCHAR(100),
      risk_level VARCHAR(50),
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
  console.log('PostgreSQL DDL executed in pg-mem successfully!');
}

run().catch(console.error);
