import React from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

function Dashboard() {
  const { user, logout, loading } = useAuth();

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
                  Phase 1: Auth & Data Models Live
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Realized P&L (Today)</p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-400">₹0.00</p>
                <p className="mt-1 text-[11px] text-gray-600">Calculated from settled lot matches</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Open Positions</p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-gray-300">0</p>
                <p className="mt-1 text-[11px] text-gray-600">Position stream tracking</p>
              </div>
              <div className="rounded-xl border border-gray-800 bg-gray-950/80 p-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 font-medium">Charges Deducted</p>
                <p className="mt-2 text-2xl font-bold tracking-tight text-rose-400">₹0.00</p>
                <p className="mt-1 text-[11px] text-gray-600">STT + Txn + SEBI + Stamp + GST</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-dashed border-gray-800 bg-gray-900/30 p-8 text-center">
            <h3 className="text-base font-medium text-gray-300">Ready for Phase 2: Broker CSV Import</h3>
            <p className="mt-1 text-sm text-gray-500 max-w-lg mx-auto">
              In Phase 2, upload your Zerodha tradebook CSV to auto-parse executions, deduplicate fills, and initiate position walk matching.
            </p>
          </div>
        </div>
      </main>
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
