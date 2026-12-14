// ============================================================
// App module — central state and coordination.
// ============================================================

const state = {
  tasks: [],
  filter: 'all',
  query: '',
};

let connectionWarned = false;

// ------------------------------------------------------------
// Bootstrap
// ------------------------------------------------------------
async function initialise() {
  try {
    storage.initialiseTheme();
  } catch {
    /* theme is non-critical */
  }

  window.ui.initialise();
  await reload();
}

async function reload() {
  try {
    state.tasks = await storage.loadTasks();
    connectionWarned = false;
  } catch (err) {
    if (!connectionWarned) {
      window.ui.showToast(err.message || 'بارگیری کارها ناموفق بود', 'error');
      connectionWarned = true;
    }
    state.tasks = [];
  }
  render();
}

function render() {
  window.ui.renderTasks(state.tasks, state.filter, state.query);
}

// ------------------------------------------------------------
// Add
// ------------------------------------------------------------
async function addTask(rawTitle, priority) {
  const title = String(rawTitle || '').trim();
  if (!title) {
    window.ui.setTitleError('عنوان کار نمی‌تواند خالی باشد');
    return false;
  }

  const duplicate = state.tasks.some(
    (t) => t.title.trim().toLowerCase() === title.toLowerCase()
  );
  if (duplicate) {
    window.ui.showToast('کاری با همین عنوان وجود دارد', 'error');
    return false;
  }

  try {
    const created = await storage.saveTask({ title, priority });
    state.tasks.push(created);
    render();
    window.ui.showToast('کار اضافه شد');
    return true;
  } catch (err) {
    window.ui.showToast(err.message || 'ذخیره کار ناموفق بود', 'error');
    return false;
  }
}

// ------------------------------------------------------------
// Toggle done (optimistic)
// ------------------------------------------------------------
async function markTaskDone(id, done) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return;

  const previous = task.done;
  task.done = done;
  render();

  try {
    const updated = await storage.updateTask(id, { done });
    Object.assign(task, updated);
    render();
  } catch (err) {
    task.done = previous;
    render();
    window.ui.showToast(err.message || 'به‌روزرسانی وضعیت ناموفق بود', 'error');
  }
}

// ------------------------------------------------------------
// Inline title edit
// ------------------------------------------------------------
async function updateTaskTitle(id, rawTitle) {
  const title = String(rawTitle || '').trim();
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return;

  if (!title) {
    window.ui.showToast('عنوان کار نمی‌تواند خالی باشد', 'error');
    throw new Error('empty title');
  }

  try {
    const updated = await storage.updateTask(id, { title });
    Object.assign(task, updated);
    render();
    window.ui.showToast('عنوان کار ویرایش شد');
  } catch (err) {
    window.ui.showToast(err.message || 'ویرایش عنوان ناموفق بود', 'error');
    throw err;
  }
}

// ------------------------------------------------------------
// Delete
// ------------------------------------------------------------
async function deleteTask(id) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return;

  try {
    await storage.deleteTask(id);
    state.tasks = state.tasks.filter((t) => t.id !== id);
    render();
    window.ui.showToast('کار حذف شد');
  } catch (err) {
    window.ui.showToast(err.message || 'حذف کار ناموفق بود', 'error');
  }
}

// ------------------------------------------------------------
// View state
// ------------------------------------------------------------
function setFilter(filter) {
  state.filter = ['all', 'active', 'done'].includes(filter) ? filter : 'all';
  render();
}

function setQuery(query) {
  state.query = String(query || '');
  render();
}

// ------------------------------------------------------------
// Public API
// ------------------------------------------------------------
window.app = {
  initialise,
  reload,
  render,
  addTask,
  markTaskDone,
  updateTaskTitle,
  deleteTask,
  setFilter,
  setQuery,
};

// Boot
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialise);
} else {
  initialise();
}
