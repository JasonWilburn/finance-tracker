import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Investment } from '../db';
import { fmt$ } from '../utils/format';
import { Plus, Pencil, Trash2, TrendingUp, TrendingDown, Upload } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import ImportModal from './ImportModal';

const COLORS = ['#10b981','#6366f1','#f59e0b','#3b82f6','#ef4444','#8b5cf6'];
const TYPES = ['stock','etf','mutual_fund','crypto','other'];

export default function Investments() {
  const investments = useLiveQuery(() => db.investments.toArray(), []) ?? [];
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState<Investment | null>(null);
  const [form, setForm] = useState({ symbol: '', name: '', type: 'etf', shares: '', costBasis: '', currentPrice: '' });

  const totalValue = investments.reduce((s, inv) => s + inv.shares * inv.currentPrice, 0);
  const totalCost = investments.reduce((s, inv) => s + inv.shares * inv.costBasis, 0);
  const totalGain = totalValue - totalCost;
  const gainPct = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;

  async function save() {
    if (!form.symbol || !form.shares || !form.currentPrice) return;
    const data = { ...form, shares: Number(form.shares), costBasis: Number(form.costBasis), currentPrice: Number(form.currentPrice), type: form.type as Investment['type'], lastUpdated: new Date().toISOString().split('T')[0] };
    if (editing?.id) await db.investments.update(editing.id, data);
    else await db.investments.add(data);
    setShowForm(false); setEditing(null);
    setForm({ symbol: '', name: '', type: 'etf', shares: '', costBasis: '', currentPrice: '' });
  }

  async function del(id: string) { await db.investments.delete(id); }

  function startEdit(inv: Investment) {
    setEditing(inv);
    setForm({ symbol: inv.symbol, name: inv.name, type: inv.type, shares: String(inv.shares), costBasis: String(inv.costBasis), currentPrice: String(inv.currentPrice) });
    setShowForm(true);
  }

  const pieData = investments.map(inv => ({
    name: inv.symbol,
    value: inv.shares * inv.currentPrice,
  }));

  const typeBreakdown = TYPES.map(t => ({
    name: t.replace('_', ' ').toUpperCase(),
    value: investments.filter(i => i.type === t).reduce((s, i) => s + i.shares * i.currentPrice, 0),
  })).filter(t => t.value > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Investments</h1>
          <p className="text-gray-500 text-sm">Track your portfolio performance</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowImport(true)} className="btn-secondary flex items-center gap-2">
            <Upload size={16}/> Import Schwab CSV
          </button>
          <button onClick={() => { setEditing(null); setForm({ symbol: '', name: '', type: 'etf', shares: '', costBasis: '', currentPrice: '' }); setShowForm(true); }} className="btn-primary flex items-center gap-2">
            <Plus size={16}/> Add Holding
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Portfolio Value</div>
          <div className="text-xl font-bold text-gray-100">{fmt$(totalValue)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Cost</div>
          <div className="text-xl font-bold text-gray-400">{fmt$(totalCost)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Gain</div>
          <div className={`text-xl font-bold ${totalGain >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{totalGain >= 0 ? '+' : ''}{fmt$(totalGain)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Return</div>
          <div className={`text-xl font-bold ${gainPct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{gainPct >= 0 ? '+' : ''}{gainPct.toFixed(2)}%</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card">
          <h2 className="font-semibold text-gray-200 mb-3">Holdings Allocation</h2>
          {pieData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={45} outerRadius={70} dataKey="value" paddingAngle={2}>
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]}/>)}
                  </Pie>
                  <Tooltip formatter={(v:any) => [fmt$(v as number)]} contentStyle={{background:'#111827',border:'1px solid #1f2937',borderRadius:8,fontSize:12}}/>
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1">
                {pieData.map((d, i) => (
                  <div key={d.name} className="flex justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{background: COLORS[i % COLORS.length]}}/>
                      <span className="text-gray-400">{d.name}</span>
                    </div>
                    <span className="text-gray-300">{totalValue > 0 ? ((d.value/totalValue)*100).toFixed(1) : 0}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : <div className="text-gray-500 text-sm py-8 text-center">No holdings yet</div>}
        </div>

        <div className="card">
          <h2 className="font-semibold text-gray-200 mb-3">By Asset Type</h2>
          {typeBreakdown.length > 0 ? (
            <div className="space-y-3">
              {typeBreakdown.map((t, i) => (
                <div key={t.name}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-400">{t.name}</span>
                    <span className="text-gray-300 font-medium">{fmt$(t.value)}</span>
                  </div>
                  <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{width:`${(t.value/totalValue)*100}%`, background: COLORS[i % COLORS.length]}}/>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="text-gray-500 text-sm py-8 text-center">No data</div>}
        </div>

        <div className="card">
          <h2 className="font-semibold text-gray-200 mb-3">Portfolio Summary</h2>
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Holdings</span>
              <span className="text-gray-200">{investments.length}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Best Performer</span>
              <span className="text-emerald-400">
                {investments.length > 0 ? investments.reduce((best, inv) => {
                  const g = ((inv.currentPrice - inv.costBasis) / inv.costBasis);
                  const bg = ((best.currentPrice - best.costBasis) / best.costBasis);
                  return g > bg ? inv : best;
                }, investments[0])?.symbol : '—'}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Unrealized Gain</span>
              <span className={totalGain >= 0 ? 'text-emerald-400' : 'text-red-400'}>{fmt$(totalGain)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">% of Net Worth</span>
              <span className="text-gray-200">—</span>
            </div>
          </div>
        </div>
      </div>

      {/* Holdings table */}
      <div className="card p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-left">
              {['Symbol','Name','Type','Shares','Cost Basis','Current Price','Value','Gain/Loss',''].map(h => (
                <th key={h} className="px-4 py-3 text-xs text-gray-500 font-medium uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {investments.map(inv => {
              const value = inv.shares * inv.currentPrice;
              const cost = inv.shares * inv.costBasis;
              const gain = value - cost;
              const gainPct = cost > 0 ? (gain / cost) * 100 : 0;
              return (
                <tr key={inv.id} className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors">
                  <td className="px-4 py-3 font-bold text-emerald-400">{inv.symbol}</td>
                  <td className="px-4 py-3 text-gray-300">{inv.name}</td>
                  <td className="px-4 py-3"><span className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">{inv.type}</span></td>
                  <td className="px-4 py-3 text-gray-400">{inv.shares}</td>
                  <td className="px-4 py-3 text-gray-400">{fmt$(inv.costBasis)}</td>
                  <td className="px-4 py-3 text-gray-300">{fmt$(inv.currentPrice)}</td>
                  <td className="px-4 py-3 font-medium text-gray-200">{fmt$(value)}</td>
                  <td className="px-4 py-3">
                    <div className={`flex items-center gap-1 ${gain >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {gain >= 0 ? <TrendingUp size={12}/> : <TrendingDown size={12}/>}
                      {gain >= 0 ? '+' : ''}{fmt$(gain)} ({gainPct >= 0 ? '+' : ''}{gainPct.toFixed(1)}%)
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button onClick={() => startEdit(inv)} className="p-1 text-gray-500 hover:text-gray-300"><Pencil size={13}/></button>
                      <button onClick={() => del(inv.id!)} className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={13}/></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {investments.length === 0 && <div className="text-center text-gray-500 py-12">No holdings yet</div>}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => { setShowForm(false); setEditing(null); }}>
          <div className="card w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">{editing ? 'Edit' : 'Add'} Holding</h2>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Symbol</label>
                  <input className="input uppercase" value={form.symbol} onChange={e => setForm({...form, symbol: e.target.value.toUpperCase()})} placeholder="AAPL"/>
                </div>
                <div>
                  <label className="label">Type</label>
                  <select className="input" value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                    {TYPES.map(t => <option key={t} value={t}>{t.replace('_',' ')}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Apple Inc."/>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Shares</label>
                  <input className="input" type="number" value={form.shares} onChange={e => setForm({...form, shares: e.target.value})} placeholder="10"/>
                </div>
                <div>
                  <label className="label">Cost Basis</label>
                  <input className="input" type="number" value={form.costBasis} onChange={e => setForm({...form, costBasis: e.target.value})} placeholder="150.00"/>
                </div>
                <div>
                  <label className="label">Current Price</label>
                  <input className="input" type="number" value={form.currentPrice} onChange={e => setForm({...form, currentPrice: e.target.value})} placeholder="192.00"/>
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

      {showImport && (
        <ImportModal onClose={() => setShowImport(false)} onImported={() => setShowImport(false)}/>
      )}
    </div>
  );
}
