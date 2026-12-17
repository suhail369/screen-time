import type { ChildFilter, ChildId, StudyPeriod, StudySessionLog, StudyTimerState } from '../types';
import { addDays, formatShortDate, parseLocalDateKey, toLocalDateKey } from './date';

export interface StudyBucket {
  key: string;
  label: string;
  totalSeconds: number;
  totalMinutes: number;
  savedSeconds: number;
  savedMinutes: number;
  rehaanMinutes: number;
  jahaanMinutes: number;
  sessionCount: number;
}

export interface StudyReportSummary {
  totalSeconds: number;
  potentialSavedSeconds: number;
  sessionCount: number;
  avgSessionMinutes: number;
  buckets: StudyBucket[];
  filteredSessions: StudySessionLog[];
}

/**
 * Computes live elapsed seconds for the count-up study stopwatch.
 */
export function getStudyElapsedSeconds(timer: StudyTimerState, nowMs: number = Date.now()): number {
  const running =
    timer.sessionStartTime !== null
      ? Math.max(0, Math.floor((nowMs - timer.sessionStartTime) / 1000))
      : 0;
  return Math.max(0, timer.accumulatedSeconds) + running;
}

/**
 * Computes 50% potential time saved (completing the same study in half the time / at 2x speed).
 */
export function computePotentialTimeSavedSeconds(durationSeconds: number): number {
  return Math.round(Math.max(0, durationSeconds) * 0.5);
}

function getWeekStartKey(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return toLocalDateKey(d);
}

function getMonthKey(dateKey: string): string {
  return dateKey.slice(0, 7); // YYYY-MM
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString([], { month: 'short', year: '2-digit' });
}

function getPeriodWindow(period: StudyPeriod, todayDate: string): { keys: string[]; minDate: string } {
  if (period === 'daily') {
    const keys: string[] = [];
    for (let i = 13; i >= 0; i--) {
      keys.push(addDays(todayDate, -i));
    }
    return { keys, minDate: keys[0] };
  }

  if (period === 'weekly') {
    const thisWeek = getWeekStartKey(todayDate);
    const keys: string[] = [];
    for (let i = 7; i >= 0; i--) {
      keys.push(addDays(thisWeek, -i * 7));
    }
    return { keys, minDate: keys[0] };
  }

  if (period === 'monthly') {
    const today = parseLocalDateKey(todayDate);
    const keys: string[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return { keys, minDate: `${keys[0]}-01` };
  }

  // yearly
  const currentYear = Number(todayDate.slice(0, 4));
  const keys = [String(currentYear - 2), String(currentYear - 1), String(currentYear)];
  return { keys, minDate: `${keys[0]}-01-01` };
}

function getBucketKeyForSession(dateKey: string, period: StudyPeriod): string {
  if (period === 'daily') return dateKey;
  if (period === 'weekly') return getWeekStartKey(dateKey);
  if (period === 'monthly') return getMonthKey(dateKey);
  return dateKey.slice(0, 4);
}

function formatBucketLabel(key: string, period: StudyPeriod): string {
  if (period === 'daily') return formatShortDate(key);
  if (period === 'weekly') return `Wk ${formatShortDate(key)}`;
  if (period === 'monthly') return formatMonthLabel(key);
  return key;
}

/**
 * Aggregates study sessions across Daily, Weekly, Monthly, or Yearly reporting periods,
 * including the 50% (2x speed) Potential Time Saved calculation.
 */
export function buildStudyReport(
  sessions: StudySessionLog[],
  childFilter: ChildFilter,
  period: StudyPeriod,
  todayDate: string = toLocalDateKey()
): StudyReportSummary {
  const { keys, minDate } = getPeriodWindow(period, todayDate);

  // Include any historical year/key older than window if present? Keep clean fixed window for daily/weekly/monthly,
  // and for yearly include all session years present + current window so older years aren't lost.
  const childFiltered = sessions.filter(
    (s) => childFilter === 'both' || s.childId === childFilter
  );

  const windowKeys = [...keys];
  if (period === 'yearly') {
    for (const s of childFiltered) {
      const y = s.date.slice(0, 4);
      if (!windowKeys.includes(y)) windowKeys.push(y);
    }
    windowKeys.sort();
  }

  const effectiveMinDate = period === 'yearly' ? `${windowKeys[0]}-01-01` : minDate;

  const filteredSessions = childFiltered
    .filter((s) => s.date >= effectiveMinDate)
    .sort((a, b) => b.startTime - a.startTime);

  const bucketMap = new Map<string, StudyBucket>();
  for (const key of windowKeys) {
    bucketMap.set(key, {
      key,
      label: formatBucketLabel(key, period),
      totalSeconds: 0,
      totalMinutes: 0,
      savedSeconds: 0,
      savedMinutes: 0,
      rehaanMinutes: 0,
      jahaanMinutes: 0,
      sessionCount: 0,
    });
  }

  let totalSeconds = 0;
  for (const s of filteredSessions) {
    totalSeconds += s.durationSeconds;
    const bKey = getBucketKeyForSession(s.date, period);
    const bucket = bucketMap.get(bKey);
    if (!bucket) continue;

    bucket.totalSeconds += s.durationSeconds;
    bucket.savedSeconds = computePotentialTimeSavedSeconds(bucket.totalSeconds);
    bucket.totalMinutes = Math.round((bucket.totalSeconds / 60) * 10) / 10;
    bucket.savedMinutes = Math.round((bucket.savedSeconds / 60) * 10) / 10;
    bucket.sessionCount += 1;
    if (s.childId === 'rehaan') {
      bucket.rehaanMinutes = Math.round((bucket.rehaanMinutes + s.durationSeconds / 60) * 10) / 10;
    } else {
      bucket.jahaanMinutes = Math.round((bucket.jahaanMinutes + s.durationSeconds / 60) * 10) / 10;
    }
  }

  const potentialSavedSeconds = computePotentialTimeSavedSeconds(totalSeconds);
  const sessionCount = filteredSessions.length;
  const avgSessionMinutes =
    sessionCount > 0 ? Math.round(totalSeconds / 60 / sessionCount) : 0;

  return {
    totalSeconds,
    potentialSavedSeconds,
    sessionCount,
    avgSessionMinutes,
    buckets: windowKeys.map((k) => bucketMap.get(k)!),
    filteredSessions,
  };
}

/**
 * Computes today's total logged + live study seconds for a single child.
 */
export function getTodayStudySeconds(
  sessions: StudySessionLog[],
  timer: StudyTimerState,
  childId: ChildId,
  nowMs: number = Date.now(),
  todayDate: string = toLocalDateKey(nowMs)
): number {
  const logged = sessions
    .filter((s) => s.childId === childId && s.date === todayDate)
    .reduce((sum, s) => sum + s.durationSeconds, 0);
  return logged + getStudyElapsedSeconds(timer, nowMs);
}

export interface PreviousWeekDaySummary {
  date: string;
  label: string;
  screenSeconds: number;
  screenWithinLimit: boolean;
  studySeconds: number;
}

export interface ChildPreviousWeekSummary {
  totalScreenSeconds: number;
  totalStudySeconds: number;
  cleanDaysCount: number;
  days: PreviousWeekDaySummary[];
}

/**
 * Computes a child's previous 7 days summary (yesterday back 7 days, excluding today)
 * for both screen time and study time.
 */
export function getPreviousWeekSummary(
  screenTimeline: { date: string; watchedSeconds: number; withinLimit: boolean }[],
  studySessions: StudySessionLog[],
  childId: ChildId,
  todayDate: string = toLocalDateKey()
): ChildPreviousWeekSummary {
  const screenByDate = new Map(screenTimeline.map((d) => [d.date, d]));
  const studyByDate = new Map<string, number>();
  for (const s of studySessions) {
    if (s.childId === childId) {
      studyByDate.set(s.date, (studyByDate.get(s.date) ?? 0) + s.durationSeconds);
    }
  }

  const days: PreviousWeekDaySummary[] = [];
  let totalScreenSeconds = 0;
  let totalStudySeconds = 0;
  let cleanDaysCount = 0;

  for (let offset = 7; offset >= 1; offset--) {
    const date = addDays(todayDate, -offset);
    const sc = screenByDate.get(date);
    const screenSeconds = sc?.watchedSeconds ?? 0;
    const screenWithinLimit = sc?.withinLimit ?? true;
    const studySeconds = studyByDate.get(date) ?? 0;

    totalScreenSeconds += screenSeconds;
    totalStudySeconds += studySeconds;
    if (screenWithinLimit) cleanDaysCount++;

    days.push({
      date,
      label: formatShortDate(date),
      screenSeconds,
      screenWithinLimit,
      studySeconds,
    });
  }

  return {
    totalScreenSeconds,
    totalStudySeconds,
    cleanDaysCount,
    days,
  };
}
