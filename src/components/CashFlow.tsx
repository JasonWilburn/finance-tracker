import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { fmt$, currentMonth, monthLabel } from '../utils/format';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export default function CashFlow() {
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const [month, setMonth] = useState(currentMonth());

  // Build last 6 months of data
  const today = new Date();
  const months = Array.from({length: 6}, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (5 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  const monthData = months.map(m => {
    const txns = transactions.filter(t => t.date.startsWith(m));
    const income = txns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = txns.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);
    return { month: monthLabel(m), income, expenses, net: income - expenses };
  });

  const currentTxns = transactions.filter(t => t.date.startsWith(month));
  const income = currentTxns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expenses = currentTxns.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);
  const net = income - expenses;
  const savingsRate = income > 0 ? ((income - expenses) / income) * 100 : 0;

  // Category breakdown for selected month
  const catBreakdown: Record<string, number> = {};
  currentTxns.filter(t => t.type === 'expense').forEach(t => {
    catBreakdown[t.category] = (catBreakdown[t.category] || 0) + Math.abs(t.amount);
  });
  const cats = Object.entries(catBreakdown).sort((a,b) => b[1]-a[1]);

  function changeMonth(dir: number) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + dir, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Cash Flow</h1>
          <p className="text-gray-500 text-sm">Income, expenses, and savings overview</p>
        </div>
        <div className="flex items-center gap-2 bg-gray-900 border border-gray-800 rounded-lg px-3 py-2">
          <button onClick={() => changeMonth(-1)} className="text-gray-400 hover:text-gray-200 transition-colors">‹</button>
          <span className="text-sm text-gray-200 w-20 text-center">{monthLabel(month)}</span>
          <button onClick={() => changeMonth(1)} className="text-gray-400 hover:text-gray-200 transition-colors">›</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Income</div>
          <div className="text-xl font-bold text-emerald-400">{fmt$(income)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Expenses</div>
          <div className="text-xl font-bold text-red-400">{fmt$(expenses)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Net Cash Flow</div>
          <div className={`text-xl font-bold ${net >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{net >= 0 ? '+' : ''}{fmt$(net)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Savings Rate</div>
          <div className={`text-xl font-bold ${savingsRate >= 20 ? 'text-emerald-400' : savingsRate >= 10 ? 'text-yellow-400' : 'text-red-400'}`}>{savingsRate.toFixed(0)}%</div>
        </div>
      </div>

      {/* Sankey-style flow */}
      <div className="card">
        <h2 className="font-semibold text-gray-200 mb-4">Money Flow — {monthLabel(month)}</h2>
        {income > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="text-xs text-gray-500 w-24 text-right">Income</div>
              <div className="flex-1 h-8 bg-emerald-900/30 rounded-lg border border-emerald-800/40 flex items-center px-3">
                <span className="text-emerald-400 font-medium text-sm">{fmt$(income)}</span>
              </div>
            </div>
            {cats.slice(0,6).map(([cat, amt]) => (
              <div key={cat} className="flex items-center gap-3">
                <div className="text-xs text-gray-500 w-24 text-right truncate">{cat}</div>
                <div className="flex-1 relative h-6 bg-gray-800 rounded-lg overflow-hidden">
                  <div className="h-full bg-red-900/50 rounded-lg" style={{width:`${(amt/income)*100}%`}}/>
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-300">{fmt$(amt)} ({((amt/income)*100).toFixed(0)}%)</span>
                </div>
              </div>
            ))}
            {net > 0 && (
              <div className="flex items-center gap-3">
                <div className="text-xs text-gray-500 w-24 text-right">Saved</div>
                <div className="flex-1 h-6 bg-emerald-900/30 rounded-lg border border-emerald-800/40 overflow-hidden relative" style={{width:'100%'}}>
                  <div className="h-full bg-emerald-900/50" style={{width:`${(net/income)*100}%`}}/>
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-emerald-400">{fmt$(net)} ({savingsRate.toFixed(0)}%)</span>
                </div>
              </div>
            )}
          </div>
        ) : <div className="text-gray-500 text-sm py-8 text-center">No transactions for this month</div>}
      </div>

      {/* 6-month bar chart */}
      <div className="card">
        <h2 className="font-semibold text-gray-200 mb-4">6-Month Overview</h2>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={monthData} barCategoryGap="25%">
            <XAxis dataKey="month" tick={{fontSize:11,fill:'#6b7280'}} tickLine={false} axisLine={false}/>
            <YAxis tick={{fontSize:11,fill:'#6b7280'}} tickLine={false} axisLine={false} tickFormatter={v=>fmt$(v,true)}/>
            <Tooltip formatter={(v:any,n:any) => [fmt$(v as number), n as string]} contentStyle={{background:'#111827',border:'1px solid #1f2937',borderRadius:8,fontSize:12}}/>
            <Legend wrapperStyle={{fontSize:12,color:'#9ca3af'}}/>
            <Bar dataKey="income" name="Income" fill="#10b981" radius={4}/>
            <Bar dataKey="expenses" name="Expenses" fill="#ef4444" radius={4}/>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
