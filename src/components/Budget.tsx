import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type BudgetCategory } from '../db';
import { fmt$, currentMonth, monthLabel, clamp } from '../utils/format';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const COLORS = ['#6366f1','#10b981','#f59e0b','#3b82f6','#ef4444','#8b5cf6','#ec4899','#14b8a6','#f97316'];

export default function Budget() {
  const [month, setMonth] = useState(currentMonth());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BudgetCategory | null>(null);
  const [form, setForm] = useState({ name: '', limit: '', color: COLORS[0] });

  const budgets = useLiveQuery(() => db.budgetCategories.where('month').equals(month).toArray(), [month]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.where('date').startsWith(month).toArray(), [month]) ?? [];

  const spending: Record<string, number> = {};
  transactions.filter(t => t.type === 'expense').forEach(t => {
    spending[t.category] = (spending[t.category] || 0) + Math.abs(t.amount);
  });

  const totalBudget = budgets.reduce((s, b) => s + b.limit, 0);
  const totalSpent = budgets.reduce((s, b) => s + (spending[b.name] || 0), 0);

  async function save() {
    if (!form.name || !form.limit) return;
    if (editing?.id) {
      await db.budgetCategories.update(editing.id, { name: form.name, limit: Number(form.limit), color: form.color, month });
    } else {
      await db.budgetCategories.add({ name: form.name, limit: Number(form.limit), color: form.color, month });
    }
    setShowForm(false);
    setEditing(null);
    setForm({ name: '', limit: '', color: COLORS[0] });
  }

  async function del(id: string) {
    await db.budgetCategories.delete(id);
  }

  function startEdit(b: BudgetCategory) {
    setEditing(b);
    setForm({ name: b.name, limit: String(b.limit), color: b.color });
    setShowForm(true);
  }

  // Month navigation
  function changeMonth(dir: number) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + dir, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  const barData = budgets.map(b => ({
    name: b.name,
    Budget: b.limit,
    Spent: spending[b.name] || 0,
    color: b.color,
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Budget Tracker</h1>
          <p className="text-gray-500 text-sm">Plan vs actual spending by category</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-gray-900 border border-gray-800 rounded-lg px-3 py-2">
            <button onClick={() => changeMonth(-1)} className="text-gray-400 hover:text-gray-200 transition-colors">‹</button>
            <span className="text-sm text-gray-200 w-20 text-center">{monthLabel(month)}</span>
            <button onClick={() => changeMonth(1)} className="text-gray-400 hover:text-gray-200 transition-colors">›</button>
          </div>
          <button onClick={() => { setEditing(null); setForm({ name: '', limit: '', color: COLORS[0] }); setShowForm(true); }} className="btn-primary flex items-center gap-2">
            <Plus size={16}/> Add Category
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Budget</div>
          <div className="text-xl font-bold text-gray-100">{fmt$(totalBudget)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Spent</div>
          <div className={`text-xl font-bold ${totalSpent > totalBudget ? 'text-red-400' : 'text-gray-100'}`}>{fmt$(totalSpent)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Remaining</div>
          <div className={`text-xl font-bold ${totalBudget - totalSpent < 0 ? 'text-red-400' : 'text-emerald-400'}`}>{fmt$(totalBudget - totalSpent)}</div>
        </div>
      </div>

      {/* Bar Chart */}
      {barData.length > 0 && (
        <div className="card">
          <h2 className="font-semibold text-gray-200 mb-4">Budget vs Spending</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={barData} barCategoryGap="30%">
              <XAxis dataKey="name" tick={{fontSize:11, fill:'#6b7280'}} tickLine={false} axisLine={false}/>
              <YAxis tick={{fontSize:11, fill:'#6b7280'}} tickLine={false} axisLine={false} tickFormatter={v => fmt$(v, true)}/>
              <Tooltip formatter={(v: any, n: any) => [fmt$(v as number), n as string]} contentStyle={{background:'#111827',border:'1px solid #1f2937',borderRadius:8,fontSize:12}}/>
              <Bar dataKey="Budget" fill="#1f2937" radius={4}/>
              <Bar dataKey="Spent" radius={4}>
                {barData.map((d, i) => (
                  <Cell key={i} fill={(spending[d.name] || 0) > d.Budget ? '#ef4444' : d.color}/>
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Category list */}
      <div className="space-y-3">
        {budgets.map(b => {
          const spent = spending[b.name] || 0;
          const pct = clamp((spent / b.limit) * 100, 0, 100);
          const over = spent > b.limit;
          return (
            <div key={b.id} className="card">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full" style={{background: b.color}}/>
                  <span className="font-medium text-gray-200">{b.name}</span>
                  {over && <span className="text-xs bg-red-900/50 text-red-300 px-2 py-0.5 rounded-full">Over budget</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-medium ${over ? 'text-red-400' : 'text-gray-300'}`}>
                    {fmt$(spent)} / {fmt$(b.limit)}
                  </span>
                  <button onClick={() => startEdit(b)} className="p-1 text-gray-500 hover:text-gray-300 transition-colors"><Pencil size={14}/></button>
                  <button onClick={() => del(b.id!)} className="p-1 text-gray-500 hover:text-red-400 transition-colors"><Trash2 size={14}/></button>
                </div>
              </div>
              <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{width:`${pct}%`, background: over ? '#ef4444' : b.color}}/>
              </div>
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>{pct.toFixed(0)}% used</span>
                <span>{fmt$(b.limit - spent)} left</span>
              </div>
            </div>
          );
        })}
        {budgets.length === 0 && (
          <div className="card text-center text-gray-500 py-12">
            <p>No budget categories yet. Add one to get started.</p>
          </div>
        )}
      </div>

      {/* Modal */}
      {showForm && (
        <Modal title={editing ? 'Edit Category' : 'New Budget Category'} onClose={() => { setShowForm(false); setEditing(null); }}>
          <div className="space-y-4">
            <div>
              <label className="label">Category Name</label>
              <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Groceries"/>
            </div>
            <div>
              <label className="label">Monthly Limit ($)</label>
              <input className="input" type="number" value={form.limit} onChange={e => setForm({...form, limit: e.target.value})} placeholder="0.00"/>
            </div>
            <div>
              <label className="label">Color</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map(c => (
                  <button key={c} onClick={() => setForm({...form, color: c})}
                    className={`w-7 h-7 rounded-full transition-transform ${form.color === c ? 'ring-2 ring-white scale-110' : ''}`}
                    style={{background: c}}/>
                ))}
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button className="btn-secondary" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</button>
              <button className="btn-primary" onClick={save}>Save</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
        <h2 className="font-semibold text-gray-100 mb-4">{title}</h2>
        {children}
      </div>
    </div>
  );
}
