import React, { useState } from 'react';

function formatPaise(paise) {
  if (paise === undefined || paise === null) return '—';
  const isNegative = paise < 0;
  const formatted = (Math.abs(paise) / 100).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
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

const BIAS_STYLES = {
  BULLISH: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  BEARISH: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  NEUTRAL: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  VOLATILITY_LONG: 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300',
  VOLATILITY_SHORT: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

export default function MultiLegStrategies({ data, onRefresh }) {
  const [scanning, setScanning] = useState(false);
  const [editingNotesId, setEditingNotesId] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  async function handleRescan() {
    setScanning(true);
    try {
      const res = await fetch('/api/multi-leg/detect', { method: 'POST' });
      if (res.ok && onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      console.error('Failed to scan multi-leg strategies:', err);
    } finally {
      setScanning(false);
    }
  }

  async function handleSaveNotes(groupId) {
    setSavingNotes(true);
    try {
      const res = await fetch(`/api/multi-leg/${groupId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notesDraft }),
      });
      if (res.ok) {
        setEditingNotesId(null);
        if (onRefresh) await onRefresh();
      }
    } catch (err) {
      console.error('Failed to save group notes:', err);
    } finally {
      setSavingNotes(false);
    }
  }

  const groups = data?.groups || [];
  const byStrategyType = data?.byStrategyType || [];

  return (
    <div className="space-y-6">
      {/* Header & Rescan Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-5 backdrop-blur-sm shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300 uppercase">
                Options Engine
              </span>
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Multi-Leg Options Strategy Detection
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Automatically pairs simultaneous option legs into Straddles, Strangles, Iron Condors, Butterflies, and Vertical/Calendar Spreads.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRescan}
            disabled={scanning}
            className="self-start sm:self-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition disabled:opacity-50 flex items-center gap-1.5"
          >
            <svg
              className={`w-3.5 h-3.5 text-sky-600 dark:text-sky-400 ${scanning ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>{scanning ? 'Scanning Legs...' : 'Re-Scan Strategies'}</span>
          </button>
        </div>

        {/* Summary Metrics Row */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/50 p-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Detected Combos
            </span>
            <p className="mt-1 font-tabular text-lg font-bold text-slate-900 dark:text-white">
              {data?.totalGroups || 0}
            </p>
            <p className="text-[10px] text-slate-500">{data?.closedCount || 0} closed</p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/50 p-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Combo Win Rate
            </span>
            <p className="mt-1 font-tabular text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {data?.winRate ?? 0}%
            </p>
            <p className="text-[10px] text-slate-500">Closed multi-leg structures</p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/50 p-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Combined Net P&L
            </span>
            <p
              className={`mt-1 font-tabular text-lg font-bold ${
                (data?.totalNetPnlPaise || 0) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatPaise(data?.totalNetPnlPaise || 0)}
            </p>
            <p className="text-[10px] text-slate-500">Net of all leg charges</p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/50 p-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Combined Charges
            </span>
            <p className="mt-1 font-tabular text-lg font-bold text-rose-600 dark:text-rose-400/90">
              {formatPaise(data?.totalChargesPaise || 0)}
            </p>
            <p className="text-[10px] text-slate-500">Total multi-leg friction</p>
          </div>
        </div>

        {/* Strategy Type Pills */}
        {byStrategyType.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-slate-200 dark:border-slate-800/70">
            {byStrategyType.map((s) => (
              <div
                key={s.strategyType}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3 py-1.5 text-xs"
              >
                <span className="font-semibold text-slate-900 dark:text-white">{s.strategyLabel}</span>
                <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:text-slate-300">
                  {s.count}x
                </span>
                <span
                  className={`font-tabular font-bold ${
                    s.netPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatPaise(s.netPnlPaise)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Strategy Cards */}
      {groups.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/30 p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No multi-leg strategies detected yet</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Import a broker report containing option spreads/straddles, or log matching option legs with the same underlying and expiry.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => {
            const isNetCredit = g.netEntryPremiumPaise > 0;
            const isEditing = editingNotesId === g._id;

            return (
              <div
                key={g._id || g.groupKey}
                className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-5 backdrop-blur-sm shadow-sm space-y-4"
              >
                {/* Top Card Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/60 pb-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{g.strategyLabel}</span>
                    <span className="rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-200">
                      {g.symbol}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        BIAS_STYLES[g.bias] || 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {g.bias.replace('_', ' ')}
                    </span>
                    <span className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-400">
                      {g.legCount} Legs
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        g.status === 'CLOSED'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                          : g.status === 'PLANNED'
                          ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                      }`}
                    >
                      {g.status}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {formatDate(g.enteredAt)}
                      {g.expiry ? ` • Exp ${formatDate(g.expiry)}` : ''}
                    </span>
                  </div>

                  {/* Combined Net P&L */}
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 sm:gap-4 w-full md:w-auto">
                    <div className="sm:text-right">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {isNetCredit ? 'Net Credit' : 'Net Debit'}
                      </span>
                      <span className="font-tabular text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {formatPaise(Math.abs(g.netEntryPremiumPaise || 0))}
                      </span>
                    </div>

                    {g.maxProfitPaise !== null && (
                      <div className="sm:text-right">
                        <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Max Profit
                        </span>
                        <span className="font-tabular text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatPaise(g.maxProfitPaise)}
                        </span>
                      </div>
                    )}

                    {g.maxLossPaise !== null && (
                      <div className="sm:text-right">
                        <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Max Risk
                        </span>
                        <span className="font-tabular text-xs font-semibold text-rose-600 dark:text-rose-400">
                          {formatPaise(g.maxLossPaise)}
                        </span>
                      </div>
                    )}

                    <div className="sm:text-right sm:border-l sm:border-slate-200 dark:sm:border-slate-800 sm:pl-4">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Net Strategy P&L
                      </span>
                      <span
                        className={`font-tabular text-base font-bold ${
                          g.status === 'PLANNED'
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : (g.netPnlPaise || 0) < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {g.status === 'PLANNED' ? 'Planned' : formatPaise(g.netPnlPaise)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Mobile Leg Cards */}
                <div className="md:hidden space-y-2">
                  {(g.legs || []).map((leg, idx) => (
                    <div
                      key={leg.tradeId || idx}
                      className="rounded-lg border border-slate-200 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-950/60 p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold whitespace-nowrap shrink-0 ${
                              leg.direction === 'LONG'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {leg.direction === 'LONG' ? 'BUY' : 'SELL'} {leg.segment}
                          </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{leg.rawSymbol}</span>
                        </div>
                        <p className="mt-1 font-tabular text-[10px] text-slate-500 dark:text-slate-400">
                          Qty {leg.quantity} • {formatPaise(leg.avgEntryPaise)} → {formatPaise(leg.avgExitPaise)}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-tabular">
                        <p
                          className={`font-bold ${
                            (leg.netPnlPaise || 0) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {formatPaise(leg.netPnlPaise)}
                        </p>
                        <p className="text-[10px] text-rose-600 dark:text-rose-400/80">Chg {formatPaise(leg.chargesPaise)}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Leg-by-Leg Table */}
                <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-950/60">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800/80 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                        <th className="py-2 px-3">Leg Contract</th>
                        <th className="py-2 px-3">Side</th>
                        <th className="py-2 px-3 text-right">Strike</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 px-3 text-right">Entry</th>
                        <th className="py-2 px-3 text-right">Exit</th>
                        <th className="py-2 px-3 text-right">Charges</th>
                        <th className="py-2 px-3 text-right">Leg Net P&L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50">
                      {(g.legs || []).map((leg, idx) => (
                        <tr key={leg.tradeId || idx} className="font-tabular">
                          <td className="py-2 px-3 font-sans font-medium text-slate-800 dark:text-slate-200">
                            {leg.rawSymbol}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap ${
                                leg.direction === 'LONG'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {leg.direction === 'LONG' ? 'BUY' : 'SELL'} {leg.segment}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                            {leg.strike ? `₹${(leg.strike / 100).toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">{leg.quantity}</td>
                          <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                            {formatPaise(leg.avgEntryPaise)}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                            {formatPaise(leg.avgExitPaise)}
                          </td>
                          <td className="py-2 px-3 text-right text-rose-600 dark:text-rose-400/80">
                            {formatPaise(leg.chargesPaise)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-semibold ${
                              (leg.netPnlPaise || 0) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatPaise(leg.netPnlPaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Strategy Notes */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                  {isEditing ? (
                    <div className="flex w-full items-center gap-2">
                      <input
                        type="text"
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder="Add payoff thesis, adjustment notes, or exit reason..."
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingNotes}
                        onClick={() => handleSaveNotes(g._id)}
                        className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-emerald-500 dark:hover:bg-emerald-400"
                      >
                        {savingNotes ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNotesId(null)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Combo Notes:</span>{' '}
                        {g.notes || 'No strategy notes logged yet.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNotesId(g._id);
                          setNotesDraft(g.notes || '');
                        }}
                        className="self-start sm:self-auto text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:text-sky-500 dark:hover:text-sky-300"
                      >
                        {g.notes ? 'Edit Notes' : '+ Add Combo Note'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
