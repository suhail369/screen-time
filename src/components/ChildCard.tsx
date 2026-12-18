import {
  AlertOctagon,
  Clock,
  Gift,
  Pause,
  Play,
  ShieldAlert,
  Square,
  Sparkles,
} from 'lucide-react';
import type { ActivityTag, AppState, ChildId } from '../types';
import { formatCountdown, formatMinutesLabel } from '../utils/date';
import { ACTIVITY_TAGS, CHILDREN, getChildLiveStatus } from '../utils/penaltyMath';

interface ChildCardProps {
  state: AppState;
  childId: ChildId;
  nowMs: number;
  isAdmin: boolean;
  isBusy?: boolean;
  onStart: (childId: ChildId) => void;
  onPause: (childId: ChildId) => void;
  onStop: (childId: ChildId, isRemoteForce?: boolean) => void;
  onDiscard?: (childId: ChildId) => void;
  onChangeTag: (childId: ChildId, tag: ActivityTag) => void;
  onQuickAdjustment: (childId: ChildId, minutesDelta: number, reason: string) => void;
  onForgiveToday: (childId: ChildId, date: string) => void;
}

const CHILD_THEMES: Record<
  ChildId,
  {
    border: string;
    avatarBg: string;
    badgeBg: string;
    progressBg: string;
    primaryBtn: string;
    tagActive: string;
  }
> = {
  rehaan: {
    border: 'border-blue-200 dark:border-blue-900/70',
    avatarBg: 'bg-gradient-to-br from-blue-500 to-indigo-600',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
    progressBg: 'bg-blue-500',
    primaryBtn: 'bg-blue-600 hover:bg-blue-700 text-white',
    tagActive: 'bg-blue-600 text-white border-blue-600',
  },
  jahaan: {
    border: 'border-purple-200 dark:border-purple-900/70',
    avatarBg: 'bg-gradient-to-br from-purple-500 to-fuchsia-600',
    badgeBg: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300',
    progressBg: 'bg-purple-500',
    primaryBtn: 'bg-purple-600 hover:bg-purple-700 text-white',
    tagActive: 'bg-purple-600 text-white border-purple-600',
  },
};

export function ChildCard({
  state,
  childId,
  nowMs,
  isAdmin,
  isBusy = false,
  onStart,
  onPause,
  onStop,
  onDiscard,
  onChangeTag,
  onQuickAdjustment,
  onForgiveToday,
}: ChildCardProps) {
  const profile = CHILDREN[childId];
  const theme = CHILD_THEMES[childId];
  const timer = state.timers[childId];
  const live = getChildLiveStatus(state, childId, nowMs);

  const { today, tomorrow, remainingSeconds, isRunning, isOverwatch, status, hasPausedSession } =
    live;

  const isFiveMinWarning = isRunning && remainingSeconds > 0 && remainingSeconds <= 300;
  const effectiveSeconds = Math.max(1, today.effectiveLimitMinutes * 60);
  const progressPct = Math.min(100, Math.round((today.watchedSeconds / effectiveSeconds) * 100));

  const cardBorderClass = isOverwatch
    ? 'border-red-500 dark:border-red-500 animate-overwatch-ring'
    : isFiveMinWarning
      ? 'border-amber-400 dark:border-amber-500'
      : theme.border;

  const progressColorClass = isOverwatch
    ? 'bg-red-500'
    : isFiveMinWarning
      ? 'bg-amber-500'
      : theme.progressBg;

  return (
    <section
      className={`rounded-3xl bg-white dark:bg-slate-900 border-2 ${cardBorderClass} shadow-sm p-5 sm:p-6 flex flex-col gap-4 transition-all`}
    >
      {/* Top Row: Profile + Status */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-12 h-12 rounded-2xl ${theme.avatarBg} text-white font-bold text-lg flex items-center justify-center shadow-sm shrink-0`}
          >
            {profile.name[0]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight">{profile.name}</h2>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${theme.badgeBg}`}>
                Age {profile.age}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {today.overrideLabel ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <Sparkles className="w-3 h-3" />
                  {today.overrideLabel} ({today.baseLimitMinutes}m)
                </span>
              ) : (
                `Daily base: ${today.baseLimitMinutes}m`
              )}
              {today.incomingPenaltyMinutes > 0 && (
                <span className="text-red-600 dark:text-red-400 font-medium">
                  {' '}
                  • -{today.incomingPenaltyMinutes}m penalty
                </span>
              )}
              {today.bonusMinutes !== 0 && (
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {' '}
                  • {today.bonusMinutes > 0 ? `+${today.bonusMinutes}m` : `${today.bonusMinutes}m`}{' '}
                  adj
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Status Pill */}
        <div>
          {status === 'Overwatch' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 text-xs font-bold animate-pulse border border-red-300 dark:border-red-800">
              <AlertOctagon className="w-3.5 h-3.5" />
              Overwatch
            </span>
          )}
          {status === 'Watching Live' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              Watching Live
            </span>
          )}
          {status === 'Idle' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">
              <Clock className="w-3.5 h-3.5" />
              {hasPausedSession ? 'Paused' : 'Idle'}
            </span>
          )}
        </div>
      </div>

      {/* Warning / Overwatch Banners */}
      {isFiveMinWarning && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 px-3.5 py-2.5 flex items-center gap-2 text-amber-800 dark:text-amber-200 text-xs sm:text-sm font-semibold">
          <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>5 minutes or less remaining! Wrap up soon to avoid a 2× penalty.</span>
        </div>
      )}

      {isOverwatch && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 px-3.5 py-2.5 flex items-center justify-between gap-2 text-red-700 dark:text-red-300 text-xs sm:text-sm font-bold">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 shrink-0 animate-pulse" />
            <span>
              Overwatch: +{today.overwatchMinutes} {today.overwatchMinutes === 1 ? 'min' : 'mins'} |
              Tomorrow&apos;s penalty:{' '}
              {today.forgiven ? 'Forgiven (0m)' : `-${today.appliedPenaltyMinutes} mins`}
            </span>
          </div>
        </div>
      )}

      {/* Main Countdown Display */}
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 text-center">
        <div className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1">
          {isOverwatch ? 'Time Over Limit' : 'Remaining Today'}
        </div>
        <div
          className={`text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums ${
            isOverwatch
              ? 'text-red-600 dark:text-red-400'
              : isFiveMinWarning
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
          }`}
        >
          {isOverwatch ? `+${formatCountdown(remainingSeconds)}` : formatCountdown(remainingSeconds)}
        </div>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${progressColorClass}`}
              style={{ width: `${today.effectiveLimitMinutes === 0 && today.watchedSeconds > 0 ? 100 : progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
            <div className="text-left">
              <span className="text-slate-400 block">Watched</span>
              <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                {formatCountdown(today.watchedSeconds)}
              </span>
            </div>
            <div className="text-center">
              <span className="text-slate-400 block">Allowed Today</span>
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {formatMinutesLabel(today.effectiveLimitMinutes)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-slate-400 block">Tomorrow Est.</span>
              <span
                className={`font-bold ${
                  tomorrow.effectiveLimitMinutes < state.rules.defaultDailyLimitMinutes
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatMinutesLabel(tomorrow.effectiveLimitMinutes)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Activity Tag Selector */}
      <div>
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
          Activity Tag
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ACTIVITY_TAGS.map((tag) => {
            const active = timer.activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onChangeTag(childId, tag)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? theme.tagActive
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Timer Controls */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        {!isRunning ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onStart(childId)}
            className={`${hasPausedSession ? 'col-span-1' : 'col-span-2'} inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-bold text-sm sm:text-base shadow-sm transition-all cursor-pointer disabled:opacity-60 ${theme.primaryBtn}`}
          >
            <Play className="w-5 h-5 fill-current" />
            {hasPausedSession ? 'Resume' : 'Start Session'}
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
            onClick={() => onStop(childId, false)}
            className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-bold text-sm sm:text-base bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            <Square className="w-4 h-4 fill-current" />
            Stop &amp; Log
          </button>
        )}
      </div>

      {/* Admin Inline Remote Controls */}
      {isAdmin && (
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              Parent Remote Actions
            </span>
          </div>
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
            {(isRunning || hasPausedSession) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onStop(childId, true)}
                className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Force Stop
              </button>
            )}
            {(isRunning || hasPausedSession) && onDiscard && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onDiscard(childId)}
                className="px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 text-xs font-semibold cursor-pointer disabled:opacity-60"
                title="Clear stuck timer without saving a log"
              >
                Reset (Discard)
              </button>
            )}
            <button
              type="button"
              onClick={() => onQuickAdjustment(childId, 15, 'Parent bonus (+15m)')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Gift className="w-3 h-3" />
              +15m Bonus
            </button>
            <button
              type="button"
              onClick={() => onQuickAdjustment(childId, -15, 'Parent deduction (-15m)')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              -15m
            </button>
            {today.rawPenaltyMinutes > 0 && (
              <button
                type="button"
                onClick={() => onForgiveToday(childId, today.date)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  today.forgiven
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    : 'bg-purple-600 hover:bg-purple-700 text-white'
                }`}
              >
                {today.forgiven ? 'Undo Forgive' : 'Forgive Penalty'}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
