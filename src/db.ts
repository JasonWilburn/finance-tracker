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
  // Credit-card-only fields (not indexed, so no schema change is needed).
  cardProgram?: CardProgram;
  last4?: string;
  creditLimit?: number;
  rewardsBalance?: number;
  paymentDueDate?: string; // YYYY-MM-DD
  autopay?: boolean;
  authorizedUser?: boolean;
  flatRate?: number; // % back on everything, for cardProgram 'flat'
  bonusActivatedQuarter?: string; // e.g. "2027-Q1" — rotating 5% categories activated
  bonusSpendQuarter?: string;
  bonusSpend?: number; // spent in rotating 5% categories during bonusSpendQuarter
}

export type CardProgram = 'discover_it' | 'savor' | 'robinhood_gold' | 'amex_platinum' | 'flat';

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
}
