import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Debt } from '../db';
import { fmt$ } from '../utils/format';
import { Plus, Pencil, Trash2, TrendingDown } from 'lucide-react';

const DEBT_TYPES = ['credit_card','student_loan','car_loan','personal_loan','other'];

type Strategy = 'avalanche' | 'snowball';

function calcPayoff(debts: Debt[], extra: number, strategy: Strategy) {
  if (debts.length === 0) return { months: 0, interestSaved: 0, payoffOrder: [] };

  let balances = debts.map(d => ({ ...d, remaining: d.balance }));
  const totalMinimum = balances.reduce((s, d) => s + d.minimumPayment, 0);
  const monthlyPayment = totalMinimum + extra;

  let months = 0;
  let totalInterest = 0;
  const payoffOrder: string[] = [];

  while (balances.some(d => d.remaining > 0) && months < 600) {
    months++;
    balances.forEach(d => { if (d.remaining > 0) totalInterest += d.remaining * (d.interestRate / 100 / 12); });

    let available = monthlyPayment;
    // Pay minimums
    balances.forEach(d => {
      if (d.remaining > 0) {
        const pay = Math.min(d.minimumPayment, d.remaining);
        d.remaining -= pay;
        available -= pay;
        d.remaining = Math.max(0, d.remaining + d.remaining * (d.interestRate / 100 / 12));
      }
    });

    // Apply extra to target debt
    const active = balances.filter(d => d.remaining > 0);
    if (active.length > 0 && available > 0) {
      const target = strategy === 'avalanche'
        ? active.reduce((h, d) => d.interestRate > h.interestRate ? d : h)
        : active.reduce((l, d) => d.remaining < l.remaining ? d : l);
      target.remaining = Math.max(0, target.remaining - available);
    }

    // Check payoffs
    balances.forEach(d => {
      if (d.remaining <= 0.01 && !payoffOrder.includes(d.name)) {
        d.remaining = 0;
        payoffOrder.push(d.name);
      }
    });
  }

  const noExtraInterest = debts.reduce((s, d) => {
    let bal = d.balance, int = 0, m = 0;
    while (bal > 0 && m < 600) {
      int += bal * (d.interestRate / 100 / 12);
      bal = bal + bal * (d.interestRate / 100 / 12) - d.minimumPayment;
      m++;
    }
    return s + int;
  }, 0);

  return { months, interestSaved: noExtraInterest - totalInterest, payoffOrder };
}

export default function DebtPlanner() {
  const debts = useLiveQuery(() => db.debts.toArray(), []) ?? [];
  const [strategy, setStrategy] = useState<Strategy>('avalanche');
  const [extra, setExtra] = useState(100);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  const [form, setForm] = useState({ name: '', type: 'credit_card', balance: '', interestRate: '', minimumPayment: '', institution: '' });

  const totalDebt = debts.reduce((s, d) => s + d.balance, 0);
  const totalMin = debts.reduce((s, d) => s + d.minimumPayment, 0);
  const avalanche = calcPayoff(debts, extra, 'avalanche');
  const snowball = calcPayoff(debts, extra, 'snowball');
  const current = strategy === 'avalanche' ? avalanche : snowball;

  async function save() {
    if (!form.name || !form.balance) return;
    const data = { ...form, balance: Number(form.balance), interestRate: Number(form.interestRate), minimumPayment: Number(form.minimumPayment), type: form.type as Debt['type'] };
    if (editing?.id) await db.debts.update(editing.id, data);
    else await db.debts.add(data as Debt);
    setShowForm(false); setEditing(null);
    setForm({ name: '', type: 'credit_card', balance: '', interestRate: '', minimumPayment: '', institution: '' });
  }

  async function del(id: number) { await db.debts.delete(id); }
  function startEdit(d: Debt) {
    setEditing(d);
    setForm({ name: d.name, type: d.type, balance: String(d.balance), interestRate: String(d.interestRate), minimumPayment: String(d.minimumPayment), institution: d.institution || '' });
    setShowForm(true);
  }

  const sortedByStrategy = [...debts].sort((a, b) =>
    strategy === 'avalanche' ? b.interestRate - a.interestRate : a.balance - b.balance
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Debt Payoff Planner</h1>
          <p className="text-gray-500 text-sm">Optimize your debt elimination strategy</p>
        </div>
        <button onClick={() => { setEditing(null); setForm({ name: '', type: 'credit_card', balance: '', interestRate: '', minimumPayment: '', institution: '' }); setShowForm(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16}/> Add Debt
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Debt</div>
          <div className="text-xl font-bold text-red-400">{fmt$(totalDebt)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Min Payments</div>
          <div className="text-xl font-bold text-gray-100">{fmt$(totalMin)}/mo</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Payoff Time</div>
          <div className="text-xl font-bold text-gray-100">{current.months > 0 ? `${Math.ceil(current.months/12)}yr ${current.months%12}mo` : '—'}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Interest Saved</div>
          <div className="text-xl font-bold text-emerald-400">{current.interestSaved > 0 ? fmt$(current.interestSaved) : '—'}</div>
        </div>
      </div>

      {/* Strategy selector */}
      <div className="card">
        <h2 className="font-semibold text-gray-200 mb-4">Payoff Strategy</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          {(['avalanche', 'snowball'] as Strategy[]).map(s => (
            <button key={s} onClick={() => setStrategy(s)}
              className={`p-4 rounded-xl border text-left transition-colors ${strategy === s ? 'border-emerald-600 bg-emerald-900/20' : 'border-gray-800 bg-gray-800/30 hover:border-gray-700'}`}>
              <div className="font-semibold text-gray-200 capitalize mb-1">{s} Method</div>
              <div className="text-xs text-gray-400">
                {s === 'avalanche' ? 'Pay highest interest rate first. Minimizes total interest paid.' : 'Pay smallest balance first. Builds momentum with quick wins.'}
              </div>
              <div className="text-xs text-emerald-400 mt-2">
                {s === 'avalanche' ? `Payoff: ${Math.ceil(avalanche.months/12)}yr ${avalanche.months%12}mo` : `Payoff: ${Math.ceil(snowball.months/12)}yr ${snowball.months%12}mo`}
              </div>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <label className="label whitespace-nowrap">Extra payment:</label>
          <input type="range" min="0" max="1000" step="25" value={extra} onChange={e => setExtra(Number(e.target.value))} className="flex-1 accent-emerald-500"/>
          <span className="text-emerald-400 font-semibold w-20 text-right">{fmt$(extra)}/mo</span>
        </div>
        {current.payoffOrder.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-800">
            <div className="text-xs text-gray-500 mb-2">Payoff order:</div>
            <div className="flex gap-2 flex-wrap">
              {current.payoffOrder.map((name, i) => (
                <div key={name} className="flex items-center gap-1 text-xs bg-gray-800 text-gray-300 px-2 py-1 rounded-full">
                  <span className="text-emerald-400 font-bold">{i+1}.</span> {name}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Debt list */}
      <div className="space-y-3">
        {sortedByStrategy.map((d, i) => {
          return (
            <div key={d.id} className="card">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-8 h-8 rounded-full bg-red-900/40 text-red-300 flex items-center justify-center text-sm font-bold">{i+1}</div>
                  <div>
                    <div className="font-medium text-gray-200">{d.name}</div>
                    <div className="text-xs text-gray-500">{d.type.replace('_', ' ')} · {d.institution}</div>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <div className="text-sm font-bold text-red-400">{fmt$(d.balance)}</div>
                    <div className="text-xs text-gray-500">balance</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-bold text-orange-400">{d.interestRate}%</div>
                    <div className="text-xs text-gray-500">APR</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-bold text-gray-300">{fmt$(d.minimumPayment)}</div>
                    <div className="text-xs text-gray-500">min/mo</div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => startEdit(d)} className="p-1 text-gray-500 hover:text-gray-300"><Pencil size={13}/></button>
                    <button onClick={() => del(d.id!)} className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={13}/></button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {debts.length === 0 && (
          <div className="card text-center text-gray-500 py-12">
            <TrendingDown size={32} className="mx-auto mb-3 opacity-30"/>
            <p>No debts tracked. Add your debts to see your payoff plan.</p>
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => { setShowForm(false); setEditing(null); }}>
          <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">{editing ? 'Edit' : 'Add'} Debt</h2>
            <div className="space-y-4">
              <div>
                <label className="label">Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Student Loan"/>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Type</label>
                  <select className="input" value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                    {DEBT_TYPES.map(t => <option key={t} value={t}>{t.replace('_',' ')}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Institution</label>
                  <input className="input" value={form.institution} onChange={e => setForm({...form, institution: e.target.value})} placeholder="e.g. Navient"/>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Balance ($)</label>
                  <input className="input" type="number" value={form.balance} onChange={e => setForm({...form, balance: e.target.value})} placeholder="5000"/>
                </div>
                <div>
                  <label className="label">APR (%)</label>
                  <input className="input" type="number" value={form.interestRate} onChange={e => setForm({...form, interestRate: e.target.value})} placeholder="22.99"/>
                </div>
                <div>
                  <label className="label">Min Payment</label>
                  <input className="input" type="number" value={form.minimumPayment} onChange={e => setForm({...form, minimumPayment: e.target.value})} placeholder="50"/>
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
