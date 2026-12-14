import React, { useEffect, useRef, useState } from 'react';

const DATE_PRESETS = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'last7', label: 'Last 7 Days' },
  { id: 'week', label: 'This Week' },
  { id: 'last30', label: 'Last 30 Days' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' },
];

export default function DateRangeFilterBar({
  periodMode,
  periodLabel,
  customStart,
  customEnd,
  activeFilterCount = 0,
  onSelectPreset,
  onApplyCustomRange,
  onStepPeriod,
  onOpenFilters,
  onClearAllFilters,
  showCalendar,
  onToggleCalendar,
  isLegacyBackend = false,
}) {
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(customStart || '');
  const [draftEnd, setDraftEnd] = useState(customEnd || '');
  const menuRef = useRef(null);

  useEffect(() => {
    setDraftStart(customStart || '');
    setDraftEnd(customEnd || '');
  }, [customStart, customEnd]);

  useEffect(() => {
    function handleOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setDateMenuOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setDateMenuOpen(false);
      }
    }
    if (dateMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dateMenuOpen]);

  const canStep = ['week', 'month', 'year', 'day'].includes(periodMode);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      {/* Unified Date Range + Filter Control Pill (TradeZella-style) */}
      <div className="flex flex-wrap items-center gap-2">
        <div ref={menuRef} className="relative inline-flex items-center rounded-xl border border-slate-200 dark:border-indigo-500/35 bg-white dark:bg-[#0b101d] shadow-xs">
          {/* Date Range Trigger */}
          <button
            type="button"
            onClick={() => setDateMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-l-xl transition"
          >
            <svg className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="whitespace-nowrap font-medium">{periodLabel}</span>
            <svg className={`w-3.5 h-3.5 text-slate-400 transition-transform ${dateMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {/* Vertical Divider */}
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800" />

          {/* Filter Drawer Trigger */}
          <button
            type="button"
            onClick={onOpenFilters}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/70 dark:hover:bg-indigo-500/10 rounded-r-xl transition"
          >
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 dark:bg-indigo-500 px-1 font-mono text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Date Range Popover */}
          {dateMenuOpen && (
            <div className="absolute left-0 top-full mt-2 z-50 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1322] p-3 shadow-2xl space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {DATE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(p.id);
                      setDateMenuOpen(false);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      periodMode === p.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-mono">
                  Custom Range
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">From</label>
                    <input
                      type="date"
                      value={draftStart}
                      onChange={(e) => setDraftStart(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">To</label>
                    <input
                      type="date"
                      value={draftEnd}
                      onChange={(e) => setDraftEnd(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!draftStart && !draftEnd}
                  onClick={() => {
                    onApplyCustomRange(draftStart, draftEnd);
                    setDateMenuOpen(false);
                  }}
                  className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
                >
                  Apply Date Range
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Period Prev / Next Stepper for Week / Month / Year / Day */}
        {canStep && (
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b101d] p-0.5 shadow-xs">
            <button
              type="button"
              onClick={() => onStepPeriod(-1)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition"
              title="Previous period"
              aria-label="Previous period"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => onStepPeriod(1)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition"
              title="Next period"
              aria-label="Next period"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        )}

        {(activeFilterCount > 0 || periodMode !== 'all') && (
          <button
            type="button"
            onClick={onClearAllFilters}
            className="rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition"
          >
            Reset
          </button>
        )}
      </div>

      {/* Right Side Controls: Backend Sync Hint & Calendar Toggle */}
      <div className="flex items-center gap-2">
        {isLegacyBackend && (
          <span
            className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
            title="Restart the backend server (npm run dev:server) to sync filters across all DB records"
          >
            Restart backend for full DB sync
          </span>
        )}
        <button
          type="button"
          onClick={onToggleCalendar}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
            showCalendar
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b101d] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>{showCalendar ? 'Hide Calendar' : 'Show Calendar'}</span>
        </button>
      </div>
    </div>
  );
}
