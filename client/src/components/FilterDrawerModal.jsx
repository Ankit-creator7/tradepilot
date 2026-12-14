import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EMPTY_TRADE_FILTERS, parseNaturalLanguageFilter } from '../utils/nlFilterParser';

const DEFAULT_TAGS = [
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

export default function FilterDrawerModal({
  isOpen,
  onClose,
  filters,
  onApplyFilters,
  onClearFilters,
  onApplyDatePreset,
  availableSymbols = [],
  availableTags = [],
}) {
  const [activeSubTab, setActiveSubTab] = useState('trade'); // 'trade' | 'journal'
  const [smartOpen, setSmartOpen] = useState(false);
  const [smartQuery, setSmartQuery] = useState('');
  const [smartFeedback, setSmartFeedback] = useState([]);
  const [symbolSearch, setSymbolSearch] = useState('');
  const [symbolDropdownOpen, setSymbolDropdownOpen] = useState(false);
  const symbolContainerRef = useRef(null);
  const [strategies, setStrategies] = useState([]);
  const [draft, setDraft] = useState(filters || EMPTY_TRADE_FILTERS);
  const [pendingDatePreset, setPendingDatePreset] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(e) {
      if (symbolContainerRef.current && !symbolContainerRef.current.contains(e.target)) {
        setSymbolDropdownOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (symbolDropdownOpen) {
          setSymbolDropdownOpen(false);
        } else {
          onClose();
        }
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, symbolDropdownOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      setDraft(filters || EMPTY_TRADE_FILTERS);
      setPendingDatePreset(null);
      setSmartFeedback([]);
      fetchStrategies();
    }
  }, [isOpen, filters]);

  async function fetchStrategies() {
    try {
      const res = await fetch('/api/strategies');
      if (res.ok) {
        const data = await res.json();
        setStrategies(data.strategies || []);
      }
    } catch {
      // Ignore if unauthenticated or offline
    }
  }

  const allTags = useMemo(() => {
    return Array.from(new Set([...DEFAULT_TAGS, ...availableTags]));
  }, [availableTags]);

  const filteredSymbolOptions = useMemo(() => {
    const q = symbolSearch.trim().toUpperCase();
    return availableSymbols.filter((s) => !q || s.toUpperCase().includes(q));
  }, [availableSymbols, symbolSearch]);

  if (!isOpen) return null;

  function toggleArrayField(field, value) {
    setDraft((prev) => {
      const list = prev[field] || [];
      const exists = list.includes(value);
      return {
        ...prev,
        [field]: exists ? list.filter((item) => item !== value) : [...list, value],
      };
    });
  }

  function handleGenerateFilters() {
    const { updates, matchedSummary, datePreset } = parseNaturalLanguageFilter(smartQuery, {
      availableSymbols,
      availableStrategies: strategies,
      availableTags: allTags,
    });
    if (Object.keys(updates).length > 0) {
      setDraft((prev) => ({ ...prev, ...updates }));
    }
    if (datePreset) {
      setPendingDatePreset(datePreset);
    }
    setSmartFeedback(
      matchedSummary.length > 0
        ? matchedSummary
        : ['No exact keywords detected — try symbols (NIFTY), "profitable", "losing", "buy", "last week", or a tag.'],
    );
  }

  function handleClear() {
    setDraft(EMPTY_TRADE_FILTERS);
    setSmartQuery('');
    setSmartFeedback([]);
    setPendingDatePreset(null);
    if (onClearFilters) onClearFilters();
    onClose();
  }

  function handleApply() {
    if (pendingDatePreset && onApplyDatePreset) {
      onApplyDatePreset(pendingDatePreset);
    }
    onApplyFilters(draft);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d121f] shadow-2xl text-slate-900 dark:text-slate-100 flex flex-col max-h-[92dvh] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between px-5 pt-5 pb-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Filters</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Configure your filter preferences
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition text-sm"
          >
            ✕
          </button>
        </div>

        {/* Sub-Tabs: Trade Filters | Journal Filters */}
        <div className="px-5 pb-3 shrink-0">
          <div className="grid grid-cols-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#090d16] p-1">
            <button
              type="button"
              onClick={() => setActiveSubTab('trade')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                activeSubTab === 'trade'
                  ? 'bg-white dark:bg-[#131b2e] text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Trade Filters
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('journal')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                activeSubTab === 'journal'
                  ? 'bg-white dark:bg-[#131b2e] text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Journal Filters
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto px-5 pb-4 space-y-4 flex-1">
          {/* Collapsible Natural-Language Smart Filter Box */}
          <div className="rounded-xl border border-dashed border-indigo-400/50 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-[#0b101d] p-3">
            <button
              type="button"
              onClick={() => setSmartOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                </svg>
                <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                  Smart Query Filtering
                </span>
                <span
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-indigo-400/50 text-[10px] text-indigo-600 dark:text-indigo-400"
                  title="Parses plain-English prompts locally into structured trade & journal filters (no external LLM call)."
                >
                  i
                </span>
              </div>
              <svg
                className={`w-4 h-4 text-slate-400 transition-transform ${smartOpen ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {smartOpen && (
              <div className="mt-3 space-y-2.5">
                <textarea
                  rows="3"
                  value={smartQuery}
                  onChange={(e) => setSmartQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      handleGenerateFilters();
                    }
                  }}
                  placeholder="Describe the trades you want to filter. E.g., 'Show me profitable NIFTY trades from last week' or 'Find losing trades with FOMO Entry'"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070a12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Press Ctrl/Cmd+Enter to generate filters
                  </span>
                  <button
                    type="button"
                    disabled={!smartQuery.trim()}
                    onClick={handleGenerateFilters}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 transition"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                    </svg>
                    <span>Generate Filters</span>
                  </button>
                </div>

                {smartFeedback.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {smartFeedback.map((item, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {activeSubTab === 'trade' ? (
            <>
              {/* Symbols Searchable Multi-Select */}
              <div className="relative" ref={symbolContainerRef}>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Symbols
                </label>

                {draft.symbols.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {draft.symbols.map((sym) => (
                      <span
                        key={sym}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300"
                      >
                        {sym}
                        <button
                          type="button"
                          onClick={() => toggleArrayField('symbols', sym)}
                          className="hover:text-rose-500"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <input
                    type="text"
                    value={symbolSearch}
                    onFocus={() => setSymbolDropdownOpen(true)}
                    onChange={(e) => {
                      setSymbolSearch(e.target.value);
                      setSymbolDropdownOpen(true);
                    }}
                    placeholder="Search and select symbols..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] px-3 py-2 pr-8 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSymbolDropdownOpen((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                    aria-label="Toggle symbol list"
                  >
                    <svg className={`w-3.5 h-3.5 transition-transform ${symbolDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </div>

                {symbolDropdownOpen && (
                  <div className="mt-1 max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d16] p-1.5 shadow-lg space-y-0.5">
                    {filteredSymbolOptions.length === 0 ? (
                      <p className="px-2 py-1.5 text-[11px] text-slate-500">No matching symbols</p>
                    ) : (
                      filteredSymbolOptions.map((sym) => {
                        const checked = draft.symbols.includes(sym);
                        return (
                          <label
                            key={sym}
                            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleArrayField('symbols', sym)}
                              className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="font-mono text-slate-800 dark:text-slate-200">{sym}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Order Type & F&O Segment */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Order Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'LONG', label: 'Buy' },
                    { id: 'SHORT', label: 'Sell' },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={draft.directions.includes(opt.id)}
                        onChange={() => toggleArrayField('directions', opt.id)}
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070a12] text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.statuses.includes('PLANNED')}
                      onChange={() => toggleArrayField('statuses', 'PLANNED')}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070a12] text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Planned</span>
                  </label>
                </div>

                {/* Segment Pills (F&O Specific) */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {['CE', 'PE', 'FUT', 'EQ'].map((seg) => {
                    const active = draft.segments.includes(seg);
                    return (
                      <button
                        key={seg}
                        type="button"
                        onClick={() => toggleArrayField('segments', seg)}
                        className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                          active
                            ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        {seg}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Profit Range (₹) */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Profit Range (₹)
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    placeholder="Minimum"
                    value={draft.minProfit}
                    onChange={(e) => setDraft((p) => ({ ...p, minProfit: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    placeholder="Maximum"
                    value={draft.maxProfit}
                    onChange={(e) => setDraft((p) => ({ ...p, maxProfit: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Hold Time (Minutes) */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Hold Time (Minutes)
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min="0"
                    placeholder="Minimum"
                    value={draft.minHoldMinutes}
                    onChange={(e) => setDraft((p) => ({ ...p, minHoldMinutes: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Maximum"
                    value={draft.maxHoldMinutes}
                    onChange={(e) => setDraft((p) => ({ ...p, maxHoldMinutes: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Volume / Quantity Range */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Volume Range (Qty)
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min="0"
                    placeholder="Minimum"
                    value={draft.minQty}
                    onChange={(e) => setDraft((p) => ({ ...p, minQty: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Maximum"
                    value={draft.maxQty}
                    onChange={(e) => setDraft((p) => ({ ...p, maxQty: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Journal Filters: Strategies */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Playbook Strategies
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[...strategies, { _id: 'untagged', name: 'Untagged' }].map((s) => {
                    const active = draft.strategyIds.includes(s._id);
                    return (
                      <button
                        key={s._id}
                        type="button"
                        onClick={() => toggleArrayField('strategyIds', s._id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Journal Filters: Psychology & Rule Tags */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Psychology &amp; Rule Tags
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {allTags.map((tag) => {
                    const active = draft.tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleArrayField('tags', tag)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Journal Filters: Trade Lifecycle */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Lifecycle Status
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['CLOSED', 'OPEN', 'PLANNED'].map((st) => (
                    <label
                      key={st}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={draft.statuses.includes(st)}
                        onChange={() => toggleArrayField('statuses', st)}
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="capitalize">{st.toLowerCase()}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Journal Filters: Notes & Trade Plan */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Plan &amp; Execution Notes
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'ALL', label: 'All Trades' },
                    { id: 'WITH_NOTES', label: 'Has Notes' },
                    { id: 'WITHOUT_NOTES', label: 'Missing Notes' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, notesFilter: opt.id }))}
                      className={`rounded-lg border py-1.5 px-2 text-xs font-medium transition ${
                        draft.notesFilter === opt.id
                          ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070a12] text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Bottom Footer Buttons */}
        <div className="grid grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50 dark:bg-[#090d16] shrink-0 pb-safe">
          <button
            type="button"
            onClick={handleClear}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1322] py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Clear Filters
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-500 shadow-sm transition"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}
