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

export default function TradeDetailModal({ trade, isOpen, onClose, onUpdateTrade }) {
  if (!isOpen || !trade) return null;

  const [notes, setNotes] = useState(trade.notes || '');
  const [tags, setTags] = useState(trade.tags || []);
  const [strategyId, setStrategyId] = useState(trade.strategyId?._id || trade.strategyId || '');
  const [strategies, setStrategies] = useState([]);
  const [newStrategyName, setNewStrategyName] = useState('');
  const [isCreatingStrategy, setIsCreatingStrategy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    setNotes(trade.notes || '');
    setTags(trade.tags || []);
    setStrategyId(trade.strategyId?._id || trade.strategyId || '');
    setSavedSuccess(false);
    fetchStrategies();
  }, [trade]);

  async function fetchStrategies() {
    try {
      const res = await fetch('/api/strategies');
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
      const res = await fetch(`/api/trades/${trade._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes, tags, strategyId }),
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-gray-800 bg-gray-900 shadow-2xl text-gray-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-800 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                  trade.direction === 'LONG'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-rose-500/20 text-rose-400'
                }`}
              >
                {trade.direction}
              </span>
              <h3 className="text-base font-bold text-white">{trade.rawSymbol}</h3>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Executed on {formatDate(trade.enteredAt)} • {trade.exchange}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-xl leading-none"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-gray-500 font-medium">Quantity</span>
              <p className="mt-1 text-sm font-semibold text-white">{trade.exitQty || trade.entryQty}</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-gray-500 font-medium">Avg Entry</span>
              <p className="mt-1 text-sm font-semibold text-white">{formatPaise(trade.avgEntryPaise)}</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-gray-500 font-medium">Avg Exit</span>
              <p className="mt-1 text-sm font-semibold text-white">{formatPaise(trade.avgExitPaise)}</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-3">
              <span className="text-[10px] uppercase tracking-wider text-gray-500 font-medium">Net P&L</span>
              <p
                className={`mt-1 text-sm font-bold ${
                  trade.netPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {formatPaise(trade.netPnlPaise)}
              </p>
            </div>
          </div>

          {/* Charges Itemized Breakdown */}
          <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Financial Breakdown
            </h4>
            <div className="flex justify-between text-xs py-1 border-b border-gray-800/60">
              <span className="text-gray-400">Gross Realized P&L</span>
              <span className={`font-semibold ${trade.grossPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {formatPaise(trade.grossPnlPaise)}
              </span>
            </div>
            <div className="flex justify-between text-xs py-1 border-b border-gray-800/60">
              <span className="text-gray-400">Total Regulatory Charges</span>
              <span className="font-semibold text-rose-400">{formatPaise(trade.chargesPaise)}</span>
            </div>
            <div className="flex justify-between text-xs pt-1.5 font-bold">
              <span className="text-gray-300">Net Realized P&L</span>
              <span className={trade.netPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'}>
                {formatPaise(trade.netPnlPaise)}
              </span>
            </div>
          </div>

          {/* Strategy Setup Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Strategy Setup
              </label>
              <button
                type="button"
                onClick={() => setIsCreatingStrategy(!isCreatingStrategy)}
                className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium"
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
                  className="flex-1 rounded-lg border border-gray-800 bg-gray-950 px-3 py-1.5 text-xs text-white placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateStrategy}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  Add
                </button>
              </div>
            )}

            <select
              value={strategyId}
              onChange={(e) => setStrategyId(e.target.value)}
              className="w-full rounded-xl border border-gray-800 bg-gray-950 px-3 py-2 text-xs text-gray-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">No Strategy Tagged</option>
              {strategies.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Tags / Psychology Badges */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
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
                        ? 'bg-emerald-500 text-white'
                        : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-gray-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Journal Thesis & Notes */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Trade Notes & Thesis
            </label>
            <textarea
              rows="4"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What was your setup? Why did you enter and exit? Did you follow your risk management plan?"
              className="w-full rounded-xl border border-gray-800 bg-gray-950 p-3 text-xs text-gray-100 placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-gray-800 px-6 py-4 bg-gray-950/40">
          <div>
            {savedSuccess && (
              <span className="text-xs text-emerald-400 font-medium">✓ Notes and tags saved</span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-800 px-4 py-2 text-xs text-gray-400 hover:bg-gray-800 hover:text-white"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Notes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
