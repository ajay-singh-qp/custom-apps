// scripts/seed-pg.js — Seeds PostgreSQL with initial ClientPulse dataset for QuestionPro Custom Apps.
import pg from 'pg';
const { Pool } = pg;
import path from 'node:path';
import fs from 'node:fs';

async function seedPg() {
  const seedPath = path.resolve(process.cwd(), 'data', 'seed_data.json');
  if (!fs.existsSync(seedPath)) {
    console.log(`[seed-pg] Seed data not found at ${seedPath}.`);
    return;
  }

  const host = process.env.DB_HOST || 'localhost';
  console.log(`[seed-pg] Connecting to PostgreSQL at ${host}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'clientpulse'}...`);

  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'clientpulse',
  });

  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));
  const pgClient = await pool.connect();

  const tablesToSync = [
    'users',
    'clients',
    'projects',
    'communications',
    'tickets',
    'alerts',
    'notes',
    'timeline_events',
    'client_users',
    'checkpoints',
    'health_history',
    'deals',
    'csm_skills',
    'user_certifications',
    'client_checklists',
    'system_options',
    'product_updates'
  ];

  try {
    await pgClient.query('BEGIN;');
    await pgClient.query('SET CONSTRAINTS ALL DEFERRED;');

    for (const table of tablesToSync) {
      const rows = seed[table] || [];
      if (rows.length === 0) continue;

      console.log(`[seed-pg] Seeding ${rows.length} rows into PostgreSQL table "${table}"...`);

      const pgColsRes = await pgClient.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = $1`,
        [table]
      );
      const validPgCols = new Set(pgColsRes.rows.map(r => r.column_name.toLowerCase()));

      for (const row of rows) {
        const keys = Object.keys(row).filter(k => validPgCols.has(k.toLowerCase()) && row[k] !== undefined);
        if (keys.length === 0) continue;

        const colsSql = keys.map(k => `"${k}"`).join(', ');
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
        const values = keys.map(k => row[k]);

        const insertSql = `
          INSERT INTO "${table}" (${colsSql})
          VALUES (${placeholders})
          ON CONFLICT DO NOTHING;
        `;
        // ponytail: savepoint per row so one bad FK (orphan ref in seed data)
        // doesn't abort the whole table/transaction. Upgrade: clean seed data instead.
        await pgClient.query('SAVEPOINT row_sp;');
        try {
          await pgClient.query(insertSql, values);
          await pgClient.query('RELEASE SAVEPOINT row_sp;');
        } catch (rowErr) {
          await pgClient.query('ROLLBACK TO SAVEPOINT row_sp;');
          console.warn(`[seed-pg] Skipped row in "${table}" (id=${row.id ?? '?'}): ${rowErr.message}`);
        }
      }

      if (validPgCols.has('id')) {
        await pgClient.query(`
          SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE(MAX(id), 1), true) FROM "${table}";
        `);
      }
    }

    await pgClient.query('COMMIT;');
    console.log('[seed-pg] PostgreSQL seeding completed successfully!');
  } catch (err) {
    await pgClient.query('ROLLBACK;');
    console.error('[seed-pg] Seeding error:', err);
  } finally {
    pgClient.release();
    await pool.end();
  }
}

seedPg().catch(console.error);
