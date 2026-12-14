// ============================================================
// Storage layer — talks to the Express/PostgreSQL API.
// ============================================================

// Relative path: the Express server serves both the UI and the API.
const API_BASE = '/api/tasks';
const THEME_KEY = 'todo-theme';

// ------------------------------------------------------------
// Low-level request helper
// ------------------------------------------------------------
async function apiFetch(path, options = {}) {
  let res;
  try {
    res = await fetch(API_BASE + path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
  } catch (err) {
    throw new Error('اتصال به سرور برقرار نشد. مطمئن شوید سرور روشن است.');
  }

  if (!res.ok) {
    let message = `خطای سرور (${res.status})`;
    try {
      const body = await res.json();
      if (body && body.error) message = body.error;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }

  if (res.status === 204) return null;
  return res.json();
}

// ------------------------------------------------------------
// Map API row -> internal task shape used by app/ui
// ------------------------------------------------------------
function mapTask(row) {
  return {
    id: row.id,
    title: row.title,
    dueDate: row.due_date || null,
    priority: row.priority || 'medium',
    done: !!row.completed,
    createdAt: row.created_at,
  };
}

// ------------------------------------------------------------
// CRUD
// ------------------------------------------------------------
async function loadTasks() {
  const rows = await apiFetch('');
  return (rows || []).map(mapTask);
}

async function saveTask(task) {
  const row = await apiFetch('', {
    method: 'POST',
    body: JSON.stringify({
      title: task.title,
      priority: task.priority || 'medium',
      due_date: task.dueDate ?? null,
    }),
  });
  return mapTask(row);
}

async function updateTask(id, updates) {
  const body = {};
  if (updates.title !== undefined) body.title = updates.title;
  if (updates.dueDate !== undefined) body.due_date = updates.dueDate;
  if (updates.priority !== undefined) body.priority = updates.priority;
  if (updates.done !== undefined) body.completed = updates.done;

  const row = await apiFetch(`/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return mapTask(row);
}

async function deleteTask(id) {
  await apiFetch(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ------------------------------------------------------------
// JSON backup / restore (through the API)
// ------------------------------------------------------------
async function exportJson() {
  const tasks = await loadTasks();
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    tasks: tasks.map((t) => ({
      title: t.title,
      due_date: t.dueDate,
      priority: t.priority,
      completed: t.done,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.getElementById('export-link');
  link.href = url;
  link.download = `todo-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return tasks.length;
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود'));
    reader.readAsText(file);
  });
}

async function importJson(file) {
  const text = await readFileAsText(file);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('فایل JSON معتبر نیست');
  }

  const incoming = Array.isArray(data) ? data : data && Array.isArray(data.tasks) ? data.tasks : null;
  if (!incoming) throw new Error('ساختار فایل پشتیبان نامعتبر است');

  const existing = await loadTasks();
  const seen = new Set(existing.map((t) => t.title.trim().toLowerCase()));

  let added = 0;
  let skipped = 0;

  for (const item of incoming) {
    const title = typeof item?.title === 'string' ? item.title.trim() : '';
    if (!title || seen.has(title.toLowerCase())) {
      skipped += 1;
      continue;
    }

    const priority = ['high', 'medium', 'low'].includes(item.priority) ? item.priority : 'medium';
    const dueDate = typeof item.due_date === 'string' ? item.due_date : null;
    const restored = await saveTask({ title, priority, dueDate });
    // Keep completed state if present
    if (item.completed) {
      await updateTask(restored.id, { done: true });
    }

    seen.add(title.toLowerCase());
    added += 1;
  }

  return { added, skipped };
}

// ------------------------------------------------------------
// Theme (kept on the device, not in the database)
// ------------------------------------------------------------
function currentTheme() {
  return document.documentElement.getAttribute('data-theme') || 'light';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const toggle = document.getElementById('theme-toggle');
  if (toggle) {
    toggle.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    toggle.setAttribute('title', theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تاریک');
  }
}

function initialiseTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    /* ignore */
  }
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  applyTheme(theme);
  return theme;
}

function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* ignore */
  }
  return next;
}

// ------------------------------------------------------------
// Public API
// ------------------------------------------------------------
window.storage = {
  loadTasks,
  saveTask,
  updateTask,
  deleteTask,
  exportJson,
  importJson,
  initialiseTheme,
  toggleTheme,
  currentTheme,
};
