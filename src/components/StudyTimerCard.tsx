import { BookOpen, Clock, Pause, Play, ShieldAlert, Square, Zap } from 'lucide-react';
import type { AppState, ChildId } from '../types';
import { formatDurationSummary, formatStopwatch } from '../utils/date';
import { CHILDREN } from '../utils/penaltyMath';
import {
  computePotentialTimeSavedSeconds,
  getStudyElapsedSeconds,
  getTodayStudySeconds,
} from '../utils/studyAnalytics';

interface StudyTimerCardProps {
  state: AppState;
  childId: ChildId;
  nowMs: number;
  isAdmin: boolean;
  isBusy?: boolean;
  onStart: (childId: ChildId) => void;
  onPause: (childId: ChildId) => void;
  onRequestStopAndLog: (childId: ChildId) => void;
  onDiscard?: (childId: ChildId) => void;
}

const CHILD_ACCENT: Record<ChildId, { avatar: string; badge: string }> = {
  rehaan: {
    avatar: 'bg-gradient-to-br from-blue-500 to-indigo-600',
    badge: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
  },
  jahaan: {
    avatar: 'bg-gradient-to-br from-purple-500 to-fuchsia-600',
    badge: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300',
  },
};

export function StudyTimerCard({
  state,
  childId,
  nowMs,
  isAdmin,
  isBusy = false,
  onStart,
  onPause,
  onRequestStopAndLog,
  onDiscard,
}: StudyTimerCardProps) {
  const profile = CHILDREN[childId];
  const accent = CHILD_ACCENT[childId];
  const timer = state.studyTimers[childId];

  const elapsedSeconds = getStudyElapsedSeconds(timer, nowMs);
  const isRunning = timer.sessionStartTime !== null;
  const hasPausedSession = !isRunning && elapsedSeconds > 0;
  const todayTotalSeconds = getTodayStudySeconds(state.studySessions, timer, childId, nowMs);
  const todaySavedSeconds = computePotentialTimeSavedSeconds(todayTotalSeconds);

  return (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-200 dark:border-teal-900/70 shadow-sm p-5 sm:p-6 flex flex-col gap-4 transition-all">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-12 h-12 rounded-2xl ${accent.avatar} text-white font-bold text-lg flex items-center justify-center shadow-sm shrink-0`}
          >
            {profile.name[0]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight">{profile.name}</h2>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${accent.badge}`}>
                Age {profile.age}
              </span>
            </div>
            <p className="text-xs text-teal-700 dark:text-teal-400 font-medium mt-0.5 inline-flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5" />
              Study &amp; Homework Stopwatch
            </p>
          </div>
        </div>

        {/* Status Badge */}
        <div>
          {isRunning ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 text-xs font-bold border border-teal-200 dark:border-teal-800">
              <span className="w-2 h-2 rounded-full bg-teal-500 animate-ping" />
              Studying Live
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">
              <Clock className="w-3.5 h-3.5" />
              {hasPausedSession ? 'Paused' : 'Ready'}
            </span>
          )}
        </div>
      </div>

      {/* Count-Up Stopwatch Display */}
      <div className="rounded-2xl bg-gradient-to-br from-teal-50/90 to-emerald-50/70 dark:from-teal-950/35 dark:to-emerald-950/25 border border-teal-200/80 dark:border-teal-900/60 p-4 sm:p-5 text-center">
        <div className="text-xs uppercase tracking-wider font-semibold text-teal-700 dark:text-teal-300 mb-1">
          Current Study Session (No Limit)
        </div>
        <div className="text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
          {formatStopwatch(elapsedSeconds)}
        </div>

        <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-teal-200/70 dark:border-teal-900/50 text-xs">
          <div className="text-left">
            <span className="text-slate-500 dark:text-slate-400 block">Today&apos;s Total</span>
            <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              {formatDurationSummary(todayTotalSeconds)}
            </span>
          </div>
          <div className="text-right">
            <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" />
              2× Speed Potential Save
            </span>
            <span className="font-bold text-teal-700 dark:text-teal-300 block text-sm">
              {formatDurationSummary(todaySavedSeconds)}
            </span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        {!isRunning ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onStart(childId)}
            className={`${hasPausedSession ? 'col-span-1' : 'col-span-2'} inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-bold text-sm sm:text-base bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition-all cursor-pointer disabled:opacity-60`}
          >
            <Play className="w-5 h-5 fill-current" />
            {hasPausedSession ? 'Resume Study' : 'Start Study'}
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onPause(childId)}
            className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-bold text-sm sm:text-base bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            <Pause className="w-5 h-5 fill-current" />
            Pause
          </button>
        )}

        {(isRunning || hasPausedSession) && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRequestStopAndLog(childId)}
            className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-bold text-sm sm:text-base bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            <Square className="w-4 h-4 fill-current" />
            Stop &amp; Log Time
          </button>
        )}
      </div>

      {/* Parent Remote Controls */}
      {isAdmin && (isRunning || hasPausedSession) && (
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <ShieldAlert className="w-3.5 h-3.5" />
            Parent Remote Study Controls
          </span>
          <div className="flex flex-wrap gap-1.5">
            {isRunning && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onPause(childId)}
                className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Remote Pause
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onRequestStopAndLog(childId)}
              className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              Stop &amp; Log
            </button>
            {onDiscard && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onDiscard(childId)}
                className="px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 text-xs font-semibold cursor-pointer disabled:opacity-60"
                title="Clear stuck stopwatch without saving a log"
              >
                Reset (Discard)
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
