import React, { useEffect, useMemo, useState } from 'react';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

function formatReadableDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getCurrentIstYear() {
  const istMs = Date.now() + 330 * 60 * 1000;
  return new Date(istMs).getUTCFullYear();
}

export default function TradingCalendarHeatmap({
  calendarDays = [],
  activeDayDate = null,
  activeMonthKey = null,
  onSelectDay,
  onSelectMonth,
  onSelectYear,
}) {
  const currentYear = getCurrentIstYear();

  const availableYears = useMemo(() => {
    const years = new Set([currentYear]);
    for (const d of calendarDays) {
      if (d.date) {
        const y = Number(d.date.slice(0, 4));
        if (!Number.isNaN(y)) years.add(y);
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [calendarDays, currentYear]);

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [userPickedYear, setUserPickedYear] = useState(false);
  const [hoveredDay, setHoveredDay] = useState(null);

  useEffect(() => {
    if (userPickedYear || calendarDays.length === 0) return;
    const hasSelectedYear = calendarDays.some((d) => d.date && d.date.startsWith(`${selectedYear}-`));
    if (!hasSelectedYear) {
      const yearsWithData = calendarDays
        .map((d) => Number(d.date?.slice(0, 4)))
        .filter((y) => !Number.isNaN(y))
        .sort((a, b) => b - a);
      if (yearsWithData.length > 0) {
        setSelectedYear(yearsWithData[0]);
      }
    }
  }, [calendarDays, selectedYear, userPickedYear]);

  const dayMap = useMemo(() => {
    const m = new Map();
    for (const d of calendarDays) {
      if (d.date) m.set(d.date, d);
    }
    return m;
  }, [calendarDays]);

  const yearStats = useMemo(() => {
    const prefix = `${selectedYear}-`;
    const daysInYear = calendarDays.filter((d) => d.date && d.date.startsWith(prefix));
    let totalTrades = 0;
    let totalNetPnlPaise = 0;
    let maxProfit = 0;
    let maxLoss = 0;
    let maxWinStreak = 0;
    let tempStreak = 0;

    for (const d of daysInYear) {
      totalTrades += d.tradeCount || 0;
      totalNetPnlPaise += d.netPnlPaise || 0;
      if (d.netPnlPaise > maxProfit) maxProfit = d.netPnlPaise;
      if (d.netPnlPaise < 0 && Math.abs(d.netPnlPaise) > maxLoss) {
        maxLoss = Math.abs(d.netPnlPaise);
      }
      if (d.netPnlPaise > 0) {
        tempStreak += 1;
        if (tempStreak > maxWinStreak) maxWinStreak = tempStreak;
      } else if (d.netPnlPaise < 0) {
        tempStreak = 0;
      }
    }

    return {
      totalTrades,
      totalNetPnlPaise,
      activeDays: daysInYear.length,
      maxWinStreak,
      maxProfit,
      maxLoss,
    };
  }, [calendarDays, selectedYear]);

  // Build 12 month blocks (each with columns of 7 Sun..Sat cells, matching LeetCode layout)
  const monthBlocks = useMemo(() => {
    return MONTH_NAMES.map((label, monthIdx) => {
      const monthStr = String(monthIdx + 1).padStart(2, '0');
      const monthKey = `${selectedYear}-${monthStr}`;
      const daysInMonth = new Date(Date.UTC(selectedYear, monthIdx + 1, 0)).getUTCDate();
      const firstWeekday = new Date(Date.UTC(selectedYear, monthIdx, 1)).getUTCDay(); // 0=Sun..6=Sat

      const weeks = [];
      let currentWeek = new Array(firstWeekday).fill(null);

      for (let day = 1; day <= daysInMonth; day++) {
        const dayStr = String(day).padStart(2, '0');
        const isoDate = `${monthKey}-${dayStr}`;
        currentWeek.push({
          date: isoDate,
          data: dayMap.get(isoDate) || null,
        });
        if (currentWeek.length === 7) {
          weeks.push(currentWeek);
          currentWeek = [];
        }
      }
      if (currentWeek.length > 0) {
        while (currentWeek.length < 7) currentWeek.push(null);
        weeks.push(currentWeek);
      }

      return {
        label,
        monthKey,
        weeks,
      };
    });
  }, [selectedYear, dayMap]);

  function getCellColor(dayData) {
    if (!dayData || !dayData.tradeCount) {
      return 'bg-slate-100 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/35 hover:border-slate-400 dark:hover:border-slate-500';
    }
    const net = dayData.netPnlPaise || 0;
    if (net > 0) {
      const ratio = yearStats.maxProfit > 0 ? net / yearStats.maxProfit : 1;
      if (ratio >= 0.66) {
        return 'bg-emerald-600 dark:bg-emerald-400 border border-emerald-700/40 dark:border-emerald-300/50';
      }
      if (ratio >= 0.33) {
        return 'bg-emerald-500 dark:bg-emerald-500/85 border border-emerald-600/30 dark:border-emerald-400/40';
      }
      return 'bg-emerald-300 dark:bg-emerald-800/90 border border-emerald-400/40 dark:border-emerald-700/60';
    }
    if (net < 0) {
      const ratio = yearStats.maxLoss > 0 ? Math.abs(net) / yearStats.maxLoss : 1;
      if (ratio >= 0.66) {
        return 'bg-rose-600 dark:bg-rose-500 border border-rose-700/40 dark:border-rose-400/50';
      }
      if (ratio >= 0.33) {
        return 'bg-rose-400 dark:bg-rose-600/85 border border-rose-500/30 dark:border-rose-500/40';
      }
      return 'bg-rose-300 dark:bg-rose-900/90 border border-rose-400/40 dark:border-rose-800/60';
    }
    return 'bg-amber-400 dark:bg-amber-500/80 border border-amber-500/40';
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/40 p-4 sm:p-5 backdrop-blur-sm shadow-sm space-y-3.5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="font-tabular text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            {yearStats.totalTrades}
          </span>
          <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium">
            {yearStats.totalTrades === 1 ? 'trade' : 'trades'} in {selectedYear}
          </span>
          <span
            className={`rounded-md px-2 py-0.5 font-tabular text-[11px] font-bold border ${
              yearStats.totalNetPnlPaise < 0
                ? 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            }`}
          >
            Net {formatPaise(yearStats.totalNetPnlPaise)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            Active days:{' '}
            <strong className="font-tabular text-slate-900 dark:text-white">{yearStats.activeDays}</strong>
          </span>
          <span>
            Max win streak:{' '}
            <strong className="font-tabular text-slate-900 dark:text-white">{yearStats.maxWinStreak}d</strong>
          </span>

          {/* Year Switcher */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/70 p-0.5">
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setUserPickedYear(true);
                  setSelectedYear(yr);
                  if (onSelectYear) onSelectYear(yr);
                }}
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                  selectedYear === yr
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Month-Separated Contribution Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex items-start gap-2.5 min-w-full justify-between">
          {monthBlocks.map((month) => {
            const isMonthSelected = activeMonthKey === month.monthKey;
            return (
              <div key={month.monthKey} className="flex flex-col items-center gap-1.5 shrink-0">
                <div className="flex gap-[3px]">
                  {month.weeks.map((week, wIdx) => (
                    <div key={wIdx} className="flex flex-col gap-[3px]">
                      {week.map((cell, dIdx) => {
                        if (!cell) {
                          return <div key={dIdx} className="w-[10px] h-[10px] sm:w-[11px] sm:h-[11px]" />;
                        }
                        const isSelected = activeDayDate === cell.date;
                        return (
                          <button
                            key={cell.date}
                            type="button"
                            onMouseEnter={() => setHoveredDay(cell)}
                            onFocus={() => setHoveredDay(cell)}
                            onMouseLeave={() => setHoveredDay(null)}
                            onClick={() => {
                              if (onSelectDay) onSelectDay(cell.date);
                            }}
                            title={
                              cell.data
                                ? `${formatReadableDate(cell.date)} • ${cell.data.tradeCount} trade(s) • Net ${formatPaise(cell.data.netPnlPaise)}`
                                : `${formatReadableDate(cell.date)} • No trades`
                            }
                            aria-label={`${cell.date}: ${cell.data ? `${cell.data.tradeCount} ${cell.data.tradeCount === 1 ? 'trade' : 'trades'}` : 'No trades'}`}
                            className={`w-[10px] h-[10px] sm:w-[11px] sm:h-[11px] rounded-[2px] transition-transform hover:scale-125 focus:outline-none ${getCellColor(
                              cell.data,
                            )} ${isSelected ? 'ring-2 ring-sky-500 dark:ring-sky-400 scale-125' : ''}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectMonth && onSelectMonth(month.monthKey)}
                  title={`Filter dashboard to ${month.label} ${selectedYear}`}
                  className={`text-[10px] font-medium px-1.5 py-0.5 rounded transition ${
                    isMonthSelected
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {month.label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Hover Detail Strip + Color Legend */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/70 text-[11px]">
        <div className="min-h-[18px] text-slate-600 dark:text-slate-400">
          {hoveredDay ? (
            hoveredDay.data ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-tabular">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatReadableDate(hoveredDay.date)}
                </span>
                <span>
                  {hoveredDay.data.tradeCount} {hoveredDay.data.tradeCount === 1 ? 'trade' : 'trades'} (
                  {hoveredDay.data.winCount}W / {hoveredDay.data.lossCount}L)
                </span>
                <span className="text-slate-500">Gross: {formatPaise(hoveredDay.data.grossPnlPaise)}</span>
                <span className="text-rose-600 dark:text-rose-400">
                  Chg: {formatPaise(hoveredDay.data.chargesPaise)}
                </span>
                <span
                  className={`font-bold ${
                    hoveredDay.data.netPnlPaise < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  Net: {formatPaise(hoveredDay.data.netPnlPaise)}
                </span>
              </div>
            ) : (
              <span>
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatReadableDate(hoveredDay.date)}
                </strong>{' '}
                — No realized trades logged
              </span>
            )
          ) : (
            <span>Hover a square for daily P&amp;L &amp; trade count, or click any day or month to filter.</span>
          )}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1.5 shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
          <span>Loss</span>
          <span className="w-2.5 h-2.5 rounded-[2px] bg-rose-600 dark:bg-rose-500" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-rose-300 dark:bg-rose-900" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-300 dark:bg-emerald-800" />
          <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 dark:bg-emerald-400" />
          <span>Profit</span>
        </div>
      </div>
    </div>
  );
}
