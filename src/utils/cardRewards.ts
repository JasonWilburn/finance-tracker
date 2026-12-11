import type { Account, CardProgram } from '../db';

/**
 * Rewards rules for the cards in this tracker, as published by the issuers
 * (checked Dec 2026). Rates are % back; Amex points are valued at 1¢ each.
 * Update DISCOVER_CALENDAR when Discover announces a new quarter.
 */

export type SpendCategory =
  | 'dining' | 'groceries' | 'superstores' | 'wholesale_clubs' | 'gas'
  | 'flights' | 'hotels' | 'car_rental' | 'transit'
  | 'entertainment' | 'streaming' | 'utilities'
  | 'home_improvement' | 'department_stores' | 'drugstores'
  | 'online' | 'foreign' | 'other';

export const CATEGORIES: { id: SpendCategory; label: string; hint?: string }[] = [
  { id: 'dining', label: 'Restaurants & takeout' },
  { id: 'groceries', label: 'Grocery stores', hint: 'Kroger, Publix, Aldi…' },
  { id: 'superstores', label: 'Walmart / Target' },
  { id: 'wholesale_clubs', label: 'Costco / Sam’s Club' },
  { id: 'gas', label: 'Gas & EV charging' },
  { id: 'flights', label: 'Flights' },
  { id: 'hotels', label: 'Hotels' },
  { id: 'car_rental', label: 'Rental cars' },
  { id: 'transit', label: 'Uber, Lyft & transit' },
  { id: 'entertainment', label: 'Movies, concerts & events' },
  { id: 'streaming', label: 'Streaming services' },
  { id: 'utilities', label: 'Utilities & phone' },
  { id: 'home_improvement', label: 'Home Depot / Lowe’s' },
  { id: 'department_stores', label: 'Department stores' },
  { id: 'drugstores', label: 'Drugstores' },
  { id: 'online', label: 'Amazon & online shopping' },
  { id: 'foreign', label: 'Purchases abroad' },
  { id: 'other', label: 'Everything else' },
];

export const PROGRAMS: Record<CardProgram, { label: string; summary: string }> = {
  robinhood_gold: {
    label: 'Robinhood Gold Card',
    summary: '3% back on everything; 5% on travel booked through the Robinhood travel portal. Needs Robinhood Gold ($5/mo or $50/yr).',
  },
  savor: {
    label: 'Capital One Savor',
    summary: '3% on dining, grocery stores, entertainment and popular streaming; 8% on Capital One Entertainment tickets; 5% on hotels & rental cars via Capital One Travel; 1% on the rest.',
  },
  discover_it: {
    label: 'Discover it Cash Back',
    summary: '5% in rotating quarterly categories (activate each quarter, up to $1,500 in combined purchases); 1% on the rest.',
  },
  amex_platinum: {
    label: 'Amex Platinum',
    summary: '5x points on flights booked directly with airlines or Amex Travel and on prepaid hotels via Amex Travel; 1x on the rest.',
  },
  flat: {
    label: 'Other (flat rate)',
    summary: 'Same % back on every purchase.',
  },
};

/** Discover 5% categories by quarter. Q1 2027 groceries exclude Walmart and Target. */
export const DISCOVER_CALENDAR: Record<string, { categories: SpendCategory[]; label: string }> = {
  '2026-Q4': { categories: ['entertainment', 'dining', 'utilities'], label: 'Entertainment, restaurants, utilities' },
  '2027-Q1': { categories: ['groceries', 'home_improvement', 'department_stores'], label: 'Grocery stores, home improvement, department stores' },
};

export const DISCOVER_QUARTER_CAP = 1500;

export function quarterKey(d = new Date()): string {
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
}

export function nextQuarterKey(d = new Date()): string {
  const next = new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3 + 3, 1);
  return quarterKey(next);
}

export function quarterLabel(key: string): string {
  const [y, q] = key.split('-');
  const months = { Q1: 'Jan–Mar', Q2: 'Apr–Jun', Q3: 'Jul–Sep', Q4: 'Oct–Dec' }[q as 'Q1'];
  return `${months} ${y}`;
}

/** Infer the rewards program for cards added before programs existed. */
export function programOf(a: Account): CardProgram | undefined {
  if (a.cardProgram) return a.cardProgram;
  const n = `${a.name} ${a.institution ?? ''}`.toLowerCase();
  if (n.includes('discover')) return 'discover_it';
  if (n.includes('savor')) return 'savor';
  if (n.includes('robinhood')) return 'robinhood_gold';
  if (n.includes('platinum') || n.includes('amex') || n.includes('american express')) return 'amex_platinum';
  return undefined;
}

export interface EarnOption {
  rate: number; // % back (points valued at 1¢)
  how: string; // where/how to buy to get this rate
  isPoints?: boolean;
  needsAction?: string; // something to do first, e.g. activate
  portal?: boolean; // only when booked through the issuer's own travel/ticket site
}

export function discoverBonusLeft(a: Account, q = quarterKey()): number {
  const spent = a.bonusSpendQuarter === q ? (a.bonusSpend ?? 0) : 0;
  return Math.max(0, DISCOVER_QUARTER_CAP - spent);
}

/** Every way a card can earn on a category, best first. */
export function earnOptions(card: Account, cat: SpendCategory, now = new Date()): EarnOption[] {
  const p = programOf(card);
  const opts: EarnOption[] = [];
  switch (p) {
    case 'robinhood_gold':
      if (cat === 'flights' || cat === 'hotels' || cat === 'car_rental')
        opts.push({ rate: 5, how: 'Book through the Robinhood travel portal', portal: true });
      opts.push({ rate: 3, how: cat === 'foreign' ? 'No foreign transaction fee' : 'Anywhere' });
      break;
    case 'savor':
      if (cat === 'entertainment') opts.push({ rate: 8, how: 'Tickets bought through Capital One Entertainment', portal: true });
      if (cat === 'hotels' || cat === 'car_rental') opts.push({ rate: 5, how: 'Book through Capital One Travel', portal: true });
      if (['dining', 'groceries', 'entertainment', 'streaming'].includes(cat))
        opts.push({ rate: 3, how: cat === 'groceries' ? 'Grocery stores (not Walmart, Target or warehouse clubs)' : 'Anywhere in this category' });
      opts.push({ rate: 1, how: 'Base rate' });
      break;
    case 'discover_it': {
      const q = quarterKey(now);
      const cal = DISCOVER_CALENDAR[q];
      if (cal?.categories.includes(cat)) {
        const left = discoverBonusLeft(card, q);
        if (left > 0) {
          opts.push({
            rate: 5,
            how: `This quarter's 5% category — ${Math.round(left).toLocaleString()} of $1,500 left`,
            needsAction: card.bonusActivatedQuarter === q ? undefined : `Activate ${quarterLabel(q)} 5% categories in the Discover app first`,
          });
        }
      }
      opts.push({ rate: 1, how: 'Base rate' });
      break;
    }
    case 'amex_platinum':
      if (cat === 'flights') opts.push({ rate: 5, how: 'Book directly with the airline or on Amex Travel (5x points)', isPoints: true });
      if (cat === 'hotels') opts.push({ rate: 5, how: 'Prepaid hotels on Amex Travel (5x points)', isPoints: true, portal: true });
      opts.push({ rate: 1, how: '1x points', isPoints: true });
      break;
    case 'flat':
      opts.push({ rate: card.flatRate ?? 1, how: 'Anywhere' });
      break;
    default:
      opts.push({ rate: 1, how: 'Set this card’s rewards program to rank it' });
  }
  return opts.sort((a, b) => b.rate - a.rate);
}

export interface Pick {
  card: Account;
  option: EarnOption; // best rate when you pay the merchant directly
  portalOption?: EarnOption; // better rate if booked through the issuer's site
  excluded?: string; // why it isn't counted for you
}

export interface Ranking {
  picks: Pick[];
  /** Best portal deal across your counted cards, if it beats the top direct pick. */
  tip?: { card: Account; option: EarnOption };
}

/**
 * Rank cards for a category by what they earn when you pay the merchant
 * directly. Deals that require booking through an issuer's portal are
 * returned separately as a tip. Cards where you're an authorized user earn
 * into the primary cardholder's account, so they rank last unless
 * includeAuthorizedUser is on.
 */
export function rankCards(cards: Account[], cat: SpendCategory, includeAuthorizedUser: boolean, now = new Date()): Ranking {
  const picks: Pick[] = cards.map(card => {
    const opts = earnOptions(card, cat, now);
    const option = opts.find(o => !o.portal) ?? opts[opts.length - 1];
    const portalOption = opts.find(o => o.portal && o.rate > option.rate);
    const excluded = card.authorizedUser && !includeAuthorizedUser
      ? 'Rewards go to the primary cardholder’s account'
      : undefined;
    return { card, option, portalOption, excluded };
  });
  picks.sort((a, b) => {
    if (!!a.excluded !== !!b.excluded) return a.excluded ? 1 : -1;
    if (b.option.rate !== a.option.rate) return b.option.rate - a.option.rate;
    // On ties prefer no activation step, then cash you keep (Robinhood).
    const step = (p: Pick) => (p.option.needsAction ? 1 : 0);
    if (step(a) !== step(b)) return step(a) - step(b);
    return (programOf(b.card) === 'robinhood_gold' ? 1 : 0) - (programOf(a.card) === 'robinhood_gold' ? 1 : 0);
  });
  const counted = picks.filter(p => !p.excluded);
  const topRate = counted[0]?.option.rate ?? 0;
  const tip = counted
    .filter(p => p.portalOption && p.portalOption.rate > topRate)
    .sort((a, b) => b.portalOption!.rate - a.portalOption!.rate)[0];
  return { picks, tip: tip ? { card: tip.card, option: tip.portalOption! } : undefined };
}
