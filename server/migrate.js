// Copy tasks from the local JSON fallback into PostgreSQL.
// Usage:  npm run migrate   (after CONNECTION_STRING is configured)
const fs = require('fs');
const path = require('path');
const db = require('./db');

const DATA_FILE = path.join(__dirname, 'data', 'tasks.json');

async function main() {
  const ok = await db.initDb();
  if (!ok) {
    console.error('❌ PostgreSQL is not reachable. Check CONNECTION_STRING in server/.env');
    process.exit(1);
  }

  if (!fs.existsSync(DATA_FILE)) {
    console.log('ℹ️ No local JSON data found — nothing to migrate.');
    process.exit(0);
  }

  const tasks = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (!Array.isArray(tasks) || tasks.length === 0) {
    console.log('ℹ️ Local JSON store is empty — nothing to migrate.');
    process.exit(0);
  }

  const { rows } = await db.query('SELECT title FROM tasks');
  const existing = new Set(rows.map((r) => r.title.trim().toLowerCase()));

  let inserted = 0;
  let skipped = 0;

  for (const t of tasks) {
    const title = typeof t.title === 'string' ? t.title.trim() : '';
    if (!title || existing.has(title.toLowerCase())) {
      skipped += 1;
      continue;
    }

    const priority = ['high', 'medium', 'low'].includes(t.priority) ? t.priority : 'medium';
    await db.query(
      `INSERT INTO tasks (title, due_date, priority, completed, created_at)
       VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()))`,
      [title, t.due_date ?? null, priority, !!t.completed, t.created_at || null]
    );

    existing.add(title.toLowerCase());
    inserted += 1;
  }

  console.log(`✅ Migration done: ${inserted} inserted, ${skipped} skipped (duplicates/invalid).`);
  await db.pool.end();
}

main().catch(async (err) => {
  console.error('❌ Migration failed:', err.message);
  try {
    await db.pool.end();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
