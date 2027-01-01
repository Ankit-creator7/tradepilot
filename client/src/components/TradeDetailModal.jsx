import React, { useState, useEffect } from 'react';

const COMMON_TAGS = [
  'Followed Plan',
  'Stop Loss Respected',
  'FOMO Entry',
  'Overleveraged',
  'Exited Too Early',
  'Greed / No Exit',
  'Revenge Trade',
  'Hero-Zero',
  'Breakout Setup',
  'CPR Support/Resistance',
];

export default function TradeDetailModal({ trade, isOpen, onClose, onUpdateTrade, onDeleteTrade }) {
  const [notes, setNotes] = useState(trade?.notes || '');
  const [tradePlan, setTradePlan] = useState(trade?.tradePlan || '');
  const [exitPriceInput, setExitPriceInput] = useState(
    trade?.avgExitPaise ? (trade.avgExitPaise / 100).toFixed(2) : ''
  );
  const [tags, setTags] = useState(trade?.tags || []);
  const [strategyId, setStrategyId] = useState(
    trade?.strategyId?._id || (typeof trade?.strategyId === 'string' ? trade.strategyId : '')
  );
  const [strategies, setStrategies] = useState([]);
  const [newStrategyName, setNewStrategyName] = useState('');
  const [isCreatingStrategy, setIsCreatingStrategy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen || !trade) return;
    setNotes(trade.notes || '');
    setTradePlan(trade.tradePlan || '');
    setExitPriceInput(trade.avgExitPaise ? (trade.avgExitPaise / 100).toFixed(2) : '');
    setTags(trade.tags || []);
    setStrategyId(
      trade.strategyId?._id || (typeof trade.strategyId === 'string' ? trade.strategyId : '')
    );
    setSavedSuccess(false);
    fetchStrategies();
  }, [isOpen, trade]);

  if (!isOpen || !trade) return null;

  async function fetchStrategies() {
    try {
      const res = await fetch('/api/strategies', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setStrategies(data.strategies || []);
      }
    } catch (err) {
      console.error('Failed to fetch strategies:', err);
    }
  }

  async function handleCreateStrategy(e) {
    e.preventDefault();
    if (!newStrategyName.trim()) return;

    try {
      const res = await fetch('/api/strategies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newStrategyName.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setStrategies([...strategies, data.strategy]);
        setStrategyId(data.strategy._id);
        setNewStrategyName('');
        setIsCreatingStrategy(false);
      }
    } catch (err) {
      console.error('Failed to create strategy:', err);
    }
  }

  function toggleTag(tag) {
    if (tags.includes(tag)) {
      setTags(tags.filter((t) => t !== tag));
    } else {
      setTags([...tags, tag]);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setSavedSuccess(false);

    try {
      const payload = { notes, tags, strategyId, tradePlan };
      const initialExitStr = trade.avgExitPaise ? (trade.avgExitPaise / 100).toFixed(2) : '';
      if (exitPriceInput !== '' && !isNaN(Number(exitPriceInput))) {
        const formattedInput = Number(exitPriceInput).toFixed(2);
        if (trade.status !== 'CLOSED' || formattedInput !== initialExitStr) {
          payload.exitPrice = Number(exitPriceInput);
        }
      }

      const res = await fetch(`/api/trades/${trade._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        setSavedSuccess(true);
        if (onUpdateTrade) {
          onUpdateTrade(data.trade);
        }
      }
    } catch (err) {
      console.error('Failed to update trade:', err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Are you sure you want to delete this trade (${trade.rawSymbol})?`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/trades/${trade._id}`, { method: 'DELETE' });
      if (res.ok) {
        if (onDeleteTrade) onDeleteTrade(trade._id);
        onClose();
      }
    } catch (err) {
      console.error('Failed to delete trade:', err);
    } finally {
      setDeleting(false);
    }
  }

  function formatPaise(paise) {
    if (paise === undefined || paise === null) return '—';
    const isNegative = paise < 0;
    const formatted = (Math.abs(paise) / 100).toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
    });
    return isNegative ? `-${formatted}` : formatted;
  }

  function formatDate(d) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-2xl text-slate-900 dark:text-gray-100 flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 px-4 sm:px-6 py-3.5 sm:py-4 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                  trade.direction === 'LONG'
                    ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                    : 'bg-rose-500/15 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'
                }`}
              >
                {trade.direction}
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{trade.rawSymbol}</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
              Executed on {formatDate(trade.enteredAt)} • {trade.exchange}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white text-xl leading-none"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6">
          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-gray-500 font-medium">Quantity</span>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{trade.exitQty || trade.entryQty}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-gray-500 font-medium">Avg Entry</span>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{formatPaise(trade.avgEntryPaise)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-gray-500 font-medium">Avg Exit</span>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{formatPaise(trade.avgExitPaise)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-gray-500 font-medium">Net P&L</span>
              <p
                className={`mt-1 text-sm font-bold ${
                  trade.netPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatPaise(trade.netPnlPaise)}
              </p>
            </div>
          </div>

          {/* Log Trade Exit / Complete Trade Card */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/5 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <span>⚡</span>
                  {trade.status === 'CLOSED' ? 'Exit Execution Recorded' : 'Log Trade Exit & Realize P&L'}
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5">
                  {trade.status === 'CLOSED'
                    ? 'This trade is closed. You can edit the exit price below to recalculate.'
                    : 'Exited this position? Enter your exit price to calculate your realized P&L.'}
                </p>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                  trade.status === 'CLOSED'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                    : 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-400'
                }`}
              >
                {trade.status}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300 mb-1">
                  Exit Price (₹)
                </label>
                <input
                  type="number"
                  step="0.05"
                  placeholder="e.g. 185.00"
                  value={exitPriceInput}
                  onChange={(e) => setExitPriceInput(e.target.value)}
                  className="w-full rounded-xl border border-emerald-500/40 bg-white dark:bg-gray-950 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {exitPriceInput && !isNaN(Number(exitPriceInput)) && (
                <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-950/80 p-2.5 flex flex-col justify-center">
                  <span className="text-[10px] text-slate-500 dark:text-gray-400 uppercase tracking-wider">Estimated P&L Preview</span>
                  {(() => {
                    const entryVal = trade.avgEntryPaise || trade.plannedEntryPaise || 0;
                    const exitVal = Math.round(Number(exitPriceInput) * 100);
                    const qty = trade.exitQty || trade.entryQty || 1;
                    const isLong = trade.direction === 'LONG';
                    const estGross = isLong ? (exitVal - entryVal) * qty : (entryVal - exitVal) * qty;
                    const isProfit = estGross >= 0;
                    return (
                      <span className={`text-sm font-bold ${isProfit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {isProfit ? '+' : ''}{formatPaise(estGross)}
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* Charges Itemized Breakdown */}
          <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950/60 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400 mb-2">
              Financial Breakdown
            </h4>
            <div className="flex justify-between text-xs py-1 border-b border-slate-200 dark:border-gray-800/60">
              <span className="text-slate-600 dark:text-gray-400">Gross Realized P&L</span>
              <span className={`font-semibold ${trade.grossPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {formatPaise(trade.grossPnlPaise)}
              </span>
            </div>
            <div className="flex justify-between text-xs py-1 border-b border-slate-200 dark:border-gray-800/60">
              <span className="text-slate-600 dark:text-gray-400">Total Regulatory Charges</span>
              <span className="font-semibold text-rose-600 dark:text-rose-400">{formatPaise(trade.chargesPaise)}</span>
            </div>

            {/* Itemized Taxes & Fees */}
            {trade.chargesBreakdown && (
              <div className="my-2 py-1.5 border-b border-slate-200 dark:border-gray-800/40 space-y-1 text-[11px] text-slate-500 dark:text-gray-400 pl-2">
                <div className="flex justify-between">
                  <span>• Brokerage (Buy + Sell Orders)</span>
                  <span className="text-slate-700 dark:text-gray-300">{formatPaise(trade.chargesBreakdown.brokeragePaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>• STT (Securities Transaction Tax on Sell)</span>
                  <span className="text-slate-700 dark:text-gray-300">{formatPaise(trade.chargesBreakdown.sttPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>• Exchange Txn Fee (NSE)</span>
                  <span className="text-slate-700 dark:text-gray-300">{formatPaise(trade.chargesBreakdown.exchangeTxnPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>• GST (18% on Brokerage & Txn)</span>
                  <span className="text-slate-700 dark:text-gray-300">{formatPaise(trade.chargesBreakdown.gstPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>• Stamp Duty & SEBI Turnover</span>
                  <span className="text-slate-700 dark:text-gray-300">
                    {formatPaise((trade.chargesBreakdown.stampDutyPaise || 0) + (trade.chargesBreakdown.sebiPaise || 0))}
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-between text-xs pt-1.5 font-bold">
              <span className="text-slate-800 dark:text-gray-300">Net Realized P&L</span>
              <span className={trade.netPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                {formatPaise(trade.netPnlPaise)}
              </span>
            </div>
          </div>

          {/* Strategy Setup Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400">
                Strategy Setup
              </label>
              <button
                type="button"
                onClick={() => setIsCreatingStrategy(!isCreatingStrategy)}
                className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 dark:hover:text-emerald-300 font-medium"
              >
                {isCreatingStrategy ? 'Cancel' : '+ New Strategy'}
              </button>
            </div>

            {isCreatingStrategy && (
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  placeholder="e.g. 15-min CPR Breakout"
                  value={newStrategyName}
                  onChange={(e) => setNewStrategyName(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateStrategy}
                  className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 dark:hover:bg-emerald-600"
                >
                  Add
                </button>
              </div>
            )}

            <select
              value={strategyId}
              onChange={(e) => setStrategyId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-slate-800 dark:text-gray-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">No Strategy Tagged</option>
              {trade?.strategyId?._id &&
                !strategies.some((s) => String(s._id) === String(trade.strategyId._id)) && (
                  <option value={trade.strategyId._id}>
                    {trade.strategyId.name || 'Assigned Strategy'}
                  </option>
                )}
              {strategies.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Tags / Psychology Badges */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400 mb-2">
              Psychology & Rule Tags
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_TAGS.map((tag) => {
                const isSelected = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                      isSelected
                        ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                        : 'bg-slate-200 dark:bg-gray-800 text-slate-700 dark:text-gray-400 hover:bg-slate-300 dark:hover:bg-gray-700 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Planned Risk Parameters (if set) */}
          {(trade.plannedEntryPaise || trade.stopLossPaise || trade.targetPaise) && (
            <div className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400 mb-2">
                Planned Risk Parameters
              </h4>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-gray-500 block text-[10px]">Planned Entry</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {trade.plannedEntryPaise ? formatPaise(trade.plannedEntryPaise) : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-gray-500 block text-[10px]">Stop Loss</span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    {trade.stopLossPaise ? formatPaise(trade.stopLossPaise) : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-gray-500 block text-[10px]">Target</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {trade.targetPaise ? formatPaise(trade.targetPaise) : '—'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Pre-Trade Plan & Setup Thesis */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400 mb-1">
              Pre-Trade Plan & Setup Thesis
            </label>
            <p className="text-[10px] text-slate-500 dark:text-gray-500 mb-1.5">
              What was your plan to enter this trade? Why this setup and trigger?
            </p>
            <textarea
              rows="3"
              value={tradePlan}
              onChange={(e) => setTradePlan(e.target.value)}
              placeholder="e.g. 15m breakout above day high, waiting for pullback to CPR. Target 1:2.5, strict SL below swing low."
              className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-3 text-xs text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Post-Trade Execution Review & Notes */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400 mb-1">
              Post-Trade Execution Review
            </label>
            <p className="text-[10px] text-slate-500 dark:text-gray-500 mb-1.5">
              Did you follow your plan? What went right or wrong during execution?
            </p>
            <textarea
              rows="3"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Followed plan, stayed patient through chop, trailed SL according to rules."
              className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-3 text-xs text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-gray-800 px-4 sm:px-6 py-3.5 sm:py-4 pb-safe bg-slate-50 dark:bg-gray-950/60 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition flex items-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              {deleting ? 'Deleting...' : 'Delete Trade'}
            </button>
            {savedSuccess && (
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">✓ Changes saved</span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-gray-800 px-4 py-2 text-xs text-slate-600 dark:text-gray-400 hover:bg-slate-200 dark:hover:bg-gray-800 hover:text-slate-900 dark:hover:text-white"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 dark:hover:bg-emerald-600 disabled:opacity-50"
            >
              {saving ? 'Saving...' : (exitPriceInput && trade.status !== 'CLOSED' ? 'Save & Close Trade' : 'Save Changes')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
