import fs from 'fs';
import path from 'path';

const targetPath = path.resolve('..', 'ClientPulse CustomApp', 'lib', 'db.js');
let content = fs.readFileSync(targetPath, 'utf8');

const enrichmentCode = `
            // Clean unresolvable external logos
            await activePool.query("UPDATE clients SET logo_url = NULL WHERE logo_url LIKE '%amfanational.org%'");
          }

          // ── Enterprise Growth & Expansion Data Enrichment ──
          try {
            const existingDeals = await activePool.query('SELECT COUNT(*) as count FROM deals');
            const dealCount = Number(existingDeals.rows?.[0]?.count || 0);

            if (dealCount < 10) {
              const activeClientsResult = await activePool.query(
                "SELECT id, name, csm_id, am_id, contract_value, region FROM clients WHERE status != 'Churned' AND status != 'Inactive' LIMIT 25"
              );
              const sampleClients = activeClientsResult.rows || [];

              const sampleDeals = [
                { name: 'PowerBI Real-time Telemetry Connector', deal_type: 'Add-On', amount: 4500, outcome: 'Won' },
                { name: 'CX Journey Mapping & Sentiment Engine', deal_type: 'Add-On', amount: 7200, outcome: 'Won' },
                { name: 'Enterprise SAML/SSO Multi-Org Setup', deal_type: 'Add-On', amount: 3500, outcome: 'Won' },
                { name: 'Survey Scripting & Logic Consulting', deal_type: 'Project', amount: 6000, outcome: 'Won' },
                { name: 'Historical Data Migration to QuestionPro', deal_type: 'Project', amount: 8500, outcome: 'Won' },
                { name: 'Multilingual Dynamic Logic Expansion', deal_type: 'Add-On', amount: 3000, outcome: 'Won' },
                { name: 'Workforce 360 Pulse Assessment License', deal_type: 'Add-On', amount: 5500, outcome: 'In Pipeline' },
                { name: 'Custom API Automation & Webhooks Bridge', deal_type: 'Project', amount: 9000, outcome: 'In Pipeline' },
                { name: 'Advanced Conjoint & MaxDiff Module', deal_type: 'Add-On', amount: 4000, outcome: 'Pitched' },
                { name: 'Executive Dashboard Customization', deal_type: 'Project', amount: 5000, outcome: 'Won' },
                { name: 'Offline Kiosk Survey Synchronization', deal_type: 'Add-On', amount: 2800, outcome: 'Won' },
                { name: 'Dedicated CS Strategy & Training Package', deal_type: 'Project', amount: 6500, outcome: 'Won' }
              ];

              for (let i = 0; i < sampleDeals.length && i < sampleClients.length; i++) {
                const d = sampleDeals[i];
                const c = sampleClients[i];
                const nowIso = new Date(Date.now() - (i * 2 * 24 * 3600 * 1000)).toISOString();

                await activePool.query(
                  \`INSERT INTO deals (client_id, name, description, outcome, reason, owner, created_at, updated_at, deal_type, amount)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)\`,
                  [
                    c.id,
                    d.name,
                    'Enterprise expansion package for ' + c.name,
                    d.outcome,
                    d.outcome === 'Won' ? 'Client approved expansion SOW' : 'Evaluation in progress',
                    'CSM',
                    nowIso,
                    nowIso,
                    d.deal_type,
                    d.amount
                  ]
                );

                if (d.outcome === 'Won') {
                  if (d.deal_type === 'Project') {
                    await activePool.query(
                      'UPDATE clients SET project_revenue = COALESCE(project_revenue, 0) + $1 WHERE id = $2',
                      [d.amount, c.id]
                    );
                  } else {
                    await activePool.query(
                      'UPDATE clients SET addon_revenue = COALESCE(addon_revenue, 0) + $1 WHERE id = $2',
                      [d.amount, c.id]
                    );
                  }
                }
              }
            }

            // Ensure certifications are present across all CSMs
            const certCountRes = await activePool.query('SELECT COUNT(*) as count FROM user_certifications');
            if (Number(certCountRes.rows?.[0]?.count || 0) < 8) {
              const csmUsers = await activePool.query("SELECT id, name FROM users WHERE role = 'CSM' OR role = 'Team Lead'");
              const skillsList = await activePool.query("SELECT id, name FROM csm_skills");
              
              if (skillsList.rows && skillsList.rows.length > 0) {
                for (const u of (csmUsers.rows || [])) {
                  const randomSkill = skillsList.rows[u.id % skillsList.rows.length];
                  await activePool.query(
                    \`INSERT INTO user_certifications (user_id, skill_id, skill_name, category, credential_url, is_verified, verified_by_id, verified_at, issue_date, created_at, updated_at)
                     VALUES ($1, $2, $3, $4, $5, 1, 1, $6, $7, $8, $9)\`,
                    [
                      u.id,
                      randomSkill.id,
                      randomSkill.name,
                      'Product Certification',
                      'https://university.questionpro.com/cert/' + u.id,
                      new Date().toISOString(),
                      '2026-08-15',
                      new Date().toISOString(),
                      new Date().toISOString()
                    ]
                  );
                }
              }
            }
          } catch (enrichErr) {
            console.warn('[pg-mem] Enterprise enrichment notice:', enrichErr.message);
          }`;

if (!content.includes('Enterprise Growth & Expansion Data Enrichment')) {
  content = content.replace(
    `            // Clean unresolvable external logos\n            await activePool.query("UPDATE clients SET logo_url = NULL WHERE logo_url LIKE '%amfanational.org%'");\n          }`,
    enrichmentCode
  );
}

fs.writeFileSync(targetPath, content, 'utf8');
console.log('Successfully added enterprise enrichment to lib/db.js');
