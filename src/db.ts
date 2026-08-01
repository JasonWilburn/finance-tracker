import Dexie, { type Table } from 'dexie';
import dexieCloud from 'dexie-cloud-addon';

export interface Account {
  id?: string;
  name: string;
  type: 'checking' | 'savings' | 'credit_card' | 'investment' | 'retirement' | 'loan' | 'real_estate' | 'other';
  balance: number;
  institution?: string;
  lastUpdated: string;
  notes?: string;
}

export interface Transaction {
  id?: string;
  date: string;
  description: string;
  amount: number;
  type: 'income' | 'expense' | 'transfer';
  category: string;
  accountId?: string;
  notes?: string;
  isRecurring?: boolean;
  tags?: string[];
}

export interface BudgetCategory {
  id?: string;
  name: string;
  limit: number;
  color: string;
  month: string; // YYYY-MM
  icon?: string;
}

export interface Subscription {
  id?: string;
  name: string;
  amount: number;
  billingCycle: 'monthly' | 'yearly' | 'weekly' | 'quarterly';
  nextRenewal: string;
  category: string;
  url?: string;
  notes?: string;
  active: boolean;
  color?: string;
}

export interface Investment {
  id?: string;
  symbol: string;
  name: string;
  type: 'stock' | 'etf' | 'mutual_fund' | 'crypto' | 'other';
  shares: number;
  costBasis: number;
  currentPrice: number;
  accountId?: string;
  lastUpdated: string;
}

export interface Bill {
  id?: string;
  name: string;
  amount: number;
  dueDay: number; // day of month
  category: string;
  autoPay: boolean;
  active: boolean;
  notes?: string;
  url?: string;
}

export interface Goal {
  id?: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
  category: 'emergency_fund' | 'vacation' | 'car' | 'house' | 'debt_payoff' | 'retirement' | 'other';
  color: string;
  notes?: string;
  createdAt: string;
}

export interface Debt {
  id?: string;
  name: string;
  type: 'credit_card' | 'student_loan' | 'car_loan' | 'personal_loan' | 'other';
  balance: number;
  interestRate: number;
  minimumPayment: number;
  institution?: string;
}

export interface NetWorthSnapshot {
  id?: string;
  date: string;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
}

export interface IncomeEntry {
  id?: string;
  date: string;
  source: string;
  amount: number;
  type: 'salary' | 'bonus' | 'freelance' | 'investment' | 'refund' | 'other';
  notes?: string;
}

export class FinanceDB extends Dexie {
  accounts!: Table<Account>;
  transactions!: Table<Transaction>;
  budgetCategories!: Table<BudgetCategory>;
  subscriptions!: Table<Subscription>;
  investments!: Table<Investment>;
  bills!: Table<Bill>;
  goals!: Table<Goal>;
  debts!: Table<Debt>;
  netWorthSnapshots!: Table<NetWorthSnapshot>;
  incomeEntries!: Table<IncomeEntry>;

  constructor() {
    super('FinanceTrackerDB', { addons: [dexieCloud] });
    this.version(1).stores({
      accounts: '++id, type, name',
      transactions: '++id, date, type, category, accountId',
      budgetCategories: '++id, month, name',
      subscriptions: '++id, name, nextRenewal, active',
      investments: '++id, symbol, type, accountId',
      bills: '++id, name, dueDay, active',
      goals: '++id, category, name',
      debts: '++id, type, name',
      netWorthSnapshots: '++id, date',
      incomeEntries: '++id, date, type',
    });

    // v2-v5: Dexie Cloud requires globally-unique string primary keys, not
    // per-device auto-increment numbers (two devices could otherwise both
    // mint a local id=5 and collide on sync). Dexie does not support changing
    // an existing table's primary key type in place ("++id" -> "@id"), even
    // under the same table name, so this bridges through temporary tables:
    // v2 copies every row into a *Tmp table with a freshly-generated string
    // id (remapping accounts first so transactions'/investments' accountId
    // foreign keys can follow); v3 deletes the old ++id tables; v4 recreates
    // them with the @id schema and copies the rows back out of *Tmp; v5
    // deletes the now-empty *Tmp tables. Every step only adds or removes
    // whole tables, which Dexie always allows.
    this.version(2).stores({
      accountsTmp: '@id, type, name',
      transactionsTmp: '@id, date, type, category, accountId',
      budgetCategoriesTmp: '@id, month, name',
      subscriptionsTmp: '@id, name, nextRenewal, active',
      investmentsTmp: '@id, symbol, type, accountId',
      billsTmp: '@id, name, dueDay, active',
      goalsTmp: '@id, category, name',
      debtsTmp: '@id, type, name',
      netWorthSnapshotsTmp: '@id, date',
      incomeEntriesTmp: '@id, date, type',
    }).upgrade(async (tx) => {
      const copyRemap = async (from: string, to: string): Promise<Map<number, string>> => {
        const rows = await tx.table(from).toArray();
        const idMap = new Map<number, string>();
        for (const row of rows) idMap.set(row.id, crypto.randomUUID());
        for (const row of rows) {
          const { id, ...rest } = row;
          await tx.table(to).add({ ...rest, id: idMap.get(id) });
        }
        return idMap;
      };

      const accountIdMap = await copyRemap('accounts', 'accountsTmp');
      await copyRemap('budgetCategories', 'budgetCategoriesTmp');
      await copyRemap('subscriptions', 'subscriptionsTmp');
      await copyRemap('bills', 'billsTmp');
      await copyRemap('goals', 'goalsTmp');
      await copyRemap('debts', 'debtsTmp');
      await copyRemap('netWorthSnapshots', 'netWorthSnapshotsTmp');
      await copyRemap('incomeEntries', 'incomeEntriesTmp');

      for (const [from, to] of [
        ['transactions', 'transactionsTmp'],
        ['investments', 'investmentsTmp'],
      ]) {
        const rows = await tx.table(from).toArray();
        for (const row of rows) {
          const { id, accountId, ...rest } = row;
          await tx.table(to).add({
            ...rest,
            id: crypto.randomUUID(),
            accountId: accountId !== undefined ? accountIdMap.get(accountId) : undefined,
          });
        }
      }
    });

    this.version(3).stores({
      accounts: null,
      transactions: null,
      budgetCategories: null,
      subscriptions: null,
      investments: null,
      bills: null,
      goals: null,
      debts: null,
      netWorthSnapshots: null,
      incomeEntries: null,
    });

    this.version(4).stores({
      accounts: '@id, type, name',
      transactions: '@id, date, type, category, accountId',
      budgetCategories: '@id, month, name',
      subscriptions: '@id, name, nextRenewal, active',
      investments: '@id, symbol, type, accountId',
      bills: '@id, name, dueDay, active',
      goals: '@id, category, name',
      debts: '@id, type, name',
      netWorthSnapshots: '@id, date',
      incomeEntries: '@id, date, type',
    }).upgrade(async (tx) => {
      const moveBack = async (tmp: string, final: string) => {
        const rows = await tx.table(tmp).toArray();
        if (rows.length) await tx.table(final).bulkAdd(rows);
      };
      await moveBack('accountsTmp', 'accounts');
      await moveBack('transactionsTmp', 'transactions');
      await moveBack('budgetCategoriesTmp', 'budgetCategories');
      await moveBack('subscriptionsTmp', 'subscriptions');
      await moveBack('investmentsTmp', 'investments');
      await moveBack('billsTmp', 'bills');
      await moveBack('goalsTmp', 'goals');
      await moveBack('debtsTmp', 'debts');
      await moveBack('netWorthSnapshotsTmp', 'netWorthSnapshots');
      await moveBack('incomeEntriesTmp', 'incomeEntries');
    });

    this.version(5).stores({
      accountsTmp: null,
      transactionsTmp: null,
      budgetCategoriesTmp: null,
      subscriptionsTmp: null,
      investmentsTmp: null,
      billsTmp: null,
      goalsTmp: null,
      debtsTmp: null,
      netWorthSnapshotsTmp: null,
      incomeEntriesTmp: null,
    });

    this.cloud.configure({
      databaseUrl: 'https://zy70fuuuf.dexie.cloud',
      requireAuth: true,
    });
  }
}

export const db = new FinanceDB();

export async function exportData(): Promise<string> {
  const [accounts, transactions, budgetCategories, subscriptions, investments, bills, goals, debts, netWorthSnapshots, incomeEntries] = await Promise.all([
    db.accounts.toArray(),
    db.transactions.toArray(),
    db.budgetCategories.toArray(),
    db.subscriptions.toArray(),
    db.investments.toArray(),
    db.bills.toArray(),
    db.goals.toArray(),
    db.debts.toArray(),
    db.netWorthSnapshots.toArray(),
    db.incomeEntries.toArray(),
  ]);
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      accounts, transactions, budgetCategories, subscriptions, investments,
      bills, goals, debts, netWorthSnapshots, incomeEntries,
    },
    null,
    2
  );
}

export async function importData(json: string) {
  const data = JSON.parse(json);
  await db.transaction(
    'rw',
    [db.accounts, db.transactions, db.budgetCategories, db.subscriptions, db.investments, db.bills, db.goals, db.debts, db.netWorthSnapshots, db.incomeEntries],
    async () => {
      await Promise.all([
        db.accounts.clear(),
        db.transactions.clear(),
        db.budgetCategories.clear(),
        db.subscriptions.clear(),
        db.investments.clear(),
        db.bills.clear(),
        db.goals.clear(),
        db.debts.clear(),
        db.netWorthSnapshots.clear(),
        db.incomeEntries.clear(),
      ]);
      if (data.accounts) await db.accounts.bulkAdd(data.accounts);
      if (data.transactions) await db.transactions.bulkAdd(data.transactions);
      if (data.budgetCategories) await db.budgetCategories.bulkAdd(data.budgetCategories);
      if (data.subscriptions) await db.subscriptions.bulkAdd(data.subscriptions);
      if (data.investments) await db.investments.bulkAdd(data.investments);
      if (data.bills) await db.bills.bulkAdd(data.bills);
      if (data.goals) await db.goals.bulkAdd(data.goals);
      if (data.debts) await db.debts.bulkAdd(data.debts);
      if (data.netWorthSnapshots) await db.netWorthSnapshots.bulkAdd(data.netWorthSnapshots);
      if (data.incomeEntries) await db.incomeEntries.bulkAdd(data.incomeEntries);
    }
  );
  localStorage.setItem('financeOS_skipSeed', '1');
}

export async function clearAllData() {
  await Promise.all([
    db.accounts.clear(),
    db.transactions.clear(),
    db.budgetCategories.clear(),
    db.subscriptions.clear(),
    db.investments.clear(),
    db.bills.clear(),
    db.goals.clear(),
    db.debts.clear(),
    db.netWorthSnapshots.clear(),
    db.incomeEntries.clear(),
  ]);
  localStorage.setItem('financeOS_skipSeed', '1');
}

// Seed with demo data if empty and not explicitly skipped
export async function seedDemoData() {
  if (localStorage.getItem('financeOS_skipSeed')) return;
  const count = await db.accounts.count();
  if (count > 0) return;

  const today = new Date();
  const fmt = (d: Date) => d.toISOString().split('T')[0];
  const monthsAgo = (n: number) => {
    const d = new Date(today);
    d.setMonth(d.getMonth() - n);
    return fmt(d);
  };

  await db.accounts.bulkAdd([
    { name: 'Chase Checking', type: 'checking', balance: 4820.50, institution: 'Chase', lastUpdated: fmt(today) },
    { name: 'Marcus Savings', type: 'savings', balance: 12340.00, institution: 'Marcus', lastUpdated: fmt(today) },
    { name: 'Chase Sapphire', type: 'credit_card', balance: -1240.35, institution: 'Chase', lastUpdated: fmt(today) },
    { name: 'Fidelity 401k', type: 'retirement', balance: 18500.00, institution: 'Fidelity', lastUpdated: fmt(today) },
    { name: 'Robinhood', type: 'investment', balance: 6780.00, institution: 'Robinhood', lastUpdated: fmt(today) },
    { name: 'Student Loan', type: 'loan', balance: -22400.00, institution: 'Navient', lastUpdated: fmt(today) },
  ]);

  await db.transactions.bulkAdd([
    { date: fmt(today), description: 'Grocery Store', amount: -87.42, type: 'expense', category: 'Groceries' },
    { date: fmt(today), description: 'Salary Deposit', amount: 3500.00, type: 'income', category: 'Salary' },
    { date: monthsAgo(0), description: 'Netflix', amount: -15.99, type: 'expense', category: 'Subscriptions' },
    { date: monthsAgo(0), description: 'Spotify', amount: -9.99, type: 'expense', category: 'Subscriptions' },
    { date: monthsAgo(0), description: 'Chipotle', amount: -13.45, type: 'expense', category: 'Dining' },
    { date: monthsAgo(0), description: 'Chipotle', amount: -11.20, type: 'expense', category: 'Dining' },
    { date: monthsAgo(0), description: 'Uber', amount: -22.50, type: 'expense', category: 'Transportation' },
    { date: monthsAgo(0), description: 'Amazon', amount: -67.99, type: 'expense', category: 'Shopping' },
    { date: monthsAgo(0), description: 'Electric Bill', amount: -95.00, type: 'expense', category: 'Utilities' },
    { date: monthsAgo(0), description: 'Gym Membership', amount: -40.00, type: 'expense', category: 'Health' },
    { date: monthsAgo(0), description: 'Freelance Project', amount: 450.00, type: 'income', category: 'Freelance' },
    { date: monthsAgo(0), description: 'Rent', amount: -1200.00, type: 'expense', category: 'Housing' },
    { date: monthsAgo(1), description: 'Grocery Store', amount: -102.33, type: 'expense', category: 'Groceries' },
    { date: monthsAgo(1), description: 'Salary Deposit', amount: 3500.00, type: 'income', category: 'Salary' },
    { date: monthsAgo(1), description: 'Restaurant', amount: -65.00, type: 'expense', category: 'Dining' },
    { date: monthsAgo(1), description: 'Netflix', amount: -15.99, type: 'expense', category: 'Subscriptions' },
    { date: monthsAgo(1), description: 'Rent', amount: -1200.00, type: 'expense', category: 'Housing' },
    { date: monthsAgo(2), description: 'Salary Deposit', amount: 3500.00, type: 'income', category: 'Salary' },
    { date: monthsAgo(2), description: 'Grocery Store', amount: -91.10, type: 'expense', category: 'Groceries' },
    { date: monthsAgo(2), description: 'Dining Out', amount: -88.00, type: 'expense', category: 'Dining' },
    { date: monthsAgo(2), description: 'Rent', amount: -1200.00, type: 'expense', category: 'Housing' },
  ]);

  const currentMonth = fmt(today).slice(0, 7);
  await db.budgetCategories.bulkAdd([
    { name: 'Housing', limit: 1300, color: '#6366f1', month: currentMonth },
    { name: 'Groceries', limit: 400, color: '#10b981', month: currentMonth },
    { name: 'Dining', limit: 200, color: '#f59e0b', month: currentMonth },
    { name: 'Transportation', limit: 150, color: '#3b82f6', month: currentMonth },
    { name: 'Subscriptions', limit: 60, color: '#8b5cf6', month: currentMonth },
    { name: 'Health', limit: 100, color: '#ef4444', month: currentMonth },
    { name: 'Shopping', limit: 200, color: '#ec4899', month: currentMonth },
    { name: 'Utilities', limit: 120, color: '#14b8a6', month: currentMonth },
    { name: 'Entertainment', limit: 100, color: '#f97316', month: currentMonth },
  ]);

  await db.subscriptions.bulkAdd([
    { name: 'Netflix', amount: 15.99, billingCycle: 'monthly', nextRenewal: fmt(new Date(today.getFullYear(), today.getMonth(), 15)), category: 'Streaming', active: true, color: '#dc2626' },
    { name: 'Spotify', amount: 9.99, billingCycle: 'monthly', nextRenewal: fmt(new Date(today.getFullYear(), today.getMonth(), 22)), category: 'Music', active: true, color: '#16a34a' },
    { name: 'GitHub Copilot', amount: 10.00, billingCycle: 'monthly', nextRenewal: fmt(new Date(today.getFullYear(), today.getMonth(), 5)), category: 'Software', active: true, color: '#7c3aed' },
    { name: 'Amazon Prime', amount: 139.00, billingCycle: 'yearly', nextRenewal: fmt(new Date(today.getFullYear(), 8, 10)), category: 'Shopping', active: true, color: '#d97706' },
    { name: 'Gym', amount: 40.00, billingCycle: 'monthly', nextRenewal: fmt(new Date(today.getFullYear(), today.getMonth(), 1)), category: 'Health', active: true, color: '#0891b2' },
  ]);

  await db.bills.bulkAdd([
    { name: 'Rent', amount: 1200, dueDay: 1, category: 'Housing', autoPay: false, active: true },
    { name: 'Electric', amount: 95, dueDay: 15, category: 'Utilities', autoPay: true, active: true },
    { name: 'Internet', amount: 60, dueDay: 20, category: 'Utilities', autoPay: true, active: true },
    { name: 'Student Loan', amount: 280, dueDay: 10, category: 'Loans', autoPay: true, active: true },
    { name: 'Chase Sapphire', amount: 1240.35, dueDay: 25, category: 'Credit Cards', autoPay: false, active: true },
  ]);

  await db.goals.bulkAdd([
    { name: 'Emergency Fund', targetAmount: 15000, currentAmount: 12340, targetDate: fmt(new Date(today.getFullYear(), today.getMonth() + 3, 1)), category: 'emergency_fund', color: '#10b981', createdAt: monthsAgo(6) },
    { name: 'Vacation to Japan', targetAmount: 3000, currentAmount: 800, targetDate: fmt(new Date(today.getFullYear() + 1, 5, 1)), category: 'vacation', color: '#6366f1', createdAt: monthsAgo(2) },
    { name: 'Pay Off Credit Card', targetAmount: 1240.35, currentAmount: 400, targetDate: fmt(new Date(today.getFullYear(), today.getMonth() + 4, 1)), category: 'debt_payoff', color: '#f59e0b', createdAt: monthsAgo(3) },
  ]);

  await db.debts.bulkAdd([
    { name: 'Student Loan', type: 'student_loan', balance: 22400, interestRate: 5.5, minimumPayment: 280, institution: 'Navient' },
    { name: 'Chase Sapphire', type: 'credit_card', balance: 1240.35, interestRate: 22.99, minimumPayment: 35, institution: 'Chase' },
  ]);

  await db.investments.bulkAdd([
    { symbol: 'VTI', name: 'Vanguard Total Stock Market ETF', type: 'etf', shares: 12, costBasis: 220, currentPrice: 248, lastUpdated: fmt(today) },
    { symbol: 'AAPL', name: 'Apple Inc.', type: 'stock', shares: 5, costBasis: 145, currentPrice: 192, lastUpdated: fmt(today) },
    { symbol: 'BTC', name: 'Bitcoin', type: 'crypto', shares: 0.05, costBasis: 42000, currentPrice: 67000, lastUpdated: fmt(today) },
  ]);

  // Net worth snapshots for the past 6 months
  for (let i = 5; i >= 0; i--) {
    const d = new Date(today);
    d.setMonth(d.getMonth() - i);
    const base = 18000 + (5 - i) * 1200;
    await db.netWorthSnapshots.add({
      date: fmt(d),
      totalAssets: base + 25000,
      totalLiabilities: 23640 - i * 300,
      netWorth: base + 25000 - (23640 - i * 300),
    });
  }

  await db.incomeEntries.bulkAdd([
    { date: fmt(today), source: 'Employer', amount: 3500, type: 'salary' },
    { date: monthsAgo(1), source: 'Employer', amount: 3500, type: 'salary' },
    { date: monthsAgo(1), source: 'Freelance', amount: 450, type: 'freelance' },
    { date: monthsAgo(2), source: 'Employer', amount: 3500, type: 'salary' },
    { date: monthsAgo(3), source: 'Employer', amount: 3500, type: 'salary' },
    { date: monthsAgo(3), source: 'Tax Refund', amount: 820, type: 'refund' },
  ]);
}
