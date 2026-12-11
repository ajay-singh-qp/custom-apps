import db from '../lib/db.js';

export function initSkillsTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS csm_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      issuing_org TEXT,
      description TEXT,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS user_certifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      skill_id INTEGER,
      skill_name TEXT NOT NULL,
      category TEXT,
      credential_url TEXT,
      is_verified INTEGER DEFAULT 0,
      verified_by_id INTEGER,
      verified_at TEXT,
      issue_date TEXT,
      expiry_date TEXT,
      notes TEXT,
      created_at TEXT,
      updated_at TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(skill_id) REFERENCES csm_skills(id) ON DELETE SET NULL,
      FOREIGN KEY(verified_by_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  const skillCount = db.get('SELECT count(*) as count FROM csm_skills').count;
  if (skillCount === 0) {
    const skills = [
      ['QuestionPro CX Professional', 'Product Certification', 'QuestionPro', 'Expertise in Customer Experience methodology, journey mapping, and NPS programs.'],
      ['Enterprise Survey Architecture', 'Methodology', 'QuestionPro', 'Advanced survey logic, branching, multilingual deployment, and security compliance.'],
      ['Certified Customer Success Manager (CCSM)', 'Industry Standards', 'SuccessHacker', 'Core customer success management: onboarding, value realization, health scoring, and renewals.'],
      ['HubSpot CRM & Service Ingestion', 'Integration', 'HubSpot', 'Proficiency in CRM data synchronization, service tickets, and lifecycle stage tracking.'],
      ['Executive QBR Mastery', 'Leadership', 'Internal', 'Conducting high-impact Quarterly Business Reviews that drive client alignment and executive sponsorship.'],
      ['Proactive Churn Prevention', 'Domain Knowledge', 'Gainsight', 'Early warning risk signal detection, churn intervention playbooks, and contract recovery.']
    ];
    for (const s of skills) {
      db.run('INSERT INTO csm_skills (name, category, issuing_org, description, created_at) VALUES (?, ?, ?, ?, ?)',
        [s[0], s[1], s[2], s[3], new Date().toISOString()]);
    }
  }

  const certCount = db.get('SELECT count(*) as count FROM user_certifications').count;
  if (certCount === 0) {
    const users = db.query("SELECT id, name, role FROM users WHERE role IN ('CSM', 'Account Manager')");
    const defaultSkills = db.query('SELECT * FROM csm_skills');
    const admin = db.get("SELECT id FROM users WHERE role = 'Admin' LIMIT 1");
    const adminId = admin ? admin.id : null;

    for (const u of users) {
      if (defaultSkills.length > 0) {
        // 1 verified
        db.run(`
          INSERT INTO user_certifications (user_id, skill_id, skill_name, category, credential_url, is_verified, verified_by_id, verified_at, issue_date, notes, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?, '2026-03-15', 'Verified during annual competency review.', ?, ?)
        `, [u.id, defaultSkills[0].id, defaultSkills[0].name, defaultSkills[0].category, `https://university.questionpro.com/verify/cert-${u.id}-901`, adminId, new Date().toISOString(), new Date().toISOString(), new Date().toISOString()]);

        // 1 pending
        if (defaultSkills.length > 1) {
          db.run(`
            INSERT INTO user_certifications (user_id, skill_id, skill_name, category, credential_url, is_verified, issue_date, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, '2026-10-01', 'Submitted for manager review.', ?, ?)
          `, [u.id, defaultSkills[1].id, defaultSkills[1].name, defaultSkills[1].category, `https://creds.successhacker.com/verify/${u.id}-ccsm`, new Date().toISOString(), new Date().toISOString()]);
        }
      }
    }
  }
}

// Run if called directly
initSkillsTables();
console.log('CSM Skills & Certifications initialized.');
