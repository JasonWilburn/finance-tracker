import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Account } from '../db';
import { fmt$, fmtDate } from '../utils/format';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const ACCOUNT_TYPES = [
  { value: 'checking', label: 'Checking' },
  { value: 'savings', label: 'Savings' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'investment', label: 'Investment' },
  { value: 'retirement', label: 'Retirement' },
  { value: 'loan', label: 'Loan' },
  { value: 'real_estate', label: 'Real Estate' },
  { value: 'other', label: 'Other' },
];

const COLORS = ['#10b981','#6366f1','#f59e0b','#3b82f6','#8b5cf6','#ec4899'];

const isLiability = (type: string) => ['credit_card', 'loan'].includes(type);

export default function NetWorth() {
  const accounts  = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const snapshots = useLiveQuery(() => db.netWorthSnapshots.orderBy('date').toArray(), []) ?? [];
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [form, setForm] = useState({ name: '', type: 'checking', balance: '', institution: '' });

  const assets = accounts.filter(a => a.balance > 0);
  const liabilities = accounts.filter(a => a.balance < 0);
  const totalAssets = assets.reduce((s, a) => s + a.balance, 0);
  const totalLiabilities = liabilities.reduce((s, a) => s + Math.abs(a.balance), 0);
  const netWorth = totalAssets - totalLiabilities;

  const prevSnap = snapshots[snapshots.length - 2];
  const monthChange = prevSnap ? netWorth - prevSnap.netWorth : 0;

  async function saveAccount() {
    if (!form.name || !form.balance) return;
    const bal = isLiability(form.type) ? -Math.abs(Number(form.balance)) : Math.abs(Number(form.balance));
    const data = { name: form.name, type: form.type as Account['type'], balance: bal, institution: form.institution, lastUpdated: new Date().toISOString().split('T')[0] };
    if (editing?.id) await db.accounts.update(editing.id, data);
    else await db.accounts.add(data);
    setShowForm(false); setEditing(null);
    setForm({ name: '', type: 'checking', balance: '', institution: '' });
    // Save snapshot
    await db.netWorthSnapshots.add({
      date: new Date().toISOString().split('T')[0],
      totalAssets: totalAssets + (isLiability(form.type) ? 0 : Math.abs(Number(form.balance))),
      totalLiabilities: totalLiabilities + (isLiability(form.type) ? Math.abs(Number(form.balance)) : 0),
      netWorth,
    });
  }

  async function del(id: number) { await db.accounts.delete(id); }

  function startEdit(a: Account) {
    setEditing(a);
    setForm({ name: a.name, type: a.type, balance: String(Math.abs(a.balance)), institution: a.institution || '' });
    setShowForm(true);
  }

  const assetPieData = assets.map(a => ({ name: a.name, value: a.balance }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Net Worth</h1>
          <p className="text-gray-500 text-sm">Track all your assets and liabilities</p>
        </div>
        <button onClick={() => { setEditing(null); setForm({ name: '', type: 'checking', balance: '', institution: '' }); setShowForm(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16}/> Add Account
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Net Worth</div>
          <div className={`text-2xl font-bold ${netWorth >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmt$(netWorth)}</div>
          {monthChange !== 0 && (
            <div className={`text-xs mt-1 ${monthChange >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
              {monthChange >= 0 ? '+' : ''}{fmt$(monthChange)} from last month
            </div>
          )}
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Assets</div>
          <div className="text-2xl font-bold text-gray-100">{fmt$(totalAssets)}</div>
          <div className="text-xs text-gray-500 mt-1">{assets.length} accounts</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Liabilities</div>
          <div className="text-2xl font-bold text-red-400">{fmt$(totalLiabilities)}</div>
          <div className="text-xs text-gray-500 mt-1">{liabilities.length} accounts</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart */}
        <div className="card lg:col-span-2">
          <h2 className="font-semibold text-gray-200 mb-4">Net Worth History</h2>
          {snapshots.length > 1 ? (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={snapshots.map(s => ({ date: s.date.slice(0,7), nw: s.netWorth, assets: s.totalAssets }))}>
                <defs>
                  <linearGradient id="nwg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{fontSize:11,fill:'#6b7280'}} tickLine={false} axisLine={false}/>
                <YAxis tick={{fontSize:11,fill:'#6b7280'}} tickLine={false} axisLine={false} tickFormatter={v=>fmt$(v,true)}/>
                <Tooltip formatter={(v:any,n:any) => [fmt$(v as number), n as string]} contentStyle={{background:'#111827',border:'1px solid #1f2937',borderRadius:8,fontSize:12}}/>
                <Area type="monotone" dataKey="nw" stroke="#10b981" strokeWidth={2} fill="url(#nwg)" name="Net Worth"/>
              </AreaChart>
            </ResponsiveContainer>
          ) : <div className="text-gray-500 text-sm py-12 text-center">Add accounts and update balances to track history</div>}
        </div>

        {/* Asset Allocation Pie */}
        <div className="card">
          <h2 className="font-semibold text-gray-200 mb-3">Asset Allocation</h2>
          {assetPieData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={assetPieData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={2}>
                    {assetPieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]}/>)}
                  </Pie>
                  <Tooltip formatter={(v:any) => [fmt$(v as number)]} contentStyle={{background:'#111827',border:'1px solid #1f2937',borderRadius:8,fontSize:12}}/>
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1 mt-2">
                {assetPieData.map((d, i) => (
                  <div key={d.name} className="flex justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{background: COLORS[i % COLORS.length]}}/>
                      <span className="text-gray-400">{d.name}</span>
                    </div>
                    <span className="text-gray-300">{((d.value/totalAssets)*100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : <div className="text-gray-500 text-sm py-8 text-center">No assets yet</div>}
        </div>
      </div>

      {/* Accounts list */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h2 className="font-semibold text-gray-300 mb-3">Assets</h2>
          <div className="space-y-2">
            {assets.map(a => (
              <div key={a.id} className="card-sm flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-gray-200">{a.name}</div>
                  <div className="text-xs text-gray-500">{a.institution || a.type} · Updated {fmtDate(a.lastUpdated)}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-emerald-400 font-semibold">{fmt$(a.balance)}</div>
                  <button onClick={() => startEdit(a)} className="p-1 text-gray-500 hover:text-gray-300"><Pencil size={13}/></button>
                  <button onClick={() => del(a.id!)} className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={13}/></button>
                </div>
              </div>
            ))}
            {assets.length === 0 && <div className="text-gray-600 text-sm py-4 text-center card-sm">No assets added</div>}
          </div>
        </div>
        <div>
          <h2 className="font-semibold text-gray-300 mb-3">Liabilities</h2>
          <div className="space-y-2">
            {liabilities.map(a => (
              <div key={a.id} className="card-sm flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-gray-200">{a.name}</div>
                  <div className="text-xs text-gray-500">{a.institution || a.type} · Updated {fmtDate(a.lastUpdated)}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-red-400 font-semibold">{fmt$(a.balance)}</div>
                  <button onClick={() => startEdit(a)} className="p-1 text-gray-500 hover:text-gray-300"><Pencil size={13}/></button>
                  <button onClick={() => del(a.id!)} className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={13}/></button>
                </div>
              </div>
            ))}
            {liabilities.length === 0 && <div className="text-gray-600 text-sm py-4 text-center card-sm">No liabilities added</div>}
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => { setShowForm(false); setEditing(null); }}>
          <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">{editing ? 'Edit Account' : 'Add Account'}</h2>
            <div className="space-y-4">
              <div>
                <label className="label">Account Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Chase Checking"/>
              </div>
              <div>
                <label className="label">Type</label>
                <select className="input" value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                  {ACCOUNT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Balance ($) {isLiability(form.type) && <span className="text-red-400">(will be stored as negative)</span>}</label>
                <input className="input" type="number" value={form.balance} onChange={e => setForm({...form, balance: e.target.value})} placeholder="0.00"/>
              </div>
              <div>
                <label className="label">Institution (optional)</label>
                <input className="input" value={form.institution} onChange={e => setForm({...form, institution: e.target.value})} placeholder="e.g. Chase"/>
              </div>
              <div className="flex gap-2 justify-end">
                <button className="btn-secondary" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</button>
                <button className="btn-primary" onClick={saveAccount}>Save</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
