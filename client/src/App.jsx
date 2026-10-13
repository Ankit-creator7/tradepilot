import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import FileUploadModal from './components/FileUploadModal';
import TradeDetailModal from './components/TradeDetailModal';

function Dashboard() {
  const { user, logout, loading } = useAuth();
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [trades, setTrades] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [activeTab, setActiveTab] = useState('trades'); // 'trades' | 'executions'
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'WIN' | 'LOSS'
  const [executions, setExecutions] = useState([]);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  async function loadData() {
    fetchTrades();
    fetchExecutions();
  }

  async function fetchTrades() {
    try {
      const res = await fetch('/api/trades?limit=50');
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
      const res = await fetch('/api/executions?limit=50');
      if (res.ok) {
        const data = await res.json();
        setExecutions(data.executions || []);
      }
    } catch (err) {
      console.error('Failed to fetch executions:', err);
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

  function handleImportSuccess() {
    loadData();
  }

  const filteredTrades = trades.filter((t) => {
    if (statusFilter === 'WIN') return t.netPnlPaise > 0;
    if (statusFilter === 'LOSS') return t.netPnlPaise < 0;
    return true;
  });

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <header className="border-b border-gray-800 bg-gray-900/50 backdrop-blur px-6 py-3.5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 shadow-md shadow-emerald-500/20">
              <span className="text-sm font-bold text-white">TP</span>
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-white leading-tight">TradePilot</h1>
              <p className="text-[10px] uppercase tracking-wider text-emerald-400 font-medium">F&O Operating System</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {loading ? (
              <span className="text-xs text-gray-500">Checking session...</span>
            ) : user ? (
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsUploadOpen(true)}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-emerald-600 transition flex items-center gap-1.5"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  Import Trades
                </button>
                <div className="text-right">
                  <div className="text-xs font-medium text-gray-200">{user.name || user.email}</div>
                  <div className="text-[10px] text-gray-400 uppercase tracking-wider">
                    Broker: <span className="text-emerald-400">{user.defaultBroker}</span>
                  </div>
                </div>
                <button
                  onClick={logout}
                  className="rounded-lg border border-gray-800 bg-gray-900 px-3 py-1.5 text-xs font-medium text-gray-300 hover:bg-gray-800 hover:text-white transition"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-lg border border-gray-800 bg-gray-900 px-3 py-1.5 text-xs font-medium text-gray-300 hover:bg-gray-800 hover:text-white transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white shadow hover:bg-emerald-600 transition"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="p-6">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Top Banner & Summary Cards */}
          <div className="rounded-2xl border border-gray-800 bg-gray-900/60 p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {user ? `Welcome back, ${user.name || user.email.split('@')[0]}!` : 'Welcome to TradePilot'}
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  Journal your trades, tag setups, and analyze rule violations directly on matched position lifecycles.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Phase 4: Journal UI & Strategy Tagging Active
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Realized Gross P&L</p>
                <p className={`mt-2 text-2xl font-bold tracking-tight ${metrics?.totalGrossPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {metrics ? formatPaise(metrics.totalGrossPnlPaise) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">Sum of matched lots</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Regulatory Charges</p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-rose-400">
                  {metrics ? formatPaise(metrics.totalChargesPaise) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">STT + Brokerage + Txn + GST</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Net Realized P&L</p>
                <p className={`mt-2 text-2xl font-bold tracking-tight ${metrics?.totalNetPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {metrics ? formatPaise(metrics.totalNetPnlPaise) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">Gross minus charges</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Win / Loss Ratio</p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-white">
                  {metrics ? (
                    <span>
                      <span className="text-emerald-400">{metrics.winCount}W</span>{' '}
                      <span className="text-gray-600">/</span>{' '}
                      <span className="text-rose-400">{metrics.lossCount}L</span>
                    </span>
                  ) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">
                  {trades.length} matched position cycles
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Tabs and Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-800 gap-4">
            <div className="flex gap-6 text-sm font-medium">
              <button
                onClick={() => setActiveTab('trades')}
                className={`pb-3 border-b-2 transition ${activeTab === 'trades' ? 'border-emerald-500 text-white' : 'border-transparent text-gray-400 hover:text-gray-300'}`}
              >
                Matched Trades ({filteredTrades.length})
              </button>
              <button
                onClick={() => setActiveTab('executions')}
                className={`pb-3 border-b-2 transition ${activeTab === 'executions' ? 'border-emerald-500 text-white' : 'border-transparent text-gray-400 hover:text-gray-300'}`}
              >
                Raw Executions ({executions.length})
              </button>
            </div>

            {activeTab === 'trades' && (
              <div className="flex items-center gap-1.5 pb-2">
                <span className="text-xs text-gray-500 mr-1">Filter:</span>
                <button
                  onClick={() => setStatusFilter('ALL')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    statusFilter === 'ALL' ? 'bg-gray-800 text-white' : 'text-gray-400 hover:bg-gray-900'
                  }`}
                >
                  All ({trades.length})
                </button>
                <button
                  onClick={() => setStatusFilter('WIN')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    statusFilter === 'WIN' ? 'bg-emerald-500/20 text-emerald-400' : 'text-gray-400 hover:bg-gray-900'
                  }`}
                >
                  Wins ({trades.filter((t) => t.netPnlPaise > 0).length})
                </button>
                <button
                  onClick={() => setStatusFilter('LOSS')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    statusFilter === 'LOSS' ? 'bg-rose-500/20 text-rose-400' : 'text-gray-400 hover:bg-gray-900'
                  }`}
                >
                  Losses ({trades.filter((t) => t.netPnlPaise < 0).length})
                </button>
              </div>
            )}
          </div>

          {/* Matched Trades Table */}
          {activeTab === 'trades' && (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-6">
              <div className="flex justify-between items-center mb-3">
                <p className="text-xs text-gray-400">💡 Click any trade row to open its journal details, notes, and tags.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-gray-300">
                  <thead>
                    <tr className="border-b border-gray-800 text-gray-500 uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-3">Contract / Scrip</th>
                      <th className="py-2.5 px-3">Side</th>
                      <th className="py-2.5 px-3">Qty</th>
                      <th className="py-2.5 px-3">Avg Entry</th>
                      <th className="py-2.5 px-3">Avg Exit</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Gross P&L</th>
                      <th className="py-2.5 px-3">Charges</th>
                      <th className="py-2.5 px-3">Net P&L</th>
                      <th className="py-2.5 px-3">Setup / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800/60">
                    {filteredTrades.map((t) => (
                      <tr
                        key={t._id}
                        onClick={() => setSelectedTrade(t)}
                        className="hover:bg-gray-800/40 cursor-pointer transition"
                      >
                        <td className="py-2.5 px-3 font-medium text-white flex items-center gap-1.5">
                          {t.rawSymbol}
                          {t.notes && <span className="text-[10px] text-emerald-400">📝</span>}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${t.direction === 'LONG' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                            {t.direction}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">{t.exitQty || t.entryQty}</td>
                        <td className="py-2.5 px-3">{formatPaise(t.avgEntryPaise)}</td>
                        <td className="py-2.5 px-3">{formatPaise(t.avgExitPaise)}</td>
                        <td className="py-2.5 px-3 text-gray-400">{formatDate(t.enteredAt)}</td>
                        <td className={`py-2.5 px-3 font-semibold ${t.grossPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {formatPaise(t.grossPnlPaise)}
                        </td>
                        <td className="py-2.5 px-3 text-rose-400">{formatPaise(t.chargesPaise)}</td>
                        <td className={`py-2.5 px-3 font-bold ${t.netPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {formatPaise(t.netPnlPaise)}
                        </td>
                        <td className="py-2.5 px-3">
                          {t.tags && t.tags.length > 0 ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              {t.tags[0]} {t.tags.length > 1 ? `+${t.tags.length - 1}` : ''}
                            </span>
                          ) : (
                            <span className="text-gray-500 text-[11px]">+ Add Note</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Raw Executions Table */}
          {activeTab === 'executions' && (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-6">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-gray-300">
                  <thead>
                    <tr className="border-b border-gray-800 text-gray-500 uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-3">Symbol</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Side</th>
                      <th className="py-2.5 px-3">Qty</th>
                      <th className="py-2.5 px-3">Price</th>
                      <th className="py-2.5 px-3">Value</th>
                      <th className="py-2.5 px-3">Exchange</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800/60">
                    {executions.map((e) => (
                      <tr key={e._id} className="hover:bg-gray-800/30">
                        <td className="py-2 px-3 font-medium text-white">{e.rawSymbol}</td>
                        <td className="py-2 px-3">{e.segment}</td>
                        <td className="py-2 px-3">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${e.side === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                            {e.side}
                          </span>
                        </td>
                        <td className="py-2 px-3">{e.quantity}</td>
                        <td className="py-2 px-3">{formatPaise(e.priceInPaise)}</td>
                        <td className="py-2 px-3">{formatPaise(e.valueInPaise)}</td>
                        <td className="py-2 px-3 text-gray-500">{e.exchange}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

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
