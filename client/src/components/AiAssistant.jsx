import React, { useState, useEffect } from 'react';

export default function AiAssistant() {
  const [period, setPeriod] = useState('weekly');
  const [review, setReview] = useState(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reviewError, setReviewError] = useState(null);

  // Chat / NL query state
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'assistant',
      text: "👋 Welcome to your **AI Journal Coach**. I audit your trades using deterministic database queries and behavioral heuristics.\n\nAsk me about specific setups, revenge trading, rule discipline, or request a complete post-mortem audit.",
      toolCalled: null,
    },
  ]);
  const [queryInput, setQueryInput] = useState('');
  const [isQuerying, setIsQuerying] = useState(false);

  // Load default review on mount
  useEffect(() => {
    fetchReview(period);
  }, [period]);

  const fetchReview = async (selectedPeriod) => {
    setLoadingReview(true);
    setReviewError(null);
    try {
      const res = await fetch('/api/ai/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period: selectedPeriod }),
      });
      if (!res.ok) {
        throw new Error('Failed to generate review audit');
      }
      const data = await res.json();
      setReview(data);
    } catch (err) {
      setReviewError(err.message);
    } finally {
      setLoadingReview(false);
    }
  };

  const handleSendQuery = async (promptText) => {
    const q = (promptText || queryInput).trim();
    if (!q || isQuerying) return;

    // Append user message
    const newMessages = [...chatMessages, { sender: 'user', text: q }];
    setChatMessages(newMessages);
    setQueryInput('');
    setIsQuerying(true);

    try {
      const res = await fetch('/api/ai/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      if (!res.ok) {
        throw new Error('Query request failed');
      }
      const data = await res.json();
      setChatMessages([
        ...newMessages,
        {
          sender: 'assistant',
          text: data.answer,
          toolCalled: data.toolCalled,
        },
      ]);
    } catch (err) {
      setChatMessages([
        ...newMessages,
        {
          sender: 'assistant',
          text: `⚠️ Error processing query: ${err.message}`,
          toolCalled: null,
        },
      ]);
    } finally {
      setIsQuerying(false);
    }
  };

  const promptSuggestions = [
    { label: '🚨 Revenge Trading Audit', prompt: 'Did I revenge trade or make emotional entries?' },
    { label: '🛡️ Stop-Loss Discipline', prompt: 'Did I violate my stop-loss or trade plans?' },
    { label: '📉 Top Losing Trades', prompt: 'Analyze my worst losing trades and why they failed' },
    { label: '📊 NIFTY Performance', prompt: 'How did I perform on NIFTY?' },
    { label: '🧾 Tax & Brokerage Drag', prompt: 'How much did I pay in brokerage and regulatory taxes?' },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Audit Horizon Header & Behavioral KPI Ribbon */}
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/60 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-purple-500/10 border border-purple-500/30 text-purple-400 font-bold text-xs">
                AI
              </span>
              <h2 className="text-base font-bold tracking-tight text-white">
                Automated Post-Mortem Audit & Trade Coach
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Deterministic behavior analysis: identifies your strengths, revenge trading triggers, and discipline leaks.
            </p>
          </div>

          {/* Timeframe Selector & Refresh */}
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950/70 p-0.5">
              {[
                { id: 'weekly', label: 'Past 7 Days' },
                { id: 'monthly', label: 'Past 30 Days' },
                { id: 'all', label: 'All-Time' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriod(p.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    period === p.id
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => fetchReview(period)}
              disabled={loadingReview}
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white transition disabled:opacity-50"
            >
              <svg
                className={`w-3.5 h-3.5 text-slate-400 ${loadingReview ? 'animate-spin' : ''}`}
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
              <span>{loadingReview ? 'Auditing...' : 'Re-Analyze'}</span>
            </button>
          </div>
        </div>

        {/* Behavioral Health Ribbon */}
        {review && review.behavioralSummary && (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Revenge Trades
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span
                  className={`font-mono text-base font-bold ${
                    review.behavioralSummary.revengeTradeCount > 0
                      ? 'text-rose-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {review.behavioralSummary.revengeTradeCount}
                </span>
                <span className="text-[11px] text-slate-400">
                  {review.behavioralSummary.revengeTradeCount > 0 ? 'incidents' : 'Clean'}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Plan Discipline
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span
                  className={`font-mono text-base font-bold ${
                    review.behavioralSummary.ruleComplianceRate >= 80
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                >
                  {review.behavioralSummary.ruleComplianceRate}%
                </span>
                <span className="text-[11px] text-slate-400">compliant</span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Current Streak
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span
                  className={`font-mono text-base font-bold ${
                    review.behavioralSummary.currentStreak.type === 'WIN'
                      ? 'text-emerald-400'
                      : review.behavioralSummary.currentStreak.type === 'LOSS'
                      ? 'text-rose-400'
                      : 'text-slate-400'
                  }`}
                >
                  {review.behavioralSummary.currentStreak.count}
                  {review.behavioralSummary.currentStreak.type === 'WIN'
                    ? 'W'
                    : review.behavioralSummary.currentStreak.type === 'LOSS'
                    ? 'L'
                    : '-'}
                </span>
                <span className="text-[11px] text-slate-400">in a row</span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Hold Time Ratio
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-base font-bold text-slate-200">
                  {review.behavioralSummary.avgWinHoldMinutes}m / {review.behavioralSummary.avgLossHoldMinutes}m
                </span>
                <span className="text-[11px] text-slate-400">win/loss</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Executive Post-Mortem Cards */}
      {loadingReview ? (
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/30 p-12 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-purple-500 border-t-transparent"></div>
          <p className="mt-3 text-xs text-slate-400 font-medium">
            Aggregating lot executions and auditing behavioral patterns...
          </p>
        </div>
      ) : review ? (
        <div className="space-y-5">
          {/* Executive Verdict Box */}
          <div className="rounded-xl border border-purple-500/20 bg-gradient-to-r from-purple-950/20 via-slate-900/40 to-slate-900/40 p-5 backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-purple-400 animate-pulse"></span>
              <span className="text-[11px] font-bold tracking-wider uppercase text-purple-300">
                Institutional Post-Mortem Verdict
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-200 font-normal">
              {review.executiveSummary}
            </p>
          </div>

          {/* Dual Columns: What Went Right vs What Went Wrong */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 🟢 What Went Right */}
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/10 p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-emerald-500/20 pb-3">
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold">
                  ✓
                </div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  What Went Right (Edge & Strengths)
                </h3>
              </div>

              <div className="space-y-3">
                {review.whatWentRight.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-emerald-500/10 bg-slate-950/60 p-3.5 space-y-1"
                  >
                    <div className="text-xs font-semibold text-emerald-300">{item.title}</div>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 🔴 What Went Wrong */}
            <div className="rounded-xl border border-rose-500/20 bg-rose-950/10 p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-rose-500/20 pb-3">
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500/20 text-rose-400 text-xs font-bold">
                  !
                </div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400">
                  What Went Wrong (Unforced Errors & Leaks)
                </h3>
              </div>

              <div className="space-y-3">
                {review.whatWentWrong.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-rose-500/10 bg-slate-950/60 p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-rose-300">{item.title}</span>
                      {item.severity && (
                        <span
                          className={`rounded px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase ${
                            item.severity === 'HIGH'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {item.severity}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ⚡ Three Non-Negotiable Rules */}
          <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-amber-400 text-sm">⚡</span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Three Non-Negotiable Rules for Next Session
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {review.actionableRules.map((rule, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 flex items-start gap-2.5"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-500/10 border border-purple-500/30 font-mono text-[10px] font-bold text-purple-400">
                    {idx + 1}
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed">{rule}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* 3. Interactive Natural Language Database Chat */}
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800/60 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-purple-400 font-mono text-xs">💬</span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Ask Your Trade Database (Deterministic AI Query)
            </h3>
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            Directly executes against your trade records
          </span>
        </div>

        {/* Prompt Suggestion Pills */}
        <div className="flex flex-wrap gap-2">
          {promptSuggestions.map((item, idx) => (
            <button
              key={idx}
              onClick={() => handleSendQuery(item.prompt)}
              disabled={isQuerying}
              className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-purple-500/40 hover:bg-purple-950/20 hover:text-purple-200 transition disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Chat History Box */}
        <div className="max-h-[380px] min-h-[160px] overflow-y-auto space-y-3 rounded-lg border border-slate-800/70 bg-slate-950/60 p-4 font-sans text-xs">
          {chatMessages.map((msg, i) => (
            <div
              key={i}
              className={`flex flex-col ${
                msg.sender === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[85%] rounded-lg p-3.5 leading-relaxed whitespace-pre-wrap ${
                  msg.sender === 'user'
                    ? 'bg-purple-600 text-white font-medium'
                    : 'bg-slate-900/90 border border-slate-800 text-slate-200'
                }`}
              >
                {msg.text}

                {msg.toolCalled && (
                  <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                    <span>Executed tool: {msg.toolCalled}</span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isQuerying && (
            <div className="flex items-center gap-2 text-slate-400 text-xs italic">
              <div className="h-3 w-3 animate-spin rounded-full border-2 border-purple-400 border-t-transparent"></div>
              <span>Searching trade records and computing statistics...</span>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendQuery();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="e.g. 'Show my NIFTY performance', 'Did I follow my plan?', 'What was my biggest loss?'"
            className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
          />
          <button
            type="submit"
            disabled={!queryInput.trim() || isQuerying}
            className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 active:scale-[0.98] transition disabled:opacity-50 flex items-center gap-1.5"
          >
            <span>Ask AI</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}
