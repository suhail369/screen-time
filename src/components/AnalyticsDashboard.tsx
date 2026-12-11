import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BarChart3,
  Clock,
  Flame,
  Pencil,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  AppState,
  ChildFilter,
  ChildId,
  DailyComputation,
  SessionLog,
  TimeframeFilter,
} from '../types';
import {
  formatClockTime,
  formatCountdown,
  formatMinutesLabel,
  formatShortDate,
  toLocalDateKey,
} from '../utils/date';
import {
  CHILDREN,
  computeChildTimeline,
  computeCleanStreak,
  filterTimelineByTimeframe,
} from '../utils/penaltyMath';

interface AnalyticsDashboardProps {
  state: AppState;
  nowMs: number;
  isAdmin: boolean;
  lockedChildId?: ChildId;
  onEditSession: (session: SessionLog) => void;
  onDeleteSession: (sessionId: string) => void;
}

export function AnalyticsDashboard({
  state,
  nowMs,
  isAdmin,
  lockedChildId,
  onEditSession,
  onDeleteSession,
}: AnalyticsDashboardProps) {
  const [selectedChildFilter, setSelectedChildFilter] = useState<ChildFilter>('both');
  const childFilter: ChildFilter = lockedChildId ?? selectedChildFilter;
  const [timeframe, setTimeframe] = useState<TimeframeFilter>('7d');

  const todayDate = toLocalDateKey(nowMs);

  const {
    rehaanFiltered,
    jahaanFiltered,
    avgDailyMinutes,
    totalPenaltyMinutes,
    rehaanStreak,
    jahaanStreak,
    barChartData,
    comparisonChartData,
    filteredSessions,
    computationByChildDate,
  } = useMemo(() => {
    const rTimeline = computeChildTimeline(state, 'rehaan', nowMs, todayDate, todayDate);
    const jTimeline = computeChildTimeline(state, 'jahaan', nowMs, todayDate, todayDate);

    const rFiltered = filterTimelineByTimeframe(rTimeline, timeframe, todayDate);
    const jFiltered = filterTimelineByTimeframe(jTimeline, timeframe, todayDate);

    const compMap = new Map<string, DailyComputation>();
    for (const d of rTimeline) compMap.set(`rehaan-${d.date}`, d);
    for (const d of jTimeline) compMap.set(`jahaan-${d.date}`, d);

    const activeDays =
      childFilter === 'rehaan'
        ? rFiltered
        : childFilter === 'jahaan'
          ? jFiltered
          : [...rFiltered, ...jFiltered];

    const totalWatchedMins = activeDays.reduce((sum, d) => sum + d.watchedMinutes, 0);
    const avgDaily = activeDays.length > 0 ? Math.round(totalWatchedMins / activeDays.length) : 0;
    const totalPenalties = activeDays.reduce((sum, d) => sum + d.appliedPenaltyMinutes, 0);

    const rStreak = computeCleanStreak(rTimeline, state.sessions, 'rehaan', todayDate);
    const jStreak = computeCleanStreak(jTimeline, state.sessions, 'jahaan', todayDate);

    // Align dates for charts
    const allDates = Array.from(
      new Set([...rFiltered.map((d) => d.date), ...jFiltered.map((d) => d.date)])
    ).sort();

    const barData = allDates.map((date) => {
      const r = compMap.get(`rehaan-${date}`);
      const j = compMap.get(`jahaan-${date}`);
      if (childFilter === 'rehaan') {
        return {
          date,
          label: formatShortDate(date),
          watched: r?.watchedMinutes ?? 0,
          limit: r?.effectiveLimitMinutes ?? state.rules.defaultDailyLimitMinutes,
          withinLimit: r?.withinLimit ?? true,
        };
      }
      if (childFilter === 'jahaan') {
        return {
          date,
          label: formatShortDate(date),
          watched: j?.watchedMinutes ?? 0,
          limit: j?.effectiveLimitMinutes ?? state.rules.defaultDailyLimitMinutes,
          withinLimit: j?.withinLimit ?? true,
        };
      }
      return {
        date,
        label: formatShortDate(date),
        rehaanWatched: r?.watchedMinutes ?? 0,
        rehaanLimit: r?.effectiveLimitMinutes ?? state.rules.defaultDailyLimitMinutes,
        rehaanWithin: r?.withinLimit ?? true,
        jahaanWatched: j?.watchedMinutes ?? 0,
        jahaanLimit: j?.effectiveLimitMinutes ?? state.rules.defaultDailyLimitMinutes,
        jahaanWithin: j?.withinLimit ?? true,
      };
    });

    const compData = allDates.map((date) => {
      const r = compMap.get(`rehaan-${date}`);
      const j = compMap.get(`jahaan-${date}`);
      return {
        date,
        label: formatShortDate(date),
        Rehaan: r?.watchedMinutes ?? 0,
        Jahaan: j?.watchedMinutes ?? 0,
      };
    });

    const minDate = allDates[0] ?? todayDate;
    const sessions = state.sessions
      .filter((s) => {
        if (childFilter !== 'both' && s.childId !== childFilter) return false;
        if (timeframe !== 'all' && s.date < minDate) return false;
        return true;
      })
      .sort((a, b) => b.startTime - a.startTime);

    return {
      rehaanFiltered: rFiltered,
      jahaanFiltered: jFiltered,
      avgDailyMinutes: avgDaily,
      totalPenaltyMinutes: totalPenalties,
      rehaanStreak: rStreak,
      jahaanStreak: jStreak,
      barChartData: barData,
      comparisonChartData: compData,
      filteredSessions: sessions,
      computationByChildDate: compMap,
    };
  }, [state, nowMs, todayDate, childFilter, timeframe]);

  return (
    <section className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">Analytics &amp; History</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily compliance, watch trends, and detailed session logs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Child Filter (hidden when scoped to a single child's account) */}
          {!lockedChildId && (
            <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1">
              {(['both', 'rehaan', 'jahaan'] as const).map((cf) => (
                <button
                  key={cf}
                  type="button"
                  onClick={() => setSelectedChildFilter(cf)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    childFilter === cf
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cf === 'both' ? 'Both' : CHILDREN[cf].name}
                </button>
              ))}
            </div>
          )}

          {/* Timeframe Filter */}
          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1">
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframe(tf.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  timeframe === tf.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Avg. Daily Watch Time
            </div>
            <div className="text-2xl font-extrabold mt-0.5">
              {formatMinutesLabel(avgDailyMinutes)}
              <span className="text-xs font-medium text-slate-400 ml-1">/ day</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Overwatch Penalties
            </div>
            <div className="text-2xl font-extrabold mt-0.5 text-red-600 dark:text-red-400">
              {totalPenaltyMinutes > 0 ? `-${formatMinutesLabel(totalPenaltyMinutes)}` : '0m'}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            {childFilter === 'both' ? <Award className="w-5 h-5" /> : <Flame className="w-5 h-5" />}
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Clean Streak
            </div>
            {childFilter === 'both' ? (
              <div className="text-sm font-bold mt-1 flex items-center gap-3">
                <span className="text-blue-600 dark:text-blue-400">
                  Rehaan: {rehaanStreak}d
                </span>
                <span className="text-purple-600 dark:text-purple-400">
                  Jahaan: {jahaanStreak}d
                </span>
              </div>
            ) : (
              <div className="text-2xl font-extrabold mt-0.5 text-emerald-600 dark:text-emerald-400">
                {childFilter === 'rehaan' ? rehaanStreak : jahaanStreak}{' '}
                <span className="text-xs font-medium text-slate-400">days</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Usage Bar Chart */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold">Daily Usage vs. Allowed Limit</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Green = within limit • Red = overwatched
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {childFilter === 'both' ? (
                <ComposedChart data={barChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="m" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid rgba(148,163,184,0.3)',
                      fontSize: '12px',
                    }}
                    formatter={(value: number, name: string) => [`${value} mins`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="rehaanWatched" name="Rehaan (watched)" radius={[6, 6, 0, 0]}>
                    {barChartData.map((entry, idx) => (
                      <Cell
                        key={`r-${idx}`}
                        fill={entry.rehaanWithin ? '#10b981' : '#ef4444'}
                      />
                    ))}
                  </Bar>
                  <Bar dataKey="jahaanWatched" name="Jahaan (watched)" radius={[6, 6, 0, 0]}>
                    {barChartData.map((entry, idx) => (
                      <Cell
                        key={`j-${idx}`}
                        fill={entry.jahaanWithin ? '#34d399' : '#f87171'}
                      />
                    ))}
                  </Bar>
                  <Line
                    type="monotone"
                    dataKey="rehaanLimit"
                    name="Allowed Limit"
                    stroke="#64748b"
                    strokeDasharray="4 4"
                    dot={false}
                    strokeWidth={2}
                  />
                </ComposedChart>
              ) : (
                <ComposedChart data={barChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="m" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid rgba(148,163,184,0.3)',
                      fontSize: '12px',
                    }}
                    formatter={(value: number, name: string) => [`${value} mins`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="watched" name="Watched (mins)" radius={[6, 6, 0, 0]}>
                    {barChartData.map((entry, idx) => (
                      <Cell
                        key={`c-${idx}`}
                        fill={entry.withinLimit ? '#10b981' : '#ef4444'}
                      />
                    ))}
                  </Bar>
                  <Line
                    type="monotone"
                    dataKey="limit"
                    name="Allowed Limit"
                    stroke="#64748b"
                    strokeDasharray="4 4"
                    dot={{ r: 2 }}
                    strokeWidth={2}
                  />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Comparison Area Chart */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold">
                {lockedChildId ? `${CHILDREN[lockedChildId].name}'s Usage Trend` : 'Rehaan vs. Jahaan Trend'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily screen time ({rehaanFiltered.length || jahaanFiltered.length} days)
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={comparisonChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="rehaanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="jahaanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a855f7" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit="m" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgba(148,163,184,0.3)',
                    fontSize: '12px',
                  }}
                  formatter={(value: number, name: string) => [`${value} mins`, name]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {(childFilter === 'both' || childFilter === 'rehaan') && (
                  <Area
                    type="monotone"
                    dataKey="Rehaan"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#rehaanGrad)"
                  />
                )}
                {(childFilter === 'both' || childFilter === 'jahaan') && (
                  <Area
                    type="monotone"
                    dataKey="Jahaan"
                    stroke="#a855f7"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#jahaanGrad)"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Session Log Table */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold">Session History ({filteredSessions.length})</h3>
          {isAdmin && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
              Admin edit enabled
            </span>
          )}
        </div>

        {filteredSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No sessions logged in this timeframe yet. Start a timer above to record your first session!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Child</th>
                  <th className="px-4 py-3 font-semibold">Start</th>
                  <th className="px-4 py-3 font-semibold">End</th>
                  <th className="px-4 py-3 font-semibold">Duration</th>
                  <th className="px-4 py-3 font-semibold">Tag</th>
                  <th className="px-4 py-3 font-semibold">Penalty Triggered</th>
                  {isAdmin && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSessions.map((session) => {
                  const comp = computationByChildDate.get(`${session.childId}-${session.date}`);
                  const isRehaan = session.childId === 'rehaan';
                  return (
                    <tr
                      key={session.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3 whitespace-nowrap font-medium">
                        {formatShortDate(session.date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                            isRehaan
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                          }`}
                        >
                          {CHILDREN[session.childId].name}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatClockTime(session.startTime)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatClockTime(session.endTime)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-bold tabular-nums">
                        {formatCountdown(session.durationSeconds)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
                          {session.tag}
                        </span>
                        {session.note && (
                          <span className="block text-[11px] text-slate-400 mt-0.5">
                            {session.note}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {comp && comp.rawPenaltyMinutes > 0 ? (
                          comp.forgiven ? (
                            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              Forgiven (was -{comp.rawPenaltyMinutes}m)
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-red-600 dark:text-red-400">
                              -{comp.appliedPenaltyMinutes}m next day
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">None</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditSession(session)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                              aria-label="Edit session"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSession(session.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              aria-label="Delete session"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
