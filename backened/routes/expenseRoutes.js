const express = require('express');
const router = express.Router();
const { verifyJWT } = require('../middleware/auth');
const Expense = require('../models/Expense');

// List expenses for authenticated user (optionally filtered by farmId)
router.get('/', verifyJWT, async (req, res) => {
  try {
    const filter = { userId: req.user.id };
    if (req.query.farmId) filter.farmId = req.query.farmId;

    const expenses = await Expense.find(filter).sort({ date: -1, createdAt: -1 });
    res.json({ success: true, expenses });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to load expenses' });
  }
});

// Monthly expense summary
router.get('/summary', verifyJWT, async (req, res) => {
  try {
    const expenses = await Expense.find({ userId: req.user.id });
    const monthlyMap = {};
    const categoryMap = {};
    let total = 0;

    for (const exp of expenses) {
      const d = new Date(exp.date || exp.createdAt);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap[monthKey] = (monthlyMap[monthKey] || 0) + exp.amount;
      categoryMap[exp.category] = (categoryMap[exp.category] || 0) + exp.amount;
      total += exp.amount;
    }

    res.json({
      success: true,
      total,
      monthlySummary: Object.entries(monthlyMap).map(([month, amount]) => ({ month, amount })),
      categorySummary: categoryMap,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to compute expense summary' });
  }
});

// Add new expense
router.post('/', verifyJWT, async (req, res) => {
  try {
    const { farmId = 'default', category, amount, date, notes = '' } = req.body || {};
    const numericAmount = Number(amount);
    if (!category || !numericAmount || numericAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Valid category and positive amount are required' });
    }

    const expense = await Expense.create({
      userId: req.user.id,
      farmId,
      category,
      amount: numericAmount,
      date: date ? new Date(date) : new Date(),
      notes: String(notes).slice(0, 250),
    });

    res.status(201).json({ success: true, expense });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message || 'Failed to add expense' });
  }
});

// Update expense
router.put('/:id', verifyJWT, async (req, res) => {
  try {
    const { category, amount, date, notes } = req.body || {};
    const update = {};
    if (category) update.category = category;
    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (!numericAmount || numericAmount <= 0) {
        return res.status(400).json({ success: false, error: 'Amount must be positive' });
      }
      update.amount = numericAmount;
    }
    if (date) update.date = new Date(date);
    if (notes !== undefined) update.notes = String(notes).slice(0, 250);

    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      update,
      { new: true, runValidators: true }
    );
    if (!expense) {
      return res.status(404).json({ success: false, error: 'Expense not found' });
    }
    res.json({ success: true, expense });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message || 'Failed to update expense' });
  }
});

// Delete expense
router.delete('/:id', verifyJWT, async (req, res) => {
  try {
    const deleted = await Expense.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Expense not found' });
    }
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    res.status(400).json({ success: false, error: 'Failed to delete expense' });
  }
});

module.exports = router;
