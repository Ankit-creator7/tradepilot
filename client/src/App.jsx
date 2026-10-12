import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import FileUploadModal from './components/FileUploadModal';

function Dashboard() {
  const { user, logout, loading } = useAuth();
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const [executions, setExecutions] = useState([]);

  useEffect(() => {
    if (user) {
      fetchExecutions();
    }
  }, [user]);

  async function fetchExecutions() {
    try {
      const res = await fetch('/api/executions?limit=10');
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

  function handleImportSuccess(result) {
    setImportSummary(result.reportSummary);
    fetchExecutions();
  }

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
          <div className="rounded-2xl border border-gray-800 bg-gray-900/60 p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {user ? `Welcome back, ${user.name || user.email.split('@')[0]}!` : 'Welcome to TradePilot'}
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  Your deterministic F&O trading journal with exact paise P&L and local Indian charges.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Phase 2: Live Ingestion & Verification
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Realized Gross P&L</p>
                <p className={`mt-2 text-2xl font-bold tracking-tight ${importSummary?.realisedPnlPaise < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {importSummary ? formatPaise(importSummary.realisedPnlPaise) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">Verified from broker statement</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Verified Charges</p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-rose-400">
                  {importSummary ? formatPaise(importSummary.totalChargesPaise) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">Brokerage + STT + Txn + GST</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Net Realized P&L</p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-white">
                  {importSummary ? formatPaise(importSummary.realisedPnlPaise - importSummary.totalChargesPaise) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">Gross P&L minus total charges</p>
              </div>
            </div>
          </div>

          {/* Quick Actions / Upload CTA */}
          {user && (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/40 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Import Your Broker Tradebook or Statement</h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Drop your Groww F&O P&L CSV statement or order history to calculate exact P&L to the paise.
                </p>
              </div>
              <button
                onClick={() => setIsUploadOpen(true)}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 transition shrink-0"
              >
                Upload File (.csv / .xlsx)
              </button>
            </div>
          )}

          {/* Recent Executions Preview */}
          {executions.length > 0 && (
            <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-6">
              <h3 className="text-sm font-semibold text-white mb-4">Latest Ingested Executions ({executions.length})</h3>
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
