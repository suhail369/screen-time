import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Lock,
  Monitor,
} from 'lucide-react';
import type { AccountRole, AppState, ChildId } from '../types';
import { formatDurationSummary, toLocalDateKey } from '../utils/date';
import { CHILD_IDS, CHILDREN, computeChildTimeline } from '../utils/penaltyMath';
import { getPreviousWeekSummary } from '../utils/studyAnalytics';

interface ProfileGateProps {
  state: AppState;
  nowMs: number;
  onSelectAccount: (role: AccountRole) => void;
}

const CARD_STYLES: Record<
  ChildId,
  {
    border: string;
    avatar: string;
    button: string;
    badge: string;
  }
> = {
  rehaan: {
    border: 'border-blue-200 dark:border-blue-900/70 hover:border-blue-400 dark:hover:border-blue-600',
    avatar: 'bg-gradient-to-br from-blue-500 to-indigo-600',
    button: 'bg-blue-600 hover:bg-blue-700 text-white',
    badge: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
  },
  jahaan: {
    border: 'border-purple-200 dark:border-purple-900/70 hover:border-purple-400 dark:hover:border-purple-600',
    avatar: 'bg-gradient-to-br from-purple-500 to-fuchsia-600',
    button: 'bg-purple-600 hover:bg-purple-700 text-white',
    badge: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300',
  },
};

export function ProfileGate({ state, nowMs, onSelectAccount }: ProfileGateProps) {
  const { requireChildPin } = state.rules;
  const todayDate = toLocalDateKey(nowMs);
  const [expandedCard, setExpandedCard] = useState<ChildId | null>(null);

  const weeklySummaries = useMemo(() => {
    const rehaanTimeline = computeChildTimeline(state, 'rehaan', nowMs, todayDate, todayDate);
    const jahaanTimeline = computeChildTimeline(state, 'jahaan', nowMs, todayDate, todayDate);
    return {
      rehaan: getPreviousWeekSummary(rehaanTimeline, state.studySessions, 'rehaan', todayDate),
      jahaan: getPreviousWeekSummary(jahaanTimeline, state.studySessions, 'jahaan', todayDate),
    };
  }, [state, nowMs, todayDate]);

  return (
    <div className="max-w-4xl mx-auto w-full py-6 sm:py-10 space-y-8">
      <div className="text-center space-y-2 px-2">
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Choose Your Profile
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
          Select your card to view your previous 7-day summary and enter your password to start
          a Screen Time or Study timer.
        </p>
      </div>

      {/* Only Two Cards: Rehaan & Jahaan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
        {CHILD_IDS.map((childId) => {
          const profile = CHILDREN[childId];
          const style = CARD_STYLES[childId];
          const summary = weeklySummaries[childId];
          const isExpanded = expandedCard === childId;

          return (
            <div
              key={childId}
              role="button"
              tabIndex={0}
              onClick={() => onSelectAccount(childId)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectAccount(childId);
                }
              }}
              className={`text-left rounded-3xl bg-white dark:bg-slate-900 border-2 ${style.border} p-6 shadow-sm transition-all flex flex-col justify-between gap-5 cursor-pointer group`}
            >
              {/* Top: Avatar + Name + Lock */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-14 h-14 rounded-2xl ${style.avatar} text-white font-bold text-xl flex items-center justify-center shadow-sm shrink-0`}
                  >
                    {profile.name[0]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-bold">{profile.name}</h3>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${style.badge}`}>
                        Age {profile.age}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Screen Time &amp; Study Dashboard
                    </p>
                  </div>
                </div>

                {requireChildPin && (
                  <span
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    title="Password required"
                  >
                    <Lock className="w-4 h-4" />
                  </span>
                )}
              </div>

              {/* Weekly Summary for Previous Days */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                    Weekly Summary (Prev. 7 Days)
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedCard(isExpanded ? null : childId);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white px-2 py-0.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {isExpanded ? 'Hide days' : 'View days'}
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                    <div className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <Monitor className="w-3 h-3" />
                      Screen Time
                    </div>
                    <div className="text-sm font-extrabold mt-0.5">
                      {formatDurationSummary(summary.totalScreenSeconds)}
                    </div>
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      {summary.cleanDaysCount}/7 clean days
                    </div>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                    <div className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <BookOpen className="w-3 h-3 text-teal-500" />
                      Study Time
                    </div>
                    <div className="text-sm font-extrabold mt-0.5 text-teal-700 dark:text-teal-300">
                      {formatDurationSummary(summary.totalStudySeconds)}
                    </div>
                    <div className="text-[10px] text-slate-400 font-medium">
                      Last 7 days
                    </div>
                  </div>
                </div>

                {/* Expandable Day-by-Day Previous 7 Days Breakdown */}
                {isExpanded && (
                  <div
                    className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {summary.days.map((day) => (
                      <div
                        key={day.date}
                        className="flex items-center justify-between text-[11px] px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-900/80"
                      >
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {day.label}
                        </span>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span
                            className={`font-semibold ${
                              day.screenWithinLimit
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            Screen: {formatDurationSummary(day.screenSeconds)}
                          </span>
                          <span className="font-semibold text-teal-600 dark:text-teal-400">
                            Study: {formatDurationSummary(day.studySeconds)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Open Button */}
              <div
                className={`w-full py-3 px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-opacity group-hover:opacity-95 ${style.button}`}
              >
                <span>
                  {requireChildPin ? `Unlock ${profile.name}'s Dashboard` : `Open ${profile.name}'s Dashboard`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
