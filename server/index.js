const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const db = require('./db');
const store = require('./store');
const tasksRoutes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, '..');

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
  })
);
app.use(express.json());

// ---------- API ----------
app.use('/api/tasks', tasksRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', storage: store.getMode(), db: db.isAvailable() });
});

// ---------- Frontend (same origin, no CORS/tunnel split needed) ----------
// Only expose the public frontend assets — never the server folder/.env.
app.use('/css', express.static(path.join(FRONTEND_DIR, 'css')));
app.use('/js', express.static(path.join(FRONTEND_DIR, 'js')));

app.get('/', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

// 404 for everything else
app.use((req, res) => {
  res.status(404).json({ error: 'مسیر پیدا نشد' });
});

db.initDb().then(() => {
  store.init();
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`🔌 Storage backend: ${store.getMode()}`);
  });
});

process.on('SIGINT', async () => {
  try {
    await db.pool.end();
  } catch {
    /* ignore */
  }
  process.exit(0);
});
