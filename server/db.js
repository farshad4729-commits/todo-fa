const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const connectionString = process.env.CONNECTION_STRING || '';
const isPlaceholder =
  !connectionString ||
  connectionString.includes('YOUR_PASSWORD_HERE') ||
  connectionString.includes('ep-name-region');

let available = false;

// Neon (and most managed Postgres) requires SSL. Local Postgres usually doesn't.
const useSsl =
  !isPlaceholder && !/localhost|127\.0\.0\.1/.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

async function initDb() {
  if (isPlaceholder) {
    console.warn('⚠️ CONNECTION_STRING is not configured (placeholder detected).');
    console.warn('   Running with the local JSON fallback store.');
    available = false;
    return false;
  }

  try {
    const client = await pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS tasks (
          id SERIAL PRIMARY KEY,
          title TEXT NOT NULL,
          due_date TEXT,
          priority TEXT DEFAULT 'medium',
          completed BOOLEAN DEFAULT false,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      available = true;
      console.log('✅ Connected to Neon PostgreSQL; table "tasks" is ready.');
      return true;
    } finally {
      client.release();
    }
  } catch (err) {
    available = false;
    console.warn('⚠️ Could not connect to Neon DB:', err.message);
    console.warn('   Running with the local JSON fallback store.');
    return false;
  }
}

function isAvailable() {
  return available;
}

async function query(text, params) {
  const client = await pool.connect();
  try {
    return await client.query(text, params);
  } finally {
    client.release();
  }
}

module.exports = { pool, initDb, isAvailable, query };
