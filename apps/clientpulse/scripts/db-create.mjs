// `npm run db:create` — creates this app's database on your LOCAL Postgres
// (e.g. shared `custom-apps-postgres-dev` container from docker-compose.dev.yml)
import pg from 'pg';

const MAINTENANCE_DATABASE = 'postgres';

const { DB_HOST = 'localhost', DB_PORT = 5432, DB_USER = 'root', DB_PASSWORD = 'root', DB_NAME = 'clientpulse' } = process.env;

async function main() {
  console.log(`[db:create] Connecting to maintenance DB at ${DB_HOST}:${DB_PORT}/${MAINTENANCE_DATABASE}...`);
  const client = new pg.Client({
    host: DB_HOST,
    port: DB_PORT ? Number(DB_PORT) : 5432,
    user: DB_USER,
    password: DB_PASSWORD,
    database: MAINTENANCE_DATABASE,
  });

  await client.connect();
  try {
    const existing = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [DB_NAME],
    );
    if (existing.rowCount > 0) {
      console.log(`Database "${DB_NAME}" already exists`);
      return;
    }
    await client.query(`CREATE DATABASE "${DB_NAME.replaceAll('"', '""')}"`);
    console.log(`Created database "${DB_NAME}"`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`db:create failed: ${error && error.message}`);
  process.exit(1);
});
