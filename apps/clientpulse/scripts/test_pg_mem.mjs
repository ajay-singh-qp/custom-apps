import { newDb } from 'pg-mem';

const mem = newDb();
const { Pool } = mem.adapters.createPg();
const pool = new Pool();

async function test() {
  console.log('Testing in-memory PostgreSQL engine...');
  await pool.query('CREATE TABLE users (id SERIAL PRIMARY KEY, name VARCHAR(255), email VARCHAR(255) UNIQUE);');
  await pool.query("INSERT INTO users (name, email) VALUES ($1, $2)", ['Aditya', 'aditya@questionpro.com']);
  const res = await pool.query('SELECT * FROM users');
  console.log('Query result:', res.rows);
  console.log('PostgreSQL test successful!');
}

test().catch(console.error);
