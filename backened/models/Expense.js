const mongoose = require('mongoose');

const ExpenseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  farmId: {
    type: String,
    default: 'default',
  },
  category: {
    type: String,
    enum: ['Seeds', 'Fertilizer', 'Pesticide', 'Labor', 'Irrigation', 'Machinery', 'Transport', 'Other'],
    required: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0.01,
  },
  date: {
    type: Date,
    default: Date.now,
  },
  notes: {
    type: String,
    default: '',
    maxlength: 250,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Expense', ExpenseSchema);
