import { describe, expect, it } from 'vitest';
import type { AppState } from '../types';
import {
  computeChildTimeline,
  computeCleanStreak,
  computeOverwatchMinutes,
  getChildLiveStatus,
  getLiveElapsedSecondsToday,
} from './penaltyMath';

function createBaseState(overrides?: Partial<AppState>): AppState {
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
        lastActiveDate: '2026-12-11',
        activeTag: 'Gaming',
        currentSessionFirstStart: null,
      },
      jahaan: {
        childId: 'jahaan',
        sessionStartTime: null,
        accumulatedSecondsToday: 0,
        lastActiveDate: '2026-12-11',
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
    sessions: [],
    studySessions: [],
    updatedAt: 0,
    ...overrides,
  };
}

describe('penaltyMath', () => {
  it('computes exact 2x double penalty rollover (60 -> 70 watched -> 40 next day)', () => {
    const state = createBaseState({
      sessions: [
        {
          id: 's1',
          childId: 'rehaan',
          date: '2026-12-10',
          startTime: Date.parse('2026-12-10T15:00:00Z'),
          endTime: Date.parse('2026-12-10T16:10:00Z'),
          durationSeconds: 70 * 60,
          tag: 'Gaming',
        },
      ],
    });

    const nowMs = Date.parse('2026-12-11T12:00:00');
    const timeline = computeChildTimeline(state, 'rehaan', nowMs, '2026-12-11', '2026-12-11');

    expect(timeline).toHaveLength(2);
    expect(timeline[0].date).toBe('2026-12-10');
    expect(timeline[0].overwatchMinutes).toBe(10);
    expect(timeline[0].appliedPenaltyMinutes).toBe(20);

    expect(timeline[1].date).toBe('2026-12-11');
    expect(timeline[1].incomingPenaltyMinutes).toBe(20);
    expect(timeline[1].effectiveLimitMinutes).toBe(40);
  });

  it('carries over excess penalty debt across multiple days when penaltyOverflowMode is carryover', () => {
    const state = createBaseState({
      sessions: [
        {
          id: 's1',
          childId: 'rehaan',
          date: '2026-12-09',
          startTime: 1,
          endTime: 2,
          durationSeconds: 110 * 60, // 50m overwatch -> 100m penalty
          tag: 'Gaming',
        },
      ],
    });

    const timeline = computeChildTimeline(state, 'rehaan', Date.now(), '2026-12-11', '2026-12-11');
    expect(timeline[0].appliedPenaltyMinutes).toBe(100);
    // Day 2: 60 - 100 = -40 -> effective 0, unabsorbed debt 40
    expect(timeline[1].effectiveLimitMinutes).toBe(0);
    expect(timeline[1].nextDayPenaltyDebtMinutes).toBe(40);
    // Day 3: 60 - 40 = 20
    expect(timeline[2].effectiveLimitMinutes).toBe(20);
  });

  it('clamps minimum allowance to 0 with no multi-day debt when penaltyOverflowMode is clamp', () => {
    const state = createBaseState({
      rules: {
        defaultDailyLimitMinutes: 60,
        penaltyMultiplier: 2,
        penaltyOverflowMode: 'clamp',
        adminPin: '1234',
        rehaanPin: '1111',
        jahaanPin: '2222',
        requireChildPin: true,
      },
      sessions: [
        {
          id: 's1',
          childId: 'rehaan',
          date: '2026-12-09',
          startTime: 1,
          endTime: 2,
          durationSeconds: 110 * 60, // 50m overwatch -> 100m penalty
          tag: 'Gaming',
        },
      ],
    });

    const timeline = computeChildTimeline(state, 'rehaan', Date.now(), '2026-12-11', '2026-12-11');
    // Day 2 clamped to 0, no debt carried to Day 3
    expect(timeline[1].effectiveLimitMinutes).toBe(0);
    expect(timeline[1].nextDayPenaltyDebtMinutes).toBe(0);
    expect(timeline[2].effectiveLimitMinutes).toBe(60);
  });

  it('applies custom day overrides without triggering overwatch penalty within override limit', () => {
    const state = createBaseState({
      overrides: [
        {
          id: 'ov1',
          childId: 'rehaan',
          startDate: '2026-12-10',
          endDate: '2026-12-11',
          limitMinutes: 180,
          label: 'Weekend Special',
        },
      ],
      sessions: [
        {
          id: 's1',
          childId: 'rehaan',
          date: '2026-12-10',
          startTime: 1,
          endTime: 2,
          durationSeconds: 175 * 60,
          tag: 'Gaming',
        },
      ],
    });

    const timeline = computeChildTimeline(state, 'rehaan', Date.now(), '2026-12-11', '2026-12-11');
    expect(timeline[0].effectiveLimitMinutes).toBe(180);
    expect(timeline[0].overwatchMinutes).toBe(0);
    expect(timeline[0].appliedPenaltyMinutes).toBe(0);
    expect(timeline[1].effectiveLimitMinutes).toBe(180);
  });

  it('forgives penalty and applies manual bonus adjustments accurately', () => {
    const state = createBaseState({
      sessions: [
        {
          id: 's1',
          childId: 'jahaan',
          date: '2026-12-10',
          startTime: 1,
          endTime: 2,
          durationSeconds: 70 * 60,
          tag: 'TV',
        },
      ],
      forgivenPenalties: [{ childId: 'jahaan', date: '2026-12-10' }],
      adjustments: [
        {
          id: 'a1',
          childId: 'jahaan',
          date: '2026-12-11',
          minutesDelta: 15,
          reason: 'Chores bonus',
          createdAt: 1,
        },
      ],
    });

    const timeline = computeChildTimeline(state, 'jahaan', Date.now(), '2026-12-11', '2026-12-11');
    expect(timeline[0].rawPenaltyMinutes).toBe(20);
    expect(timeline[0].appliedPenaltyMinutes).toBe(0);
    expect(timeline[1].effectiveLimitMinutes).toBe(75);
  });

  it('computes live ticking timer and overwatch preview accurately', () => {
    const startMs = new Date(2026, 11, 11, 10, 0, 0).getTime();
    const nowMs = startMs + 66 * 60 * 1000; // 66 mins elapsed -> +6 overwatch -> -12 penalty
    const state = createBaseState({
      timers: {
        rehaan: {
          childId: 'rehaan',
          sessionStartTime: startMs,
          accumulatedSecondsToday: 0,
          lastActiveDate: '2026-12-11',
          activeTag: 'Gaming',
          currentSessionFirstStart: startMs,
        },
        jahaan: {
          childId: 'jahaan',
          sessionStartTime: null,
          accumulatedSecondsToday: 0,
          lastActiveDate: '2026-12-11',
          activeTag: 'YouTube',
          currentSessionFirstStart: null,
        },
      },
    });

    expect(getLiveElapsedSecondsToday(state.timers.rehaan, nowMs, '2026-12-11')).toBe(66 * 60);
    const live = getChildLiveStatus(state, 'rehaan', nowMs);
    expect(live.status).toBe('Overwatch');
    expect(live.today.overwatchMinutes).toBe(6);
    expect(live.today.appliedPenaltyMinutes).toBe(12);
    expect(live.tomorrow.effectiveLimitMinutes).toBe(48);
  });

  it('calculates clean streak accurately', () => {
    const state = createBaseState({
      sessions: [
        { id: '1', childId: 'rehaan', date: '2026-12-08', startTime: 1, endTime: 2, durationSeconds: 70 * 60, tag: 'TV' },
        { id: '2', childId: 'rehaan', date: '2026-12-09', startTime: 1, endTime: 2, durationSeconds: 30 * 60, tag: 'TV' },
        { id: '3', childId: 'rehaan', date: '2026-12-10', startTime: 1, endTime: 2, durationSeconds: 50 * 60, tag: 'TV' },
      ],
    });
    const timeline = computeChildTimeline(state, 'rehaan', Date.now(), '2026-12-11', '2026-12-11');
    expect(computeCleanStreak(timeline, state.sessions, 'rehaan', '2026-12-11')).toBe(3); // Dec 9, 10, 11
  });

  it('rounds up any positive overwatch seconds to whole minutes cleanly', () => {
    expect(computeOverwatchMinutes(3600, 60)).toBe(0);
    expect(computeOverwatchMinutes(3601, 60)).toBe(1);
    expect(computeOverwatchMinutes(3960, 60)).toBe(6);
  });
});
