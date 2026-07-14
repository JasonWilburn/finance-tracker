import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Bill } from '../db';
import { fmt$ } from '../utils/format';
import { Plus, Pencil, Trash2, CheckCircle, AlertTriangle } from 'lucide-react';

const CATEGORIES = ['Housing','Utilities','Credit Cards','Loans','Insurance','Subscriptions','Other'];

export default function Bills() {
  const bills = useLiveQuery(() => db.bills.toArray(), []) ?? [];
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [form, setForm] = useState({ name: '', amount: '', dueDay: '1', category: 'Utilities', autoPay: false, active: true, notes: '', url: '' });

  const active = bills.filter(b => b.active);
  const monthlyTotal = active.reduce((s, b) => s + b.amount, 0);

  function getDueDate(dueDay: number) {
    const today = new Date();
    let due = new Date(today.getFullYear(), today.getMonth(), dueDay);
    if (due <= today) due = new Date(today.getFullYear(), today.getMonth() + 1, dueDay);
    return due;
  }

  function daysUntilDue(dueDay: number) {
    const today = new Date(); today.setHours(0,0,0,0);
    const due = getDueDate(dueDay);
    return Math.ceil((due.getTime() - today.getTime()) / 86400000);
  }

  const calendarDays = Array.from({length: 31}, (_, i) => i + 1);

  async function save() {
    if (!form.name || !form.amount) return;
    const data = { ...form, amount: Number(form.amount), dueDay: Number(form.dueDay) };
    if (editing?.id) await db.bills.update(editing.id, data);
    else await db.bills.add(data as Bill);
    setShowForm(false); setEditing(null);
    setForm({ name: '', amount: '', dueDay: '1', category: 'Utilities', autoPay: false, active: true, notes: '', url: '' });
  }

  async function del(id: number) { await db.bills.delete(id); }
  function startEdit(b: Bill) {
    setEditing(b);
    setForm({ name: b.name, amount: String(b.amount), dueDay: String(b.dueDay), category: b.category, autoPay: b.autoPay, active: b.active, notes: b.notes || '', url: b.url || '' });
    setShowForm(true);
  }

  const sortedBills = [...active].sort((a, b) => daysUntilDue(a.dueDay) - daysUntilDue(b.dueDay));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Bill Reminders</h1>
          <p className="text-gray-500 text-sm">{active.length} active bills</p>
        </div>
        <button onClick={() => { setEditing(null); setForm({ name: '', amount: '', dueDay: '1', category: 'Utilities', autoPay: false, active: true, notes: '', url: '' }); setShowForm(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16}/> Add Bill
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Monthly Total</div>
          <div className="text-xl font-bold text-gray-100">{fmt$(monthlyTotal)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Auto-Pay</div>
          <div className="text-xl font-bold text-emerald-400">{active.filter(b => b.autoPay).length}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Manual</div>
          <div className="text-xl font-bold text-yellow-400">{active.filter(b => !b.autoPay).length}</div>
        </div>
      </div>

      {/* Calendar view */}
      <div className="card">
        <h2 className="font-semibold text-gray-200 mb-4">Monthly Calendar</h2>
        <div className="grid grid-cols-7 md:grid-cols-11 lg:grid-cols-16 gap-1">
          {calendarDays.map(day => {
            const dayBills = active.filter(b => b.dueDay === day);
            const today = new Date().getDate();
            return (
              <div key={day} className={`rounded-lg p-2 text-center text-xs ${dayBills.length > 0 ? 'bg-red-900/30 border border-red-800/50' : 'bg-gray-800/30'} ${day === today ? 'ring-1 ring-emerald-500' : ''}`}>
                <div className={`font-medium ${day === today ? 'text-emerald-400' : 'text-gray-500'}`}>{day}</div>
                {dayBills.map(b => (
                  <div key={b.id} className="text-red-300 truncate text-[9px] mt-0.5">{b.name}</div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bills list */}
      <div className="space-y-3">
        <h2 className="font-semibold text-gray-300">Upcoming Bills</h2>
        {sortedBills.map(b => {
          const days = daysUntilDue(b.dueDay);
          const urgent = days <= 3;
          return (
            <div key={b.id} className={`card flex items-center justify-between ${urgent ? 'border-red-900/50' : ''}`}>
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${urgent ? 'bg-red-900/40 text-red-300' : 'bg-gray-800 text-gray-400'}`}>
                  {b.dueDay}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-200">{b.name}</span>
                    {b.autoPay && <span className="text-xs bg-emerald-900/40 text-emerald-400 px-1.5 py-0.5 rounded-full flex items-center gap-1"><CheckCircle size={10}/> Auto</span>}
                    {urgent && <span className="text-xs bg-red-900/40 text-red-400 px-1.5 py-0.5 rounded-full flex items-center gap-1"><AlertTriangle size={10}/> Soon</span>}
                  </div>
                  <div className="text-xs text-gray-500">{b.category} · Due day {b.dueDay} · {days === 0 ? 'Today!' : `${days} days`}</div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="font-semibold text-gray-200">{fmt$(b.amount)}</div>
                  <div className="text-xs text-gray-500">/month</div>
                </div>
                <button onClick={() => startEdit(b)} className="p-1 text-gray-500 hover:text-gray-300"><Pencil size={13}/></button>
                <button onClick={() => del(b.id!)} className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={13}/></button>
              </div>
            </div>
          );
        })}
        {active.length === 0 && <div className="card text-center text-gray-500 py-12">No bills added yet</div>}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => { setShowForm(false); setEditing(null); }}>
          <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">{editing ? 'Edit' : 'Add'} Bill</h2>
            <div className="space-y-4">
              <div>
                <label className="label">Bill Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Rent"/>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Amount ($)</label>
                  <input className="input" type="number" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} placeholder="0.00"/>
                </div>
                <div>
                  <label className="label">Due Day of Month</label>
                  <input className="input" type="number" min="1" max="31" value={form.dueDay} onChange={e => setForm({...form, dueDay: e.target.value})}/>
                </div>
              </div>
              <div>
                <label className="label">Category</label>
                <select className="input" value={form.category} onChange={e => setForm({...form, category: e.target.value})}>
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <input className="input" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} placeholder="Any notes"/>
              </div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="autoPay" checked={form.autoPay} onChange={e => setForm({...form, autoPay: e.target.checked})} className="rounded"/>
                <label htmlFor="autoPay" className="text-sm text-gray-300 cursor-pointer">Auto-pay enabled</label>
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
