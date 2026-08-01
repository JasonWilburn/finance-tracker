import { db } from '../db';
import type { Transaction } from '../db';

// ── Merchant name normalization ───────────────────────────────────────────────

const STRIP_WORDS = /\b(inc|llc|ltd|corp|co|the|#\d+|\d{4,}|sq\s?\*|tst\*|ach|pos|debit|purchase|payment|autopay|online)\b/gi;
const STRIP_PUNCT = /[^a-z0-9 ]/g;

function normalizeMerchant(name: string): string {
  return name.toLowerCase()
    .replace(STRIP_PUNCT, ' ')
    .replace(STRIP_WORDS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30);
}

// ── Merchant → category rules ─────────────────────────────────────────────────

const MERCHANT_RULES: Array<{ pattern: RegExp; category: string; subscription?: boolean }> = [
  // Streaming / subscriptions
  { pattern: /netflix/i, category: 'Subscriptions', subscription: true },
  { pattern: /spotify/i, category: 'Subscriptions', subscription: true },
  { pattern: /hulu/i, category: 'Subscriptions', subscription: true },
  { pattern: /disney\+?|disneyplus/i, category: 'Subscriptions', subscription: true },
  { pattern: /apple\.com\/bill|apple one|itunes/i, category: 'Subscriptions', subscription: true },
  { pattern: /youtube premium/i, category: 'Subscriptions', subscription: true },
  { pattern: /amazon prime/i, category: 'Subscriptions', subscription: true },
  { pattern: /paramount/i, category: 'Subscriptions', subscription: true },
  { pattern: /peacock/i, category: 'Subscriptions', subscription: true },
  { pattern: /hbo|max\.com/i, category: 'Subscriptions', subscription: true },
  { pattern: /siriusxm/i, category: 'Subscriptions', subscription: true },
  { pattern: /audible/i, category: 'Subscriptions', subscription: true },
  { pattern: /pandora/i, category: 'Subscriptions', subscription: true },
  { pattern: /tidal/i, category: 'Subscriptions', subscription: true },
  // Software / cloud
  { pattern: /github/i, category: 'Subscriptions', subscription: true },
  { pattern: /adobe/i, category: 'Subscriptions', subscription: true },
  { pattern: /microsoft 365|office 365/i, category: 'Subscriptions', subscription: true },
  { pattern: /google (one|storage|workspace)/i, category: 'Subscriptions', subscription: true },
  { pattern: /dropbox/i, category: 'Subscriptions', subscription: true },
  { pattern: /icloud/i, category: 'Subscriptions', subscription: true },
  { pattern: /notion/i, category: 'Subscriptions', subscription: true },
  { pattern: /chatgpt|openai/i, category: 'Subscriptions', subscription: true },
  { pattern: /claude|anthropic/i, category: 'Subscriptions', subscription: true },
  // Health / gym
  { pattern: /planet fitness|anytime fitness|la fitness|gold's gym|equinox|crunch/i, category: 'Health', subscription: true },
  { pattern: /gym|fitness center/i, category: 'Health', subscription: true },
  // Insurance
  { pattern: /geico|state farm|allstate|progressive|usaa insurance/i, category: 'Utilities', subscription: true },
  // Groceries
  { pattern: /walmart|kroger|publix|safeway|aldi|whole foods|trader joe|costco|sam'?s club|food lion|harris teeter|wegmans|meijer|hyvee|sprouts/i, category: 'Groceries' },
  { pattern: /grocery|supermarket|fresh market/i, category: 'Groceries' },
  // Dining
  { pattern: /mcdonald|chick.fil|taco bell|burger king|wendy'?s|subway|chipotle|domino|pizza hut|papa john|sonic|arby|popeyes|kfc|dairy queen|dunkin|starbucks|panera|olive garden|chili'?s|applebee|ihop|denny'?s|waffle house/i, category: 'Dining' },
  { pattern: /doordash|uber eats|grubhub|instacart|postmates/i, category: 'Dining' },
  { pattern: /restaurant|cafe|coffee|bakery|sushi|pizza|grill|diner|bistro|tavern/i, category: 'Dining' },
  // Transportation
  { pattern: /uber(?! eats)|lyft|waymo/i, category: 'Transportation' },
  { pattern: /chevron|shell|exxon|bp|mobil|citgo|marathon|sunoco|speedway|wawa|casey|kwik trip|circle k/i, category: 'Transportation' },
  { pattern: /gas station|fuel|parking|toll|ezpass|sunpass/i, category: 'Transportation' },
  // Shopping
  { pattern: /amazon(?! prime)/i, category: 'Shopping' },
  { pattern: /target|walmart\.com|best buy|home depot|lowe'?s|ikea|marshalls|tj maxx|ross|old navy|gap|h&m|zara|forever 21|shein|temu|ebay/i, category: 'Shopping' },
  // Housing
  { pattern: /rent|apartment|property management|leasing/i, category: 'Housing' },
  { pattern: /mortgage|home loan/i, category: 'Housing' },
  // Utilities
  { pattern: /electric|gas company|water bill|sewage|duke energy|con ed|pg&e|xcel|dominion|evergy/i, category: 'Utilities' },
  { pattern: /at&t|verizon|t.mobile|sprint|comcast|xfinity|spectrum|cox|centurylink|lumen/i, category: 'Utilities' },
  { pattern: /internet|phone bill|wireless/i, category: 'Utilities' },
  // Health / medical
  { pattern: /cvs|walgreens|rite aid|pharmacy/i, category: 'Health' },
  { pattern: /doctor|dentist|hospital|clinic|urgent care|medical|health|dental|vision/i, category: 'Health' },
  // Travel
  { pattern: /delta|united|american airlines|southwest|jetblue|spirit airlines/i, category: 'Travel' },
  { pattern: /airbnb|vrbo|marriott|hilton|hyatt|sheraton|holiday inn|hampton inn/i, category: 'Travel' },
  { pattern: /expedia|priceline|kayak|hotels\.com|booking\.com/i, category: 'Travel' },
  // Education
  { pattern: /student loan|navient|sallie mae|mohela|great lakes|nelnet/i, category: 'Education' },
  { pattern: /tuition|university|college|coursera|udemy|skillshare|duolingo/i, category: 'Education' },
  // Income
  { pattern: /direct deposit|payroll|salary|employer/i, category: 'Salary' },
  { pattern: /tax refund|irs/i, category: 'Other' },
  { pattern: /zelle|venmo|paypal|cashapp|cash app/i, category: 'Transfer' },
];

export function autoCategorize(description: string): string | null {
  for (const rule of MERCHANT_RULES) {
    if (rule.pattern.test(description)) return rule.category;
  }
  return null;
}

function isLikelySubscription(description: string): boolean {
  return MERCHANT_RULES.some(r => r.subscription && r.pattern.test(description));
}

// ── Recurring detection ───────────────────────────────────────────────────────

interface RecurringGroup {
  normalizedName: string;
  displayName: string;
  transactions: Transaction[];
  avgAmount: number;
  intervalDays: number;
  intervalLabel: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  nextExpected: string;
  category: string;
}

function detectInterval(dates: Date[]): { days: number; label: RecurringGroup['intervalLabel'] } | null {
  if (dates.length < 2) return null;
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    gaps.push((sorted[i].getTime() - sorted[i - 1].getTime()) / 86400000);
  }
  const avg = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  const variance = gaps.reduce((s, g) => s + Math.abs(g - avg), 0) / gaps.length;

  // Only count as recurring if gaps are consistent (variance < 25% of avg)
  if (variance > avg * 0.4) return null;

  if (avg <= 10) return { days: 7, label: 'weekly' };
  if (avg <= 40) return { days: 30, label: 'monthly' };
  if (avg <= 100) return { days: 91, label: 'quarterly' };
  if (avg <= 400) return { days: 365, label: 'yearly' };
  return null;
}

export async function detectRecurring(): Promise<RecurringGroup[]> {
  const transactions = await db.transactions
    .where('type').equals('expense')
    .toArray();

  // Group by normalized merchant name + approximate amount bucket
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    const key = normalizeMerchant(t.description) + '|' + Math.round(Math.abs(t.amount) / 2) * 2;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }

  const recurring: RecurringGroup[] = [];

  for (const [, txns] of groups) {
    if (txns.length < 2) continue;

    const dates = txns.map(t => new Date(t.date + 'T00:00:00'));
    const interval = detectInterval(dates);
    if (!interval) continue;

    const amounts = txns.map(t => Math.abs(t.amount));
    const avgAmount = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const sorted = [...txns].sort((a, b) => b.date.localeCompare(a.date));
    const lastDate = new Date(sorted[0].date + 'T00:00:00');
    const nextDate = new Date(lastDate.getTime() + interval.days * 86400000);

    const category = autoCategorize(txns[0].description) || txns[0].category || 'Subscriptions';

    recurring.push({
      normalizedName: normalizeMerchant(txns[0].description),
      displayName: txns[0].description,
      transactions: sorted,
      avgAmount,
      intervalDays: interval.days,
      intervalLabel: interval.label,
      nextExpected: nextDate.toISOString().split('T')[0],
      category,
    });
  }

  return recurring.sort((a, b) => b.avgAmount - a.avgAmount);
}

// ── Apply auto-categorization to all transactions ─────────────────────────────

export async function applyAutoCategories(): Promise<number> {
  const transactions = await db.transactions.toArray();
  let updated = 0;
  for (const t of transactions) {
    const suggested = autoCategorize(t.description);
    if (suggested && suggested !== t.category) {
      await db.transactions.update(t.id!, { category: suggested });
      updated++;
    }
  }
  return updated;
}

// ── Sync recurring groups → subscriptions table ───────────────────────────────

export async function syncRecurringToSubscriptions(): Promise<number> {
  const groups = await detectRecurring();
  const existing = await db.subscriptions.toArray();
  const existingNames = new Set(existing.map(s => normalizeMerchant(s.name)));

  let added = 0;
  for (const group of groups) {
    if (existingNames.has(group.normalizedName)) continue;
    if (!isLikelySubscription(group.displayName) && group.intervalLabel !== 'monthly') continue;

    await db.subscriptions.add({
      name: group.displayName,
      amount: parseFloat(group.avgAmount.toFixed(2)),
      billingCycle: group.intervalLabel === 'weekly' ? 'weekly'
        : group.intervalLabel === 'quarterly' ? 'quarterly'
        : group.intervalLabel === 'yearly' ? 'yearly'
        : 'monthly',
      nextRenewal: group.nextExpected,
      category: group.category,
      active: true,
      color: '#6366f1',
    });
    added++;
  }
  return added;
}

// ── Detect known subscriptions from single transactions ───────────────────────
// Adds subscription entries for known merchants even with only 1 occurrence.

export async function syncKnownSubscriptions(): Promise<number> {
  const transactions = await db.transactions.where('type').equals('expense').toArray();
  const existing = await db.subscriptions.toArray();
  const existingNames = new Set(existing.map(s => normalizeMerchant(s.name)));

  // Collect best (most recent) transaction per known-subscription merchant
  const seen = new Map<string, Transaction>();
  for (const t of transactions) {
    if (!isLikelySubscription(t.description)) continue;
    const key = normalizeMerchant(t.description);
    const prev = seen.get(key);
    if (!prev || t.date > prev.date) seen.set(key, t);
  }

  let added = 0;
  for (const [key, t] of seen) {
    if (existingNames.has(key)) continue;
    const nextMonth = new Date(t.date + 'T00:00:00');
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    await db.subscriptions.add({
      name: t.description,
      amount: parseFloat(Math.abs(t.amount).toFixed(2)),
      billingCycle: 'monthly',
      nextRenewal: nextMonth.toISOString().split('T')[0],
      category: autoCategorize(t.description) || 'Subscriptions',
      active: true,
      color: '#6366f1',
    });
    added++;
  }
  return added;
}

// ── Auto-populate budget categories for a given month ────────────────────────
// Creates budget entries based on actual spending from imported transactions.

const CATEGORY_COLORS: Record<string, string> = {
  Groceries: '#10b981', Dining: '#f59e0b', Housing: '#6366f1',
  Transportation: '#3b82f6', Subscriptions: '#8b5cf6', Health: '#ec4899',
  Shopping: '#ef4444', Utilities: '#14b8a6', Entertainment: '#f97316',
  Travel: '#06b6d4', Education: '#84cc16', Other: '#6b7280',
};

export async function autoPopulateBudget(month: string): Promise<number> {
  const transactions = await db.transactions
    .where('date').startsWith(month)
    .toArray();

  const spending = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    const cat = t.category || 'Other';
    spending.set(cat, (spending.get(cat) || 0) + Math.abs(t.amount));
  }

  const existing = await db.budgetCategories.where('month').equals(month).toArray();
  const existingCats = new Set(existing.map(b => b.name));

  let added = 0;
  for (const [cat, spent] of spending) {
    if (existingCats.has(cat)) continue;
    // Set budget limit to 10% above actual spending as a starting suggestion
    await db.budgetCategories.add({
      name: cat,
      limit: parseFloat((spent * 1.1).toFixed(0)),
      color: CATEGORY_COLORS[cat] || '#6b7280',
      month,
    });
    added++;
  }
  return added;
}

// ── Run full analysis after import ────────────────────────────────────────────

export interface AnalysisResult {
  categorized: number;
  subscriptionsAdded: number;
  budgetCategoriesAdded: number;
}

export async function runFullAnalysis(month: string): Promise<AnalysisResult> {
  const [categorized, fromRecurring, fromKnown, budgetCategoriesAdded] = await Promise.all([
    applyAutoCategories(),
    syncRecurringToSubscriptions(),
    syncKnownSubscriptions(),
    autoPopulateBudget(month),
  ]);
  return {
    categorized,
    subscriptionsAdded: fromRecurring + fromKnown,
    budgetCategoriesAdded,
  };
}
