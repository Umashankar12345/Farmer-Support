import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../../services/api';

const CATEGORIES = ['Seeds', 'Fertilizer', 'Pesticide', 'Labor', 'Irrigation', 'Machinery', 'Transport', 'Other'];

export default function ExpenseTracker({ farm }) {
  const farmId = farm?._id || farm?.id || 'default';
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [category, setCategory] = useState('Seeds');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadExpenses = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await apiRequest(`/expenses?farmId=${encodeURIComponent(farmId)}`);
      setExpenses(data.expenses || []);
    } catch (err) {
      setError(err.message || 'Unable to load expenses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
  }, [farmId]);

  const resetForm = () => {
    setCategory('Seeds');
    setAmount('');
    setNotes('');
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) return;

    try {
      setSaving(true);
      setError('');
      if (editingId) {
        const res = await apiRequest(`/expenses/${editingId}`, 'PUT', { category, amount: numericAmount, notes });
        setExpenses((prev) => prev.map((item) => (item._id === editingId ? res.expense : item)));
      } else {
        const res = await apiRequest('/expenses', 'POST', { farmId, category, amount: numericAmount, notes });
        setExpenses((prev) => [res.expense, ...prev]);
      }
      resetForm();
    } catch (err) {
      setError(err.message || 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item._id);
    setCategory(item.category);
    setAmount(String(item.amount));
    setNotes(item.notes || '');
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    try {
      setError('');
      await apiRequest(`/expenses/${id}`, 'DELETE');
      setExpenses((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setError(err.message || 'Failed to delete expense');
    }
  };

  const totalExpense = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const estimatedRevenue = (farm?.acres || 5) * 45000;
  const profit = estimatedRevenue - totalExpense;

  const monthlySummary = expenses.reduce((acc, e) => {
    const d = new Date(e.date || e.createdAt);
    const key = d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    acc[key] = (acc[key] || 0) + Number(e.amount || 0);
    return acc;
  }, {});

  return (
    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-[14px] font-black text-gray-900 uppercase tracking-widest flex items-center gap-2">
          <span>💰</span> Cost & Expense Tracker
        </h3>
        <button
          type="button"
          onClick={() => {
            if (showForm) resetForm();
            else setShowForm(true);
          }}
          className="px-3 py-1 bg-gray-900 text-white text-[10px] font-black uppercase rounded tracking-widest hover:bg-gray-800 transition-colors"
        >
          {showForm ? 'Cancel' : '+ Add Expense'}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-6 p-4 bg-gray-50 rounded-2xl border border-gray-100">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-green-500"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Amount (₹)"
            min="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-green-500"
          />
          <input
            type="text"
            placeholder="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-green-500"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-green-600 text-white text-xs font-black uppercase rounded-xl tracking-widest hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            {saving ? 'Saving...' : editingId ? 'Update' : 'Save Expense'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="p-4 bg-red-50 rounded-2xl border border-red-100 text-center">
          <div className="text-[9px] font-black text-red-400 uppercase tracking-widest mb-1">Total Expenses</div>
          <div className="text-xl font-black text-red-600">₹{totalExpense.toLocaleString('en-IN')}</div>
        </div>
        <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100 text-center">
          <div className="text-[9px] font-black text-blue-400 uppercase tracking-widest mb-1">Est. Revenue</div>
          <div className="text-xl font-black text-blue-600">₹{estimatedRevenue.toLocaleString('en-IN')}</div>
        </div>
        <div className="p-4 bg-green-50 rounded-2xl border border-green-100 text-center">
          <div className="text-[9px] font-black text-green-500 uppercase tracking-widest mb-1">Projected Profit</div>
          <div className="text-xl font-black text-green-700">₹{profit.toLocaleString('en-IN')}</div>
        </div>
      </div>

      {Object.keys(monthlySummary).length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {Object.entries(monthlySummary).map(([month, sum]) => (
            <span key={month} className="text-[11px] font-bold px-3 py-1 rounded-full bg-gray-100 text-gray-700">
              {month}: ₹{sum.toLocaleString('en-IN')}
            </span>
          ))}
        </div>
      )}

      <div className="border border-gray-100 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-4 text-xs text-gray-400 text-center">Loading expenses...</div>
        ) : expenses.length === 0 ? (
          <div className="p-4 text-xs text-gray-400 text-center">No expenses recorded yet. Click "+ Add Expense" to log your first entry.</div>
        ) : (
          expenses.map((e, idx) => (
            <div key={e._id} className={`flex justify-between items-center p-4 ${idx !== expenses.length - 1 ? 'border-b border-gray-100' : ''}`}>
              <div>
                <div className="text-sm font-bold text-gray-900">{e.category}{e.notes ? ` · ${e.notes}` : ''}</div>
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                  {new Date(e.date || e.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-sm font-black text-red-500">-₹{Number(e.amount).toLocaleString('en-IN')}</div>
                <button type="button" onClick={() => handleEdit(e)} className="text-[11px] font-bold text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={() => handleDelete(e._id)} className="text-[11px] font-bold text-red-600 hover:underline">Delete</button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
