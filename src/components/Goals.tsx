import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Goal } from '../db';
import { fmt$, fmtDate } from '../utils/format';
import { Plus, Pencil, Trash2, Target, Trophy } from 'lucide-react';

const GOAL_ICONS: Record<string, string> = {
  emergency_fund: '🛡️', vacation: '✈️', car: '🚗', house: '🏠', debt_payoff: '💳', retirement: '🏖️', other: '🎯'
};

const COLORS = ['#10b981','#6366f1','#f59e0b','#3b82f6','#ef4444','#8b5cf6','#ec4899'];

export default function Goals() {
  const goals = useLiveQuery(() => db.goals.toArray(), []) ?? [];
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [form, setForm] = useState({ name: '', targetAmount: '', currentAmount: '', targetDate: '', category: 'other', color: COLORS[0], notes: '' });

  async function save() {
    if (!form.name || !form.targetAmount) return;
    const data = { ...form, targetAmount: Number(form.targetAmount), currentAmount: Number(form.currentAmount || 0), createdAt: editing?.createdAt || new Date().toISOString().split('T')[0] } as Goal;
    if (editing?.id) await db.goals.update(editing.id, data as Goal);
    else await db.goals.add(data);
    setShowForm(false); setEditing(null);
    setForm({ name: '', targetAmount: '', currentAmount: '', targetDate: '', category: 'other', color: COLORS[0], notes: '' });
  }

  async function addContribution(goal: Goal, amount: number) {
    await db.goals.update(goal.id!, { currentAmount: Math.min(goal.targetAmount, goal.currentAmount + amount) });
  }

  async function del(id: string) { await db.goals.delete(id); }
  function startEdit(g: Goal) {
    setEditing(g);
    setForm({ name: g.name, targetAmount: String(g.targetAmount), currentAmount: String(g.currentAmount), targetDate: g.targetDate || '', category: g.category, color: g.color, notes: g.notes || '' });
    setShowForm(true);
  }

  function monthsLeft(targetDate?: string) {
    if (!targetDate) return null;
    const today = new Date();
    const target = new Date(targetDate);
    return Math.max(0, (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth()));
  }

  const totalSaved = goals.reduce((s, g) => s + g.currentAmount, 0);
  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
  const completed = goals.filter(g => g.currentAmount >= g.targetAmount);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Financial Goals</h1>
          <p className="text-gray-500 text-sm">{goals.length} goals · {completed.length} completed</p>
        </div>
        <button onClick={() => { setEditing(null); setForm({ name: '', targetAmount: '', currentAmount: '', targetDate: '', category: 'other', color: COLORS[0], notes: '' }); setShowForm(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16}/> Add Goal
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Saved</div>
          <div className="text-xl font-bold text-emerald-400">{fmt$(totalSaved)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Target</div>
          <div className="text-xl font-bold text-gray-100">{fmt$(totalTarget)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Completed</div>
          <div className="text-xl font-bold text-yellow-400 flex items-center justify-center gap-1"><Trophy size={18}/>{completed.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {goals.map(g => {
          const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
          const done = g.currentAmount >= g.targetAmount;
          const ml = monthsLeft(g.targetDate);
          const remaining = g.targetAmount - g.currentAmount;
          const monthlyNeeded = ml && ml > 0 ? remaining / ml : null;

          return (
            <div key={g.id} className={`card ${done ? 'border-yellow-800/50 bg-yellow-950/20' : ''}`}>
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{GOAL_ICONS[g.category]}</span>
                  <div>
                    <div className="font-semibold text-gray-200 flex items-center gap-2">
                      {g.name}
                      {done && <Trophy size={14} className="text-yellow-400"/>}
                    </div>
                    <div className="text-xs text-gray-500 capitalize">{g.category.replace('_', ' ')}</div>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => startEdit(g)} className="p-1 text-gray-500 hover:text-gray-300"><Pencil size={13}/></button>
                  <button onClick={() => del(g.id!)} className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={13}/></button>
                </div>
              </div>

              <div className="mb-2">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-300 font-medium">{fmt$(g.currentAmount)}</span>
                  <span className="text-gray-500">of {fmt$(g.targetAmount)}</span>
                </div>
                <div className="h-3 bg-gray-800 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{width:`${pct}%`, background: done ? '#eab308' : g.color}}/>
                </div>
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>{pct.toFixed(0)}% complete</span>
                  {!done && <span>{fmt$(remaining)} to go</span>}
                  {done && <span className="text-yellow-400">Goal reached! 🎉</span>}
                </div>
              </div>

              <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-800">
                <div className="text-xs text-gray-500">
                  {g.targetDate && <span>Target: {fmtDate(g.targetDate)}{ml !== null && ` (${ml}mo left)`}</span>}
                  {monthlyNeeded && !done && <span className="block text-emerald-400">{fmt$(monthlyNeeded)}/mo needed</span>}
                </div>
                {!done && (
                  <div className="flex gap-1">
                    {[50, 100, 500].map(amt => (
                      <button key={amt} onClick={() => addContribution(g, amt)} className="text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 px-2 py-1 rounded transition-colors">
                        +{fmt$(amt, true)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {goals.length === 0 && (
          <div className="card text-center text-gray-500 py-12 col-span-full">
            <Target size={32} className="mx-auto mb-3 opacity-30"/>
            <p>No goals yet. Set your first financial goal!</p>
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => { setShowForm(false); setEditing(null); }}>
          <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">{editing ? 'Edit' : 'New'} Goal</h2>
            <div className="space-y-4">
              <div>
                <label className="label">Goal Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Emergency Fund"/>
              </div>
              <div>
                <label className="label">Category</label>
                <select className="input" value={form.category} onChange={e => setForm({...form, category: e.target.value})}>
                  {Object.entries(GOAL_ICONS).map(([k, v]) => <option key={k} value={k}>{v} {k.replace('_',' ')}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Target Amount ($)</label>
                  <input className="input" type="number" value={form.targetAmount} onChange={e => setForm({...form, targetAmount: e.target.value})} placeholder="10000"/>
                </div>
                <div>
                  <label className="label">Current Amount ($)</label>
                  <input className="input" type="number" value={form.currentAmount} onChange={e => setForm({...form, currentAmount: e.target.value})} placeholder="0"/>
                </div>
              </div>
              <div>
                <label className="label">Target Date (optional)</label>
                <input className="input" type="date" value={form.targetDate} onChange={e => setForm({...form, targetDate: e.target.value})}/>
              </div>
              <div>
                <label className="label">Color</label>
                <div className="flex gap-2">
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
