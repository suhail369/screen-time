import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookOpen,
  Clock,
  MessageSquareText,
  Pencil,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  AppState,
  ChildFilter,
  ChildId,
  StudyPeriod,
  StudySessionLog,
} from '../types';
import {
  formatClockTime,
  formatDurationSummary,
  formatMinutesLabel,
  formatShortDate,
  toLocalDateKey,
} from '../utils/date';
import { CHILDREN } from '../utils/penaltyMath';
import {
  buildStudyReport,
  computePotentialTimeSavedSeconds,
} from '../utils/studyAnalytics';

interface StudyDashboardProps {
  state: AppState;
  nowMs: number;
  isAdmin: boolean;
  lockedChildId?: ChildId;
  onAddStudySession: () => void;
  onEditStudySession: (session: StudySessionLog) => void;
  onDeleteStudySession: (sessionId: string) => void;
}

const PERIOD_OPTIONS: { id: StudyPeriod; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

export function StudyDashboard({
  state,
  nowMs,
  isAdmin,
  lockedChildId,
  onAddStudySession,
  onEditStudySession,
  onDeleteStudySession,
}: StudyDashboardProps) {
  const [selectedChildFilter, setSelectedChildFilter] = useState<ChildFilter>('both');
  const childFilter: ChildFilter = lockedChildId ?? selectedChildFilter;
  const [period, setPeriod] = useState<StudyPeriod>('daily');

  const todayDate = toLocalDateKey(nowMs);

  const report = useMemo(
    () => buildStudyReport(state.studySessions, childFilter, period, todayDate),
    [state.studySessions, childFilter, period, todayDate]
  );

  const periodTitle =
    period === 'daily'
      ? 'Last 14 Days'
      : period === 'weekly'
        ? 'Last 8 Weeks'
        : period === 'monthly'
          ? 'Last 12 Months'
          : 'Yearly Overview';

  return (
    <section className="space-y-6">
      {/* Header + Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">Study Dashboard &amp; Reports</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {periodTitle} • Study focus, reflection notes &amp; 2× speed time savings
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          {/* Daily / Weekly / Monthly / Yearly */}
          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  period === opt.id
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onAddStudySession}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Study Log
            </button>
          )}
        </div>
      </div>

      {/* Prominent Time Saved Summary Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider font-semibold text-teal-100">
              {period.charAt(0).toUpperCase() + period.slice(1)} Focus Efficiency Insight
            </div>
            <div className="text-sm sm:text-base font-bold mt-0.5">
              Total Time: {formatDurationSummary(report.totalSeconds)} | Potential Time Saved (at
              2× speed): {formatDurationSummary(report.potentialSavedSeconds)}
            </div>
          </div>
        </div>
        <div className="text-xs text-teal-100 sm:text-right">
          Finishing focused work in half the time frees up{' '}
          <span className="font-bold text-white">
            {formatDurationSummary(report.potentialSavedSeconds)}
          </span>{' '}
          in this period.
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Study Time
            </div>
            <div className="text-2xl font-extrabold mt-0.5">
              {formatDurationSummary(report.totalSeconds)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Potential Time Saved (50%)
            </div>
            <div className="text-2xl font-extrabold mt-0.5 text-teal-600 dark:text-teal-400">
              {formatDurationSummary(report.potentialSavedSeconds)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Study Sessions Logged
            </div>
            <div className="text-2xl font-extrabold mt-0.5">
              {report.sessionCount}{' '}
              <span className="text-xs font-medium text-slate-400">
                (avg {formatMinutesLabel(report.avgSessionMinutes)})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Study Duration vs Potential Saved */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold">
              Study Time vs. Potential Time Saved (2× Speed)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Teal = logged study minutes • Amber = 50% time saved at 2× speed
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.buckets} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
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
                <Bar
                  dataKey="totalMinutes"
                  name="Studied (mins)"
                  fill="#0d9488"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="savedMinutes"
                  name="Saved at 2× (mins)"
                  fill="#f59e0b"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Child Study Trend */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold">
              {lockedChildId
                ? `${CHILDREN[lockedChildId].name}'s Study Trend`
                : 'Rehaan vs. Jahaan Study Trend'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total minutes studied per {period === 'daily' ? 'day' : period.replace('ly', '')}
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.buckets} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="studyRehaanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="studyJahaanGrad" x1="0" y1="0" x2="0" y2="1">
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
                    dataKey="rehaanMinutes"
                    name="Rehaan"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#studyRehaanGrad)"
                  />
                )}
                {(childFilter === 'both' || childFilter === 'jahaan') && (
                  <Area
                    type="monotone"
                    dataKey="jahaanMinutes"
                    name="Jahaan"
                    stroke="#a855f7"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#studyJahaanGrad)"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Study Session History & Reflection Notes */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold">
            Study Sessions &amp; Reflection Notes ({report.filteredSessions.length})
          </h3>
          {isAdmin && (
            <span className="text-xs text-teal-600 dark:text-teal-400 font-semibold">
              Admin edit enabled
            </span>
          )}
        </div>

        {report.filteredSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No study sessions logged in this period yet. Start the study stopwatch above!
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {report.filteredSessions.map((session) => {
              const isRehaan = session.childId === 'rehaan';
              const savedSecs = computePotentialTimeSavedSeconds(session.durationSeconds);

              return (
                <div
                  key={session.id}
                  className="p-4 sm:px-5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {formatShortDate(session.date)}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                          isRehaan
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {session.childName || CHILDREN[session.childId].name}
                      </span>
                      {session.subject && (
                        <span className="px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-semibold">
                          {session.subject}
                        </span>
                      )}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {formatClockTime(session.startTime)} – {formatClockTime(session.endTime)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                          {formatDurationSummary(session.durationSeconds)}
                        </span>
                        <span className="block text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                          2× save: {formatDurationSummary(savedSecs)}
                        </span>
                      </div>

                      {isAdmin && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditStudySession(session)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                            aria-label="Edit study session"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStudySession(session.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            aria-label="Delete study session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reflection Notes */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 flex items-start gap-2">
                    <MessageSquareText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                    <span>
                      {session.notes ? (
                        session.notes
                      ) : (
                        <span className="italic text-slate-400">No reflection notes added.</span>
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
