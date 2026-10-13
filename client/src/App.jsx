import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import FileUploadModal from './components/FileUploadModal';
import TradeDetailModal from './components/TradeDetailModal';
import CreateTradeModal from './components/CreateTradeModal';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import AiAssistant from './components/AiAssistant';

function Dashboard() {
  const { user, logout, loading } = useAuth();
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isCreateTradeOpen, setIsCreateTradeOpen] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [trades, setTrades] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [activeTab, setActiveTab] = useState('journal'); // 'analytics' | 'journal' | 'executions'
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PLANNED' | 'WIN' | 'LOSS'
  const [executions, setExecutions] = useState([]);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  async function loadData() {
    fetchTrades();
    fetchExecutions();
    fetchAnalytics();
  }

  async function fetchTrades() {
    try {
      const res = await fetch('/api/trades?limit=100');
      if (res.ok) {
        const data = await res.json();
        setTrades(data.trades || []);
        setMetrics(data.metrics || null);
      }
    } catch (err) {
      console.error('Failed to fetch trades:', err);
    }
  }

  async function fetchExecutions() {
    try {
      const res = await fetch('/api/executions?limit=100');
      if (res.ok) {
        const data = await res.json();
        setExecutions(data.executions || []);
      }
    } catch (err) {
      console.error('Failed to fetch executions:', err);
    }
  }

  async function fetchAnalytics() {
    try {
      const res = await fetch('/api/analytics');
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data);
      }
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    }
  }

  async function handleDeleteTrade(tradeId, e) {
    if (e) e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this trade from your journal?')) return;
    try {
      const res = await fetch(`/api/trades/${tradeId}`, { method: 'DELETE' });
      if (res.ok) {
        setTrades((prev) => prev.filter((t) => t._id !== tradeId));
        if (selectedTrade && selectedTrade._id === tradeId) {
          setSelectedTrade(null);
        }
        loadData();
      }
    } catch (err) {
      console.error('Failed to delete trade:', err);
    }
  }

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

  function handleImportSuccess() {
    loadData();
  }

  const filteredTrades = trades.filter((t) => {
    if (statusFilter === 'PLANNED') return t.status === 'PLANNED';
    if (statusFilter === 'WIN') return t.netPnlPaise > 0 && t.status !== 'PLANNED';
    if (statusFilter === 'LOSS') return t.netPnlPaise < 0 && t.status !== 'PLANNED';
    return true;
  });

  return (
    <div className="min-h-screen bg-[#07090e] bg-grid-mesh text-slate-200">
      {/* Top Professional Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#07090e]/85 backdrop-blur-md px-6 py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          {/* Brand Identity */}
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 shadow-sm shadow-emerald-500/10">
              <span className="font-mono text-xs font-black text-emerald-400">TP</span>
              <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white">TradePilot</span>
                <span className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.2 font-mono text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
                  NFO Terminal
                </span>
              </div>
              <p className="text-[10px] text-slate-400">
                F&O Execution Journal & Charges Engine
              </p>
            </div>
          </div>

          {/* Navigation Actions */}
          <div className="flex items-center gap-3">
            {loading ? (
              <span className="font-mono text-xs text-slate-500">Connecting...</span>
            ) : user ? (
              <div className="flex items-center gap-2.5">
                {/* Single Primary Action: + Log Trade */}
                <button
                  onClick={() => setIsCreateTradeOpen(true)}
                  className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 hover:bg-emerald-400 active:scale-[0.98] transition flex items-center gap-1.5"
                >
                  <svg className="w-3.5 h-3.5 stroke-[2.5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Log Trade</span>
                </button>

                {/* Secondary Action: Import Broker Report (Subtle & tucked away) */}
                <button
                  onClick={() => setIsUploadOpen(true)}
                  className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:bg-slate-800/80 transition flex items-center gap-1.5"
                  title="Import official Groww or Zerodha reports"
                >
                  <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  <span className="hidden sm:inline">Import Report</span>
                </button>

                {/* User Profile Pill */}
                <div className="hidden md:flex items-center gap-2 border-l border-slate-800/80 pl-3 ml-1">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-slate-300">
                    {(user.name || user.email).charAt(0).toUpperCase()}
                  </div>
                  <div className="text-left text-xs">
                    <div className="font-medium text-slate-200 leading-tight">
                      {user.name || user.email.split('@')[0]}
                    </div>
                    <div className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                      {user.defaultBroker || 'GROWW'}
                    </div>
                  </div>
                </div>

                <button
                  onClick={logout}
                  className="rounded-lg border border-slate-800/80 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400 transition"
                  title="Sign Out"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-7xl space-y-6">
          {/* Executive Performance Summary HUD */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* Net Realized P&L */}
            <div className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Net Realized P&L
              </span>
              <p
                className={`mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight ${
                  (metrics?.totalNetPnlPaise || 0) < 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {metrics ? formatPaise(metrics.totalNetPnlPaise) : '—'}
              </p>
              <p className="mt-1 text-[10px] text-slate-400">Post-regulatory charges</p>
            </div>

            {/* Gross Realized P&L */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Gross Realized P&L
              </span>
              <p
                className={`mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight ${
                  (metrics?.totalGrossPnlPaise || 0) < 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {metrics ? formatPaise(metrics.totalGrossPnlPaise) : '—'}
              </p>
              <p className="mt-1 text-[10px] text-slate-400">Sum of matched lot pairs</p>
            </div>

            {/* Regulatory Charges */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Regulatory Taxes & Fees
              </span>
              <p className="mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight text-rose-400/90">
                {metrics ? formatPaise(metrics.totalChargesPaise) : '—'}
              </p>
              <p className="mt-1 text-[10px] text-slate-400">STT • Brokerage • Txn • GST</p>
            </div>

            {/* Win / Loss Performance */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Win / Loss Performance
              </span>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-tabular text-xl sm:text-2xl font-bold text-white">
                  {metrics ? `${metrics.winCount}W / ${metrics.lossCount}L` : '—'}
                </span>
                {metrics && (metrics.winCount + metrics.lossCount > 0) && (
                  <span className="font-mono text-xs font-medium text-emerald-400">
                    ({((metrics.winCount / (metrics.winCount + metrics.lossCount)) * 100).toFixed(1)}%)
                  </span>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                {trades.length} matched positions
              </p>
            </div>
          </div>

          {/* Section Navigation Tabs & Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
            {/* Modern Segmented Navigation Tabs */}
            <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800/80">
              <button
                onClick={() => setActiveTab('journal')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  activeTab === 'journal'
                    ? 'bg-slate-800/90 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>Trade Journal</span>
                <span className="font-mono text-[10px] rounded-full bg-slate-900 border border-slate-700/60 px-1.5 py-0.2">
                  {trades.length}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  activeTab === 'analytics'
                    ? 'bg-slate-800/90 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>Analytics & Charts</span>
              </button>

              <button
                onClick={() => setActiveTab('ai')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  activeTab === 'ai'
                    ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded bg-purple-400/20 text-[9px] font-bold text-purple-300">
                  AI
                </span>
                <span>AI Journal Coach</span>
              </button>

              <button
                onClick={() => setActiveTab('executions')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  activeTab === 'executions'
                    ? 'bg-slate-800/90 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>Raw Executions</span>
                <span className="font-mono text-[10px] rounded-full bg-slate-900 border border-slate-700/60 px-1.5 py-0.2">
                  {executions.length}
                </span>
              </button>
            </div>

            {/* Filter Chips (Visible in Journal view) */}
            {activeTab === 'journal' && (
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-medium text-slate-400 mr-1.5">View:</span>
                {[
                  { id: 'ALL', label: `All (${trades.length})` },
                  { id: 'PLANNED', label: `Plans (${trades.filter((t) => t.status === 'PLANNED').length})` },
                  { id: 'WIN', label: `Wins (${trades.filter((t) => t.netPnlPaise > 0 && t.status !== 'PLANNED').length})` },
                  { id: 'LOSS', label: `Losses (${trades.filter((t) => t.netPnlPaise < 0 && t.status !== 'PLANNED').length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      statusFilter === f.id
                        ? 'bg-slate-800 text-white border border-slate-700'
                        : 'text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tab Content 1: Analytics Dashboard */}
          {activeTab === 'analytics' && <AnalyticsDashboard analytics={analytics} />}

          {/* Tab Content 2: AI Journal Coach & Diagnostic Audit */}
          {activeTab === 'ai' && <AiAssistant />}

          {/* Tab Content 2: Professional Trade Journal Table */}
          {activeTab === 'journal' && (
            <div className="overflow-hidden rounded-xl border border-slate-800/80 bg-slate-900/30 backdrop-blur-sm shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/80 bg-slate-950/60 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-4 font-medium">Contract / Symbol</th>
                      <th className="py-3 px-3 font-medium">Side</th>
                      <th className="py-3 px-3 font-medium text-right">Qty</th>
                      <th className="py-3 px-3 font-medium text-right">Avg Entry</th>
                      <th className="py-3 px-3 font-medium text-right">Avg Exit</th>
                      <th className="py-3 px-3 font-medium">Date</th>
                      <th className="py-3 px-3 font-medium text-right">Gross P&L</th>
                      <th className="py-3 px-3 font-medium text-right">Charges</th>
                      <th className="py-3 px-3 font-medium text-right">Net P&L</th>
                      <th className="py-3 px-4 font-medium">Playbook & Notes</th>
                      <th className="py-3 px-3 font-medium text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {filteredTrades.length === 0 ? (
                      <tr>
                        <td colSpan="11" className="py-12 text-center text-xs text-slate-400">
                          No trades match the current filter. Click <span className="font-semibold text-emerald-400">Log Trade</span> to add one.
                        </td>
                      </tr>
                    ) : (
                      filteredTrades.map((t) => (
                        <tr
                          key={t._id}
                          onClick={() => setSelectedTrade(t)}
                          className="hover:bg-slate-800/40 cursor-pointer transition group"
                        >
                          {/* Contract Symbol */}
                          <td className="py-3 px-4 font-medium text-white">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{t.rawSymbol || t.symbol}</span>
                              {t.status === 'PLANNED' && (
                                <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.2 font-mono text-[9px] font-bold text-indigo-400 uppercase">
                                  Plan
                                </span>
                              )}
                              {(t.notes || t.tradePlan) && (
                                <span className="text-[10px] text-emerald-400" title="Has notes">
                                  ●
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Side Badge */}
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                                t.direction === 'LONG'
                                  ? 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                                  : 'border border-rose-500/20 bg-rose-500/10 text-rose-400'
                              }`}
                            >
                              {t.direction}
                            </span>
                          </td>

                          {/* Qty */}
                          <td className="py-3 px-3 font-tabular text-right text-slate-300">
                            {t.status === 'PLANNED' ? `${t.entryQty} (Plan)` : (t.exitQty || t.entryQty)}
                          </td>

                          {/* Avg Entry */}
                          <td className="py-3 px-3 font-tabular text-right text-slate-300">
                            {t.status === 'PLANNED' && t.plannedEntryPaise
                              ? formatPaise(t.plannedEntryPaise)
                              : formatPaise(t.avgEntryPaise)}
                          </td>

                          {/* Avg Exit */}
                          <td className="py-3 px-3 font-tabular text-right text-slate-300">
                            {t.status === 'PLANNED'
                              ? (t.targetPaise ? `Tgt: ${formatPaise(t.targetPaise)}` : '—')
                              : formatPaise(t.avgExitPaise)}
                          </td>

                          {/* Date */}
                          <td className="py-3 px-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                            {formatDate(t.enteredAt)}
                          </td>

                          {/* Gross P&L */}
                          <td
                            className={`py-3 px-3 font-tabular font-medium text-right ${
                              t.status === 'PLANNED'
                                ? 'text-slate-500'
                                : (t.grossPnlPaise || 0) < 0
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {t.status === 'PLANNED' ? 'Planned' : formatPaise(t.grossPnlPaise)}
                          </td>

                          {/* Charges */}
                          <td className="py-3 px-3 font-tabular text-right text-rose-400/80">
                            {t.status === 'PLANNED' ? '—' : formatPaise(t.chargesPaise)}
                          </td>

                          {/* Net Realized P&L */}
                          <td
                            className={`py-3 px-3 font-tabular font-bold text-right ${
                              t.status === 'PLANNED'
                                ? 'text-indigo-400'
                                : (t.netPnlPaise || 0) < 0
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {t.status === 'PLANNED' ? 'Plan Setup' : formatPaise(t.netPnlPaise)}
                          </td>

                          {/* Tags & Playbook */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {t.strategyId?.name && (
                                <span className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                                  {t.strategyId.name}
                                </span>
                              )}
                              {t.tags && t.tags.length > 0 ? (
                                <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                                  {t.tags[0]} {t.tags.length > 1 ? `+${t.tags.length - 1}` : ''}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 group-hover:text-slate-400 transition">
                                  + Add Setup
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Quick Delete Action */}
                          <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteTrade(t._id, e)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
                              title="Delete Trade"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab Content 3: Raw Executions Table */}
          {activeTab === 'executions' && (
            <div className="overflow-hidden rounded-xl border border-slate-800/80 bg-slate-900/30 backdrop-blur-sm shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/80 bg-slate-950/60 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-4 font-medium">Symbol</th>
                      <th className="py-3 px-3 font-medium">Type</th>
                      <th className="py-3 px-3 font-medium">Side</th>
                      <th className="py-3 px-3 font-medium text-right">Qty</th>
                      <th className="py-3 px-3 font-medium text-right">Price</th>
                      <th className="py-3 px-3 font-medium text-right">Turnover</th>
                      <th className="py-3 px-3 font-medium">Exchange</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {executions.map((e) => (
                      <tr key={e._id} className="hover:bg-slate-800/30 font-tabular">
                        <td className="py-2.5 px-4 font-medium text-white">{e.rawSymbol}</td>
                        <td className="py-2.5 px-3">{e.segment}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              e.side === 'BUY'
                                ? 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                                : 'border border-rose-500/20 bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {e.side}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">{e.quantity}</td>
                        <td className="py-2.5 px-3 text-right">{formatPaise(e.priceInPaise)}</td>
                        <td className="py-2.5 px-3 text-right text-slate-400">{formatPaise(e.valueInPaise)}</td>
                        <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">{e.exchange}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modals */}
      <FileUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onImportSuccess={handleImportSuccess}
      />

      <TradeDetailModal
        trade={selectedTrade}
        isOpen={!!selectedTrade}
        onClose={() => setSelectedTrade(null)}
        onUpdateTrade={(updated) => {
          setTrades(trades.map((t) => (t._id === updated._id ? updated : t)));
          setSelectedTrade(updated);
          loadData();
        }}
        onDeleteTrade={(deletedId) => {
          setTrades(trades.filter((t) => t._id !== deletedId));
          loadData();
        }}
      />

      <CreateTradeModal
        isOpen={isCreateTradeOpen}
        onClose={() => setIsCreateTradeOpen(false)}
        onTradeCreated={() => {
          loadData();
          setActiveTab('journal');
        }}
      />
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
