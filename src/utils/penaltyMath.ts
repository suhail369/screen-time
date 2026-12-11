import type {
  AppState,
  ChildId,
  ChildProfile,
  ChildStatus,
  DailyComputation,
  DayOverride,
  LiveTimerState,
  SessionLog,
  TimeframeFilter,
} from '../types';
import { addDays, enumerateDateRange, toLocalDateKey } from './date';

export const CHILDREN: Record<ChildId, ChildProfile> = {
  rehaan: {
    id: 'rehaan',
    name: 'Rehaan',
    age: 13,
    accentColor: '#3b82f6',
  },
  jahaan: {
    id: 'jahaan',
    name: 'Jahaan',
    age: 11,
    accentColor: '#a855f7',
  },
};

export const CHILD_IDS: ChildId[] = ['rehaan', 'jahaan'];

export const ACTIVITY_TAGS = [
  'Gaming',
  'YouTube',
  'TV',
  'Tablet',
  'Education',
  'Other',
] as const;

/**
 * Computes total elapsed seconds today for a live timer.
 * If the timer's lastActiveDate is before todayDate, accumulatedSecondsToday from a prior day
 * does not count toward today unless an active session is currently running (carried across midnight).
 */
export function getLiveElapsedSecondsToday(
  timer: LiveTimerState,
  nowMs: number,
  todayDate: string = toLocalDateKey(nowMs)
): number {
  const baseSeconds = timer.lastActiveDate === todayDate ? timer.accumulatedSecondsToday : 0;
  if (timer.sessionStartTime === null) {
    return baseSeconds;
  }
  const midnightTodayMs = new Date(
    Number(todayDate.slice(0, 4)),
    Number(todayDate.slice(5, 7)) - 1,
    Number(todayDate.slice(8, 10)),
    0,
    0,
    0,
    0
  ).getTime();

  const effectiveStart =
    timer.lastActiveDate === todayDate
      ? timer.sessionStartTime
      : Math.max(timer.sessionStartTime, midnightTodayMs);

  const runningSeconds = Math.max(0, Math.floor((nowMs - effectiveStart) / 1000));
  return baseSeconds + runningSeconds;
}

/**
 * Returns the active running segment duration in seconds (independent of date rollover),
 * used when stopping/pausing a session.
 */
export function getActiveSegmentSeconds(timer: LiveTimerState, nowMs: number): number {
  if (timer.sessionStartTime === null) return 0;
  return Math.max(0, Math.floor((nowMs - timer.sessionStartTime) / 1000));
}

/**
 * Finds the applicable override for a child on a specific date.
 * Child-specific overrides take precedence over 'both' overrides; latest match wins.
 */
export function findOverrideForDay(
  overrides: DayOverride[],
  childId: ChildId,
  date: string
): DayOverride | null {
  const matching = overrides.filter(
    (o) =>
      date >= o.startDate &&
      date <= o.endDate &&
      (o.childId === childId || o.childId === 'both')
  );
  if (matching.length === 0) return null;
  const specific = matching.filter((o) => o.childId === childId);
  const pool = specific.length > 0 ? specific : matching;
  return pool[pool.length - 1];
}

/**
 * Computes overwatch minutes from watched seconds and effective limit minutes.
 * Returns 0 if within limit; otherwise rounds up partial overwatch minutes so any second over
 * immediately registers at least 1 minute in live preview, while exact minute multiples match identically.
 */
export function computeOverwatchMinutes(
  watchedSeconds: number,
  effectiveLimitMinutes: number
): number {
  const allowedSeconds = Math.max(0, effectiveLimitMinutes) * 60;
  const overSeconds = watchedSeconds - allowedSeconds;
  if (overSeconds <= 0) return 0;
  return Math.ceil(overSeconds / 60);
}

/**
 * Builds the chronological day-by-day computation for a single child up through `endDate` (default today).
 * Incorporates logged sessions, overrides, manual adjustments, forgiven penalties, and live running seconds for today.
 */
export function computeChildTimeline(
  state: AppState,
  childId: ChildId,
  nowMs: number = Date.now(),
  todayDate: string = toLocalDateKey(nowMs),
  throughDate: string = todayDate
): DailyComputation[] {
  const childSessions = state.sessions.filter((s) => s.childId === childId);
  const childAdjustments = state.adjustments.filter((a) => a.childId === childId);

  const candidateDates: string[] = [todayDate, throughDate];
  for (const s of childSessions) candidateDates.push(s.date);
  for (const a of childAdjustments) candidateDates.push(a.date);

  const earliestDate = candidateDates.reduce((min, d) => (d < min ? d : min), todayDate);
  const allDates = enumerateDateRange(earliestDate, throughDate);

  // Index sessions by date
  const loggedSecondsByDate = new Map<string, number>();
  for (const s of childSessions) {
    loggedSecondsByDate.set(s.date, (loggedSecondsByDate.get(s.date) ?? 0) + s.durationSeconds);
  }

  // Index manual adjustments by date
  const adjustmentByDate = new Map<string, number>();
  for (const a of childAdjustments) {
    adjustmentByDate.set(a.date, (adjustmentByDate.get(a.date) ?? 0) + a.minutesDelta);
  }

  // Index forgiven penalties
  const forgivenSet = new Set(
    state.forgivenPenalties
      .filter((f) => f.childId === childId)
      .map((f) => f.date)
  );

  // Add live running/paused unlogged seconds for today if timer has an active running segment.
  // Note: when sessions are logged on "Stop / Log Session", they move into `sessions`.
  // While paused or running, `accumulatedSecondsToday` holds the unlogged portion OR wait:
  // Let's keep `accumulatedSecondsToday` as the active/paused *current session* seconds OR total today?
  // Wait: let's make the contract crystal clear!
  // If `accumulatedSecondsToday` tracks seconds accumulated in the CURRENT unlogged/paused session today,
  // OR if `accumulatedSecondsToday` tracks ALL seconds today:
  // Let's check the prompt:
  // "store `sessionStartTime` (UTC timestamp) and `accumulatedSecondsToday` in the database. Both the kids' screen and the parent's phone calculate the live ticking countdown locally from `Date.now() - sessionStartTime`."
  // If a child has 2 sessions today (20m in morning, stopped & logged; then 15m in afternoon, currently paused):
  // Morning 20m is in `sessions` (1200s). Afternoon 15m is in `timer.accumulatedSecondsToday` (900s) until Stop/Log is pressed!
  // When Stop/Log is pressed: we create a `SessionLog` for the unlogged active/paused session (900s + running), and reset `accumulatedSecondsToday = 0`, `sessionStartTime = null`!
  // Wait — what if someone inspects `accumulatedSecondsToday`? Even better: `totalTodaySeconds = loggedTodaySeconds + liveUnloggedSeconds`!
  // Let's verify: when morning 20m is logged, `loggedTodaySeconds = 1200`. When afternoon timer starts, `totalTodaySeconds = 1200 + liveSegment`. When afternoon pauses at 15m, `accumulatedSecondsToday = 900`, `totalTodaySeconds = 1200 + 900 = 2100`. When afternoon Stops & Logs, 900s becomes a SessionLog, `loggedTodaySeconds = 2100`, `accumulatedSecondsToday = 0`.
  // That prevents double-counting AND keeps `SessionLog` durations exact!
  const timer = state.timers[childId];
  const liveUnloggedTodaySeconds = getLiveElapsedSecondsToday(timer, nowMs, todayDate);

  let incomingPenaltyMinutes = 0;
  const results: DailyComputation[] = [];

  for (const date of allDates) {
    const override = findOverrideForDay(state.overrides, childId, date);
    const baseLimitMinutes = override
      ? override.limitMinutes
      : state.rules.defaultDailyLimitMinutes;
    const bonusMinutes = adjustmentByDate.get(date) ?? 0;

    const rawAllowance = baseLimitMinutes - incomingPenaltyMinutes + bonusMinutes;

    let effectiveLimitMinutes: number;
    let unabsorbedDebtMinutes = 0;

    if (state.rules.penaltyOverflowMode === 'clamp') {
      effectiveLimitMinutes = Math.max(0, rawAllowance);
      unabsorbedDebtMinutes = 0;
    } else {
      if (rawAllowance < 0) {
        effectiveLimitMinutes = 0;
        unabsorbedDebtMinutes = Math.abs(rawAllowance);
      } else {
        effectiveLimitMinutes = rawAllowance;
        unabsorbedDebtMinutes = 0;
      }
    }

    const loggedSeconds = loggedSecondsByDate.get(date) ?? 0;
    const watchedSeconds =
      date === todayDate ? loggedSeconds + liveUnloggedTodaySeconds : loggedSeconds;
    const watchedMinutes = Math.round((watchedSeconds / 60) * 10) / 10;

    const overwatchMinutes = computeOverwatchMinutes(watchedSeconds, effectiveLimitMinutes);
    const rawPenaltyMinutes = overwatchMinutes * state.rules.penaltyMultiplier;
    const forgiven = forgivenSet.has(date);
    const appliedPenaltyMinutes = forgiven ? 0 : rawPenaltyMinutes;
    const nextDayPenaltyDebtMinutes = unabsorbedDebtMinutes + appliedPenaltyMinutes;

    results.push({
      date,
      childId,
      baseLimitMinutes,
      overrideLabel: override?.label ?? null,
      incomingPenaltyMinutes,
      bonusMinutes,
      effectiveLimitMinutes,
      watchedSeconds,
      watchedMinutes,
      overwatchMinutes,
      rawPenaltyMinutes,
      forgiven,
      appliedPenaltyMinutes,
      nextDayPenaltyDebtMinutes,
      withinLimit: overwatchMinutes === 0,
    });

    incomingPenaltyMinutes = nextDayPenaltyDebtMinutes;
  }

  return results;
}

/**
 * Returns today's computation and tomorrow's projected allowance for a child.
 */
export function getChildLiveStatus(
  state: AppState,
  childId: ChildId,
  nowMs: number = Date.now()
) {
  const todayDate = toLocalDateKey(nowMs);
  const tomorrowDate = addDays(todayDate, 1);
  const timeline = computeChildTimeline(state, childId, nowMs, todayDate, tomorrowDate);

  const today = timeline.find((d) => d.date === todayDate)!;
  const tomorrow = timeline.find((d) => d.date === tomorrowDate)!;
  const timer = state.timers[childId];

  const remainingSeconds = today.effectiveLimitMinutes * 60 - today.watchedSeconds;
  const isRunning = timer.sessionStartTime !== null;
  const isOverwatch = remainingSeconds < 0;

  let status: ChildStatus = 'Idle';
  if (isOverwatch) {
    status = 'Overwatch';
  } else if (isRunning) {
    status = 'Watching Live';
  }

  return {
    today,
    tomorrow,
    remainingSeconds,
    isRunning,
    isOverwatch,
    status,
    hasPausedSession: !isRunning && getLiveElapsedSecondsToday(timer, nowMs, todayDate) > 0,
  };
}

/**
 * Computes consecutive clean days (ending on today if today is within limit, or yesterday if today is not yet over, wait:
 * if today is within limit, does today count? Yes, current clean streak counting backwards from today while withinLimit is true).
 * Only counts days from the earliest recorded session (or today if none) forward.
 */
export function computeCleanStreak(timeline: DailyComputation[], sessions: SessionLog[], childId: ChildId, todayDate: string): number {
  const childSessions = sessions.filter((s) => s.childId === childId);
  if (childSessions.length === 0) {
    const todayEntry = timeline.find((d) => d.date === todayDate);
    return todayEntry && todayEntry.withinLimit ? 1 : 0;
  }

  const pastAndToday = timeline.filter((d) => d.date <= todayDate);
  let streak = 0;
  for (let i = pastAndToday.length - 1; i >= 0; i--) {
    if (pastAndToday[i].withinLimit) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Filters a timeline by timeframe ('7d', '30d', 'all') up through todayDate.
 */
export function filterTimelineByTimeframe(
  timeline: DailyComputation[],
  timeframe: TimeframeFilter,
  todayDate: string
): DailyComputation[] {
  const upToToday = timeline.filter((d) => d.date <= todayDate);
  if (timeframe === 'all') return upToToday;
  const days = timeframe === '7d' ? 7 : 30;
  const cutoff = addDays(todayDate, -(days - 1));
  return upToToday.filter((d) => d.date >= cutoff);
}
