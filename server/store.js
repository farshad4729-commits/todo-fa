const fs = require('fs');
const path = require('path');
const db = require('./db');

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

const PRIORITY_ORDER = { high: 1, medium: 2, low: 3 };
let mode = 'json'; // 'postgres' | 'json'
let writeQueue = Promise.resolve();

// ---------- JSON fallback helpers ----------
function ensureFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]', 'utf8');
}

function readJson() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeJson(tasks) {
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(tasks, null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function sortTasks(list) {
  return [...list].sort((a, b) => {
    if (!!a.completed !== !!b.completed) return a.completed ? 1 : -1;
    const pa = PRIORITY_ORDER[a.priority] || 2;
    const pb = PRIORITY_ORDER[b.priority] || 2;
    if (pa !== pb) return pa - pb;
    return new Date(b.created_at) - new Date(a.created_at);
  });
}

// ---------- init ----------
function init() {
  mode = db.isAvailable() ? 'postgres' : 'json';
  if (mode === 'json') ensureFile();
  console.log(`📦 Storage mode: ${mode === 'postgres' ? 'PostgreSQL (Neon)' : 'local JSON fallback'}`);
}

function getMode() {
  return mode;
}

// ---------- CRUD ----------
async function listTasks({ completed, priority } = {}) {
  if (mode === 'postgres') {
    const conditions = [];
    const params = [];
    if (completed !== undefined) {
      params.push(completed === 'true' || completed === true);
      conditions.push(`completed = $${params.length}`);
    }
    if (priority) {
      params.push(priority);
      conditions.push(`priority = $${params.length}`);
    }
    const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT * FROM tasks${where}
       ORDER BY completed ASC,
                CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
                created_at DESC`,
      params
    );
    return rows;
  }

  let tasks = readJson();
  if (completed !== undefined) {
    const c = completed === 'true' || completed === true;
    tasks = tasks.filter((t) => !!t.completed === c);
  }
  if (priority) tasks = tasks.filter((t) => t.priority === priority);
  return sortTasks(tasks);
}

async function createTask({ title, due_date = null, priority = 'medium' }) {
  if (mode === 'postgres') {
    const { rows } = await db.query(
      `INSERT INTO tasks (title, due_date, priority, completed)
       VALUES ($1, $2, $3, false) RETURNING *`,
      [title, due_date, priority]
    );
    return rows[0];
  }

  const tasks = readJson();
  const nextId = tasks.reduce((m, t) => Math.max(m, Number(t.id) || 0), 0) + 1;
  const task = {
    id: nextId,
    title,
    due_date: due_date ?? null,
    priority,
    completed: false,
    created_at: new Date().toISOString(),
  };
  tasks.push(task);
  writeJson(tasks);
  return task;
}

async function updateTask(id, updates) {
  if (mode === 'postgres') {
    const fields = [];
    const params = [];
    for (const [col, val] of Object.entries(updates)) {
      params.push(val);
      fields.push(`${col} = $${params.length}`);
    }
    params.push(id);
    const { rows } = await db.query(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return rows[0] || null;
  }

  const tasks = readJson();
  const idx = tasks.findIndex((t) => Number(t.id) === Number(id));
  if (idx === -1) return null;
  tasks[idx] = { ...tasks[idx], ...updates };
  writeJson(tasks);
  return tasks[idx];
}

async function deleteTask(id) {
  if (mode === 'postgres') {
    const { rows } = await db.query('DELETE FROM tasks WHERE id = $1 RETURNING *', [id]);
    return rows[0] || null;
  }

  const tasks = readJson();
  const idx = tasks.findIndex((t) => Number(t.id) === Number(id));
  if (idx === -1) return null;
  const [removed] = tasks.splice(idx, 1);
  writeJson(tasks);
  return removed;
}

module.exports = { init, getMode, listTasks, createTask, updateTask, deleteTask };
