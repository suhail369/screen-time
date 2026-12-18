import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDemoSeedState } from './demoSeed';

// Ensure firebase module sees Demo Mode (no VITE_FIREBASE_* keys) for isolated localStorage testing
vi.mock('./firebase', () => ({
  isCloudConfigured: false,
  getFirestoreDb: () => null,
}));

import {
  addDayOverride,
  addManualAdjustment,
  deleteSessionLog,
  deleteStudySessionLog,
  discardChildTimer,
  discardStudyTimer,
  pauseChildTimer,
  pauseStudyTimer,
  startChildTimer,
  startStudyTimer,
  stopAndLogChildTimer,
  stopAndLogStudyTimer,
  subscribeToAppState,
  toggleForgivenPenalty,
  upsertStudySessionLog,
} from './syncService';
import type { AppState } from '../types';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('syncService regression suite (Demo / Local Mode)', () => {
  beforeEach(() => {
    const mem = createMemoryStorage();
    vi.stubGlobal('localStorage', mem);
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  it('upgrades legacy state missing studyTimers and studySessions without crashing', () => {
    const legacy = createDemoSeedState('2026-12-17') as unknown as Record<string, unknown>;
    delete legacy.studyTimers;
    delete legacy.studySessions;
    localStorage.setItem('screentime_tracker_state_v1', JSON.stringify(legacy));

    let received: AppState | null = null;
    const unsub = subscribeToAppState({
      onState: (s) => {
        received = s;
      },
      onStatus: () => {},
    });
    unsub();

    expect(received).not.toBeNull();
    expect(received!.studyTimers.rehaan.accumulatedSeconds).toBe(0);
    expect(received!.studyTimers.jahaan.sessionStartTime).toBeNull();
    expect(received!.studySessions).toEqual([]);
  });

  it('runs complete screen-time start -> pause -> stop & log lifecycle', async () => {
    let latestState: AppState | null = null;
    const unsub = subscribeToAppState({
      onState: (s) => {
        latestState = s;
      },
      onStatus: () => {},
    });

    const initialCount = latestState!.sessions.length;

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-17T10:00:00Z'));
    await startChildTimer(latestState!, 'rehaan');
    expect(latestState!.timers.rehaan.sessionStartTime).not.toBeNull();

    vi.advanceTimersByTime(125_000); // 2m 05s
    await pauseChildTimer(latestState!, 'rehaan');
    expect(latestState!.timers.rehaan.sessionStartTime).toBeNull();
    expect(latestState!.timers.rehaan.accumulatedSecondsToday).toBe(125);

    await stopAndLogChildTimer(latestState!, 'rehaan');
    expect(latestState!.timers.rehaan.accumulatedSecondsToday).toBe(0);
    expect(latestState!.sessions.length).toBe(initialCount + 1);
    expect(latestState!.sessions[0].durationSeconds).toBe(125);

    // Clean up deletion
    await deleteSessionLog(latestState!, latestState!.sessions[0].id);
    expect(latestState!.sessions.length).toBe(initialCount);

    vi.useRealTimers();
    unsub();
  });

  it('runs complete study stopwatch start -> pause -> stop & log with reflection notes', async () => {
    let latestState: AppState | null = null;
    const unsub = subscribeToAppState({
      onState: (s) => {
        latestState = s;
      },
      onStatus: () => {},
    });

    const initialStudyCount = latestState!.studySessions.length;

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-17T11:00:00Z'));
    await startStudyTimer(latestState!, 'jahaan');
    expect(latestState!.studyTimers.jahaan.sessionStartTime).not.toBeNull();

    vi.advanceTimersByTime(600_000); // 10 minutes
    await pauseStudyTimer(latestState!, 'jahaan');
    expect(latestState!.studyTimers.jahaan.accumulatedSeconds).toBe(600);

    await stopAndLogStudyTimer(
      latestState!,
      'jahaan',
      'Practiced geometry proofs with zero distractions',
      'Math'
    );
    expect(latestState!.studyTimers.jahaan.accumulatedSeconds).toBe(0);
    expect(latestState!.studySessions.length).toBe(initialStudyCount + 1);
    const logged = latestState!.studySessions[0];
    expect(logged.childId).toBe('jahaan');
    expect(logged.childName).toBe('Jahaan');
    expect(logged.durationSeconds).toBe(600);
    expect(logged.durationMinutes).toBe(10);
    expect(logged.subject).toBe('Math');
    expect(logged.notes).toBe('Practiced geometry proofs with zero distractions');

    // Edit & delete study session regression
    await upsertStudySessionLog(latestState!, {
      ...logged,
      notes: 'Updated reflection note',
    });
    expect(latestState!.studySessions[0].notes).toBe('Updated reflection note');

    await deleteStudySessionLog(latestState!, logged.id);
    expect(latestState!.studySessions.length).toBe(initialStudyCount);

    vi.useRealTimers();
    unsub();
  });

  it('persists overrides, manual adjustments, and forgiven penalties', async () => {
    let latestState: AppState | null = null;
    const unsub = subscribeToAppState({
      onState: (s) => {
        latestState = s;
      },
      onStatus: () => {},
    });

    await addDayOverride(latestState!, {
      childId: 'rehaan',
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      limitMinutes: 180,
      label: 'Winter Break',
    });
    expect(latestState!.overrides.some((o) => o.label === 'Winter Break')).toBe(true);

    await addManualAdjustment(latestState!, {
      childId: 'jahaan',
      date: '2026-12-17',
      minutesDelta: 15,
      reason: 'Cleaned room',
    });
    expect(latestState!.adjustments.some((a) => a.reason === 'Cleaned room')).toBe(true);

    await toggleForgivenPenalty(latestState!, 'rehaan', '2026-12-16');
    expect(
      latestState!.forgivenPenalties.some((f) => f.childId === 'rehaan' && f.date === '2026-12-16')
    ).toBe(true);
    await toggleForgivenPenalty(latestState!, 'rehaan', '2026-12-16');
    expect(
      latestState!.forgivenPenalties.some((f) => f.childId === 'rehaan' && f.date === '2026-12-16')
    ).toBe(false);

    unsub();
  });

  it('prevents double-stop phantom logs and supports discarding stuck timers', async () => {
    let latestState: AppState | null = null;
    const unsub = subscribeToAppState({
      onState: (s) => {
        latestState = s;
      },
      onStatus: () => {},
    });

    const initialScreenCount = latestState!.sessions.length;
    const initialStudyCount = latestState!.studySessions.length;

    // Stopping already-idle timers must be a safe no-op
    await stopAndLogChildTimer(latestState!, 'rehaan');
    await stopAndLogStudyTimer(latestState!, 'rehaan', 'Ignored');
    expect(latestState!.sessions.length).toBe(initialScreenCount);
    expect(latestState!.studySessions.length).toBe(initialStudyCount);

    // Start both timers for Rehaan, then discard without logging
    await startChildTimer(latestState!, 'rehaan');
    await startStudyTimer(latestState!, 'rehaan');
    expect(latestState!.timers.rehaan.sessionStartTime).not.toBeNull();
    expect(latestState!.studyTimers.rehaan.sessionStartTime).not.toBeNull();

    await discardChildTimer(latestState!, 'rehaan');
    await discardStudyTimer(latestState!, 'rehaan');
    expect(latestState!.timers.rehaan.sessionStartTime).toBeNull();
    expect(latestState!.timers.rehaan.accumulatedSecondsToday).toBe(0);
    expect(latestState!.studyTimers.rehaan.sessionStartTime).toBeNull();
    expect(latestState!.studyTimers.rehaan.accumulatedSeconds).toBe(0);
    expect(latestState!.sessions.length).toBe(initialScreenCount);
    expect(latestState!.studySessions.length).toBe(initialStudyCount);

    unsub();
  });
});
