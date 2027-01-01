import React, { Suspense, lazy, useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ThemeToggle from './components/ThemeToggle';
import TradingCalendarHeatmap from './components/TradingCalendarHeatmap';
import DateRangeFilterBar from './components/DateRangeFilterBar';
import { EMPTY_TRADE_FILTERS } from './utils/nlFilterParser';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
const FileUploadModal = lazy(() => import('./components/FileUploadModal'));
const TradeDetailModal = lazy(() => import('./components/TradeDetailModal'));
const CreateTradeModal = lazy(() => import('./components/CreateTradeModal'));
const AnalyticsDashboard = lazy(() => import('./components/AnalyticsDashboard'));
const AiAssistant = lazy(() => import('./components/AiAssistant'));
const MultiLegStrategies = lazy(() => import('./components/MultiLegStrategies'));
const FilterDrawerModal = lazy(() => import('./components/FilterDrawerModal'));

function PanelFallback() {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/40 p-10 text-center text-xs text-slate-500 dark:text-slate-400">
      Loading view...
    </div>
  );
}

function getTodayIstDate() {
  const istMs = Date.now() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().split('T')[0];
}

function parseIsoDateUtc(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcIsoDate(dt) {
  return dt.toISOString().split('T')[0];
}

function getIstDateKey(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 330 * 60 * 1000).toISOString().split('T')[0];
}

function buildFallbackCalendarDays(trades = []) {
  const map = new Map();
  for (const t of trades) {
    if (t.status !== 'CLOSED') continue;
    const dateStr = getIstDateKey(t.exitedAt || t.enteredAt);
    if (!dateStr) continue;
    if (!map.has(dateStr)) {
      map.set(dateStr, {
        date: dateStr,
        tradeCount: 0,
        winCount: 0,
        lossCount: 0,
        grossPnlPaise: 0,
        chargesPaise: 0,
        netPnlPaise: 0,
      });
    }
    const day = map.get(dateStr);
    const net = t.netPnlPaise || 0;
    day.tradeCount += 1;
    day.grossPnlPaise += t.grossPnlPaise || 0;
    day.chargesPaise += t.chargesPaise || 0;
    day.netPnlPaise += net;
    if (net > 0) day.winCount += 1;
    else if (net < 0) day.lossCount += 1;
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function computeClientMetrics(tradeList = []) {
  const closed = tradeList.filter((t) => t.status === 'CLOSED');
  const totalGrossPnlPaise = closed.reduce((s, t) => s + (t.grossPnlPaise || 0), 0);
  const totalChargesPaise = closed.reduce((s, t) => s + (t.chargesPaise || 0), 0);
  return {
    totalGrossPnlPaise,
    totalChargesPaise,
    totalNetPnlPaise: totalGrossPnlPaise - totalChargesPaise,
    winCount: closed.filter((t) => (t.netPnlPaise || 0) > 0).length,
    lossCount: closed.filter((t) => (t.netPnlPaise || 0) < 0).length,
  };
}

function filterTradesClientSide(tradeList = [], bounds, filters = EMPTY_TRADE_FILTERS) {
  const startMs = bounds?.startDate ? new Date(bounds.startDate).getTime() : null;
  const endMs = bounds?.endDate ? new Date(bounds.endDate).getTime() : null;
  const minPnlPaise = filters.minProfit !== '' ? Math.round(Number(filters.minProfit) * 100) : null;
  const maxPnlPaise = filters.maxProfit !== '' ? Math.round(Number(filters.maxProfit) * 100) : null;
  const minHold = filters.minHoldMinutes !== '' ? Number(filters.minHoldMinutes) : null;
  const maxHold = filters.maxHoldMinutes !== '' ? Number(filters.maxHoldMinutes) : null;
  const minQty = filters.minQty !== '' ? Number(filters.minQty) : null;
  const maxQty = filters.maxQty !== '' ? Number(filters.maxQty) : null;

  return tradeList.filter((t) => {
    if (startMs !== null || endMs !== null) {
      const dt = t.exitedAt || t.enteredAt;
      if (!dt) return false;
      const ms = new Date(dt).getTime();
      if (startMs !== null && ms < startMs) return false;
      if (endMs !== null && ms > endMs) return false;
    }

    if (filters.symbols?.length > 0) {
      const sym = (t.symbol || '').trim().toUpperCase();
      const rawSym = (t.rawSymbol || '').trim().toUpperCase();
      const matched = filters.symbols.some((rawTarget) => {
        const s = rawTarget.trim().toUpperCase();
        if (sym === s || rawSym === s) return true;
        return rawSym.startsWith(`${s} `) || rawSym.startsWith(`${s}-`);
      });
      if (!matched) return false;
    }

    if (filters.directions?.length > 0 && !filters.directions.includes(t.direction)) return false;
    if (filters.segments?.length > 0 && !filters.segments.includes(t.segment)) return false;
    if (filters.statuses?.length > 0 && !filters.statuses.includes(t.status)) return false;

    if (filters.strategyIds?.length > 0) {
      const sid = t.strategyId?._id ? t.strategyId._id.toString() : t.strategyId || 'untagged';
      if (!filters.strategyIds.includes(sid)) return false;
    }

    if (filters.tags?.length > 0) {
      const tTags = t.tags || [];
      if (!filters.tags.some((tag) => tTags.includes(tag))) return false;
    }

    if (minPnlPaise !== null && !Number.isNaN(minPnlPaise) && (t.netPnlPaise ?? 0) < minPnlPaise) return false;
    if (maxPnlPaise !== null && !Number.isNaN(maxPnlPaise) && (t.netPnlPaise ?? 0) > maxPnlPaise) return false;

    if (minHold !== null || maxHold !== null) {
      if (!t.enteredAt || !t.exitedAt) return false;
      const holdMin = Math.round((new Date(t.exitedAt).getTime() - new Date(t.enteredAt).getTime()) / 60000);
      if (minHold !== null && holdMin < minHold) return false;
      if (maxHold !== null && holdMin > maxHold) return false;
    }

    const qty = t.exitQty || t.entryQty || 0;
    if (minQty !== null && !Number.isNaN(minQty) && qty < minQty) return false;
    if (maxQty !== null && !Number.isNaN(maxQty) && qty > maxQty) return false;

    if (filters.notesFilter === 'WITH_NOTES' && !t.notes?.trim() && !t.tradePlan?.trim()) return false;
    if (filters.notesFilter === 'WITHOUT_NOTES' && (t.notes?.trim() || t.tradePlan?.trim())) return false;

    return true;
  });
}

function countActiveTradeFilters(filters = EMPTY_TRADE_FILTERS) {
  let count = 0;
  if (filters.symbols?.length) count++;
  if (filters.directions?.length) count++;
  if (filters.segments?.length) count++;
  if (filters.statuses?.length) count++;
  if (filters.minProfit !== '' || filters.maxProfit !== '') count++;
  if (filters.minHoldMinutes !== '' || filters.maxHoldMinutes !== '') count++;
  if (filters.minQty !== '' || filters.maxQty !== '') count++;
  if (filters.strategyIds?.length) count++;
  if (filters.tags?.length) count++;
  if (filters.notesFilter && filters.notesFilter !== 'ALL') count++;
  return count;
}

function buildFilterQueryParams(bounds, filters = EMPTY_TRADE_FILTERS, extra = {}) {
  const params = new URLSearchParams(extra);
  if (bounds?.startDate) params.set('startDate', bounds.startDate);
  if (bounds?.endDate) params.set('endDate', bounds.endDate);
  if (filters.symbols?.length) params.set('symbols', filters.symbols.join(','));
  if (filters.directions?.length) params.set('directions', filters.directions.join(','));
  if (filters.segments?.length) params.set('segments', filters.segments.join(','));
  if (filters.statuses?.length) params.set('statuses', filters.statuses.join(','));
  if (filters.strategyIds?.length) params.set('strategyIds', filters.strategyIds.join(','));
  if (filters.tags?.length) params.set('tags', filters.tags.join(','));
  if (filters.minProfit !== '') params.set('minPnlPaise', String(Math.round(Number(filters.minProfit) * 100)));
  if (filters.maxProfit !== '') params.set('maxPnlPaise', String(Math.round(Number(filters.maxProfit) * 100)));
  if (filters.minHoldMinutes !== '') params.set('minHoldMinutes', filters.minHoldMinutes);
  if (filters.maxHoldMinutes !== '') params.set('maxHoldMinutes', filters.maxHoldMinutes);
  if (filters.minQty !== '') params.set('minQty', filters.minQty);
  if (filters.maxQty !== '') params.set('maxQty', filters.maxQty);
  if (filters.notesFilter && filters.notesFilter !== 'ALL') params.set('notesFilter', filters.notesFilter);
  return params;
}

function shiftAnchorDate(mode, anchorDate, delta) {
  const dt = parseIsoDateUtc(anchorDate);
  if (mode === 'week') {
    dt.setUTCDate(dt.getUTCDate() + delta * 7);
  } else if (mode === 'month') {
    dt.setUTCDate(1);
    dt.setUTCMonth(dt.getUTCMonth() + delta);
  } else if (mode === 'year') {
    dt.setUTCFullYear(dt.getUTCFullYear() + delta);
  } else if (mode === 'day') {
    dt.setUTCDate(dt.getUTCDate() + delta);
  }
  return formatUtcIsoDate(dt);
}

function computePeriodBounds(mode, anchorDate, customStart = '', customEnd = '') {
  if (mode === 'all') {
    return { startDate: null, endDate: null, label: 'All Time', activeDayDate: null, activeMonthKey: null };
  }

  const todayStr = getTodayIstDate();

  if (mode === 'today') {
    const tDt = parseIsoDateUtc(todayStr);
    const lbl = tDt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return {
      startDate: `${todayStr}T00:00:00.000+05:30`,
      endDate: `${todayStr}T23:59:59.999+05:30`,
      label: `Today (${lbl})`,
      activeDayDate: todayStr,
      activeMonthKey: null,
    };
  }

  if (mode === 'last7' || mode === 'last30') {
    const daysBack = mode === 'last7' ? 6 : 30;
    const startDt = parseIsoDateUtc(todayStr);
    startDt.setUTCDate(startDt.getUTCDate() - daysBack);
    const startStr = formatUtcIsoDate(startDt);
    const startLbl = startDt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return {
      startDate: `${startStr}T00:00:00.000+05:30`,
      endDate: `${todayStr}T23:59:59.999+05:30`,
      label: `${startLbl} - Today`,
      activeDayDate: null,
      activeMonthKey: null,
    };
  }

  if (mode === 'custom') {
    const startLbl = customStart
      ? parseIsoDateUtc(customStart).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
      : 'Start';
    const endLbl = customEnd
      ? (customEnd === todayStr
          ? 'Today'
          : parseIsoDateUtc(customEnd).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }))
      : 'Today';
    return {
      startDate: customStart ? `${customStart}T00:00:00.000+05:30` : null,
      endDate: customEnd ? `${customEnd}T23:59:59.999+05:30` : null,
      label: `${startLbl} - ${endLbl}`,
      activeDayDate: null,
      activeMonthKey: null,
    };
  }

  const dt = parseIsoDateUtc(anchorDate);
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth();

  if (mode === 'day') {
    return {
      startDate: `${anchorDate}T00:00:00.000+05:30`,
      endDate: `${anchorDate}T23:59:59.999+05:30`,
      label: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
      activeDayDate: anchorDate,
      activeMonthKey: null,
    };
  }

  if (mode === 'week') {
    const dayOfWeek = dt.getUTCDay();
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const mon = new Date(dt);
    mon.setUTCDate(dt.getUTCDate() + diffToMon);
    const sun = new Date(mon);
    sun.setUTCDate(mon.getUTCDate() + 6);

    const startStr = formatUtcIsoDate(mon);
    const endStr = formatUtcIsoDate(sun);
    const monLbl = mon.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const sunLbl = sun.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return {
      startDate: `${startStr}T00:00:00.000+05:30`,
      endDate: `${endStr}T23:59:59.999+05:30`,
      label: `${monLbl} - ${sunLbl}`,
      activeDayDate: null,
      activeMonthKey: null,
    };
  }

  if (mode === 'month') {
    const first = new Date(Date.UTC(y, m, 1));
    const last = new Date(Date.UTC(y, m + 1, 0));
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    return {
      startDate: `${formatUtcIsoDate(first)}T00:00:00.000+05:30`,
      endDate: `${formatUtcIsoDate(last)}T23:59:59.999+05:30`,
      label: first.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      activeDayDate: null,
      activeMonthKey: monthKey,
    };
  }

  // 'year'
  return {
    startDate: `${y}-01-01T00:00:00.000+05:30`,
    endDate: `${y}-12-31T23:59:59.999+05:30`,
    label: `${y}`,
    activeDayDate: null,
    activeMonthKey: null,
  };
}

function Dashboard() {
  const { user, logout, loginDemo, loading } = useAuth();
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isCreateTradeOpen, setIsCreateTradeOpen] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [trades, setTrades] = useState([]);
  const [tradesLoading, setTradesLoading] = useState(false);
  const [allTradesCache, setAllTradesCache] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [multiLegData, setMultiLegData] = useState(null);
  const [activeTab, setActiveTab] = useState('journal'); // 'analytics' | 'journal' | 'multileg' | 'ai' | 'executions'
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PLANNED' | 'WIN' | 'LOSS'
  const [executions, setExecutions] = useState([]);
  const [demoLoading, setDemoLoading] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [periodMode, setPeriodMode] = useState('all'); // 'all' | 'today' | 'last7' | 'week' | 'last30' | 'month' | 'year' | 'day' | 'custom'
  const [anchorDate, setAnchorDate] = useState(() => getTodayIstDate());
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [tradeFilters, setTradeFilters] = useState(EMPTY_TRADE_FILTERS);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [showCalendar, setShowCalendar] = useState(true);

  const periodBounds = computePeriodBounds(periodMode, anchorDate, customStart, customEnd);
  const activeFilterCount = countActiveTradeFilters(tradeFilters);
  const isLegacyBackend = Boolean(analytics && !Array.isArray(analytics.calendarDays));

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  async function handleInstallApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  useEffect(() => {
    if (user) {
      fetchExecutions();
      fetchMultiLeg();
    } else {
      setTrades([]);
      setAllTradesCache([]);
      setMetrics(null);
      setAnalytics(null);
      setMultiLegData(null);
      setExecutions([]);
      setSelectedTrade(null);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchTrades(periodBounds, tradeFilters);
      fetchAnalytics(periodBounds, tradeFilters);
    }
  }, [user, periodMode, anchorDate, customStart, customEnd, tradeFilters]);

  async function handleDemoLaunch() {
    setDemoLoading(true);
    try {
      await loginDemo();
    } catch (err) {
      console.error('Demo login failed:', err);
    } finally {
      setDemoLoading(false);
    }
  }

  async function refreshAllTradesCache() {
    try {
      const res = await fetch('/api/trades?limit=200');
      if (res.ok) {
        const data = await res.json();
        setAllTradesCache(data.trades || []);
      }
    } catch {
      // Ignore background cache refresh errors
    }
  }

  async function loadData(bounds = periodBounds, filters = tradeFilters) {
    fetchTrades(bounds, filters);
    if (bounds?.startDate || bounds?.endDate || countActiveTradeFilters(filters) > 0) {
      refreshAllTradesCache();
    }
    fetchExecutions();
    fetchAnalytics(bounds, filters);
    fetchMultiLeg();
  }

  async function fetchTrades(bounds = periodBounds, filters = tradeFilters) {
    setTradesLoading(true);
    try {
      const params = buildFilterQueryParams(bounds, filters, { limit: '200' });
      const res = await fetch(`/api/trades?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const fetched = data.trades || [];
        setTrades(fetched);
        setMetrics(data.metrics || null);
        if (!bounds?.startDate && !bounds?.endDate && countActiveTradeFilters(filters) === 0) {
          setAllTradesCache(fetched);
        }
      }
    } catch (err) {
      console.error('Failed to fetch trades:', err);
    } finally {
      setTradesLoading(false);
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

  async function fetchAnalytics(bounds = periodBounds, filters = tradeFilters) {
    try {
      const params = buildFilterQueryParams(bounds, filters);
      const qs = params.toString();
      const res = await fetch(`/api/analytics${qs ? `?${qs}` : ''}`);
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data);
      }
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    }
  }

  async function fetchMultiLeg() {
    try {
      const res = await fetch('/api/multi-leg');
      if (res.ok) {
        const data = await res.json();
        setMultiLegData(data);
      }
    } catch (err) {
      console.error('Failed to fetch multi-leg strategies:', err);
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

  const symbolSource = allTradesCache.length ? allTradesCache : trades;
  const availableSymbols = Array.from(
    new Set(symbolSource.map((t) => (t.symbol || '').toUpperCase()).filter(Boolean)),
  ).sort();
  const availableTags = Array.from(
    new Set(symbolSource.flatMap((t) => t.tags || []).filter(Boolean)),
  ).sort();
  const strategyNameMap = symbolSource.reduce((acc, t) => {
    if (t.strategyId && typeof t.strategyId === 'object' && t.strategyId._id) {
      acc[t.strategyId._id] = t.strategyId.name;
    }
    return acc;
  }, {});

  const needsClientFallback = isLegacyBackend && (periodMode !== 'all' || activeFilterCount > 0);
  const activeTrades = needsClientFallback
    ? filterTradesClientSide(symbolSource, periodBounds, tradeFilters)
    : trades;

  const activeMetrics = needsClientFallback
    ? computeClientMetrics(activeTrades)
    : metrics;

  const calendarDaysData = Array.isArray(analytics?.calendarDays)
    ? analytics.calendarDays
    : buildFallbackCalendarDays(symbolSource);

  const filteredTrades = activeTrades.filter((t) => {
    if (statusFilter === 'PLANNED') return t.status === 'PLANNED';
    if (statusFilter === 'WIN') return t.netPnlPaise > 0 && t.status !== 'PLANNED';
    if (statusFilter === 'LOSS') return t.netPnlPaise < 0 && t.status !== 'PLANNED';
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#07090e] bg-grid-mesh text-slate-900 dark:text-slate-200 transition-colors">
      {/* Top Professional Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 dark:border-slate-800/80 bg-white/85 dark:bg-[#07090e]/85 backdrop-blur-md px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 shadow-sm shadow-emerald-500/10">
              <span className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">TP</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">TradePilot</span>
                <span className="hidden xs:inline-block sm:inline-block rounded border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/80 px-1.5 py-0.2 font-mono text-[9px] font-semibold tracking-wider text-slate-600 dark:text-slate-400 uppercase">
                  NFO
                </span>
              </div>
              <p className="hidden sm:block text-[10px] text-slate-500 dark:text-slate-400">
                F&O Execution Journal & Charges Engine
              </p>
            </div>
          </div>

          {/* Navigation Actions */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <ThemeToggle showLabel />
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallApp}
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition hidden sm:flex items-center gap-1"
                title="Install TradePilot on this device"
              >
                <span>Install App</span>
              </button>
            )}
            {loading ? (
              <span className="font-mono text-xs text-slate-500">Connecting...</span>
            ) : user ? (
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                {/* Single Primary Action: + Log Trade */}
                <button
                  onClick={() => setIsCreateTradeOpen(true)}
                  className="rounded-lg bg-emerald-600 dark:bg-emerald-500 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-white dark:text-slate-950 shadow-sm shadow-emerald-500/20 hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] transition flex items-center gap-1"
                >
                  <svg className="w-3.5 h-3.5 stroke-[2.5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  <span className="sm:hidden">Log</span>
                  <span className="hidden sm:inline">Log Trade</span>
                </button>

                {/* Secondary Action: Import Broker Report */}
                <button
                  onClick={() => setIsUploadOpen(true)}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition flex items-center gap-1.5"
                  title="Import official Groww F&O P&L statement"
                >
                  <svg className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  <span className="hidden sm:inline">Import Report</span>
                </button>

                {/* User Profile Pill */}
                <div className="hidden md:flex items-center gap-2 border-l border-slate-200 dark:border-slate-800/80 pl-3 ml-1">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {(user.name || user.email).charAt(0).toUpperCase()}
                  </div>
                  <div className="text-left text-xs">
                    <div className="font-medium text-slate-800 dark:text-slate-200 leading-tight">
                      {user.name || user.email.split('@')[0]}
                    </div>
                    <div className="font-mono text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {user.defaultBroker || 'GROWW'}
                    </div>
                  </div>
                </div>

                <button
                  onClick={logout}
                  className="rounded-lg border border-slate-200 dark:border-slate-800/80 p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 dark:hover:text-rose-400 transition"
                  title="Sign Out"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleDemoLaunch}
                  disabled={demoLoading}
                  className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 transition"
                >
                  {demoLoading ? 'Loading...' : 'Demo'}
                </button>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="hidden sm:inline-block rounded-lg bg-emerald-600 dark:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-emerald-500 dark:hover:bg-emerald-400 transition"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="p-3 sm:p-6 lg:p-8 pb-24 sm:pb-8">
        <div className="mx-auto max-w-7xl space-y-6">
          {!loading && !user && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-sky-500/25 bg-sky-50 dark:bg-sky-950/20 px-5 py-4 backdrop-blur-sm">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Explore TradePilot with pre-loaded F&O trades, Iron Condors & Behavioral Audits
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Sign in with your own account or launch the synthetic demo workspace (<span className="font-mono text-sky-700 dark:text-sky-300">demo@tradepilot.in</span>).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDemoLaunch}
                  disabled={demoLoading}
                  className="rounded-lg bg-sky-600 text-white hover:bg-sky-500 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 px-4 py-2 text-xs font-semibold disabled:opacity-50 transition"
                >
                  {demoLoading ? 'Loading Demo...' : 'Launch Demo Workspace'}
                </button>
              </div>
            </div>
          )}

          {/* Unified Date Range + Multi-Criteria Filter Control Bar */}
          {user && (
            <div className="space-y-2">
              <DateRangeFilterBar
                periodMode={periodMode}
                periodLabel={periodBounds.label}
                customStart={customStart}
                customEnd={customEnd}
                activeFilterCount={activeFilterCount}
                onSelectPreset={(preset) => {
                  setPeriodMode(preset);
                  if (['week', 'month', 'year'].includes(preset)) {
                    setAnchorDate(getTodayIstDate());
                  }
                }}
                onApplyCustomRange={(start, end) => {
                  setCustomStart(start);
                  setCustomEnd(end);
                  setPeriodMode('custom');
                }}
                onStepPeriod={(delta) => setAnchorDate(shiftAnchorDate(periodMode, anchorDate, delta))}
                onOpenFilters={() => setIsFilterModalOpen(true)}
                onClearAllFilters={() => {
                  setPeriodMode('all');
                  setCustomStart('');
                  setCustomEnd('');
                  setTradeFilters(EMPTY_TRADE_FILTERS);
                }}
                showCalendar={showCalendar}
                onToggleCalendar={() => setShowCalendar((prev) => !prev)}
                isLegacyBackend={isLegacyBackend}
              />

              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 font-medium mr-1">Active filters:</span>
                  {tradeFilters.symbols.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Symbols: {tradeFilters.symbols.join(', ')}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, symbols: [] }))}>×</button>
                    </span>
                  )}
                  {tradeFilters.directions.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Side: {tradeFilters.directions.map((d) => (d === 'LONG' ? 'Buy' : 'Sell')).join(', ')}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, directions: [] }))}>×</button>
                    </span>
                  )}
                  {tradeFilters.segments.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Segment: {tradeFilters.segments.join(', ')}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, segments: [] }))}>×</button>
                    </span>
                  )}
                  {tradeFilters.statuses?.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Status: {tradeFilters.statuses.join(', ')}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, statuses: [] }))}>×</button>
                    </span>
                  )}
                  {tradeFilters.strategyIds?.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Playbook: {tradeFilters.strategyIds.map((id) => strategyNameMap[id] || id.slice(-6)).join(', ')}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, strategyIds: [] }))}>×</button>
                    </span>
                  )}
                  {tradeFilters.notesFilter && tradeFilters.notesFilter !== 'ALL' && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Notes: {tradeFilters.notesFilter === 'WITH_NOTES' ? 'With Notes' : 'Without Notes'}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, notesFilter: 'ALL' }))}>×</button>
                    </span>
                  )}
                  {(tradeFilters.minProfit !== '' || tradeFilters.maxProfit !== '') && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Profit: ₹{tradeFilters.minProfit || '−∞'} to ₹{tradeFilters.maxProfit || '+∞'}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, minProfit: '', maxProfit: '' }))}>×</button>
                    </span>
                  )}
                  {(tradeFilters.minHoldMinutes !== '' || tradeFilters.maxHoldMinutes !== '') && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Hold: {tradeFilters.minHoldMinutes || '0'}m – {tradeFilters.maxHoldMinutes || '∞'}m
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, minHoldMinutes: '', maxHoldMinutes: '' }))}>×</button>
                    </span>
                  )}
                  {(tradeFilters.minQty !== '' || tradeFilters.maxQty !== '') && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Qty: {tradeFilters.minQty || '0'} – {tradeFilters.maxQty || '∞'}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, minQty: '', maxQty: '' }))}>×</button>
                    </span>
                  )}
                  {tradeFilters.tags.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-700 dark:text-indigo-300">
                      Tags: {tradeFilters.tags.join(', ')}
                      <button type="button" onClick={() => setTradeFilters((p) => ({ ...p, tags: [] }))}>×</button>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Executive Performance Summary HUD */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* Net Realized P&L */}
            <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Net Realized P&L
              </span>
              <p
                className={`mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight ${
                  (activeMetrics?.totalNetPnlPaise || 0) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {activeMetrics ? formatPaise(activeMetrics.totalNetPnlPaise) : '—'}
              </p>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Post-regulatory charges</p>
            </div>

            {/* Gross Realized P&L */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Gross Realized P&L
              </span>
              <p
                className={`mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight ${
                  (activeMetrics?.totalGrossPnlPaise || 0) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {activeMetrics ? formatPaise(activeMetrics.totalGrossPnlPaise) : '—'}
              </p>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">Sum of matched lot pairs</p>
            </div>

            {/* Regulatory Charges */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Regulatory Taxes & Fees
              </span>
              <p className="mt-1.5 font-tabular text-xl sm:text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400/90">
                {activeMetrics ? formatPaise(activeMetrics.totalChargesPaise) : '—'}
              </p>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">STT • Brokerage • Txn • GST</p>
            </div>

            {/* Win / Loss Performance */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Win / Loss Performance
              </span>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-tabular text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {activeMetrics ? `${activeMetrics.winCount}W / ${activeMetrics.lossCount}L` : '—'}
                </span>
                {activeMetrics && (activeMetrics.winCount + activeMetrics.lossCount > 0) && (
                  <span className="font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    ({((activeMetrics.winCount / (activeMetrics.winCount + activeMetrics.lossCount)) * 100).toFixed(1)}%)
                  </span>
                )}
              </div>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                {tradesLoading && !activeMetrics
                  ? 'Loading positions…'
                  : `${activeTrades.length} positions • PF ${analytics?.overview?.profitFactor ?? '0.00'}`}
              </p>
            </div>
          </div>

          {/* LeetCode-style Annual P&L Calendar Heatmap */}
          {user && showCalendar && (
            <TradingCalendarHeatmap
              calendarDays={calendarDaysData}
              activeDayDate={periodBounds.activeDayDate}
              activeMonthKey={periodBounds.activeMonthKey}
              onSelectDay={(dateStr) => {
                if (periodMode === 'day' && anchorDate === dateStr) {
                  setPeriodMode('all');
                } else {
                  setAnchorDate(dateStr);
                  setPeriodMode('day');
                }
              }}
              onSelectMonth={(monthKey) => {
                const targetAnchor = `${monthKey}-01`;
                if (periodMode === 'month' && periodBounds.activeMonthKey === monthKey) {
                  setPeriodMode('all');
                } else {
                  setAnchorDate(targetAnchor);
                  setPeriodMode('month');
                }
              }}
              onSelectYear={(yr) => {
                if (periodMode === 'year') {
                  setAnchorDate(`${yr}-01-01`);
                }
              }}
            />
          )}

          {/* Section Navigation Tabs & Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-3">
            {/* Desktop / Tablet Segmented Navigation Tabs */}
            <div className="hidden sm:flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/80 p-1 rounded-xl border border-slate-200 dark:border-slate-800/80 overflow-x-auto no-scrollbar max-w-full">
              <button
                onClick={() => setActiveTab('journal')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  activeTab === 'journal'
                    ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>Trade Journal</span>
                <span className="font-mono text-[10px] rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 px-1.5 py-0.2">
                  {activeTrades.length}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  activeTab === 'analytics'
                    ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>Analytics & Charts</span>
              </button>

              <button
                onClick={() => setActiveTab('multileg')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  activeTab === 'multileg'
                    ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>Multi-Leg Combos</span>
                <span className="font-mono text-[10px] rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 px-1.5 py-0.2">
                  {multiLegData?.totalGroups || 0}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('ai')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  activeTab === 'ai'
                    ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className={`flex h-3.5 w-3.5 items-center justify-center rounded text-[8px] font-bold font-mono ${
                  activeTab === 'ai'
                    ? 'bg-purple-400/30 text-white'
                    : 'bg-purple-500/15 dark:bg-purple-400/20 text-purple-700 dark:text-purple-300'
                }`}>
                  QA
                </span>
                <span>Behavioral Audit</span>
              </button>

              <button
                onClick={() => setActiveTab('executions')}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  activeTab === 'executions'
                    ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>Raw Executions</span>
                <span className="font-mono text-[10px] rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 px-1.5 py-0.2">
                  {executions.length}
                </span>
              </button>
            </div>

            {/* Filter Chips (Visible in Journal view) */}
            {activeTab === 'journal' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1 shrink-0">View:</span>
                {[
                  { id: 'ALL', label: `All (${activeTrades.length})` },
                  { id: 'PLANNED', label: `Plans (${activeTrades.filter((t) => t.status === 'PLANNED').length})` },
                  { id: 'WIN', label: `Wins (${activeTrades.filter((t) => t.netPnlPaise > 0 && t.status !== 'PLANNED').length})` },
                  { id: 'LOSS', label: `Losses (${activeTrades.filter((t) => t.netPnlPaise < 0 && t.status !== 'PLANNED').length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition ${
                      statusFilter === f.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-900/60 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tab Content 1: Analytics Dashboard */}
          {activeTab === 'analytics' && (
            <Suspense fallback={<PanelFallback />}>
              <AnalyticsDashboard analytics={analytics} />
            </Suspense>
          )}

          {/* Tab Content: Multi-Leg Options Strategies */}
          {activeTab === 'multileg' && (
            <Suspense fallback={<PanelFallback />}>
              <MultiLegStrategies data={multiLegData} onRefresh={loadData} />
            </Suspense>
          )}

          {/* Tab Content 2: Behavioral Audit & Rule-Based Query */}
          {activeTab === 'ai' && (
            <Suspense fallback={<PanelFallback />}>
              <AiAssistant />
            </Suspense>
          )}

          {/* Tab Content 2: Professional Trade Journal (Mobile Cards + Desktop Table) */}
          {activeTab === 'journal' && (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden space-y-2.5">
                {filteredTrades.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/30 py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    No trades match the current filter. Tap <span className="font-semibold text-emerald-600 dark:text-emerald-400">+ Log</span> to add one.
                  </div>
                ) : (
                  filteredTrades.map((t) => (
                    <div
                      key={t._id}
                      onClick={() => setSelectedTrade(t)}
                      className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/40 p-3.5 active:bg-slate-100 dark:active:bg-slate-800/60 shadow-xs transition space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {t.rawSymbol || t.symbol}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                t.direction === 'LONG'
                                  ? 'border border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                  : 'border border-rose-500/30 dark:border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {t.direction}
                            </span>
                            {t.status === 'PLANNED' && (
                              <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.2 font-mono text-[9px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                                Plan
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {formatDate(t.enteredAt)} • Qty {t.status === 'PLANNED' ? `${t.entryQty} (Plan)` : (t.exitQty || t.entryQty)}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={`font-tabular text-sm font-bold ${
                              t.status === 'PLANNED'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : (t.netPnlPaise || 0) < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {t.status === 'PLANNED' ? 'Plan Setup' : formatPaise(t.netPnlPaise)}
                          </p>
                          {t.status !== 'PLANNED' && (
                            <p className="font-tabular text-[10px] text-rose-600 dark:text-rose-400/80">
                              Chg: {formatPaise(t.chargesPaise)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 px-2.5 py-1.5 text-[11px] font-tabular border border-slate-200 dark:border-slate-800/60">
                        <div>
                          <span className="text-slate-500">Entry: </span>
                          <span className="text-slate-800 dark:text-slate-200">
                            {t.status === 'PLANNED' && t.plannedEntryPaise
                              ? formatPaise(t.plannedEntryPaise)
                              : formatPaise(t.avgEntryPaise)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-500">{t.status === 'PLANNED' ? 'Target: ' : 'Exit: '}</span>
                          <span className="text-slate-800 dark:text-slate-200">
                            {t.status === 'PLANNED'
                              ? (t.targetPaise ? formatPaise(t.targetPaise) : '—')
                              : formatPaise(t.avgExitPaise)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {t.multiLegGroup?.strategyLabel && (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveTab('multileg');
                              }}
                              className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                            >
                              {t.multiLegGroup.strategyLabel}
                            </span>
                          )}
                          {t.strategyId?.name && (
                            <span className="rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300">
                              {t.strategyId.name}
                            </span>
                          )}
                          {t.tags && t.tags.length > 0 && (
                            <span className="rounded border border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                              {t.tags[0]} {t.tags.length > 1 ? `+${t.tags.length - 1}` : ''}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteTrade(t._id, e)}
                          className="rounded p-1.5 text-slate-400 dark:text-slate-500 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition shrink-0"
                          title="Delete Trade"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/30 backdrop-blur-sm shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/60 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/50">
                    {filteredTrades.length === 0 ? (
                      <tr>
                        <td colSpan="11" className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                          No trades match the current filter. Click <span className="font-semibold text-emerald-600 dark:text-emerald-400">Log Trade</span> to add one.
                        </td>
                      </tr>
                    ) : (
                      filteredTrades.map((t) => (
                        <tr
                          key={t._id}
                          onClick={() => setSelectedTrade(t)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition group"
                        >
                          {/* Contract Symbol */}
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{t.rawSymbol || t.symbol}</span>
                              {t.status === 'PLANNED' && (
                                <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.2 font-mono text-[9px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                                  Plan
                                </span>
                              )}
                              {(t.notes || t.tradePlan) && (
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400" title="Has notes">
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
                                  ? 'border border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                  : 'border border-rose-500/30 dark:border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {t.direction}
                            </span>
                          </td>

                          {/* Qty */}
                          <td className="py-3 px-3 font-tabular text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {t.status === 'PLANNED' ? `${t.entryQty} (Plan)` : (t.exitQty || t.entryQty)}
                          </td>

                          {/* Avg Entry */}
                          <td className="py-3 px-3 font-tabular text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {t.status === 'PLANNED' && t.plannedEntryPaise
                              ? formatPaise(t.plannedEntryPaise)
                              : formatPaise(t.avgEntryPaise)}
                          </td>

                          {/* Avg Exit */}
                          <td className="py-3 px-3 font-tabular text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {t.status === 'PLANNED'
                              ? (t.targetPaise ? `Tgt: ${formatPaise(t.targetPaise)}` : '—')
                              : formatPaise(t.avgExitPaise)}
                          </td>

                          {/* Date */}
                          <td className="py-3 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatDate(t.enteredAt)}
                          </td>

                          {/* Gross P&L */}
                          <td
                            className={`py-3 px-3 font-tabular font-medium text-right whitespace-nowrap ${
                              t.status === 'PLANNED'
                                ? 'text-slate-500'
                                : (t.grossPnlPaise || 0) < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {t.status === 'PLANNED' ? 'Planned' : formatPaise(t.grossPnlPaise)}
                          </td>

                          {/* Charges */}
                          <td className="py-3 px-3 font-tabular text-right text-rose-600 dark:text-rose-400/80 whitespace-nowrap">
                            {t.status === 'PLANNED' ? '—' : formatPaise(t.chargesPaise)}
                          </td>

                          {/* Net Realized P&L */}
                          <td
                            className={`py-3 px-3 font-tabular font-bold text-right whitespace-nowrap ${
                              t.status === 'PLANNED'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : (t.netPnlPaise || 0) < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {t.status === 'PLANNED' ? 'Plan Setup' : formatPaise(t.netPnlPaise)}
                          </td>

                          {/* Tags & Playbook */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {t.multiLegGroup?.strategyLabel && (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveTab('multileg');
                                  }}
                                  className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
                                  title="View multi-leg combo"
                                >
                                  {t.multiLegGroup.strategyLabel}
                                </span>
                              )}
                              {t.strategyId?.name && (
                                <span className="rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300">
                                  {t.strategyId.name}
                                </span>
                              )}
                              {t.tags && t.tags.length > 0 ? (
                                <span className="rounded border border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                                  {t.tags[0]} {t.tags.length > 1 ? `+${t.tags.length - 1}` : ''}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition">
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
                              className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition"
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
            </>
          )}

          {/* Tab Content 3: Raw Executions (Mobile Cards + Desktop Table) */}
          {activeTab === 'executions' && (
            <>
              <div className="md:hidden space-y-2">
                {executions.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/30 py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    No raw broker executions imported yet.
                  </div>
                ) : (
                  executions.map((e) => (
                    <div
                      key={e._id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/40 p-3 flex items-center justify-between gap-2 text-xs shadow-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">{e.rawSymbol}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              e.side === 'BUY'
                                ? 'border border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                : 'border border-rose-500/30 dark:border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {e.side}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {e.segment} • {e.exchange} • Qty {e.quantity} @ {formatPaise(e.priceInPaise)}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-tabular">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{formatPaise(e.valueInPaise)}</p>
                        <p className="text-[10px] text-slate-500">Turnover</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/30 backdrop-blur-sm shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/60 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 font-medium">Symbol</th>
                      <th className="py-3 px-3 font-medium">Type</th>
                      <th className="py-3 px-3 font-medium">Side</th>
                      <th className="py-3 px-3 font-medium text-right">Qty</th>
                      <th className="py-3 px-3 font-medium text-right">Price</th>
                      <th className="py-3 px-3 font-medium text-right">Turnover</th>
                      <th className="py-3 px-3 font-medium">Exchange</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/50">
                    {executions.map((e) => (
                      <tr key={e._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 font-tabular">
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{e.rawSymbol}</td>
                        <td className="py-2.5 px-3">{e.segment}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              e.side === 'BUY'
                                ? 'border border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                : 'border border-rose-500/30 dark:border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {e.side}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">{e.quantity}</td>
                        <td className="py-2.5 px-3 text-right">{formatPaise(e.priceInPaise)}</td>
                        <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">{formatPaise(e.valueInPaise)}</td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 font-mono text-[11px]">{e.exchange}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </>
          )}
        </div>
      </main>

      {/* Mobile Bottom App Navigation Bar */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#07090e]/95 backdrop-blur-lg pb-safe">
        <div className="grid grid-cols-5 gap-1 px-1.5 pt-1.5 pb-1">
          {[
            { id: 'journal', label: 'Journal', badge: activeTrades.length, icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            { id: 'analytics', label: 'Charts', icon: 'M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z' },
            { id: 'multileg', label: 'Combos', badge: multiLegData?.totalGroups || 0, icon: 'M4 6h16M4 12h16M4 18h16' },
            { id: 'ai', label: 'Audit', icon: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z' },
            { id: 'executions', label: 'Fills', badge: executions.length, icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center rounded-lg py-1.5 text-[10px] font-medium transition ${
                  isActive
                    ? tab.id === 'ai'
                      ? 'text-purple-600 dark:text-purple-400 bg-purple-500/10'
                      : 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <svg className="w-4 h-4 mb-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={tab.icon} />
                </svg>
                <span className="leading-none">{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="absolute top-0.5 right-2 rounded-full bg-slate-200 dark:bg-slate-800 px-1 font-mono text-[8px] text-slate-700 dark:text-slate-300">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <Suspense fallback={null}>
        {isUploadOpen && (
          <FileUploadModal
            isOpen={isUploadOpen}
            onClose={() => setIsUploadOpen(false)}
            onImportSuccess={handleImportSuccess}
          />
        )}

        {selectedTrade && (
          <TradeDetailModal
            trade={selectedTrade}
            isOpen={!!selectedTrade}
            onClose={() => setSelectedTrade(null)}
            onUpdateTrade={(updated) => {
              setTrades((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
              setSelectedTrade(updated);
              loadData();
            }}
            onDeleteTrade={(deletedId) => {
              setTrades((prev) => prev.filter((t) => t._id !== deletedId));
              loadData();
            }}
          />
        )}

        {isCreateTradeOpen && (
          <CreateTradeModal
            isOpen={isCreateTradeOpen}
            onClose={() => setIsCreateTradeOpen(false)}
            onTradeCreated={() => {
              loadData();
              setActiveTab('journal');
            }}
          />
        )}

        {isFilterModalOpen && (
          <FilterDrawerModal
            isOpen={isFilterModalOpen}
            onClose={() => setIsFilterModalOpen(false)}
            filters={tradeFilters}
            onApplyFilters={(nextFilters) => setTradeFilters(nextFilters)}
            onClearFilters={() => {
              setTradeFilters(EMPTY_TRADE_FILTERS);
              setPeriodMode('all');
              setCustomStart('');
              setCustomEnd('');
            }}
            onApplyDatePreset={(preset) => {
              setPeriodMode(preset);
              if (['week', 'month', 'year'].includes(preset)) {
                setAnchorDate(getTodayIstDate());
              }
            }}
            availableSymbols={availableSymbols}
            availableTags={availableTags}
          />
        )}
      </Suspense>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-[#07090e]" />}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
