import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { useTheme } from '../context/ThemeContext';

function ChartTooltip({ active, payload, label, title = 'P&L' }) {
  if (active && payload && payload.length) {
    const val = payload[0].value;
    const tradeCount = payload[0]?.payload?.tradeCount;
    const isPos = val >= 0;
    return (
      <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 shadow-xl">
        <p className="text-[11px] font-semibold text-slate-700 dark:text-gray-300 mb-0.5">{label}</p>
        <p className={`text-xs font-bold ${isPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
          {title}: {isPos ? `+₹${val}` : `-₹${Math.abs(val)}`}
        </p>
        {tradeCount !== undefined && (
          <p className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono">
            {tradeCount} {tradeCount === 1 ? 'execution/lot' : 'executions/lots'}
          </p>
        )}
      </div>
    );
  }
  return null;
}

export default function AnalyticsDashboard({ analytics }) {
  const [timeframe, setTimeframe] = useState('daily'); // 'daily' | 'weekly' | 'monthly' | 'yearly'
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#1f2937' : '#e2e8f0';
  const axisStroke = isDark ? '#6b7280' : '#64748b';

  if (!analytics || !analytics.overview) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-gray-800 bg-white/80 dark:bg-gray-900/40 p-8 text-center text-slate-500 dark:text-gray-400 text-xs">
        No analytics data available yet. Import trades to generate performance charts.
      </div>
    );
  }

  const { overview, cumulativePnl, dailyPnl, weeklyPnl, monthlyPnl, yearlyPnl, strategyBreakdown, tagBreakdown } =
    analytics;

  function formatPaise(paise) {
    if (paise === undefined || paise === null) return '—';
    const isNegative = paise < 0;
    const formatted = (Math.abs(paise) / 100).toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
    });
    return isNegative ? `-${formatted}` : formatted;
  }

  const chartData = cumulativePnl.map((pt, i) => ({
    name: pt.date ? pt.date.slice(5) : `#${i + 1}`,
    pnl: parseFloat((pt.cumulativeNetPnlPaise / 100).toFixed(2)),
  }));

  const currentPnlList =
    timeframe === 'weekly'
      ? (weeklyPnl || [])
      : timeframe === 'monthly'
      ? (monthlyPnl || [])
      : timeframe === 'yearly'
      ? (yearlyPnl || [])
      : (dailyPnl || []);

  const barData = currentPnlList.map((d) => ({
    date: d.date || d.key,
    pnl: parseFloat((d.grossPnlPaise / 100).toFixed(2)),
    tradeCount: d.tradeCount,
  }));

  return (
    <div className="space-y-6">
      {/* Performance Summary Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold font-mono">
            Profit Factor
          </span>
          <p className="mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {overview.profitFactor || '0.00'}
          </p>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Gross wins / gross losses</p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold font-mono">
            Avg Win / Avg Loss
          </span>
          <p className="mt-1.5 font-tabular text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            <span className="text-emerald-600 dark:text-emerald-400">{formatPaise(overview.avgWinPaise)}</span>{' '}
            <span className="text-slate-400 dark:text-slate-600">/</span>{' '}
            <span className="text-rose-600 dark:text-rose-400">{formatPaise(overview.avgLossPaise)}</span>
          </p>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Average reward vs risk</p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold font-mono">
            Max Drawdown
          </span>
          <p className="mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400">
            {formatPaise(overview.maxDrawdownPaise)}
          </p>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Peak-to-trough decline</p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold font-mono">
            Trade Expectancy
          </span>
          <p
            className={`mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight ${
              overview.expectancyPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatPaise(overview.expectancyPaise)}
          </p>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Expected value per trade</p>
        </div>
      </div>

      {/* Visual Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Cumulative Equity Curve Chart */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-6 backdrop-blur-sm shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Cumulative Net Equity Curve</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Realized growth across executed trades</p>
            </div>
            <span
              className={`font-tabular text-xs font-bold ${
                overview.totalNetPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatPaise(overview.totalNetPnlPaise)}
            </span>
          </div>

          <div className="h-52 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="pnlGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" stroke={axisStroke} fontSize={10} />
                <YAxis stroke={axisStroke} fontSize={10} tickFormatter={(v) => `₹${v}`} />
                <Tooltip content={<ChartTooltip title="Net P&L" />} wrapperStyle={{ outline: 'none' }} />
                <Area
                  type="monotone"
                  dataKey="pnl"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#pnlGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Multi-Timeframe Realized P&L Bar Chart */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-6 backdrop-blur-sm shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {timeframe === 'weekly'
                  ? 'Weekly Realized P&L'
                  : timeframe === 'monthly'
                  ? 'Monthly Realized P&L'
                  : timeframe === 'yearly'
                  ? 'Yearly Realized P&L'
                  : 'Daily Realized P&L'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Trading performance grouped by {timeframe}</p>
            </div>

            {/* Timeframe Selector Pill Tabs */}
            <div className="flex bg-slate-100 dark:bg-slate-950/80 p-1 rounded-lg border border-slate-200 dark:border-slate-800 self-start sm:self-auto font-mono text-[11px]">
              {['daily', 'weekly', 'monthly', 'yearly'].map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold capitalize transition ${
                    timeframe === tf
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm border border-slate-300 dark:border-slate-700'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="h-52 sm:h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="date" stroke={axisStroke} fontSize={10} />
                <YAxis stroke={axisStroke} fontSize={10} tickFormatter={(v) => `₹${v}`} />
                <Tooltip content={<ChartTooltip title="Realized P&L" />} wrapperStyle={{ outline: 'none' }} />
                <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                  {barData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.pnl >= 0 ? '#10b981' : '#f43f5e'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Strategy and Behavioral Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Strategy Breakdown */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-5 sm:p-6 backdrop-blur-sm shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">Playbook Strategy Performance</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Net P&L and win rate grouped by tagged setup</p>

          <div className="space-y-3">
            {strategyBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-gray-500">No strategies tagged yet. Tag trades in the journal.</p>
            ) : (
              strategyBreakdown.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950/60 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{s.name}</span>
                    <p className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5">
                      {s.totalTrades} {s.totalTrades === 1 ? 'trade' : 'trades'} • {s.winRate}% Win Rate ({s.winCount}W / {s.lossCount}L)
                    </p>
                  </div>
                  <span
                    className={`font-bold ${
                      s.netPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatPaise(s.netPnlPaise)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Psychology / Mistakes Breakdown */}
        <div className="rounded-2xl border border-slate-200 dark:border-gray-800 bg-white/90 dark:bg-gray-900/50 p-6 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">Behavioral Pitfalls & Habits</h3>
          <p className="text-xs text-slate-500 dark:text-gray-400 mb-4">Financial impact of tagged rules and mistakes</p>

          <div className="space-y-3">
            {tagBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-gray-500">No rule tags recorded yet. Add tags in the trade modal.</p>
            ) : (
              tagBreakdown.map((tb) => (
                <div
                  key={tb.tag}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-950/60 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-200 dark:bg-gray-800 text-slate-700 dark:text-gray-200">
                      {tb.tag}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-gray-500">
                      {tb.count} {tb.count === 1 ? 'trade' : 'trades'} • {tb.winRate}% Win
                    </span>
                  </div>
                  <span
                    className={`font-bold ${
                      tb.netPnlPaise < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatPaise(tb.netPnlPaise)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
