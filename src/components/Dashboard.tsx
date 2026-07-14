import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db';
import { fmt$, fmtDate, currentMonth, daysUntil } from '../utils/format';
import { applyAutoCategories, syncRecurringToSubscriptions } from '../utils/autoAnalyze';
import {
  TrendingUp, TrendingDown, DollarSign, CreditCard,
  Target, AlertCircle, Activity, Zap, Sparkles, Loader
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';

const COLORS = ['#10b981','#6366f1','#f59e0b','#3b82f6','#ef4444','#8b5cf6','#ec4899','#14b8a6'];

export default function Dashboard() {
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<string | null>(null);

  const accounts     = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const goals        = useLiveQuery(() => db.goals.toArray(), []) ?? [];
  const bills        = useLiveQuery(() => db.bills.toArray(), []) ?? [];
  const snapshots    = useLiveQuery(() => db.netWorthSnapshots.orderBy('date').toArray(), []) ?? [];

  const totalAssets = accounts.filter(a => a.balance > 0).reduce((s, a) => s + a.balance, 0);
  const totalLiabilities = accounts.filter(a => a.balance < 0).reduce((s, a) => s + Math.abs(a.balance), 0);
  const netWorth = totalAssets - totalLiabilities;

  const thisMonth = currentMonth();
  const monthTxns = transactions.filter(t => t.date.startsWith(thisMonth));
  const monthIncome = monthTxns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const monthExpenses = monthTxns.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);
  const savingsRate = monthIncome > 0 ? ((monthIncome - monthExpenses) / monthIncome) * 100 : 0;

  const categorySpend: Record<string, number> = {};
  monthTxns.filter(t => t.type === 'expense').forEach(t => {
    categorySpend[t.category] = (categorySpend[t.category] || 0) + Math.abs(t.amount);
  });
  const pieData = Object.entries(categorySpend).map(([name, value]) => ({ name, value }));

  const healthScore = Math.min(100, Math.round(
    (savingsRate > 20 ? 25 : savingsRate * 1.25) +
    (totalLiabilities < totalAssets * 0.3 ? 25 : 15) +
    (netWorth > 10000 ? 25 : netWorth / 400) +
    (goals.length > 0 ? 15 : 5) + 10
  ));

  const upcomingBills = bills
    .filter(b => b.active)
    .map(b => {
      const today = new Date();
      let due = new Date(today.getFullYear(), today.getMonth(), b.dueDay);
      if (due < today) due = new Date(today.getFullYear(), today.getMonth() + 1, b.dueDay);
      return { ...b, dueDate: due.toISOString().split('T')[0] };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  const recentTxns = [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  const healthColor = healthScore >= 75 ? 'text-emerald-400' : healthScore >= 50 ? 'text-yellow-400' : 'text-red-400';

  const insights: string[] = [];
  if (savingsRate > 20) insights.push(`Savings rate of ${savingsRate.toFixed(0)}% — excellent.`);
  else if (savingsRate > 0) insights.push(`Savings rate is ${savingsRate.toFixed(0)}%. Aim for 20%+ for financial security.`);
  const topCat = Object.entries(categorySpend).sort((a, b) => b[1] - a[1])[0];
  if (topCat) insights.push(`Biggest spend this month: ${topCat[0]} at ${fmt$(topCat[1])}.`);
  if (goals.length) {
    const g = goals[0];
    const pct = Math.round((g.currentAmount / g.targetAmount) * 100);
    insights.push(`"${g.name}" goal is ${pct}% complete.`);
  }

  async function runAnalysis() {
    setAnalyzing(true);
    setAnalyzeResult(null);
    const [cats, subs] = await Promise.all([applyAutoCategories(), syncRecurringToSubscriptions()]);
    setAnalyzeResult(`Updated ${cats} categories · detected ${subs} new recurring subscriptions`);
    setAnalyzing(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Dashboard</h1>
          <p className="text-gray-500 text-sm mt-0.5">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={runAnalysis} disabled={analyzing}
            className="btn-secondary flex items-center gap-2 disabled:opacity-50">
            {analyzing ? <Loader size={14} className="animate-spin"/> : <Sparkles size={14}/>}
            {analyzing ? 'Analyzing…' : 'Auto-analyze'}
          </button>
          <div className="text-center bg-gray-900 border border-gray-800 rounded-xl px-5 py-3">
            <div className={`text-3xl font-bold ${healthColor}`}>{healthScore}</div>
            <div className="text-xs text-gray-500 uppercase tracking-wide mt-0.5">Health Score</div>
          </div>
        </div>
      </div>

      {analyzeResult && (
        <div className="flex items-center gap-2 bg-emerald-950/30 border border-emerald-900/50 rounded-xl px-4 py-3 text-sm text-emerald-300">
          <Sparkles size={14}/> {analyzeResult}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={<DollarSign size={18}/>} label="Net Worth" value={fmt$(netWorth)} color="emerald" sub={`${fmt$(totalAssets)} assets`}/>
        <StatCard icon={<TrendingUp size={18}/>} label="Month Income" value={fmt$(monthIncome)} color="blue" sub="this month"/>
        <StatCard icon={<TrendingDown size={18}/>} label="Month Spend" value={fmt$(monthExpenses)} color="orange" sub="this month"/>
        <StatCard icon={<Activity size={18}/>} label="Savings Rate" value={`${savingsRate.toFixed(0)}%`} color={savingsRate >= 20 ? 'emerald' : 'yellow'} sub="of income saved"/>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card lg:col-span-2">
          <h2 className="font-semibold text-gray-200 mb-4">Net Worth Trend</h2>
          {snapshots.length > 1 ? (
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={snapshots.map(s => ({ date: s.date.slice(0,7), nw: s.netWorth }))}>
                <defs>
                  <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{fontSize:11, fill:'#6b7280'}} tickLine={false} axisLine={false}/>
                <YAxis tick={{fontSize:11, fill:'#6b7280'}} tickLine={false} axisLine={false} tickFormatter={v => fmt$(v, true)}/>
                <Tooltip formatter={(v: any) => [fmt$(v as number), 'Net Worth']} contentStyle={{background:'#111827',border:'1px solid #1f2937',borderRadius:8,fontSize:12}}/>
                <Area type="monotone" dataKey="nw" stroke="#10b981" strokeWidth={2} fill="url(#nwGrad)"/>
              </AreaChart>
            </ResponsiveContainer>
          ) : <div className="text-gray-500 text-sm py-12 text-center">Add accounts to see your net worth trend</div>}
        </div>

        <div className="card">
          <h2 className="font-semibold text-gray-200 mb-3">This Month</h2>
          {pieData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={2}>
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]}/>)}
                  </Pie>
                  <Tooltip formatter={(v: any) => [fmt$(v as number)]} contentStyle={{background:'#111827',border:'1px solid #1f2937',borderRadius:8,fontSize:12}}/>
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1 mt-2">
                {pieData.slice(0,4).map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{background: COLORS[i % COLORS.length]}}/>
                      <span className="text-gray-400">{d.name}</span>
                    </div>
                    <span className="text-gray-300 font-medium">{fmt$(d.value)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : <div className="text-gray-500 text-sm py-12 text-center">No transactions yet</div>}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-200">Upcoming Bills</h2>
            <CreditCard size={16} className="text-gray-500"/>
          </div>
          <div className="space-y-3">
            {upcomingBills.map(b => {
              const days = daysUntil(b.dueDate);
              return (
                <div key={b.id} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-gray-200">{b.name}</div>
                    <div className={`text-xs ${days <= 3 ? 'text-red-400' : 'text-gray-500'}`}>
                      {days === 0 ? 'Due today' : days < 0 ? 'Overdue' : `In ${days} days`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-medium text-gray-200">{fmt$(b.amount)}</div>
                    {b.autoPay && <div className="text-xs text-emerald-500">Auto-pay</div>}
                  </div>
                </div>
              );
            })}
            {upcomingBills.length === 0 && <div className="text-gray-600 text-sm text-center py-4">No bills added</div>}
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-200">Goals</h2>
            <Target size={16} className="text-gray-500"/>
          </div>
          <div className="space-y-4">
            {goals.slice(0, 3).map(g => {
              const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
              return (
                <div key={g.id}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-300">{g.name}</span>
                    <span className="text-gray-400">{pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{width:`${pct}%`, background: g.color}}/>
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>{fmt$(g.currentAmount)}</span>
                    <span>{fmt$(g.targetAmount)}</span>
                  </div>
                </div>
              );
            })}
            {goals.length === 0 && <div className="text-gray-600 text-sm text-center py-4">No goals yet</div>}
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-200">Recent Transactions</h2>
            <Zap size={16} className="text-gray-500"/>
          </div>
          <div className="space-y-3">
            {recentTxns.map(t => (
              <div key={t.id} className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-gray-200 truncate max-w-[140px]">{t.description}</div>
                  <div className="text-xs text-gray-500">{fmtDate(t.date)} · {t.category}</div>
                </div>
                <div className={`text-sm font-medium ${t.amount > 0 ? 'text-emerald-400' : 'text-gray-300'}`}>
                  {t.amount > 0 ? '+' : ''}{fmt$(t.amount)}
                </div>
              </div>
            ))}
            {recentTxns.length === 0 && <div className="text-gray-600 text-sm text-center py-4">No transactions yet</div>}
          </div>
        </div>
      </div>

      {insights.length > 0 && (
        <div className="card bg-emerald-950/30 border-emerald-900/50">
          <div className="flex items-center gap-2 mb-3">
            <AlertCircle size={16} className="text-emerald-400"/>
            <h2 className="font-semibold text-emerald-300">Insights</h2>
          </div>
          <div className="space-y-2">
            {insights.map((ins, i) => (
              <div key={i} className="text-sm text-gray-300">• {ins}</div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="font-semibold text-gray-200 mb-4">Accounts</h2>
        {accounts.length === 0
          ? <div className="text-gray-600 text-sm text-center py-4">No accounts added</div>
          : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {accounts.map(a => (
              <div key={a.id} className="bg-gray-800/50 rounded-lg p-3">
                <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">{a.type.replace('_', ' ')}</div>
                <div className="text-sm font-medium text-gray-200 truncate">{a.name}</div>
                <div className={`text-base font-bold mt-1 ${a.balance < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                  {fmt$(a.balance)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color, sub }: {icon: React.ReactNode, label: string, value: string, color: string, sub: string}) {
  const colors: Record<string, string> = {
    emerald: 'text-emerald-400 bg-emerald-900/30',
    blue: 'text-blue-400 bg-blue-900/30',
    orange: 'text-orange-400 bg-orange-900/30',
    yellow: 'text-yellow-400 bg-yellow-900/30',
  };
  return (
    <div className="card">
      <div className={`inline-flex p-2 rounded-lg ${colors[color]} mb-3`}>{icon}</div>
      <div className="text-xs text-gray-500 uppercase tracking-wide">{label}</div>
      <div className="text-xl font-bold text-gray-100 mt-0.5">{value}</div>
      <div className="text-xs text-gray-500 mt-0.5">{sub}</div>
    </div>
  );
}
