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
  'Trend Continuation',
  'Mean Reversion',
];

export default function CreateTradeModal({ isOpen, onClose, onTradeCreated }) {
  const [status, setStatus] = useState('PLANNED'); // 'PLANNED' | 'OPEN' | 'CLOSED'
  const [symbol, setSymbol] = useState('');
  const [segment, setSegment] = useState('CE');
  const [direction, setDirection] = useState('LONG');
  const [quantity, setQuantity] = useState(50);
  const [strike, setStrike] = useState('');
  const [expiry, setExpiry] = useState('');
  const [plannedEntryPrice, setPlannedEntryPrice] = useState('');
  const [stopLossPrice, setStopLossPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [tradePlan, setTradePlan] = useState('');
  const [strategyId, setStrategyId] = useState('');
  const [tags, setTags] = useState(['Followed Plan']);
  const [strategies, setStrategies] = useState([]);
  const [isCreatingStrategy, setIsCreatingStrategy] = useState(false);
  const [newStrategyName, setNewStrategyName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchStrategies();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function fetchStrategies() {
    try {
      const res = await fetch('/api/strategies');
      if (res.ok) {
        const data = await res.json();
        setStrategies(data.strategies || []);
      }
    } catch (err) {
      console.error('Failed to load strategies:', err);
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

  async function handleSubmit(e) {
    e.preventDefault();
    if (!symbol.trim()) {
      setError('Symbol is required (e.g. NIFTY 24500 CE)');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const payload = {
        symbol: symbol.trim(),
        segment,
        direction,
        quantity: Number(quantity) || 50,
        strike: strike ? Number(strike) : null,
        expiry: expiry || null,
        status,
        plannedEntryPrice: plannedEntryPrice ? Number(plannedEntryPrice) : null,
        entryPrice: plannedEntryPrice ? Number(plannedEntryPrice) : null,
        stopLossPrice: stopLossPrice ? Number(stopLossPrice) : null,
        targetPrice: targetPrice ? Number(targetPrice) : null,
        exitPrice: status === 'CLOSED' && exitPrice ? Number(exitPrice) : null,
        tradePlan,
        strategyId: strategyId || null,
        tags,
      };

      const res = await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to log trade');
      }

      if (onTradeCreated) {
        onTradeCreated(data.trade);
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="relative w-full max-w-xl rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] text-slate-900 dark:text-gray-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-800 px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50 dark:bg-gray-950/40 shrink-0">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Log New Trade or Setup Plan</h3>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
              Record your trade thesis, planned risk parameters, and playbook setup.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 dark:text-gray-400 hover:bg-slate-200 dark:hover:bg-gray-800 hover:text-slate-900 dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
              {error}
            </div>
          )}

          {/* Mode / Status Selector */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 font-mono">
              Lifecycle Stage
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setStatus('PLANNED')}
                className={`py-2 px-3 rounded-lg border text-xs font-medium transition ${
                  status === 'PLANNED'
                    ? 'border-indigo-500/50 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                Pre-Trade Plan
              </button>
              <button
                type="button"
                onClick={() => setStatus('OPEN')}
                className={`py-2 px-3 rounded-lg border text-xs font-medium transition ${
                  status === 'OPEN'
                    ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                Live Position
              </button>
              <button
                type="button"
                onClick={() => setStatus('CLOSED')}
                className={`py-2 px-3 rounded-lg border text-xs font-medium transition ${
                  status === 'CLOSED'
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                Closed & Realized
              </button>
            </div>
          </div>

          {/* Symbol & Direction Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                Symbol / Contract
              </label>
              <input
                type="text"
                placeholder="e.g. NIFTY 24500 CE"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                Segment
              </label>
              <select
                value={segment}
                onChange={(e) => setSegment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-base sm:text-xs text-slate-800 dark:text-gray-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="CE">Call (CE)</option>
                <option value="PE">Put (PE)</option>
                <option value="FUT">Futures</option>
                <option value="EQ">Equity</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                Direction
              </label>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-gray-950 p-1 rounded-xl border border-slate-200 dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => setDirection('LONG')}
                  className={`py-1 text-[11px] font-bold rounded-lg transition ${
                    direction === 'LONG'
                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  BUY
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('SHORT')}
                  className={`py-1 text-[11px] font-bold rounded-lg transition ${
                    direction === 'SHORT'
                      ? 'bg-rose-600 dark:bg-rose-500 text-white'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  SELL
                </button>
              </div>
            </div>
          </div>

          {/* Pricing & Risk Parameters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                Quantity (Units)
              </label>
              <input
                type="number"
                placeholder="50"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                Entry Price (₹)
              </label>
              <input
                type="number"
                step="0.05"
                placeholder="125.50"
                value={plannedEntryPrice}
                onChange={(e) => setPlannedEntryPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                Stop Loss (₹)
              </label>
              <input
                type="number"
                step="0.05"
                placeholder="110.00"
                value={stopLossPrice}
                onChange={(e) => setStopLossPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                Target (₹)
              </label>
              <input
                type="number"
                step="0.05"
                placeholder="160.00"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {segment !== 'EQ' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Strike Price (optional, for combo detection)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 24500"
                  value={strike}
                  onChange={(e) => setStrike(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-gray-400 mb-1">
                  Contract Expiry (optional)
                </label>
                <input
                  type="date"
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 px-3 py-2 text-xs text-slate-800 dark:text-gray-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Conditional Exit Price for CLOSED status */}
          {status === 'CLOSED' && (
            <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5">
              <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                Actual Exit Price (₹)
              </label>
              <input
                type="number"
                step="0.05"
                placeholder="155.00"
                value={exitPrice}
                onChange={(e) => setExitPrice(e.target.value)}
                className="w-full rounded-xl border border-emerald-500/30 bg-white dark:bg-gray-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                required={status === 'CLOSED'}
              />
            </div>
          )}

          {/* What was my plan to do that trade / Thesis */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400 mb-1">
              Trade Plan & Thesis
            </label>
            <p className="text-[11px] text-slate-500 dark:text-gray-500 mb-2">
              Why did you take or plan this trade? What is the trigger, confirmation, and risk:reward?
            </p>
            <textarea
              rows="3"
              value={tradePlan}
              onChange={(e) => setTradePlan(e.target.value)}
              placeholder="e.g. 15m breakout above PDH with strong volume. Waiting for retest of CPR. 1:2.5 Risk-to-reward. Will exit strictly if 5m closes below 110."
              className="w-full rounded-xl border border-slate-300 dark:border-gray-800 bg-slate-50 dark:bg-gray-950 p-3 text-xs text-slate-900 dark:text-gray-100 placeholder-slate-400 dark:placeholder-gray-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Strategy Setup Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400">
                Strategy Playbook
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
              {strategies.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Psychology & Discipline Badges */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400 mb-2">
              Psychology & Rules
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

          {/* Footer actions */}
          <div className="sticky bottom-0 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6 px-4 sm:px-6 py-3 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex items-center justify-end gap-2 border-t border-slate-200 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-gray-800 px-4 py-2 text-xs text-slate-600 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-gray-800 hover:text-slate-900 dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 dark:hover:bg-emerald-600 disabled:opacity-50 transition"
            >
              {saving ? 'Saving...' : status === 'PLANNED' ? 'Save Trade Plan' : 'Log Trade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
