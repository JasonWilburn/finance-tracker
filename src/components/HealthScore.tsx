import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { fmt$ } from '../utils/format';
import { Activity, CheckCircle, AlertCircle, XCircle } from 'lucide-react';

interface ScoreComponent {
  label: string;
  score: number;
  max: number;
  description: string;
  status: 'good' | 'warn' | 'bad';
  tip: string;
}

export default function HealthScore() {
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const debts = useLiveQuery(() => db.debts.toArray(), []) ?? [];

  const today = new Date().toISOString().slice(0,7);
  const monthTxns = transactions.filter(t => t.date.startsWith(today));
  const income = monthTxns.filter(t => t.type === 'income').reduce((s,t) => s + t.amount, 0);
  const expenses = monthTxns.filter(t => t.type === 'expense').reduce((s,t) => s + Math.abs(t.amount), 0);
  const savingsRate = income > 0 ? ((income - expenses) / income) * 100 : 0;

  const totalAssets = accounts.filter(a => a.balance > 0).reduce((s,a) => s + a.balance, 0);
  const totalLiabilities = accounts.filter(a => a.balance < 0).reduce((s,a) => s + Math.abs(a.balance), 0);
  const netWorth = totalAssets - totalLiabilities;

  const savingsAcc = accounts.find(a => a.type === 'savings');
  const emergencyMonths = (savingsAcc?.balance || 0) / (expenses || 1);

  const totalDebt = debts.reduce((s,d) => s + d.balance, 0);
  const dti = income > 0 ? (totalDebt / (income * 12)) * 100 : 100;

  const hasInvestments = accounts.some(a => ['investment','retirement'].includes(a.type) && a.balance > 0);

  const data = { savingsRate, emergencyMonths, dti, netWorth, hasInvestments, income, expenses };

  const components: ScoreComponent[] = [
    {
      label: 'Savings Rate',
      score: data.savingsRate >= 20 ? 25 : data.savingsRate >= 10 ? 15 : data.savingsRate >= 5 ? 8 : 3,
      max: 25,
      description: `${data.savingsRate.toFixed(1)}% of income saved`,
      status: data.savingsRate >= 20 ? 'good' : data.savingsRate >= 10 ? 'warn' : 'bad',
      tip: data.savingsRate >= 20 ? 'Excellent! You\'re saving more than 20%.' : `Aim to save 20%+ of income. Try increasing by ${Math.max(1, Math.round(20 - data.savingsRate))}%.`,
    },
    {
      label: 'Emergency Fund',
      score: data.emergencyMonths >= 6 ? 25 : data.emergencyMonths >= 3 ? 15 : data.emergencyMonths >= 1 ? 8 : 2,
      max: 25,
      description: `${data.emergencyMonths.toFixed(1)} months of expenses covered`,
      status: data.emergencyMonths >= 6 ? 'good' : data.emergencyMonths >= 3 ? 'warn' : 'bad',
      tip: data.emergencyMonths >= 6 ? 'You have a fully funded emergency fund.' : `Build to 6 months of expenses. You need ${fmt$((6 - data.emergencyMonths) * data.expenses)} more.`,
    },
    {
      label: 'Debt-to-Income',
      score: data.dti <= 20 ? 20 : data.dti <= 35 ? 12 : data.dti <= 50 ? 6 : 2,
      max: 20,
      description: `${data.dti.toFixed(0)}% debt-to-annual-income ratio`,
      status: data.dti <= 20 ? 'good' : data.dti <= 35 ? 'warn' : 'bad',
      tip: data.dti <= 20 ? 'Your debt level is manageable.' : 'Focus on debt reduction. Target below 20% DTI.',
    },
    {
      label: 'Net Worth',
      score: data.netWorth >= 50000 ? 15 : data.netWorth >= 10000 ? 10 : data.netWorth >= 0 ? 6 : 2,
      max: 15,
      description: `Net worth: ${fmt$(data.netWorth)}`,
      status: data.netWorth >= 10000 ? 'good' : data.netWorth >= 0 ? 'warn' : 'bad',
      tip: data.netWorth > 0 ? 'Keep growing your net worth through savings and investments.' : 'Focus on building positive net worth by reducing debt and saving.',
    },
    {
      label: 'Investing',
      score: data.hasInvestments ? 15 : 0,
      max: 15,
      description: data.hasInvestments ? 'You have investment accounts' : 'No investment accounts tracked',
      status: data.hasInvestments ? 'good' : 'bad',
      tip: data.hasInvestments ? 'Great! Keep contributing regularly.' : 'Start investing — even small amounts compound significantly over time.',
    },
  ];

  const totalScore = components.reduce((s, c) => s + c.score, 0);
  const maxScore = components.reduce((s, c) => s + c.max, 0);
  const pct = (totalScore / maxScore) * 100;

  const scoreColor = totalScore >= 75 ? '#10b981' : totalScore >= 50 ? '#f59e0b' : '#ef4444';
  const scoreLabel = totalScore >= 85 ? 'Excellent' : totalScore >= 70 ? 'Good' : totalScore >= 50 ? 'Fair' : 'Needs Work';

  const StatusIcon = ({ status }: { status: string }) => {
    if (status === 'good') return <CheckCircle size={16} className="text-emerald-400"/>;
    if (status === 'warn') return <AlertCircle size={16} className="text-yellow-400"/>;
    return <XCircle size={16} className="text-red-400"/>;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Financial Health Score</h1>
        <p className="text-gray-500 text-sm">A holistic view of your financial wellbeing</p>
      </div>

      {/* Big score */}
      <div className="card flex flex-col md:flex-row items-center gap-8">
        <div className="relative w-40 h-40">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle cx="50" cy="50" r="40" fill="none" stroke="#1f2937" strokeWidth="8"/>
            <circle cx="50" cy="50" r="40" fill="none" stroke={scoreColor} strokeWidth="8"
              strokeDasharray={`${pct * 2.51327} 251.327`} strokeLinecap="round"/>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-4xl font-bold" style={{color: scoreColor}}>{totalScore}</div>
            <div className="text-xs text-gray-500">/ {maxScore}</div>
          </div>
        </div>
        <div>
          <div className="text-2xl font-bold text-gray-100 mb-1">{scoreLabel}</div>
          <div className="text-gray-400 text-sm max-w-md">
            Your financial health score is based on your savings rate, emergency fund, debt levels, net worth growth, and investing habits.
          </div>
          <div className="flex items-center gap-2 mt-3">
            <Activity size={14} className="text-emerald-400"/>
            <span className="text-sm text-emerald-400">Updated today based on your data</span>
          </div>
        </div>
      </div>

      {/* Score breakdown */}
      <div className="space-y-4">
        <h2 className="font-semibold text-gray-200">Score Breakdown</h2>
        {components.map(c => (
          <div key={c.label} className="card">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <StatusIcon status={c.status}/>
                <div>
                  <div className="font-medium text-gray-200">{c.label}</div>
                  <div className="text-xs text-gray-500">{c.description}</div>
                </div>
              </div>
              <div className="text-right">
                <span className="text-lg font-bold text-gray-200">{c.score}</span>
                <span className="text-gray-500 text-sm">/{c.max}</span>
              </div>
            </div>
            <div className="h-2 bg-gray-800 rounded-full overflow-hidden mb-2">
              <div className="h-full rounded-full transition-all"
                style={{width:`${(c.score/c.max)*100}%`, background: c.status === 'good' ? '#10b981' : c.status === 'warn' ? '#f59e0b' : '#ef4444'}}/>
            </div>
            <div className={`text-xs ${c.status === 'good' ? 'text-emerald-400' : c.status === 'warn' ? 'text-yellow-400' : 'text-red-400'}`}>
              💡 {c.tip}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
