import { useRef, useState } from 'react';
import { db } from '../db';
import { parseImportFile, dedupeTransactions, type ParsedTransaction, type ParsedInvestment } from '../utils/csvImport';
import { runFullAnalysis, type AnalysisResult } from '../utils/autoAnalyze';
import { fmt$, fmtDate } from '../utils/format';
import { Upload, CheckCircle, AlertCircle, X, FileText, Loader } from 'lucide-react';

const CATEGORIES = ['Salary','Freelance','Bonus','Groceries','Dining','Housing','Transportation',
  'Subscriptions','Health','Shopping','Utilities','Entertainment','Travel','Education','Investment','Transfer','Other'];

type Step = 'drop' | 'preview' | 'done';

interface Props {
  onClose: () => void;
  onImported: () => void;
}

export default function ImportModal({ onClose, onImported }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('drop');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [institution, setInstitution] = useState('');
  const [kind, setKind] = useState<'transactions' | 'investments'>('transactions');
  const [txRows, setTxRows] = useState<ParsedTransaction[]>([]);
  const [invRows, setInvRows] = useState<ParsedInvestment[]>([]);
  const [dupeCount, setDupeCount] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [importedCount, setImportedCount] = useState(0);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);

  async function processFile(file: File) {
    setLoading(true);
    setError('');
    try {
      const text = await file.text();
      const result = parseImportFile(text);

      if (result.kind === 'error') {
        setError(result.message);
        setLoading(false);
        return;
      }

      setInstitution(result.institution);
      setKind(result.kind);

      if (result.kind === 'investments') {
        setInvRows(result.rows);
        setSelected(new Set(result.rows.map((_, i) => i)));
        setStep('preview');
      } else {
        const existing = await db.transactions.toArray();
        const { newRows, dupeCount } = dedupeTransactions(result.rows, existing);
        setTxRows(newRows);
        setDupeCount(dupeCount);
        setSelected(new Set(newRows.map((_, i) => i)));
        setStep('preview');
      }
    } catch (e) {
      setError(`Failed to read file: ${e instanceof Error ? e.message : String(e)}`);
    }
    setLoading(false);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  }

  function toggleRow(i: number) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  }

  function toggleAll() {
    const total = kind === 'transactions' ? txRows.length : invRows.length;
    setSelected(prev => prev.size === total ? new Set() : new Set(Array.from({ length: total }, (_, i) => i)));
  }

  function updateTxCategory(i: number, cat: string) {
    setTxRows(prev => prev.map((r, idx) => idx === i ? { ...r, category: cat } : r));
  }

  async function commitImport() {
    setLoading(true);
    try {
      if (kind === 'transactions') {
        const toAdd = txRows.filter((_, i) => selected.has(i));
        await db.transactions.bulkAdd(toAdd);
        setImportedCount(toAdd.length);
        const month = new Date().toISOString().slice(0, 7);
        const result = await runFullAnalysis(month);
        setAnalysis(result);
      } else {
        const toAdd = invRows.filter((_, i) => selected.has(i));
        // Upsert by symbol: update if exists, add if not
        for (const inv of toAdd) {
          const existing = await db.investments.where('symbol').equals(inv.symbol).first();
          if (existing?.id) await db.investments.update(existing.id, inv);
          else await db.investments.add(inv);
        }
        setImportedCount(toAdd.length);
      }
      setStep('done');
      onImported();
    } catch (e) {
      setError(`Import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    setLoading(false);
  }

  const total = kind === 'transactions' ? txRows.length : invRows.length;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
          <div>
            <h2 className="font-semibold text-gray-100 text-lg">Import CSV</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Supports Rocket Money · Discover · Charles Schwab · Cash App · USAA
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-500 hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-800">
            <X size={18}/>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">

          {/* STEP: DROP */}
          {step === 'drop' && (
            <div className="p-6 space-y-6">
              <div
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => fileRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors
                  ${dragging ? 'border-emerald-500 bg-emerald-900/10' : 'border-gray-700 hover:border-gray-600 hover:bg-gray-800/30'}`}
              >
                {loading ? (
                  <Loader size={32} className="mx-auto mb-3 text-emerald-400 animate-spin"/>
                ) : (
                  <Upload size={32} className="mx-auto mb-3 text-gray-500"/>
                )}
                <p className="text-gray-300 font-medium mb-1">
                  {loading ? 'Reading file…' : 'Drop your CSV here or click to browse'}
                </p>
                <p className="text-gray-600 text-sm">Accepts .csv files exported from any supported institution</p>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={onFileChange}/>
              </div>

              {error && (
                <div className="flex items-start gap-3 bg-red-950/40 border border-red-900/50 rounded-xl p-4">
                  <AlertCircle size={16} className="text-red-400 mt-0.5 flex-shrink-0"/>
                  <div>
                    <div className="text-red-300 text-sm font-medium">Could not parse file</div>
                    <div className="text-red-400/70 text-xs mt-1">{error}</div>
                  </div>
                </div>
              )}

              {/* Institution guides */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { name: 'Rocket Money', path: 'Settings → Export Data → Transactions CSV', icon: '🚀' },
                  { name: 'Discover', path: 'Account Center → Download Activity → CSV', icon: '🔵' },
                  { name: 'Charles Schwab', path: 'Accounts → History → Export → CSV\n(or Positions → Export for holdings)', icon: '📈' },
                  { name: 'Cash App', path: 'Profile → Documents → Account Statements → CSV', icon: '💚' },
                  { name: 'USAA', path: 'Account → Transactions → Download → CSV', icon: '🛡️' },
                ].map(inst => (
                  <div key={inst.name} className="bg-gray-800/40 rounded-lg p-3 flex items-start gap-3">
                    <span className="text-lg">{inst.icon}</span>
                    <div>
                      <div className="text-sm font-medium text-gray-300">{inst.name}</div>
                      <div className="text-xs text-gray-500 whitespace-pre-line mt-0.5">{inst.path}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP: PREVIEW */}
          {step === 'preview' && (
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <FileText size={18} className="text-emerald-400"/>
                  <div>
                    <div className="font-medium text-gray-200">{institution}</div>
                    <div className="text-xs text-gray-500">
                      {total} {kind === 'transactions' ? 'transactions' : 'holdings'} found
                      {dupeCount > 0 && ` · ${dupeCount} duplicates skipped`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400">{selected.size} / {total} selected</span>
                  <button onClick={toggleAll} className="btn-secondary text-xs py-1">
                    {selected.size === total ? 'Deselect all' : 'Select all'}
                  </button>
                </div>
              </div>

              {dupeCount > 0 && (
                <div className="flex items-center gap-2 bg-yellow-950/30 border border-yellow-900/40 rounded-lg px-4 py-2 text-sm text-yellow-400">
                  <AlertCircle size={14}/>
                  {dupeCount} duplicate{dupeCount !== 1 ? 's' : ''} already in your history — automatically excluded.
                </div>
              )}

              {error && (
                <div className="bg-red-950/40 border border-red-900/50 rounded-lg px-4 py-2 text-sm text-red-300">{error}</div>
              )}

              {/* Transactions table */}
              {kind === 'transactions' && txRows.length > 0 && (
                <div className="border border-gray-800 rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-800/60 text-left">
                        <th className="px-3 py-2.5 w-10">
                          <input type="checkbox" checked={selected.size === total} onChange={toggleAll} className="rounded accent-emerald-500"/>
                        </th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium">Date</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium">Description</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium">Category</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {txRows.map((t, i) => (
                        <tr key={i} className={`border-t border-gray-800 transition-colors ${!selected.has(i) ? 'opacity-40' : 'hover:bg-gray-800/30'}`}>
                          <td className="px-3 py-2">
                            <input type="checkbox" checked={selected.has(i)} onChange={() => toggleRow(i)} className="rounded accent-emerald-500"/>
                          </td>
                          <td className="px-3 py-2 text-gray-400 whitespace-nowrap">{fmtDate(t.date)}</td>
                          <td className="px-3 py-2 text-gray-200 max-w-[200px] truncate" title={t.description}>{t.description}</td>
                          <td className="px-3 py-2">
                            <select
                              value={t.category}
                              onChange={e => updateTxCategory(i, e.target.value)}
                              className="bg-gray-800 border border-gray-700 rounded px-2 py-0.5 text-xs text-gray-300 focus:outline-none focus:border-emerald-500"
                            >
                              {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                            </select>
                          </td>
                          <td className={`px-3 py-2 text-right font-medium whitespace-nowrap ${t.amount > 0 ? 'text-emerald-400' : 'text-gray-300'}`}>
                            {t.amount > 0 ? '+' : ''}{fmt$(t.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Holdings table */}
              {kind === 'investments' && invRows.length > 0 && (
                <div className="border border-gray-800 rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-800/60 text-left">
                        <th className="px-3 py-2.5 w-10">
                          <input type="checkbox" checked={selected.size === total} onChange={toggleAll} className="rounded accent-emerald-500"/>
                        </th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium">Symbol</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium">Name</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium">Type</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium text-right">Shares</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium text-right">Cost Basis</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium text-right">Current Price</th>
                        <th className="px-3 py-2.5 text-xs text-gray-400 font-medium text-right">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invRows.map((inv, i) => (
                        <tr key={i} className={`border-t border-gray-800 transition-colors ${!selected.has(i) ? 'opacity-40' : 'hover:bg-gray-800/30'}`}>
                          <td className="px-3 py-2">
                            <input type="checkbox" checked={selected.has(i)} onChange={() => toggleRow(i)} className="rounded accent-emerald-500"/>
                          </td>
                          <td className="px-3 py-2 font-bold text-emerald-400">{inv.symbol}</td>
                          <td className="px-3 py-2 text-gray-300 max-w-[180px] truncate" title={inv.name}>{inv.name}</td>
                          <td className="px-3 py-2">
                            <span className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">{inv.type}</span>
                          </td>
                          <td className="px-3 py-2 text-right text-gray-300">{inv.shares.toFixed(4)}</td>
                          <td className="px-3 py-2 text-right text-gray-400">{fmt$(inv.costBasis)}</td>
                          <td className="px-3 py-2 text-right text-gray-300">{fmt$(inv.currentPrice)}</td>
                          <td className="px-3 py-2 text-right font-medium text-gray-200">{fmt$(inv.shares * inv.currentPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {total === 0 && (
                <div className="text-center text-gray-500 py-8">No new rows to import.</div>
              )}
            </div>
          )}

          {/* STEP: DONE */}
          {step === 'done' && (
            <div className="p-10 text-center space-y-6">
              <CheckCircle size={48} className="mx-auto text-emerald-400"/>
              <div>
                <div className="text-xl font-bold text-gray-100 mb-1">Import complete!</div>
                <div className="text-gray-400 text-sm">
                  {importedCount} {kind === 'transactions' ? 'transactions' : 'holdings'} imported from {institution}
                  {dupeCount > 0 && ` · ${dupeCount} duplicate${dupeCount !== 1 ? 's' : ''} skipped`}
                </div>
              </div>
              {analysis && kind === 'transactions' && (
                <div className="grid grid-cols-3 gap-3 max-w-sm mx-auto">
                  <div className="bg-gray-800/60 rounded-xl p-3">
                    <div className="text-2xl font-bold text-emerald-400">{analysis.categorized}</div>
                    <div className="text-xs text-gray-400 mt-0.5">transactions categorized</div>
                  </div>
                  <div className="bg-gray-800/60 rounded-xl p-3">
                    <div className="text-2xl font-bold text-purple-400">{analysis.subscriptionsAdded}</div>
                    <div className="text-xs text-gray-400 mt-0.5">subscriptions detected</div>
                  </div>
                  <div className="bg-gray-800/60 rounded-xl p-3">
                    <div className="text-2xl font-bold text-blue-400">{analysis.budgetCategoriesAdded}</div>
                    <div className="text-xs text-gray-400 mt-0.5">budget categories created</div>
                  </div>
                </div>
              )}
              {analysis && kind === 'transactions' && (analysis.subscriptionsAdded > 0 || analysis.budgetCategoriesAdded > 0) && (
                <div className="text-xs text-gray-500">
                  Check the <span className="text-purple-400">Subscriptions</span> and <span className="text-blue-400">Budget</span> tabs to review what was detected.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-800 flex items-center justify-between gap-3">
          {step === 'drop' && (
            <>
              <span className="text-xs text-gray-600">Files are processed locally — never uploaded anywhere.</span>
              <button onClick={onClose} className="btn-secondary">Cancel</button>
            </>
          )}
          {step === 'preview' && (
            <>
              <button onClick={() => { setStep('drop'); setError(''); setTxRows([]); setInvRows([]); }} className="btn-secondary">
                ← Back
              </button>
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-500">{selected.size} {kind === 'transactions' ? 'transactions' : 'holdings'} will be imported</span>
                <button
                  onClick={commitImport}
                  disabled={selected.size === 0 || loading}
                  className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {loading && <Loader size={14} className="animate-spin"/>}
                  Import {selected.size} {kind === 'transactions' ? 'transactions' : 'holdings'}
                </button>
              </div>
            </>
          )}
          {step === 'done' && (
            <div className="flex gap-3 ml-auto">
              <button onClick={() => { setStep('drop'); setTxRows([]); setInvRows([]); setDupeCount(0); setError(''); setAnalysis(null); }} className="btn-secondary">
                Import another file
              </button>
              <button onClick={onClose} className="btn-primary">Done</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
