import { BrowserRouter, Routes, Route } from 'react-router-dom';

function Dashboard() {
  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <header className="border-b border-gray-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-emerald-500 flex items-center justify-center">
              <span className="text-sm font-bold text-white">TP</span>
            </div>
            <h1 className="text-xl font-semibold tracking-tight">TradePilot</h1>
          </div>
          <span className="text-xs text-gray-500">v0.1.0</span>
        </div>
      </header>

      <main className="p-6">
        <div className="mx-auto max-w-5xl">
          <div className="rounded-xl border border-gray-800 bg-gray-900 p-8">
            <h2 className="text-lg font-medium text-gray-300">Welcome to TradePilot</h2>
            <p className="mt-2 text-sm text-gray-500">
              Your personal F&O trading journal and analytics workspace.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                <p className="text-xs text-gray-500">Today's P&L</p>
                <p className="mt-1 text-2xl font-semibold text-emerald-400">—</p>
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                <p className="text-xs text-gray-500">Open Positions</p>
                <p className="mt-1 text-2xl font-semibold text-gray-300">—</p>
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                <p className="text-xs text-gray-500">Trades This Week</p>
                <p className="mt-1 text-2xl font-semibold text-gray-300">—</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
