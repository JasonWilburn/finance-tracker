import { useRef, useState, useEffect } from 'react';
import { db, clearAllData, exportData, importData } from './db';
import Dashboard from './components/Dashboard';
import Budget from './components/Budget';
import NetWorth from './components/NetWorth';
import Transactions from './components/Transactions';
import Subscriptions from './components/Subscriptions';
import Investments from './components/Investments';
import Bills from './components/Bills';
import Goals from './components/Goals';
import DebtPlanner from './components/DebtPlanner';
import CashFlow from './components/CashFlow';
import HealthScore from './components/HealthScore';
import CreditCards from './components/CreditCards';
import {
  LayoutDashboard, PiggyBank, TrendingUp, Receipt,
  RefreshCw, BarChart3, Bell, Target, CreditCard,
  ArrowLeftRight, Activity, Wallet, ChevronLeft, ChevronRight, Trash2, Download, Upload, Menu, X
} from 'lucide-react';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'cashflow', label: 'Cash Flow', icon: ArrowLeftRight },
  { id: 'transactions', label: 'Transactions', icon: Receipt },
  { id: 'budget', label: 'Budget', icon: PiggyBank },
  { id: 'networth', label: 'Net Worth', icon: TrendingUp },
  { id: 'investments', label: 'Investments', icon: BarChart3 },
  { id: 'cards', label: 'Credit Cards', icon: Wallet },
  { id: 'subscriptions', label: 'Subscriptions', icon: RefreshCw },
  { id: 'bills', label: 'Bills', icon: Bell },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'debt', label: 'Debt Planner', icon: CreditCard },
  { id: 'health', label: 'Health Score', icon: Activity },
];

const PAGES: Record<string, React.ComponentType> = {
  dashboard: Dashboard,
  budget: Budget,
  networth: NetWorth,
  transactions: Transactions,
  subscriptions: Subscriptions,
  investments: Investments,
  cards: CreditCards,
  bills: Bills,
  goals: Goals,
  debt: DebtPlanner,
  cashflow: CashFlow,
  health: HealthScore,
};

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  /** On mobile the drawer is either fully open or fully hidden — the desktop collapse state doesn't apply. */
  const showLabels = mobileNavOpen || sidebarOpen;

  function navigate(id: string) {
    setPage(id);
    setMobileNavOpen(false);
  }

  async function handleExport() {
    const json = await exportData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finance-tracker-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (confirm('This will replace all current data. Continue?')) {
      await importData(text);
      window.location.reload();
    }
    e.target.value = '';
  }

  async function handleClearAll() {
    await clearAllData();
    setConfirmClear(false);
    window.location.reload();
  }

  useEffect(() => {
    db.open().then(() => setReady(true));
  }, []);

  if (!ready) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="text-center">
        <div className="w-12 h-12 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"/>
        <div className="text-gray-400 text-sm">Loading your finances…</div>
      </div>
    </div>
  );

  const CurrentPage = PAGES[page] || Dashboard;

  return (
    <div className="flex min-h-screen bg-gray-950">
      {mobileNavOpen && (
        <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setMobileNavOpen(false)} />
      )}
      {/* Sidebar */}
      <aside className={`fixed md:sticky inset-y-0 left-0 md:top-0 z-40 w-56 ${sidebarOpen ? 'md:w-56' : 'md:w-16'} flex-shrink-0 bg-gray-900 border-r border-gray-800 flex flex-col transition-transform md:transition-[width] duration-200 h-screen ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
        <div className={`flex items-center ${showLabels ? 'justify-between px-4' : 'justify-center px-2'} h-16 border-b border-gray-800 flex-shrink-0`}>
          {showLabels && (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center">
                <TrendingUp size={14} className="text-white"/>
              </div>
              <span className="font-bold text-gray-100 text-sm">FinanceOS</span>
            </div>
          )}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="hidden md:block p-1.5 text-gray-500 hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-800">
            {sidebarOpen ? <ChevronLeft size={16}/> : <ChevronRight size={16}/>}
          </button>
          <button onClick={() => setMobileNavOpen(false)} className="md:hidden p-1.5 text-gray-500 hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-800">
            <X size={18}/>
          </button>
        </div>

        <nav className="flex-1 py-3 space-y-0.5 px-2 overflow-y-auto">
          {NAV.map(item => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button key={item.id} onClick={() => navigate(item.id)}
                title={!showLabels ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm transition-colors
                  ${active ? 'bg-emerald-900/40 text-emerald-400' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}
                  ${!showLabels ? 'justify-center' : ''}`}>
                <Icon size={17} className="flex-shrink-0"/>
                {showLabels && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className={`border-t border-gray-800 p-3 flex-shrink-0 space-y-2 ${!showLabels ? 'flex flex-col items-center' : ''}`}>
          {showLabels && (
            <div className="text-xs text-gray-600">
              <div className="font-medium text-gray-500">FinanceOS</div>
              <div>All data stored locally</div>
            </div>
          )}
          <input ref={importInputRef} type="file" accept=".json" className="hidden" onChange={handleImportFile} />
          <button
            onClick={handleExport}
            title="Export data as JSON"
            className={`flex items-center gap-2 text-xs text-gray-400 hover:text-gray-200 transition-colors rounded-lg px-2 py-1.5 hover:bg-gray-800 w-full ${!showLabels ? 'justify-center' : ''}`}
          >
            <Download size={13}/>
            {showLabels && 'Export data'}
          </button>
          <button
            onClick={() => importInputRef.current?.click()}
            title="Import data from JSON"
            className={`flex items-center gap-2 text-xs text-gray-400 hover:text-gray-200 transition-colors rounded-lg px-2 py-1.5 hover:bg-gray-800 w-full ${!showLabels ? 'justify-center' : ''}`}
          >
            <Upload size={13}/>
            {showLabels && 'Import data'}
          </button>
          <button
            onClick={() => setConfirmClear(true)}
            title="Clear all data"
            className={`flex items-center gap-2 text-xs text-red-500/60 hover:text-red-400 transition-colors rounded-lg px-2 py-1.5 hover:bg-red-950/30 w-full ${!showLabels ? 'justify-center' : ''}`}
          >
            <Trash2 size={13}/>
            {showLabels && 'Clear all data'}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        {!mobileNavOpen && (
          <button
            onClick={() => setMobileNavOpen(true)}
            className="md:hidden fixed top-3 left-3 z-20 w-10 h-10 rounded-lg bg-gray-900 border border-gray-800 text-gray-300 flex items-center justify-center shadow-lg"
          >
            <Menu size={18}/>
          </button>
        )}
        <div className="max-w-6xl mx-auto p-6 pt-16 md:pt-6">
          <CurrentPage/>
        </div>
      </main>

      {confirmClear && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={() => setConfirmClear(false)}>
          <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-sm p-6 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-900/40 flex items-center justify-center flex-shrink-0">
                <Trash2 size={18} className="text-red-400"/>
              </div>
              <div>
                <div className="font-semibold text-gray-100">Clear all data?</div>
                <div className="text-xs text-gray-500 mt-0.5">This permanently deletes every account, transaction, goal, and setting. This cannot be undone.</div>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button className="btn-secondary" onClick={() => setConfirmClear(false)}>Cancel</button>
              <button className="btn-danger" onClick={handleClearAll}>Yes, clear everything</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
