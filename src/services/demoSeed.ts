import type { AppState, SharedConfigState } from '../types';
import { addDays, parseLocalDateKey, toLocalDateKey } from '../utils/date';

export function createInitialConfigState(todayDate: string = toLocalDateKey()): SharedConfigState {
  return {
    rules: {
      defaultDailyLimitMinutes: 60,
      penaltyMultiplier: 2,
      penaltyOverflowMode: 'carryover',
      adminPin: '1234',
      rehaanPin: '1111',
      jahaanPin: '2222',
      requireChildPin: true,
    },
    timers: {
      rehaan: {
        childId: 'rehaan',
        sessionStartTime: null,
        accumulatedSecondsToday: 0,
        lastActiveDate: todayDate,
        activeTag: 'Gaming',
        currentSessionFirstStart: null,
      },
      jahaan: {
        childId: 'jahaan',
        sessionStartTime: null,
        accumulatedSecondsToday: 0,
        lastActiveDate: todayDate,
        activeTag: 'YouTube',
        currentSessionFirstStart: null,
      },
    },
    studyTimers: {
      rehaan: {
        childId: 'rehaan',
        sessionStartTime: null,
        accumulatedSeconds: 0,
        currentSessionFirstStart: null,
      },
      jahaan: {
        childId: 'jahaan',
        sessionStartTime: null,
        accumulatedSeconds: 0,
        currentSessionFirstStart: null,
      },
    },
    overrides: [],
    adjustments: [],
    forgivenPenalties: [],
    updatedAt: Date.now(),
  };
}

function makeTimestamp(dateKey: string, hour: number, minute: number): number {
  const d = parseLocalDateKey(dateKey);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

/**
 * Generates realistic 7-day sample data for Local Demo Mode when no prior data exists,
 * leaving today's timers idle at 0 so the user can test live countdowns immediately.
 */
export function createDemoSeedState(todayDate: string = toLocalDateKey()): AppState {
  const base = createInitialConfigState(todayDate);

  const d6 = addDays(todayDate, -6);
  const d5 = addDays(todayDate, -5);
  const d4 = addDays(todayDate, -4);
  const d3 = addDays(todayDate, -3);
  const d2 = addDays(todayDate, -2);
  const d1 = addDays(todayDate, -1);

  return {
    ...base,
    overrides: [
      {
        id: 'demo-ov-weekend',
        childId: 'both',
        startDate: d5,
        endDate: d5,
        limitMinutes: 90,
        label: 'Weekend Bonus',
      },
    ],
    adjustments: [
      {
        id: 'demo-adj-1',
        childId: 'jahaan',
        date: d2,
        minutesDelta: 10,
        reason: 'Finished homework early',
        createdAt: makeTimestamp(d2, 16, 0),
      },
    ],
    sessions: [
      // Rehaan history: clean days + one 65m day (-10 penalty next day) + recovered
      {
        id: 'demo-r-6',
        childId: 'rehaan',
        date: d6,
        startTime: makeTimestamp(d6, 16, 10),
        endTime: makeTimestamp(d6, 17, 0),
        durationSeconds: 50 * 60,
        tag: 'Gaming',
      },
      {
        id: 'demo-r-5',
        childId: 'rehaan',
        date: d5,
        startTime: makeTimestamp(d5, 14, 0),
        endTime: makeTimestamp(d5, 15, 25),
        durationSeconds: 85 * 60,
        tag: 'Gaming',
      },
      {
        id: 'demo-r-4',
        childId: 'rehaan',
        date: d4,
        startTime: makeTimestamp(d4, 17, 0),
        endTime: makeTimestamp(d4, 18, 5),
        durationSeconds: 65 * 60, // 5m overwatch -> 10m penalty on d3
        tag: 'YouTube',
      },
      {
        id: 'demo-r-3',
        childId: 'rehaan',
        date: d3,
        startTime: makeTimestamp(d3, 16, 30),
        endTime: makeTimestamp(d3, 17, 15),
        durationSeconds: 45 * 60, // limit was 50 -> clean!
        tag: 'Gaming',
      },
      {
        id: 'demo-r-2',
        childId: 'rehaan',
        date: d2,
        startTime: makeTimestamp(d2, 16, 0),
        endTime: makeTimestamp(d2, 16, 55),
        durationSeconds: 55 * 60,
        tag: 'TV',
      },
      {
        id: 'demo-r-1',
        childId: 'rehaan',
        date: d1,
        startTime: makeTimestamp(d1, 17, 15),
        endTime: makeTimestamp(d1, 18, 5),
        durationSeconds: 50 * 60,
        tag: 'Gaming',
      },
      // Jahaan history
      {
        id: 'demo-j-6',
        childId: 'jahaan',
        date: d6,
        startTime: makeTimestamp(d6, 15, 30),
        endTime: makeTimestamp(d6, 16, 15),
        durationSeconds: 45 * 60,
        tag: 'YouTube',
      },
      {
        id: 'demo-j-5',
        childId: 'jahaan',
        date: d5,
        startTime: makeTimestamp(d5, 13, 0),
        endTime: makeTimestamp(d5, 14, 20),
        durationSeconds: 80 * 60,
        tag: 'Tablet',
      },
      {
        id: 'demo-j-4',
        childId: 'jahaan',
        date: d4,
        startTime: makeTimestamp(d4, 16, 0),
        endTime: makeTimestamp(d4, 16, 48),
        durationSeconds: 48 * 60,
        tag: 'TV',
      },
      {
        id: 'demo-j-3',
        childId: 'jahaan',
        date: d3,
        startTime: makeTimestamp(d3, 15, 45),
        endTime: makeTimestamp(d3, 16, 53),
        durationSeconds: 68 * 60, // 8m overwatch -> 16m penalty on d2 (offset by +10m bonus -> 54m limit)
        tag: 'Gaming',
      },
      {
        id: 'demo-j-2',
        childId: 'jahaan',
        date: d2,
        startTime: makeTimestamp(d2, 16, 20),
        endTime: makeTimestamp(d2, 17, 10),
        durationSeconds: 50 * 60,
        tag: 'YouTube',
      },
      {
        id: 'demo-j-1',
        childId: 'jahaan',
        date: d1,
        startTime: makeTimestamp(d1, 16, 10),
        endTime: makeTimestamp(d1, 16, 52),
        durationSeconds: 42 * 60,
        tag: 'Education',
      },
    ],
    studySessions: [
      {
        id: 'demo-st-r-1',
        childId: 'rehaan',
        childName: 'Rehaan',
        date: d1,
        startTime: makeTimestamp(d1, 15, 30),
        endTime: makeTimestamp(d1, 16, 45),
        durationSeconds: 75 * 60,
        durationMinutes: 75,
        subject: 'Math',
        notes: 'Solved quadratic equations worksheet. Checked phone twice—can leave phone outside next time.',
      },
      {
        id: 'demo-st-r-2',
        childId: 'rehaan',
        childName: 'Rehaan',
        date: d3,
        startTime: makeTimestamp(d3, 15, 0),
        endTime: makeTimestamp(d3, 15, 50),
        durationSeconds: 50 * 60,
        durationMinutes: 50,
        subject: 'Science',
        notes: 'Read physics notes and drew diagrams cleanly without distractions.',
      },
      {
        id: 'demo-st-r-3',
        childId: 'rehaan',
        childName: 'Rehaan',
        date: d5,
        startTime: makeTimestamp(d5, 11, 0),
        endTime: makeTimestamp(d5, 12, 0),
        durationSeconds: 60 * 60,
        durationMinutes: 60,
        subject: 'Coding',
        notes: 'Built practice Python loops; took a bit long debugging typos.',
      },
      {
        id: 'demo-st-j-1',
        childId: 'jahaan',
        childName: 'Jahaan',
        date: d1,
        startTime: makeTimestamp(d1, 15, 0),
        endTime: makeTimestamp(d1, 15, 45),
        durationSeconds: 45 * 60,
        durationMinutes: 45,
        subject: 'Reading',
        notes: 'Finished 2 chapters of novel and wrote short summary.',
      },
      {
        id: 'demo-st-j-2',
        childId: 'jahaan',
        childName: 'Jahaan',
        date: d2,
        startTime: makeTimestamp(d2, 15, 15),
        endTime: makeTimestamp(d2, 16, 5),
        durationSeconds: 50 * 60,
        durationMinutes: 50,
        subject: 'Math',
        notes: 'Practiced fractions and word problems; need to memorize 12x tables faster.',
      },
      {
        id: 'demo-st-j-3',
        childId: 'jahaan',
        childName: 'Jahaan',
        date: d4,
        startTime: makeTimestamp(d4, 14, 30),
        endTime: makeTimestamp(d4, 15, 5),
        durationSeconds: 35 * 60,
        durationMinutes: 35,
        subject: 'Homework',
        notes: 'Completed spelling homework super fast with zero breaks.',
      },
    ],
  };
}
