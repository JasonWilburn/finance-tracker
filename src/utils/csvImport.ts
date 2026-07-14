import type { Transaction, Investment } from '../db';

export type ParsedTransaction = Omit<Transaction, 'id'>;
export type ParsedInvestment = Omit<Investment, 'id'>;

export type ImportResult =
  | { kind: 'transactions'; institution: string; rows: ParsedTransaction[] }
  | { kind: 'investments'; institution: string; rows: ParsedInvestment[] }
  | { kind: 'error'; message: string };

// ── CSV parser (handles quoted fields) ──────────────────────────────────────

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  // Strip BOM
  const clean = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n');

  for (const line of lines) {
    if (!line.trim()) continue;
    const cells: string[] = [];
    let cur = '';
    let inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuote = !inQuote;
      } else if (ch === ',' && !inQuote) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    rows.push(cells);
  }
  return rows;
}

function toObj(headers: string[], row: string[]): Record<string, string> {
  const obj: Record<string, string> = {};
  headers.forEach((h, i) => { obj[h.trim()] = (row[i] || '').trim(); });
  return obj;
}

function parseAmount(s: string): number {
  return parseFloat(s.replace(/[$,\s]/g, '').replace(/[()]/g, m => m === '(' ? '-' : '')) || 0;
}

function parseDate(s: string): string {
  // Handle MM/DD/YYYY, MM-DD-YYYY, YYYY-MM-DD, M/D/YYYY
  const clean = s.replace(/"/g, '').trim();
  const parts = clean.split(/[\/\-]/);
  if (!parts.length) return new Date().toISOString().split('T')[0];

  if (parts[0].length === 4) {
    // YYYY-MM-DD already
    return clean.slice(0, 10);
  }
  // MM/DD/YYYY
  const [m, d, y] = parts;
  if (!y) return new Date().toISOString().split('T')[0];
  const year = y.length === 2 ? `20${y}` : y;
  return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

// ── Category mapping ─────────────────────────────────────────────────────────

const CAT_MAP: Record<string, string> = {
  // Rocket Money / generic
  'food & drink': 'Dining', 'restaurants': 'Dining', 'fast food': 'Dining',
  'coffee shops': 'Dining', 'groceries': 'Groceries', 'supermarkets': 'Groceries',
  'gas & fuel': 'Transportation', 'auto & transport': 'Transportation',
  'gas stations': 'Transportation', 'parking': 'Transportation', 'rideshare': 'Transportation',
  'shopping': 'Shopping', 'amazon': 'Shopping', 'clothing': 'Shopping',
  'entertainment': 'Entertainment', 'movies & dvds': 'Entertainment', 'music': 'Entertainment',
  'bills & utilities': 'Utilities', 'utilities': 'Utilities', 'electric': 'Utilities',
  'internet': 'Utilities', 'phone': 'Utilities', 'mobile phone': 'Utilities',
  'health & fitness': 'Health', 'gym': 'Health', 'doctor': 'Health', 'pharmacy': 'Health',
  'travel': 'Travel', 'hotels': 'Travel', 'airlines': 'Travel', 'vacation': 'Travel',
  'transfer': 'Transfer', 'atm': 'Transfer',
  'income': 'Salary', 'paycheck': 'Salary', 'direct deposit': 'Salary',
  'subscriptions': 'Subscriptions', 'streaming': 'Subscriptions',
  'rent': 'Housing', 'mortgage': 'Housing', 'home': 'Housing',
  'education': 'Education', 'student loan': 'Education',
  'personal care': 'Health', 'hair': 'Health',
  'taxes': 'Other', 'fees': 'Other', 'interest': 'Other',
};

function mapCategory(raw: string): string {
  const lower = raw.toLowerCase();
  for (const [k, v] of Object.entries(CAT_MAP)) {
    if (lower.includes(k)) return v;
  }
  return raw || 'Other';
}

// ── Institution detectors ───────────────────────────────────────────────────

function detectInstitution(headers: string[]): string {
  const h = headers.map(x => x.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim());
  const joined = h.join('|');

  if (joined.includes('merchant') && joined.includes('original name')) return 'rocket_money';
  if (joined.includes('trans. date') || (joined.includes('post date') && joined.includes('description') && joined.includes('category'))) return 'discover';
  if (joined.includes('action') && joined.includes('symbol') && joined.includes('fees')) return 'schwab_transactions';
  if (joined.includes('symbol') && joined.includes('quantity') && joined.includes('cost basis') && !joined.includes('action')) return 'schwab_holdings';
  if (joined.includes('transaction type') && (joined.includes('net amount') || joined.includes('asset type'))) return 'cash_app';
  if (joined.includes('original description') || (joined.includes('status') && joined.includes('amount') && h.length <= 6)) return 'usaa';
  if (joined.includes('debit') && joined.includes('credit') && joined.includes('balance')) return 'usaa_checking';

  return 'unknown';
}

// ── Parsers ──────────────────────────────────────────────────────────────────

function parseRocketMoney(rows: string[][], headers: string[]): ParsedTransaction[] {
  return rows.slice(1).flatMap(row => {
    const r = toObj(headers, row);
    const name = r['Merchant'] || r['Name'] || r['Description'] || '';
    if (!name) return [];
    const rawAmt = parseAmount(r['Amount'] || '0');
    const amount = rawAmt < 0 ? rawAmt : rawAmt; // Rocket Money: negative = expense
    const isIncome = amount > 0 || (r['Category'] || '').toLowerCase().includes('income');
    return [{
      date: parseDate(r['Date'] || ''),
      description: name,
      amount: isIncome ? Math.abs(amount) : -Math.abs(amount),
      type: isIncome ? 'income' : 'expense',
      category: mapCategory(r['Category'] || r['Merchant Category'] || ''),
      notes: r['Note'] || r['Notes'] || '',
      isRecurring: false,
    }];
  });
}

function parseDiscover(rows: string[][], headers: string[]): ParsedTransaction[] {
  return rows.slice(1).flatMap(row => {
    const r = toObj(headers, row);
    const desc = r['Description'] || r['description'] || '';
    if (!desc) return [];
    const rawAmt = parseAmount(r['Amount'] || r['amount'] || '0');
    // Discover: positive = charge (expense), negative = credit/payment
    const isCredit = rawAmt < 0;
    return [{
      date: parseDate(r['Trans. Date'] || r['Transaction Date'] || r['Date'] || ''),
      description: desc,
      amount: isCredit ? Math.abs(rawAmt) : -rawAmt,
      type: isCredit ? 'income' : 'expense',
      category: mapCategory(r['Category'] || ''),
      notes: '',
      isRecurring: false,
    }];
  });
}

function parseSchwabTransactions(rows: string[][], headers: string[]): ParsedTransaction[] {
  return rows.slice(1).flatMap(row => {
    const r = toObj(headers, row);
    const action = (r['Action'] || '').toLowerCase();
    const desc = r['Description'] || r['Symbol'] || '';
    if (!desc || action.includes('journal') || desc.toLowerCase().includes('as of')) return [];
    const rawAmt = parseAmount(r['Amount'] || '0');
    if (rawAmt === 0) return [];
    const isIncome = rawAmt > 0 || action.includes('dividend') || action.includes('interest');
    return [{
      date: parseDate(r['Date'] || ''),
      description: desc + (r['Symbol'] ? ` (${r['Symbol']})` : ''),
      amount: isIncome ? Math.abs(rawAmt) : -Math.abs(rawAmt),
      type: isIncome ? 'income' : 'expense',
      category: action.includes('dividend') ? 'Investment' : action.includes('buy') || action.includes('sell') ? 'Investment' : 'Other',
      notes: r['Action'] || '',
      isRecurring: false,
    }];
  });
}

function parseSchwabHoldings(rows: string[][], headers: string[]): ParsedInvestment[] {
  const today = new Date().toISOString().split('T')[0];
  return rows.slice(1).flatMap(row => {
    const r = toObj(headers, row);
    const symbol = r['Symbol'] || '';
    if (!symbol || symbol === '--' || symbol === 'Cash & Cash Equivalents') return [];
    const qty = parseAmount(r['Quantity'] || '0');
    if (qty === 0) return [];
    const price = parseAmount(r['Price'] || '0');
    const costBasis = parseAmount(r['Cost Basis'] || '0');
    const secType = (r['Security Type'] || '').toLowerCase();
    let type: Investment['type'] = 'stock';
    if (secType.includes('etf') || symbol.match(/^[A-Z]{3,4}$/) && secType.includes('fund')) type = 'etf';
    else if (secType.includes('mutual')) type = 'mutual_fund';
    return [{
      symbol,
      name: r['Description'] || symbol,
      type,
      shares: qty,
      costBasis: qty > 0 ? costBasis / qty : 0,
      currentPrice: price,
      lastUpdated: today,
    }];
  });
}

function parseCashApp(rows: string[][], headers: string[]): ParsedTransaction[] {
  return rows.slice(1).flatMap(row => {
    const r = toObj(headers, row);
    const status = (r['Status'] || '').toLowerCase();
    if (status === 'failed' || status === 'canceled' || status === 'cancelled') return [];
    const assetType = (r['Asset Type'] || '').toLowerCase();
    if (assetType === 'btc' || assetType === 'bitcoin') return []; // skip crypto trades
    const txType = (r['Transaction Type'] || '').toLowerCase();
    const name = r['Name of sender/receiver'] || r['Notes'] || r['Name'] || txType;
    const rawNet = parseAmount(r['Net Amount'] || r['Amount'] || '0');
    if (rawNet === 0) return [];
    const isIncome = rawNet > 0 || txType.includes('received') || txType.includes('cash in');
    return [{
      date: parseDate(r['Date'] || ''),
      description: name || 'Cash App Transfer',
      amount: isIncome ? Math.abs(rawNet) : -Math.abs(rawNet),
      type: isIncome ? 'income' : 'expense',
      category: txType.includes('boost') ? 'Shopping' : txType.includes('payment') ? 'Transfer' : 'Transfer',
      notes: r['Notes'] || '',
      isRecurring: false,
    }];
  });
}

function parseUSAA(rows: string[][], headers: string[]): ParsedTransaction[] {
  const hasDebitCredit = headers.some(h => h.toLowerCase().includes('debit') || h.toLowerCase().includes('credit'));

  return rows.slice(1).flatMap(row => {
    const r = toObj(headers, row);
    const desc = r['Description'] || r['Original Description'] || r['Merchant'] || '';
    if (!desc) return [];

    let amount: number;
    if (hasDebitCredit) {
      const debit = parseAmount(r['Amount (Debit)'] || r['Debit'] || '0');
      const credit = parseAmount(r['Amount (Credit)'] || r['Credit'] || '0');
      amount = credit > 0 ? credit : -debit;
    } else {
      const raw = parseAmount(r['Amount'] || '0');
      // USAA: negative = debit (expense), positive = credit (income)
      amount = raw;
    }

    const isIncome = amount > 0;
    return [{
      date: parseDate(r['Date'] || ''),
      description: desc,
      amount: isIncome ? amount : amount, // already signed
      type: isIncome ? 'income' : 'expense',
      category: mapCategory(r['Category'] || ''),
      notes: r['Original Description'] || '',
      isRecurring: false,
    }];
  });
}

// ── Main entry ────────────────────────────────────────────────────────────────

export function parseImportFile(text: string): ImportResult {
  try {
    const rows = parseCSV(text);
    if (rows.length < 2) return { kind: 'error', message: 'File appears empty or has only headers.' };

    const headers = rows[0];
    const institution = detectInstitution(headers);

    if (institution === 'schwab_holdings') {
      const inv = parseSchwabHoldings(rows, headers);
      if (inv.length === 0) return { kind: 'error', message: 'No holdings found in Schwab file.' };
      return { kind: 'investments', institution: 'Charles Schwab (Holdings)', rows: inv };
    }

    let txns: ParsedTransaction[] = [];
    let label = '';

    switch (institution) {
      case 'rocket_money':
        txns = parseRocketMoney(rows, headers); label = 'Rocket Money'; break;
      case 'discover':
        txns = parseDiscover(rows, headers); label = 'Discover'; break;
      case 'schwab_transactions':
        txns = parseSchwabTransactions(rows, headers); label = 'Charles Schwab'; break;
      case 'cash_app':
        txns = parseCashApp(rows, headers); label = 'Cash App'; break;
      case 'usaa':
      case 'usaa_checking':
        txns = parseUSAA(rows, headers); label = 'USAA'; break;
      default: {
        // Generic fallback: try to find date, description, amount columns
        const hLower = headers.map(h => h.toLowerCase());
        const dateIdx = hLower.findIndex(h => h.includes('date'));
        const descIdx = hLower.findIndex(h => h.includes('desc') || h.includes('merchant') || h.includes('name') || h.includes('memo'));
        const amtIdx = hLower.findIndex(h => h.includes('amount') || h.includes('amt'));
        if (dateIdx === -1 || amtIdx === -1) {
          return { kind: 'error', message: `Unrecognized file format. Headers found: ${headers.join(', ')}` };
        }
        txns = rows.slice(1).flatMap(row => {
          const amt = parseAmount(row[amtIdx] || '0');
          if (amt === 0) return [];
          return [{
            date: parseDate(row[dateIdx] || ''),
            description: row[descIdx >= 0 ? descIdx : 1] || 'Unknown',
            amount: amt,
            type: (amt > 0 ? 'income' : 'expense') as 'income' | 'expense',
            category: 'Other',
            notes: '',
            isRecurring: false,
          }];
        });
        label = 'Unknown Institution';
      }
    }

    if (txns.length === 0) return { kind: 'error', message: 'No transactions found in file.' };
    return { kind: 'transactions', institution: label, rows: txns };
  } catch (e) {
    return { kind: 'error', message: `Parse error: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export function dedupeTransactions(incoming: ParsedTransaction[], existing: ParsedTransaction[]): {
  newRows: ParsedTransaction[];
  dupeCount: number;
} {
  const existingKeys = new Set(
    existing.map(t => `${t.date}|${t.description}|${t.amount}`)
  );
  const newRows: ParsedTransaction[] = [];
  let dupeCount = 0;
  for (const t of incoming) {
    const key = `${t.date}|${t.description}|${t.amount}`;
    if (existingKeys.has(key)) dupeCount++;
    else newRows.push(t);
  }
  return { newRows, dupeCount };
}
