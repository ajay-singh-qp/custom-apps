import db from '../lib/db.js';

export function seedOptions() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      label TEXT NOT NULL,
      value TEXT NOT NULL,
      description TEXT,
      color TEXT,
      is_active INTEGER DEFAULT 1,
      order_index INTEGER DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );
  `);

  const count = db.get('SELECT count(*) as count FROM system_options').count;
  if (count === 0) {
    const nowStr = new Date().toISOString();
    const defaults = [
      // Escalation Types
      { category: 'escalation_type', label: 'Escalation for a CSM', value: 'Escalation for a CSM', desc: 'Direct assistance required for assigned Customer Success Manager', color: 'orange', order: 1 },
      { category: 'escalation_type', label: 'Escalation for an AM', value: 'Escalation for an AM', desc: 'Commercial, licensing, or commercial agreement support for Account Manager', color: 'blue', order: 2 },
      { category: 'escalation_type', label: 'Escalation to assist in client renewal', value: 'Escalation to assist in client renewal', desc: 'Urgent renewal risk or commercial deadlock intervention', color: 'rose', order: 3 },
      { category: 'escalation_type', label: 'Technical Bug & Blocker Escalation', value: 'Technical Bug & Blocker Escalation', desc: 'Critical software bug impacting live operations or client delivery', color: 'red', order: 4 },
      { category: 'escalation_type', label: 'Executive Sponsor Intervention', value: 'Executive Sponsor Intervention', desc: 'Requires VP / Director level peer-to-peer executive outreach', color: 'purple', order: 5 },
      { category: 'escalation_type', label: 'Pricing & Contract Terms Dispute', value: 'Pricing & Contract Terms Dispute', desc: 'Disagreement on contract pricing, payment terms, or legal clauses', color: 'amber', order: 6 },

      // Certification Categories
      { category: 'certification_category', label: 'Product Certification', value: 'Product Certification', desc: 'In-depth proficiency with QuestionPro or HubSpot platform features', color: 'violet', order: 1 },
      { category: 'certification_category', label: 'Methodology & Frameworks', value: 'Methodology', desc: 'Customer Success methodology, journey mapping, and NPS frameworks', color: 'indigo', order: 2 },
      { category: 'certification_category', label: 'Industry Standards (CCSM)', value: 'Industry Standards', desc: 'Accredited external CS certifications (e.g. SuccessHacker, Gainsight)', color: 'emerald', order: 3 },
      { category: 'certification_category', label: 'CRM & System Integrations', value: 'Integration', desc: 'API connectivity, CRM sync, and automation tools', color: 'teal', order: 4 },
      { category: 'certification_category', label: 'Strategic Leadership & QBRs', value: 'Leadership', desc: 'Executive presence, commercial negotiation, and quarterly reviews', color: 'amber', order: 5 },
      { category: 'certification_category', label: 'Domain & Research Analytics', value: 'Domain Knowledge', desc: 'Survey methodology, statistical validity, and data analytics', color: 'blue', order: 6 },
      { category: 'certification_category', label: 'Security & Compliance', value: 'Security & Compliance', desc: 'GDPR, SOC2, HIPAA, and data residency guidelines', color: 'rose', order: 7 }
    ];

    db.transaction(() => {
      for (const d of defaults) {
        db.run(
          `INSERT INTO system_options (category, label, value, description, color, is_active, order_index, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          [d.category, d.label, d.value, d.desc, d.color, d.order, nowStr, nowStr]
        );
      }
    });
    console.log('Seeded system_options with default escalation types and certification categories.');
  } else {
    console.log(`system_options already has ${count} records.`);
  }
}

seedOptions();
