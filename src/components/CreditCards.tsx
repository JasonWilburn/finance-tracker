import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Account, type CardProgram } from '../db';
import { fmt$, fmtShortDate, daysUntil } from '../utils/format';
import {
  CATEGORIES, PROGRAMS, DISCOVER_CALENDAR, DISCOVER_QUARTER_CAP,
  type SpendCategory, programOf, rankCards, quarterKey, nextQuarterKey, quarterLabel, discoverBonusLeft,
} from '../utils/cardRewards';
import { Plus, Pencil, Trash2, CreditCard, Sparkles, AlertCircle, Check } from 'lucide-react';

const emptyForm = {
  name: '', cardProgram: 'robinhood_gold' as CardProgram, last4: '', balance: '', creditLimit: '',
  rewardsBalance: '', paymentDueDate: '', autopay: true, authorizedUser: false, flatRate: '2', institution: '',
};

function CardBadge({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'gray' | 'green' | 'amber' | 'blue' }) {
  const tones = {
    gray: 'bg-gray-800 text-gray-400',
    green: 'bg-emerald-900/40 text-emerald-400',
    amber: 'bg-amber-900/40 text-amber-400',
    blue: 'bg-indigo-900/40 text-indigo-300',
  };
  return <span className={`text-[11px] px-2 py-0.5 rounded-full ${tones[tone]}`}>{children}</span>;
}

export default function CreditCards() {
  const cards = useLiveQuery(() => db.accounts.where('type').equals('credit_card').toArray(), []) ?? [];
  const [category, setCategory] = useState<SpendCategory>('dining');
  const [includeAU, setIncludeAU] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [form, setForm] = useState(emptyForm);

  const now = new Date();
  const q = quarterKey(now);
  const nextQ = nextQuarterKey(now);

  const own = cards.filter(c => !c.authorizedUser);
  const totalBalance = own.reduce((s, c) => s + Math.abs(c.balance), 0);
  const totalLimit = own.reduce((s, c) => s + (c.creditLimit ?? 0), 0);
  const utilization = totalLimit > 0 ? (totalBalance / totalLimit) * 100 : 0;
  const totalRewards = own.reduce((s, c) => s + (c.rewardsBalance ?? 0), 0);

  const { picks: ranked, tip } = rankCards(cards, category, includeAU, now);
  const cheatSheet = CATEGORIES.map(c => ({ cat: c, ...(() => { const r = rankCards(cards, c.id, includeAU, now); return { best: r.picks[0], tip: r.tip }; })() }));
  const discoverCards = cards.filter(c => programOf(c) === 'discover_it');

  function startAdd() {
    setEditing(null); setForm(emptyForm); setShowForm(true);
  }
  function startEdit(c: Account) {
    setEditing(c);
    setForm({
      name: c.name, cardProgram: programOf(c) ?? 'flat', last4: c.last4 ?? '',
      balance: String(Math.abs(c.balance)), creditLimit: c.creditLimit != null ? String(c.creditLimit) : '',
      rewardsBalance: c.rewardsBalance != null ? String(c.rewardsBalance) : '',
      paymentDueDate: c.paymentDueDate ?? '', autopay: c.autopay ?? false, authorizedUser: c.authorizedUser ?? false,
      flatRate: String(c.flatRate ?? 2), institution: c.institution ?? '',
    });
    setShowForm(true);
  }
  async function save() {
    if (!form.name) return;
    const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
    const data: Partial<Account> = {
      name: form.name,
      type: 'credit_card',
      // A card you're an authorized user on is the primary cardholder's debt, not yours.
      balance: form.authorizedUser ? 0 : -Math.abs(Number(form.balance) || 0),
      institution: form.institution || undefined,
      lastUpdated: new Date().toISOString().split('T')[0],
      cardProgram: form.cardProgram,
      last4: form.last4 || undefined,
      creditLimit: form.authorizedUser ? undefined : num(form.creditLimit),
      rewardsBalance: num(form.rewardsBalance),
      paymentDueDate: form.authorizedUser ? undefined : (form.paymentDueDate || undefined),
      autopay: form.autopay,
      authorizedUser: form.authorizedUser,
      flatRate: form.cardProgram === 'flat' ? num(form.flatRate) : undefined,
    };
    if (editing?.id) await db.accounts.update(editing.id, data);
    else await db.accounts.add(data as Account);
    setShowForm(false); setEditing(null);
  }
  async function del(c: Account) {
    if (confirm(`Delete ${c.name}?`)) await db.accounts.delete(c.id!);
  }
  async function setDiscover(c: Account, changes: Partial<Account>) {
    await db.accounts.update(c.id!, changes);
  }

  const top = ranked[0];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Credit Cards</h1>
          <p className="text-gray-500 text-sm">Balances, rewards, and which card to use for each purchase</p>
        </div>
        <button onClick={startAdd} className="btn-primary flex items-center gap-2"><Plus size={16}/> Add Card</button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total balance</div>
          <div className="text-2xl font-bold text-red-400">{fmt$(totalBalance)}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Utilization</div>
          <div className={`text-2xl font-bold ${utilization < 10 ? 'text-emerald-400' : utilization < 30 ? 'text-amber-400' : 'text-red-400'}`}>
            {totalLimit > 0 ? `${utilization.toFixed(0)}%` : '—'}
          </div>
          <div className="text-xs text-gray-500 mt-1">{totalLimit > 0 ? `of ${fmt$(totalLimit)} limit` : 'Add credit limits'}</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Rewards earned</div>
          <div className="text-2xl font-bold text-emerald-400">{fmt$(totalRewards)}</div>
          <div className="text-xs text-gray-500 mt-1">ready to redeem</div>
        </div>
        <div className="card text-center">
          <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Cards</div>
          <div className="text-2xl font-bold text-gray-100">{cards.length}</div>
          <div className="text-xs text-gray-500 mt-1">{cards.filter(c => c.authorizedUser).length} as authorized user</div>
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="card text-center py-10 text-gray-500 text-sm">
          <CreditCard className="mx-auto mb-3 text-gray-600" size={28}/>
          Add your cards to see which one to use for each purchase.
        </div>
      ) : (
        <>
          {/* Which card should I use? */}
          <div className="card space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-semibold text-gray-200 flex items-center gap-2"><Sparkles size={16} className="text-emerald-400"/> Which card should I use?</h2>
              {cards.some(c => c.authorizedUser) && (
                <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                  <input type="checkbox" checked={includeAU} onChange={e => setIncludeAU(e.target.checked)} className="accent-emerald-500"/>
                  Count authorized-user cards (their rewards go to the primary cardholder)
                </label>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map(c => (
                <button key={c.id} onClick={() => setCategory(c.id)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition-colors cursor-pointer
                    ${category === c.id ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-300 hover:border-gray-500'}`}>
                  {c.label}
                </button>
              ))}
            </div>

            {top && (
              <div className="rounded-xl border border-emerald-800 bg-emerald-950/30 p-4">
                <div className="text-xs text-emerald-400 uppercase tracking-wide mb-1">Use this card</div>
                <div className="flex items-baseline justify-between flex-wrap gap-2">
                  <div className="text-lg font-semibold text-gray-100">{top.card.name}{top.card.last4 ? ` ··${top.card.last4}` : ''}</div>
                  <div className="text-2xl font-bold text-emerald-400">{top.option.rate}%{top.option.isPoints ? ' in points' : ' back'}</div>
                </div>
                <div className="text-sm text-gray-400 mt-1">{top.option.how}</div>
                {top.option.needsAction && (
                  <div className="text-xs text-amber-400 mt-2 flex items-center gap-1.5"><AlertCircle size={13}/> {top.option.needsAction}</div>
                )}
              </div>
            )}
            {tip && (
              <div className="rounded-xl border border-indigo-900 bg-indigo-950/30 px-4 py-3 text-sm text-gray-300">
                <span className="text-indigo-300 font-medium">Booking ahead?</span> {tip.option.how} with your {tip.card.name} for <span className="text-indigo-300 font-semibold">{tip.option.rate}%{tip.option.isPoints ? ' in points' : ' back'}</span>.
              </div>
            )}

            <div className="space-y-1.5">
              {ranked.slice(1).map(p => (
                <div key={p.card.id} className={`flex items-center justify-between text-sm px-3 py-2 rounded-lg bg-gray-800/50 ${p.excluded ? 'opacity-60' : ''}`}>
                  <div className="min-w-0">
                    <div className="text-gray-300">{p.card.name}</div>
                    <div className="text-xs text-gray-500 truncate">{p.excluded ?? p.option.how}{p.option.needsAction && !p.excluded ? ` — ${p.option.needsAction}` : ''}</div>
                  </div>
                  <div className="text-gray-300 font-semibold flex-shrink-0 ml-3">{p.option.rate}%{p.option.isPoints ? ' pts' : ''}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Discover rotating categories */}
          {discoverCards.map(c => {
            const cal = DISCOVER_CALENDAR[q];
            const next = DISCOVER_CALENDAR[nextQ];
            const spent = c.bonusSpendQuarter === q ? (c.bonusSpend ?? 0) : 0;
            const pct = Math.min(100, (spent / DISCOVER_QUARTER_CAP) * 100);
            const activated = c.bonusActivatedQuarter === q;
            const nextActivated = c.bonusActivatedQuarter === nextQ;
            return (
              <div key={c.id} className="card space-y-3">
                <h2 className="font-semibold text-gray-200">{c.name}: 5% categories</h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-xs text-gray-500 uppercase tracking-wide">Now · {quarterLabel(q)}</div>
                    <div className="text-sm text-gray-200">{cal ? cal.label : 'Not loaded yet — check the Discover app'}</div>
                    {cal && (
                      <>
                        <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                          <input type="checkbox" className="accent-emerald-500" checked={activated}
                            onChange={e => setDiscover(c, { bonusActivatedQuarter: e.target.checked ? q : undefined })}/>
                          I activated this quarter
                        </label>
                        <div>
                          <div className="flex justify-between text-xs text-gray-400 mb-1">
                            <span>Spent in 5% categories</span>
                            <span>{fmt$(spent)} / {fmt$(DISCOVER_QUARTER_CAP)} · {fmt$(discoverBonusLeft(c, q))} left</span>
                          </div>
                          <div className="h-2 rounded-full bg-gray-800 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${pct}%` }}/></div>
                          <input className="input mt-2" type="number" placeholder="Update amount spent this quarter"
                            defaultValue={spent || ''} key={`${c.id}-${q}-${spent}`}
                            onBlur={e => setDiscover(c, { bonusSpendQuarter: q, bonusSpend: Number(e.target.value) || 0 })}/>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs text-gray-500 uppercase tracking-wide">Next · {quarterLabel(nextQ)}</div>
                    <div className="text-sm text-gray-200">{next ? next.label : 'Not announced yet'}</div>
                    {next && (
                      <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                        <input type="checkbox" className="accent-emerald-500" checked={nextActivated}
                          onChange={e => setDiscover(c, { bonusActivatedQuarter: e.target.checked ? nextQ : (activated ? q : undefined) })}/>
                        I activated next quarter already
                      </label>
                    )}
                    <div className="text-xs text-gray-500">Activation isn’t retroactive — turn it on in the Discover app before you spend.</div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Cheat sheet */}
          <div className="card">
            <h2 className="font-semibold text-gray-200 mb-3">Cheat sheet · {quarterLabel(q)}</h2>
            <div className="divide-y divide-gray-800">
              {cheatSheet.map(({ cat, best, tip: catTip }) => best && (
                <button key={cat.id} onClick={() => { setCategory(cat.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className="w-full flex items-center justify-between py-2 text-left hover:bg-gray-800/40 px-2 rounded cursor-pointer">
                  <span className="text-sm text-gray-400">{cat.label}</span>
                  <span className="text-sm text-gray-200 text-right">
                    {best.card.name} <span className="text-emerald-400 font-semibold ml-1">{best.option.rate}%</span>
                    {best.option.needsAction && <AlertCircle size={12} className="inline ml-1 text-amber-400"/>}
                    {catTip && <span className="block text-[11px] text-indigo-300">{catTip.option.rate}% if you {catTip.option.how.charAt(0).toLowerCase() + catTip.option.how.slice(1)}</span>}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map(c => {
          const program = programOf(c);
          const bal = Math.abs(c.balance);
          const util = c.creditLimit ? (bal / c.creditLimit) * 100 : null;
          const due = c.paymentDueDate ? daysUntil(c.paymentDueDate) : null;
          return (
            <div key={c.id} className="card space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-gray-100">{c.name}{c.last4 ? <span className="text-gray-500 font-normal"> ··{c.last4}</span> : null}</div>
                  <div className="text-xs text-gray-500">{program ? PROGRAMS[program].label : 'Rewards program not set'}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => startEdit(c)} className="p-1 text-gray-500 hover:text-gray-300 cursor-pointer"><Pencil size={13}/></button>
                  <button onClick={() => del(c)} className="p-1 text-gray-500 hover:text-red-400 cursor-pointer"><Trash2 size={13}/></button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {c.authorizedUser && <CardBadge tone="blue">Authorized user</CardBadge>}
                {c.autopay && !c.authorizedUser && <CardBadge tone="green"><Check size={10} className="inline mr-0.5"/>Autopay on</CardBadge>}
                {due != null && <CardBadge tone={due <= 5 ? 'amber' : 'gray'}>Due {fmtShortDate(c.paymentDueDate!)}{due >= 0 ? ` · ${due}d` : ''}</CardBadge>}
              </div>
              {!c.authorizedUser && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><div className="text-[11px] text-gray-500">Balance</div><div className="text-sm font-semibold text-red-400">{fmt$(bal)}</div></div>
                  <div><div className="text-[11px] text-gray-500">Available</div><div className="text-sm font-semibold text-gray-200">{c.creditLimit ? fmt$(c.creditLimit - bal) : '—'}</div></div>
                  <div><div className="text-[11px] text-gray-500">Rewards</div><div className="text-sm font-semibold text-emerald-400">{c.rewardsBalance != null ? fmt$(c.rewardsBalance) : '—'}</div></div>
                </div>
              )}
              {util != null && (
                <div>
                  <div className="h-1.5 rounded-full bg-gray-800 overflow-hidden">
                    <div className={`h-full ${util < 10 ? 'bg-emerald-500' : util < 30 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.min(100, util)}%` }}/>
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1">{util.toFixed(0)}% of {fmt$(c.creditLimit!)} limit used</div>
                </div>
              )}
              {program && <div className="text-xs text-gray-500">{PROGRAMS[program].summary}</div>}
            </div>
          );
        })}
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setShowForm(false)}>
          <div className="card w-full max-w-md max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold text-gray-100 mb-4">{editing ? 'Edit Card' : 'Add Card'}</h2>
            <div className="space-y-3">
              <div>
                <label className="label">Card name</label>
                <input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Discover it"/>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="label">Rewards program</label>
                  <select className="input" value={form.cardProgram} onChange={e => setForm({ ...form, cardProgram: e.target.value as CardProgram })}>
                    {(Object.keys(PROGRAMS) as CardProgram[]).map(p => <option key={p} value={p}>{PROGRAMS[p].label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Last 4</label>
                  <input className="input" maxLength={4} value={form.last4} onChange={e => setForm({ ...form, last4: e.target.value.replace(/\D/g, '') })} placeholder="1234"/>
                </div>
              </div>
              {form.cardProgram === 'flat' && (
                <div>
                  <label className="label">% back on everything</label>
                  <input className="input" type="number" value={form.flatRate} onChange={e => setForm({ ...form, flatRate: e.target.value })}/>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                <input type="checkbox" className="accent-emerald-500" checked={form.authorizedUser} onChange={e => setForm({ ...form, authorizedUser: e.target.checked })}/>
                I’m an authorized user (someone else owns the account)
              </label>
              {!form.authorizedUser && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label">Current balance ($)</label>
                      <input className="input" type="number" value={form.balance} onChange={e => setForm({ ...form, balance: e.target.value })} placeholder="0.00"/>
                    </div>
                    <div>
                      <label className="label">Credit limit ($)</label>
                      <input className="input" type="number" value={form.creditLimit} onChange={e => setForm({ ...form, creditLimit: e.target.value })} placeholder="optional"/>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label">Payment due</label>
                      <input className="input" type="date" value={form.paymentDueDate} onChange={e => setForm({ ...form, paymentDueDate: e.target.value })}/>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                        <input type="checkbox" className="accent-emerald-500" checked={form.autopay} onChange={e => setForm({ ...form, autopay: e.target.checked })}/>
                        Autopay on
                      </label>
                    </div>
                  </div>
                </>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label">Rewards balance ($)</label>
                  <input className="input" type="number" value={form.rewardsBalance} onChange={e => setForm({ ...form, rewardsBalance: e.target.value })} placeholder="optional"/>
                </div>
                <div>
                  <label className="label">Issuer</label>
                  <input className="input" value={form.institution} onChange={e => setForm({ ...form, institution: e.target.value })} placeholder="e.g. Capital One"/>
                </div>
              </div>
              <div className="flex gap-2 justify-end pt-1">
                <button className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button className="btn-primary" onClick={save}>Save</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
