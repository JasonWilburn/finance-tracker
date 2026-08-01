import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Transaction } from '../db';
import { fmt$, fmtDate } from '../utils/format';
import { Plus, Trash2, Search, TrendingUp, TrendingDown, Upload, Sparkles, Loader } from 'lucide-react';
import ImportModal from './ImportModal';
import { autoCategorize } from '../utils/autoAnalyze';

const CATEGORIES = ['Salary','Freelance','Bonus','Groceries','Dining','Housing','Transportation','Subscriptions',
  'Health','Shopping','Utilities','Entertainment','Travel','Education','Investment','Transfer','Other'];

export default function Transactions() {
  const transactions = useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray(), []) ?? [];
  const [filter, setFilter] = useState({ search: '', type: '', category: '' });
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    description: '', amount: '', type: 'expense', category: 'Groceries', notes: '',
  });

  // Auto-suggest category as user types description
  function onDescriptionChange(val: string) {
    const suggested = autoCategorize(val);
    setForm(f => ({ ...f, description: val, category: suggested || f.category }));
  }

  async function save() {
    if (!form.description || !form.amount) return;
    const amount = form.type === 'expense' ? -Math.abs(Number(form.amount)) : Math.abs(Number(form.amount));
    await db.transactions.add({ ...form, amount, type: form.type as Transaction['type'] });
    setShowForm(false);
    setForm({ date: new Date().toISOString().split('T')[0], description: '', amount: '', type: 'expense', category: 'Groceries', notes: '' });
  }

  async function del(id: string) { await db.transactions.delete(id); }

  async function runAnalysis() {
    setAnalyzing(true);
    const { applyAutoCategories } = await import('../utils/autoAnalyze');
    await applyAutoCategories();
    setAnalyzing(false);
  }

  const filtered = transactions.filter(t => {
    if (filter.search && !t.description.toLowerCase().includes(filter.search.toLowerCase())) return false;
    if (filter.type && t.type !== filter.type) return false;
    if (filter.category && t.category !== filter.category) return false;
    return true;
  });

  const totalIncome = filtered.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpenses = filtered.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Transactions</h1>
          <p className="text-gray-500 text-sm">{filtered.length} transactions</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={runAnalysis} disabled={analyzing} className="btn-secondary flex items-center gap-2 disabled:opacity-50">
            {analyzing ? <Loader size={14} className="animate-spin"/> : <Sparkles size={14}/>}
            Re-categorize
          </button>
          <button onClick={() => setShowImport(true)} className="btn-secondary flex items-center gap-2">
            <Upload size={16}/> Import CSV
          </button>
          <button onClick={() => setShowForm(true)} className="btn-primary flex items-center gap-2">
            <Plus size={16}/> Add
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="card flex items-center gap-3">
          <TrendingUp size={20} className="text-emerald-400"/>
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wide">Income</div>
            <div className="text-lg font-bold text-emerald-400">{fmt$(totalIncome)}</div>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <TrendingDown size={20} className="text-red-400"/>
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wide">Expenses</div>
            <div className="text-lg font-bold text-red-400">{fmt$(totalExpenses)}</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"/>
            <input className="input pl-8" placeholder="Search…" value={filter.search} onChange={e => setFilter({...filter, search: e.target.value})}/>
          </div>
          <select className="input" value={filter.type} onChange={e => setFilter({...filter, type: e.target.value})}>
            <option value="">All Types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
            <option value="transfer">Transfer</option>
          </select>
          <select className="input" value={filter.category} onChange={e => setFilter({...filter, category: e.target.value})}>
            <option value="">All Categories</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-left">
              <th className="px-5 py-3 text-xs text-gray-500 font-medium uppercase tracking-wide">Date</th>
              <th className="px-5 py-3 text-xs text-gray-500 font-medium uppercase tracking-wide">Description</th>
              <th className="px-5 py-3 text-xs text-gray-500 font-medium uppercase tracking-wide">Category</th>
              <th className="px-5 py-3 text-xs text-gray-500 font-medium uppercase tracking-wide text-right">Amount</th>
              <th className="px-5 py-3 text-xs text-gray-500 font-medium uppercase tracking-wide"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((t, i) => (
              <tr key={t.id} className={`border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors ${i % 2 === 0 ? '' : 'bg-gray-900/30'}`}>
                <td className="px-5 py-3 text-gray-400 whitespace-nowrap">{fmtDate(t.date)}</td>
                <td className="px-5 py-3 text-gray-200 max-w-[220px] truncate">{t.description}</td>
                <td className="px-5 py-3">
                  <span className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">{t.category}</span>
                </td>
                <td className={`px-5 py-3 text-right font-medium whitespace-nowrap ${t.amount > 0 ? 'text-emerald-400' : 'text-gray-300'}`}>
                  {t.amount > 0 ? '+' : ''}{fmt$(t.amount)}
                </td>
                <td className="px-5 py-3">
                  <button onClick={() => del(t.id!)} className="p-1 text-gray-600 hover:text-red-400 transition-colors"><Trash2 size={13}/></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="text-center text-gray-500 py-12">No transactions found</div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setShowForm(false)}>
          <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">Add Transaction</h2>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Date</label>
                  <input className="input" type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})}/>
                </div>
                <div>
                  <label className="label">Type</label>
                  <select className="input" value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                    <option value="transfer">Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Description</label>
                <input className="input" value={form.description} onChange={e => onDescriptionChange(e.target.value)} placeholder="e.g. Chipotle"/>
                {form.description && autoCategorize(form.description) && (
                  <div className="text-xs text-emerald-500 mt-1 flex items-center gap-1">
                    <Sparkles size={10}/> Auto-categorized as {autoCategorize(form.description)}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Amount ($)</label>
                  <input className="input" type="number" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} placeholder="0.00"/>
                </div>
                <div>
                  <label className="label">Category</label>
                  <select className="input" value={form.category} onChange={e => setForm({...form, category: e.target.value})}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <input className="input" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} placeholder="Any additional notes"/>
              </div>
              <div className="flex gap-2 justify-end">
                <button className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button className="btn-primary" onClick={save}>Add</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showImport && <ImportModal onClose={() => setShowImport(false)} onImported={() => {}}/>}
    </div>
  );
}
