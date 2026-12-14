const express = require('express');
const router = express.Router();
const store = require('./store');

const VALID_PRIORITIES = ['high', 'medium', 'low'];

function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/tasks
router.get('/', async (req, res) => {
  try {
    const tasks = await store.listTasks({
      completed: req.query.completed,
      priority: req.query.priority,
    });
    res.json(tasks);
  } catch (err) {
    console.error('Error fetching tasks:', err.message);
    res.status(500).json({ error: 'خطا در دریافت کارها' });
  }
});

// POST /api/tasks
router.post('/', async (req, res) => {
  try {
    const { title, due_date, priority } = req.body || {};
    if (typeof title !== 'string' || title.trim() === '') {
      return res.status(400).json({ error: 'عنوان کار الزامی است' });
    }
    const pri = priority || 'medium';
    if (!VALID_PRIORITIES.includes(pri)) {
      return res.status(400).json({ error: 'اولویت نامعتبر است' });
    }
    const task = await store.createTask({
      title: title.trim(),
      due_date: due_date ?? null,
      priority: pri,
    });
    res.status(201).json(task);
  } catch (err) {
    console.error('Error creating task:', err.message);
    res.status(500).json({ error: 'خطا در ذخیره کار' });
  }
});

// PATCH /api/tasks/:id
router.patch('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'شناسه نامعتبر است' });

    const { title, due_date, priority, completed } = req.body || {};
    const updates = {};

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim() === '') {
        return res.status(400).json({ error: 'عنوان نمی‌تواند خالی باشد' });
      }
      updates.title = title.trim();
    }
    if (due_date !== undefined) updates.due_date = due_date;
    if (priority !== undefined) {
      if (!VALID_PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: 'اولویت نامعتبر است' });
      }
      updates.priority = priority;
    }
    if (completed !== undefined) updates.completed = !!completed;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'فیلدی برای به‌روزرسانی ارسال نشده' });
    }

    const task = await store.updateTask(id, updates);
    if (!task) return res.status(404).json({ error: 'کار پیدا نشد' });
    res.json(task);
  } catch (err) {
    console.error('Error updating task:', err.message);
    res.status(500).json({ error: 'خطا در به‌روزرسانی کار' });
  }
});

// DELETE /api/tasks/:id
router.delete('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'شناسه نامعتبر است' });

    const removed = await store.deleteTask(id);
    if (!removed) return res.status(404).json({ error: 'کار پیدا نشد' });
    res.json({ message: 'کار حذف شد', task: removed });
  } catch (err) {
    console.error('Error deleting task:', err.message);
    res.status(500).json({ error: 'خطا در حذف کار' });
  }
});

module.exports = router;
