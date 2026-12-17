import { describe, expect, it } from 'vitest';
import type { StudySessionLog, StudyTimerState } from '../types';
import {
  buildStudyReport,
  computePotentialTimeSavedSeconds,
  getPreviousWeekSummary,
  getStudyElapsedSeconds,
} from './studyAnalytics';

describe('studyAnalytics', () => {
  it('computes open-ended count-up stopwatch elapsed seconds accurately', () => {
    const startMs = 1_700_000_000_000;
    const timer: StudyTimerState = {
      childId: 'rehaan',
      sessionStartTime: startMs,
      accumulatedSeconds: 120,
      currentSessionFirstStart: startMs - 300_000,
    };
    expect(getStudyElapsedSeconds(timer, startMs + 45_000)).toBe(165);
  });

  it('computes 50% potential time saved (at 2x speed)', () => {
    expect(computePotentialTimeSavedSeconds(7200)).toBe(3600); // 2h -> 1h saved
    expect(computePotentialTimeSavedSeconds(1800)).toBe(900); // 30m -> 15m saved
  });

  it('aggregates daily, weekly, monthly, and yearly study reports with notes and 50% time saved', () => {
    const sessions: StudySessionLog[] = [
      {
        id: 'st1',
        childId: 'rehaan',
        childName: 'Rehaan',
        date: '2026-12-17',
        startTime: 1000,
        endTime: 4600_000,
        durationSeconds: 3600,
        durationMinutes: 60,
        notes: 'Completed Algebra chapter 4',
        subject: 'Math',
      },
      {
        id: 'st2',
        childId: 'jahaan',
        childName: 'Jahaan',
        date: '2026-12-10',
        startTime: 2000,
        endTime: 3602_000,
        durationSeconds: 3600,
        durationMinutes: 60,
        notes: 'Science flashcards',
        subject: 'Science',
      },
      {
        id: 'st3',
        childId: 'rehaan',
        childName: 'Rehaan',
        date: '2026-11-15',
        startTime: 3000,
        endTime: 1803_000,
        durationSeconds: 1800,
        durationMinutes: 30,
        notes: 'Reading essay',
        subject: 'English',
      },
    ];

    // Daily (14d window ending 2026-12-17 includes Dec 10 and Dec 17)
    const daily = buildStudyReport(sessions, 'both', 'daily', '2026-12-17');
    expect(daily.totalSeconds).toBe(7200);
    expect(daily.potentialSavedSeconds).toBe(3600);
    expect(daily.sessionCount).toBe(2);

    // Weekly (8-week window) includes Nov 15, Dec 10, and Dec 17
    const weekly = buildStudyReport(sessions, 'both', 'weekly', '2026-12-17');
    expect(weekly.totalSeconds).toBe(9000);
    expect(weekly.potentialSavedSeconds).toBe(4500);

    // Monthly includes Nov and Dec
    const monthly = buildStudyReport(sessions, 'both', 'monthly', '2026-12-17');
    expect(monthly.totalSeconds).toBe(9000);
    expect(monthly.potentialSavedSeconds).toBe(4500);
    expect(monthly.sessionCount).toBe(3);

    // Yearly scoped to Rehaan only
    const yearlyRehaan = buildStudyReport(sessions, 'rehaan', 'yearly', '2026-12-17');
    expect(yearlyRehaan.totalSeconds).toBe(5400);
    expect(yearlyRehaan.potentialSavedSeconds).toBe(2700);
    expect(yearlyRehaan.sessionCount).toBe(2);
  });

  it('computes previous 7 days summary excluding today', () => {
    const screenTimeline = [
      { date: '2026-12-10', watchedSeconds: 1800, withinLimit: true },
      { date: '2026-12-16', watchedSeconds: 4200, withinLimit: false },
      { date: '2026-12-17', watchedSeconds: 9999, withinLimit: false }, // today: excluded
    ];
    const studySessions: StudySessionLog[] = [
      {
        id: 's1',
        childId: 'rehaan',
        childName: 'Rehaan',
        date: '2026-12-12',
        startTime: 1,
        endTime: 2,
        durationSeconds: 2400,
        durationMinutes: 40,
        notes: 'Math',
      },
      {
        id: 's2',
        childId: 'rehaan',
        childName: 'Rehaan',
        date: '2026-12-17', // today: excluded
        startTime: 1,
        endTime: 2,
        durationSeconds: 3600,
        durationMinutes: 60,
        notes: 'Today',
      },
    ];

    const summary = getPreviousWeekSummary(screenTimeline, studySessions, 'rehaan', '2026-12-17');
    expect(summary.days).toHaveLength(7);
    expect(summary.days[0].date).toBe('2026-12-10');
    expect(summary.days[6].date).toBe('2026-12-16');
    expect(summary.totalScreenSeconds).toBe(6000);
    expect(summary.totalStudySeconds).toBe(2400);
    expect(summary.cleanDaysCount).toBe(6);
  });
});
