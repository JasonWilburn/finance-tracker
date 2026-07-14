import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Subscription } from '../db';
import { fmt$, fmtDate, daysUntil } from '../utils/format';
import { Plus, Pencil, Trash2, RefreshCw, AlertTriangle } from 'lucide-react';

const CYCLE_LABELS: Record<string, string> = { monthly: '/mo', yearly: '/yr', weekly: '/wk', quarterly: '/qtr' };
const CYCLE_MONTHS: Record<string, number> = { monthly: 1, yearly: 12, weekly: 0.25, quarterly: 3 };

export default function Subscriptions() {
  const subs = useLiveQuery(() => db.subscriptions.toArray(), []) ?? [];
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [form, setForm] = useState({
    name: '', amount: '', billingCycle: 'monthly', nextRenewal: '', category: 'Streaming', color: '#6366f1', active: true,
  });

  const active = subs.filter(s => s.active);
  const monthlyTotal = active.reduce((s, sub) => s + sub.amount / CYCLE_MONTHS[sub.billingCycle], 0);
  const yearlyTotal = monthlyTotal * 12;

  const upcoming = active
    .map(s => ({ ...s, days: daysUntil(s.nextRenewal) }))
    .filter(s => s.days >= 0 && s.days <= 30)
    .sort((a, b) => a.days - b.days);

  async function save() {
    if (!form.name || !form.amount || !form.nextRenewal) return;
    const data = { ...form, amount: Number(form.amount) } as Subscription;
    if (editing?.id) await db.subscriptions.update(editing.id, data);
    else await db.subscriptions.add(data);
    setShowForm(false); setEditing(null);
    setForm({ name: '', amount: '', billingCycle: 'monthly', nextRenewal: '', category: 'Streaming', color: '#6366f1', active: true });
  }

  async function del(id: number) { await db.subscriptions.delete(id); }
  async function toggle(s: Subscription) { await db.subscriptions.update(s.id!, { active: !s.active }); }

  function startEdit(s: Subscription) {
    setEditing(s);
    setForm({ name: s.name, amount: String(s.amount), billingCycle: s.billingCycle, nextRenewal: s.nextRenewal, category: s.category, color: s.color || '#6366f1', active: s.active });
    setShowForm(true);
  }

  const COLORS = ['#6366f1','#10b981','#f59e0b','#3b82f6','#ef4444','#8b5cf6','#ec4899','#dc2626','#16a34a','#d97706','#0891b2'];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Subscriptions</h1>
          <p className="text-gray-500 text-sm">{active.length} active subscriptions</p>
        </div>
        <button onClick={() => { setEditing(null); setShowForm(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16}/> Add Subscription
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Monthly Cost</div>
          <div className="text-xl font-bold text-gray-100">{fmt$(monthlyTotal)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Annual Cost</div>
          <div className="text-xl font-bold text-orange-400">{fmt$(yearlyTotal)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Renewing Soon</div>
          <div className="text-xl font-bold text-yellow-400">{upcoming.length}</div>
        </div>
      </div>

      {upcoming.length > 0 && (
        <div className="card bg-yellow-950/20 border-yellow-900/40">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={15} className="text-yellow-400"/>
            <h2 className="font-medium text-yellow-300 text-sm">Renewing in the next 30 days</h2>
          </div>
          <div className="space-y-2">
            {upcoming.map(s => (
              <div key={s.id} className="flex justify-between text-sm">
                <span className="text-gray-300">{s.name}</span>
                <div className="flex items-center gap-4">
                  <span className="text-yellow-400">{s.days === 0 ? 'Today' : `In ${s.days} days`}</span>
                  <span className="text-gray-300 font-medium">{fmt$(s.amount)}{CYCLE_LABELS[s.billingCycle]}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {subs.map(s => {
          const days = daysUntil(s.nextRenewal);
          const monthlyEq = s.amount / CYCLE_MONTHS[s.billingCycle];
          return (
            <div key={s.id} className={`card ${!s.active ? 'opacity-50' : ''}`}>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{background: s.color || '#6366f1'}}>
                    {s.name.slice(0,2).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-medium text-gray-200">{s.name}</div>
                    <div className="text-xs text-gray-500">{s.category}</div>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => startEdit(s)} className="p-1 text-gray-500 hover:text-gray-300"><Pencil size={13}/></button>
                  <button onClick={() => del(s.id!)} className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={13}/></button>
                </div>
              </div>
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-xl font-bold text-gray-100">{fmt$(s.amount)}<span className="text-sm text-gray-500">{CYCLE_LABELS[s.billingCycle]}</span></div>
                  {s.billingCycle !== 'monthly' && <div className="text-xs text-gray-500">{fmt$(monthlyEq)}/mo equivalent</div>}
                </div>
                <div className="text-right">
                  <div className={`text-xs font-medium ${days <= 3 ? 'text-red-400' : days <= 7 ? 'text-yellow-400' : 'text-gray-500'}`}>
                    Renews {days === 0 ? 'today' : days < 0 ? 'overdue' : `in ${days}d`}
                  </div>
                  <div className="text-xs text-gray-600">{fmtDate(s.nextRenewal)}</div>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-800 flex justify-between items-center">
                <span className={`text-xs px-2 py-0.5 rounded-full ${s.active ? 'bg-emerald-900/40 text-emerald-400' : 'bg-gray-800 text-gray-500'}`}>
                  {s.active ? 'Active' : 'Inactive'}
                </span>
                <button onClick={() => toggle(s)} className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1 transition-colors">
                  <RefreshCw size={11}/> {s.active ? 'Pause' : 'Activate'}
                </button>
              </div>
            </div>
          );
        })}
        {subs.length === 0 && (
          <div className="card text-center text-gray-500 py-12 col-span-full">No subscriptions yet</div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => { setShowForm(false); setEditing(null); }}>
          <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">{editing ? 'Edit' : 'Add'} Subscription</h2>
            <div className="space-y-4">
              <div>
                <label className="label">Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Netflix"/>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Amount ($)</label>
                  <input className="input" type="number" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} placeholder="0.00"/>
                </div>
                <div>
                  <label className="label">Billing Cycle</label>
                  <select className="input" value={form.billingCycle} onChange={e => setForm({...form, billingCycle: e.target.value})}>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Next Renewal</label>
                  <input className="input" type="date" value={form.nextRenewal} onChange={e => setForm({...form, nextRenewal: e.target.value})}/>
                </div>
                <div>
                  <label className="label">Category</label>
                  <select className="input" value={form.category} onChange={e => setForm({...form, category: e.target.value})}>
                    {['Streaming','Music','Software','Gaming','Health','Shopping','News','Cloud','Other'].map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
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
          </div>
        </div>
      )}
    </div>
  );
}
