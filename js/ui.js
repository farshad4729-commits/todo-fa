// ============================================================
// UI module — rendering and view interactions.
// ============================================================

const els = {
  titleInput: document.getElementById('new-task-title'),
  prioritySelect: document.getElementById('new-task-priority'),
  addBtn: document.getElementById('add-task-btn'),
  errorMsg: document.getElementById('title-error'),
  tasksList: document.getElementById('tasks-list'),
  filterTabs: document.getElementById('filter-tabs'),
  searchInput: document.getElementById('search-input'),
  progressBar: document.getElementById('progress-bar'),
  progressText: document.getElementById('progress-text'),
  themeToggle: document.getElementById('theme-toggle'),
  exportBtn: document.getElementById('export-json'),
  importBtn: document.getElementById('import-json'),
  toast: document.getElementById('toast'),
};

const PRIORITY_LABELS = { high: 'بالا', medium: 'متوسط', low: 'پایین' };
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
let toastTimer = null;
let searchTimer = null;
let importInput = null;

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------
function faNum(n) {
  try {
    return Number(n).toLocaleString('fa-IR');
  } catch {
    return String(n);
  }
}

function normalizeForSearch(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function showToast(message, type = 'info') {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.classList.toggle('error', type === 'error');
  els.toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('visible'), 3500);
}

function setTitleError(message) {
  if (!els.errorMsg) return;
  if (message) {
    els.errorMsg.textContent = message;
    els.errorMsg.classList.add('visible');
    els.titleInput.closest('.form-group')?.classList.add('validity-error');
  } else {
    els.errorMsg.classList.remove('visible');
    els.titleInput.closest('.form-group')?.classList.remove('validity-error');
  }
}

// ------------------------------------------------------------
// Event wiring (called once by app.initialise)
// ------------------------------------------------------------
function initialise() {
  // Theme
  els.themeToggle.addEventListener('click', () => storage.toggleTheme());

  // Add task
  const submit = async () => {
    const title = els.titleInput.value;
    if (!title || !title.trim()) {
      setTitleError('عنوان کار نمی‌تواند خالی باشد');
      els.titleInput.focus();
      return;
    }
    setTitleError('');
    els.addBtn.disabled = true;
    try {
      const ok = await window.app.addTask(title, els.prioritySelect.value);
      if (ok) {
        els.titleInput.value = '';
        els.titleInput.focus();
      }
    } finally {
      els.addBtn.disabled = false;
    }
  };

  els.addBtn.addEventListener('click', submit);
  els.titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });
  els.titleInput.addEventListener('input', () => {
    if (els.titleInput.value.trim()) setTitleError('');
  });

  // Priority dots act as shortcuts for the select
  document.querySelectorAll('.priority-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      const p = dot.getAttribute('data-priority');
      if (p) els.prioritySelect.value = p;
    });
  });

  // Filter tabs
  els.filterTabs.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      els.filterTabs.querySelectorAll('.filter-tab').forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      window.app.setFilter(tab.getAttribute('data-filter'));
    });
  });

  // Search (debounced)
  els.searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => window.app.setQuery(els.searchInput.value), 120);
  });

  // Export JSON
  els.exportBtn.addEventListener('click', async () => {
    try {
      const count = await storage.exportJson();
      showToast(`${faNum(count)} کار در فایل پشتیبان ذخیره شد`);
    } catch (err) {
      showToast(err.message || 'خروجی گرفتن ناموفق بود', 'error');
    }
  });

  // Import JSON
  importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.style.display = 'none';
  document.body.appendChild(importInput);

  els.importBtn.addEventListener('click', () => {
    importInput.value = '';
    importInput.click();
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files && importInput.files[0];
    if (!file) return;
    els.importBtn.disabled = true;
    try {
      const { added, skipped } = await storage.importJson(file);
      await window.app.reload();
      if (added > 0) {
        showToast(`${faNum(added)} کار اضافه شد${skipped ? ` و ${faNum(skipped)} مورد تکراری رد شد` : ''}`);
      } else {
        showToast(skipped ? 'همه کارها از قبل موجود بودند' : 'کاری برای بازیابی پیدا نشد');
      }
    } catch (err) {
      showToast(err.message || 'بازیابی ناموفق بود', 'error');
    } finally {
      els.importBtn.disabled = false;
    }
  });
}

// ------------------------------------------------------------
// Rendering
// ------------------------------------------------------------
function renderTasks(tasks, filter = 'all', query = '') {
  const list = els.tasksList;
  list.innerHTML = '';

  const all = Array.isArray(tasks) ? tasks : [];
  const doneCount = all.filter((t) => t.done).length;
  const activeCount = all.length - doneCount;

  // Counters
  document.getElementById('count-all').textContent = faNum(all.length);
  document.getElementById('count-active').textContent = faNum(activeCount);
  document.getElementById('count-done').textContent = faNum(doneCount);

  // Progress
  updateProgress(all.length, doneCount);

  // Filter + search
  const q = normalizeForSearch(query);
  const visible = all.filter((t) => {
    if (filter === 'active' && t.done) return false;
    if (filter === 'done' && !t.done) return false;
    if (q && !normalizeForSearch(t.title).includes(q)) return false;
    return true;
  });

  if (visible.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty-state';
    if (all.length === 0) {
      li.textContent = 'هنوز کاری ثبت نشده است. اولین کار خود را اضافه کنید.';
    } else if (q) {
      li.textContent = 'نتیجه‌ای برای جستجوی شما پیدا نشد.';
    } else if (filter === 'active') {
      li.textContent = 'کار در حال انجامی وجود ندارد.';
    } else {
      li.textContent = 'هنوز کاری تکمیل نشده است.';
    }
    list.appendChild(li);
    return;
  }

  // Sort: not-done first, then priority high→low, then newest first
  const sorted = [...visible].sort((a, b) => {
    if (!!a.done !== !!b.done) return a.done ? 1 : -1;
    const pa = PRIORITY_ORDER[a.priority] ?? 1;
    const pb = PRIORITY_ORDER[b.priority] ?? 1;
    if (pa !== pb) return pa - pb;
    const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return db - da;
  });

  for (const task of sorted) {
    list.appendChild(buildTaskCard(task));
  }
}

function buildTaskCard(task) {
  const li = document.createElement('li');
  li.className = 'task-card' + (task.done ? ' done' : '');
  li.dataset.id = task.id;

  // Checkbox
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = !!task.done;
  checkbox.setAttribute('aria-label', task.done ? 'برگرداندن به در حال انجام' : 'تکمیل کار');
  checkbox.addEventListener('change', () => {
    window.app.markTaskDone(task.id, checkbox.checked);
  });

  // Main (title + priority badge)
  const main = document.createElement('div');
  main.className = 'task-main';

  const text = document.createElement('span');
  text.className = 'task-text';
  text.textContent = task.title;

  const priority = ['high', 'medium', 'low'].includes(task.priority) ? task.priority : 'medium';
  const badge = document.createElement('span');
  badge.className = `priority-badge ${priority}`;
  badge.textContent = PRIORITY_LABELS[priority];

  main.appendChild(text);
  main.appendChild(badge);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'edit';
  editBtn.title = 'ویرایش';
  editBtn.setAttribute('aria-label', 'ویرایش عنوان کار');
  editBtn.textContent = '✎';
  editBtn.addEventListener('click', () => startEdit(li, task, text, badge));

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'delete';
  deleteBtn.title = 'حذف';
  deleteBtn.setAttribute('aria-label', 'حذف کار');
  deleteBtn.textContent = '✕';
  deleteBtn.addEventListener('click', () => window.app.deleteTask(task.id));

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  li.appendChild(checkbox);
  li.appendChild(main);
  li.appendChild(actions);

  return li;
}

// ------------------------------------------------------------
// Inline editing
// ------------------------------------------------------------
function startEdit(li, task, textEl, badge) {
  if (li.classList.contains('editing')) return;
  li.classList.add('editing');

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'edit-input';
  input.value = task.title;
  input.maxLength = 200;
  input.setAttribute('aria-label', 'ویرایش عنوان کار');

  textEl.replaceWith(input);
  input.focus();
  input.select();

  let finished = false;

  const finish = async (save) => {
    if (finished) return;
    finished = true;

    const value = input.value.trim();

    if (save && value && value !== task.title) {
      input.disabled = true;
      try {
        await window.app.updateTaskTitle(task.id, value);
      } catch {
        // app already showed the error; restore original below
        input.replaceWith(textEl);
        li.classList.remove('editing');
      }
    } else {
      if (save && !value) showToast('عنوان کار نمی‌تواند خالی باشد', 'error');
      input.replaceWith(textEl);
      li.classList.remove('editing');
    }
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });

  input.addEventListener('blur', () => finish(true));
}

// ------------------------------------------------------------
// Progress bar
// ------------------------------------------------------------
function updateProgress(total, done) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  els.progressBar.style.width = `${percent}%`;
  els.progressBar.setAttribute('aria-valuenow', String(percent));

  if (total === 0) {
    els.progressText.textContent = 'هنوز کاری ثبت نشده';
  } else {
    els.progressText.textContent = `${faNum(done)} از ${faNum(total)} کار انجام شده (${faNum(percent)}٪)`;
  }
}

// ------------------------------------------------------------
// Public API
// ------------------------------------------------------------
window.ui = {
  initialise,
  renderTasks,
  updateProgress,
  showToast,
  setTitleError,
};
