import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  ActivityTag,
  AppState,
  ChildId,
  DayOverride,
  GlobalRules,
  LiveTimerState,
  ManualAdjustment,
  SessionLog,
  SharedConfigState,
  StudySessionLog,
  StudyTimerState,
} from '../types';
import { toLocalDateKey } from '../utils/date';
import { CHILDREN, getActiveSegmentSeconds } from '../utils/penaltyMath';
import { createDemoSeedState, createInitialConfigState } from './demoSeed';
import { getFirestoreDb, isCloudConfigured } from './firebase';

const LOCAL_STORAGE_KEY = 'screentime_tracker_state_v1';
const CONFIG_COLLECTION = 'screentime';
const CONFIG_DOC_ID = 'shared';
const SESSIONS_SUBCOLLECTION = 'sessions';
const STUDY_SESSIONS_SUBCOLLECTION = 'study_sessions';

export type SyncStatus = 'cloud-live' | 'cloud-connecting' | 'cloud-error' | 'demo-local';

export interface SyncSubscriptionCallbacks {
  onState: (state: AppState) => void;
  onStatus: (status: SyncStatus, errorMsg?: string) => void;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeConfigState<T extends SharedConfigState>(cfg: T): T {
  const defaultStudyTimer = (childId: ChildId): StudyTimerState => ({
    childId,
    sessionStartTime: null,
    accumulatedSeconds: 0,
    currentSessionFirstStart: null,
  });

  return {
    ...cfg,
    rules: {
      defaultDailyLimitMinutes: cfg.rules.defaultDailyLimitMinutes ?? 60,
      penaltyMultiplier: cfg.rules.penaltyMultiplier ?? 2,
      penaltyOverflowMode: cfg.rules.penaltyOverflowMode ?? 'carryover',
      adminPin: cfg.rules.adminPin ?? '1234',
      rehaanPin: cfg.rules.rehaanPin ?? '1111',
      jahaanPin: cfg.rules.jahaanPin ?? '2222',
      requireChildPin: cfg.rules.requireChildPin ?? true,
    },
    studyTimers: {
      rehaan: cfg.studyTimers?.rehaan ?? defaultStudyTimer('rehaan'),
      jahaan: cfg.studyTimers?.jahaan ?? defaultStudyTimer('jahaan'),
    },
  };
}

function normalizeLocalAppState(parsed: AppState): AppState {
  return {
    ...normalizeConfigState(parsed),
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    studySessions: Array.isArray(parsed.studySessions) ? parsed.studySessions : [],
  };
}

function readLocalState(): AppState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.rules && parsed.timers) {
        return normalizeLocalAppState(parsed);
      }
    }
  } catch {
    // Corrupted local storage falls back to fresh seed
  }
  const seeded = createDemoSeedState();
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function writeLocalState(next: AppState): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
}

// Local listeners for instantaneous same-tab updates
const localListeners = new Set<(state: AppState) => void>();

function notifyLocalListeners(state: AppState): void {
  for (const listener of localListeners) {
    listener(state);
  }
}

/**
 * Subscribes to live state changes (Firestore onSnapshot when configured, otherwise localStorage + storage event).
 */
export function subscribeToAppState(callbacks: SyncSubscriptionCallbacks): () => void {
  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    callbacks.onStatus('demo-local');
    const initial = readLocalState();
    callbacks.onState(initial);

    const onLocalUpdate = (next: AppState) => callbacks.onState(next);
    localListeners.add(onLocalUpdate);

    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY && e.newValue) {
        try {
          callbacks.onState(normalizeLocalAppState(JSON.parse(e.newValue) as AppState));
        } catch {
          // Ignore malformed storage payload
        }
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      localListeners.delete(onLocalUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }

  callbacks.onStatus('cloud-connecting');
  const configRef = doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID);
  const sessionsRef = collection(db, CONFIG_COLLECTION, CONFIG_DOC_ID, SESSIONS_SUBCOLLECTION);
  const sessionsQuery = query(sessionsRef, orderBy('startTime', 'desc'));
  const studySessionsRef = collection(
    db,
    CONFIG_COLLECTION,
    CONFIG_DOC_ID,
    STUDY_SESSIONS_SUBCOLLECTION
  );
  const studySessionsQuery = query(studySessionsRef, orderBy('startTime', 'desc'));

  let latestConfig: SharedConfigState | null = null;
  let latestSessions: SessionLog[] = [];
  let latestStudySessions: StudySessionLog[] = [];
  let initializingDoc = false;

  const emitCombined = () => {
    if (!latestConfig) return;
    callbacks.onStatus('cloud-live');
    callbacks.onState({
      ...latestConfig,
      sessions: latestSessions,
      studySessions: latestStudySessions,
    });
  };

  const unsubConfig = onSnapshot(
    configRef,
    async (snap) => {
      if (!snap.exists()) {
        if (!initializingDoc) {
          initializingDoc = true;
          const initialConfig = createInitialConfigState();
          try {
            await setDoc(configRef, initialConfig);
          } catch (err) {
            callbacks.onStatus(
              'cloud-error',
              err instanceof Error ? err.message : 'Failed to initialize Firestore document'
            );
          }
        }
        return;
      }
      latestConfig = normalizeConfigState(snap.data() as SharedConfigState);
      emitCombined();
    },
    (err) => {
      callbacks.onStatus('cloud-error', err.message);
    }
  );

  const unsubSessions = onSnapshot(
    sessionsQuery,
    (snap) => {
      latestSessions = snap.docs.map((d) => d.data() as SessionLog);
      emitCombined();
    },
    (err) => {
      callbacks.onStatus('cloud-error', err.message);
    }
  );

  const unsubStudySessions = onSnapshot(
    studySessionsQuery,
    (snap) => {
      latestStudySessions = snap.docs.map((d) => d.data() as StudySessionLog);
      emitCombined();
    },
    (err) => {
      callbacks.onStatus('cloud-error', err.message);
    }
  );

  return () => {
    unsubConfig();
    unsubSessions();
    unsubStudySessions();
  };
}

/**
 * Runs a field-level atomic update on `screentime/shared` using a Firestore transaction
 * so a stale tab/device NEVER overwrites unrelated fields (like another child's timer).
 */
async function mutateSharedConfig(
  currentState: AppState,
  applyToConfig: (serverConfig: SharedConfigState, nowMs: number) => {
    localConfig: SharedConfigState;
    firestorePatch: Record<string, unknown>;
    newScreenSession?: SessionLog | null;
    newStudySession?: StudySessionLog | null;
  } | null
): Promise<void> {
  const nowMs = Date.now();
  const db = getFirestoreDb();

  if (!isCloudConfigured || !db) {
    const { sessions, studySessions, ...currentConfig } = currentState;
    const outcome = applyToConfig(normalizeConfigState(currentConfig), nowMs);
    if (!outcome) return;

    const nextApp: AppState = {
      ...outcome.localConfig,
      updatedAt: nowMs,
      sessions: outcome.newScreenSession ? [outcome.newScreenSession, ...sessions] : sessions,
      studySessions: outcome.newStudySession
        ? [outcome.newStudySession, ...studySessions]
        : studySessions,
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  const configRef = doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(configRef);
    const serverConfig = snap.exists()
      ? normalizeConfigState(snap.data() as SharedConfigState)
      : createInitialConfigState(toLocalDateKey(nowMs));

    const outcome = applyToConfig(serverConfig, nowMs);
    if (!outcome) return;

    if (!snap.exists()) {
      tx.set(configRef, { ...outcome.localConfig, updatedAt: nowMs });
    } else {
      tx.update(configRef, { ...outcome.firestorePatch, updatedAt: nowMs });
    }

    if (outcome.newScreenSession) {
      const sessionRef = doc(
        db,
        CONFIG_COLLECTION,
        CONFIG_DOC_ID,
        SESSIONS_SUBCOLLECTION,
        outcome.newScreenSession.id
      );
      tx.set(sessionRef, outcome.newScreenSession);
    }

    if (outcome.newStudySession) {
      const studyRef = doc(
        db,
        CONFIG_COLLECTION,
        CONFIG_DOC_ID,
        STUDY_SESSIONS_SUBCOLLECTION,
        outcome.newStudySession.id
      );
      tx.set(studyRef, outcome.newStudySession);
    }
  });
}

/**
 * Starts (or resumes) a child's timer.
 * Stores UTC `sessionStartTime` so all connected devices tick locally with zero per-second writes.
 */
export async function startChildTimer(state: AppState, childId: ChildId): Promise<void> {
  await mutateSharedConfig(state, (cfg, nowMs) => {
    const todayDate = toLocalDateKey(nowMs);
    const prev = cfg.timers[childId];
    if (prev.sessionStartTime !== null) return null; // Already running on server

    // If there's an unlogged paused session from an earlier day, finalize it onto that day first
    let staleSession: SessionLog | null = null;
    let accumulatedToday = prev.accumulatedSecondsToday;
    let firstStart = prev.currentSessionFirstStart;

    if (prev.lastActiveDate !== todayDate) {
      if (accumulatedToday > 0) {
        const startTs = firstStart ?? nowMs - accumulatedToday * 1000;
        staleSession = {
          id: generateId('sess'),
          childId,
          date: prev.lastActiveDate,
          startTime: startTs,
          endTime: startTs + accumulatedToday * 1000,
          durationSeconds: accumulatedToday,
          tag: prev.activeTag,
          note: 'Auto-logged from previous day',
        };
      }
      accumulatedToday = 0;
      firstStart = null;
    }

    const nextTimer: LiveTimerState = {
      ...prev,
      sessionStartTime: nowMs,
      accumulatedSecondsToday: accumulatedToday,
      lastActiveDate: todayDate,
      currentSessionFirstStart: firstStart ?? nowMs,
    };

    return {
      localConfig: { ...cfg, timers: { ...cfg.timers, [childId]: nextTimer } },
      firestorePatch: { [`timers.${childId}`]: nextTimer },
      newScreenSession: staleSession,
    };
  });
}

/**
 * Pauses a running timer and banks elapsed seconds into `accumulatedSecondsToday`.
 */
export async function pauseChildTimer(
  state: AppState,
  childId: ChildId,
  _remoteNote?: string
): Promise<void> {
  await mutateSharedConfig(state, (cfg, nowMs) => {
    const todayDate = toLocalDateKey(nowMs);
    const prev = cfg.timers[childId];
    if (prev.sessionStartTime === null) return null;

    const segmentSecs = getActiveSegmentSeconds(prev, nowMs);
    const baseSecs = prev.lastActiveDate === todayDate ? prev.accumulatedSecondsToday : 0;

    const nextTimer: LiveTimerState = {
      ...prev,
      sessionStartTime: null,
      accumulatedSecondsToday: baseSecs + segmentSecs,
      lastActiveDate: todayDate,
    };

    return {
      localConfig: { ...cfg, timers: { ...cfg.timers, [childId]: nextTimer } },
      firestorePatch: { [`timers.${childId}`]: nextTimer },
    };
  });
}

/**
 * Stops the active/paused timer, writes a SessionLog to the database, and resets the live timer.
 */
export async function stopAndLogChildTimer(
  state: AppState,
  childId: ChildId,
  note?: string
): Promise<void> {
  await mutateSharedConfig(state, (cfg, nowMs) => {
    const todayDate = toLocalDateKey(nowMs);
    const prev = cfg.timers[childId];

    const runningSecs = getActiveSegmentSeconds(prev, nowMs);
    const bankedSecs = prev.accumulatedSecondsToday;
    const totalSeconds = bankedSecs + runningSecs;

    if (prev.sessionStartTime === null && totalSeconds <= 0) {
      return null; // Already stopped on server
    }

    let newSession: SessionLog | null = null;
    if (totalSeconds > 0) {
      const startTs = prev.currentSessionFirstStart ?? nowMs - totalSeconds * 1000;
      newSession = {
        id: generateId('sess'),
        childId,
        date: prev.lastActiveDate || todayDate,
        startTime: startTs,
        endTime: nowMs,
        durationSeconds: totalSeconds,
        tag: prev.activeTag,
        ...(note ? { note } : {}),
      };
    }

    const nextTimer: LiveTimerState = {
      ...prev,
      sessionStartTime: null,
      accumulatedSecondsToday: 0,
      lastActiveDate: todayDate,
      currentSessionFirstStart: null,
    };

    return {
      localConfig: { ...cfg, timers: { ...cfg.timers, [childId]: nextTimer } },
      firestorePatch: { [`timers.${childId}`]: nextTimer },
      newScreenSession: newSession,
    };
  });
}

/**
 * Parent-only reset: clears a stuck/accidental screen-time timer without logging a session.
 */
export async function discardChildTimer(state: AppState, childId: ChildId): Promise<void> {
  await mutateSharedConfig(state, (cfg, nowMs) => {
    const todayDate = toLocalDateKey(nowMs);
    const prev = cfg.timers[childId];
    const nextTimer: LiveTimerState = {
      ...prev,
      sessionStartTime: null,
      accumulatedSecondsToday: 0,
      lastActiveDate: todayDate,
      currentSessionFirstStart: null,
    };
    return {
      localConfig: { ...cfg, timers: { ...cfg.timers, [childId]: nextTimer } },
      firestorePatch: { [`timers.${childId}`]: nextTimer },
    };
  });
}

export async function setChildActivityTag(
  state: AppState,
  childId: ChildId,
  tag: ActivityTag
): Promise<void> {
  await mutateSharedConfig(state, (cfg) => ({
    localConfig: {
      ...cfg,
      timers: {
        ...cfg.timers,
        [childId]: {
          ...cfg.timers[childId],
          activeTag: tag,
        },
      },
    },
    firestorePatch: { [`timers.${childId}.activeTag`]: tag },
  }));
}

export async function updateGlobalRules(state: AppState, rules: GlobalRules): Promise<void> {
  await mutateSharedConfig(state, (cfg) => ({
    localConfig: { ...cfg, rules },
    firestorePatch: { rules },
  }));
}

export async function addDayOverride(
  state: AppState,
  override: Omit<DayOverride, 'id'>
): Promise<void> {
  const newOverride: DayOverride = {
    ...override,
    id: generateId('ov'),
  };
  await mutateSharedConfig(state, (cfg) => {
    const nextOverrides = [...cfg.overrides, newOverride];
    return {
      localConfig: { ...cfg, overrides: nextOverrides },
      firestorePatch: { overrides: nextOverrides },
    };
  });
}

export async function deleteDayOverride(state: AppState, overrideId: string): Promise<void> {
  await mutateSharedConfig(state, (cfg) => {
    const nextOverrides = cfg.overrides.filter((o) => o.id !== overrideId);
    return {
      localConfig: { ...cfg, overrides: nextOverrides },
      firestorePatch: { overrides: nextOverrides },
    };
  });
}

export async function addManualAdjustment(
  state: AppState,
  adjustment: Omit<ManualAdjustment, 'id' | 'createdAt'>
): Promise<void> {
  const newAdj: ManualAdjustment = {
    ...adjustment,
    id: generateId('adj'),
    createdAt: Date.now(),
  };
  await mutateSharedConfig(state, (cfg) => {
    const nextAdjustments = [newAdj, ...cfg.adjustments];
    return {
      localConfig: { ...cfg, adjustments: nextAdjustments },
      firestorePatch: { adjustments: nextAdjustments },
    };
  });
}

export async function deleteManualAdjustment(state: AppState, adjId: string): Promise<void> {
  await mutateSharedConfig(state, (cfg) => {
    const nextAdjustments = cfg.adjustments.filter((a) => a.id !== adjId);
    return {
      localConfig: { ...cfg, adjustments: nextAdjustments },
      firestorePatch: { adjustments: nextAdjustments },
    };
  });
}

export async function toggleForgivenPenalty(
  state: AppState,
  childId: ChildId,
  date: string
): Promise<void> {
  await mutateSharedConfig(state, (cfg) => {
    const exists = cfg.forgivenPenalties.some(
      (f) => f.childId === childId && f.date === date
    );
    const nextForgiven = exists
      ? cfg.forgivenPenalties.filter((f) => !(f.childId === childId && f.date === date))
      : [...cfg.forgivenPenalties, { childId, date }];
    return {
      localConfig: { ...cfg, forgivenPenalties: nextForgiven },
      firestorePatch: { forgivenPenalties: nextForgiven },
    };
  });
}

export async function upsertSessionLog(
  state: AppState,
  session: Omit<SessionLog, 'id'> & { id?: string }
): Promise<void> {
  const finalSession: SessionLog = {
    ...session,
    id: session.id || generateId('sess'),
  };

  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const exists = state.sessions.some((s) => s.id === finalSession.id);
    const nextSessions = exists
      ? state.sessions.map((s) => (s.id === finalSession.id ? finalSession : s))
      : [finalSession, ...state.sessions];
    nextSessions.sort((a, b) => b.startTime - a.startTime);
    const nextApp: AppState = {
      ...state,
      sessions: nextSessions,
      updatedAt: Date.now(),
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  const sessionRef = doc(
    db,
    CONFIG_COLLECTION,
    CONFIG_DOC_ID,
    SESSIONS_SUBCOLLECTION,
    finalSession.id
  );
  await setDoc(sessionRef, finalSession);
}

export async function deleteSessionLog(state: AppState, sessionId: string): Promise<void> {
  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const nextApp: AppState = {
      ...state,
      sessions: state.sessions.filter((s) => s.id !== sessionId),
      updatedAt: Date.now(),
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  const sessionRef = doc(
    db,
    CONFIG_COLLECTION,
    CONFIG_DOC_ID,
    SESSIONS_SUBCOLLECTION,
    sessionId
  );
  await deleteDoc(sessionRef);
}

export async function importFullAppState(imported: AppState): Promise<void> {
  const { sessions, studySessions = [], ...config } = imported;
  const normalizedConfig: SharedConfigState = normalizeConfigState({
    ...config,
    updatedAt: Date.now(),
  });

  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const nextApp: AppState = {
      ...normalizedConfig,
      sessions: [...sessions].sort((a, b) => b.startTime - a.startTime),
      studySessions: [...studySessions].sort((a, b) => b.startTime - a.startTime),
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  // Replace Firestore config and sync screen + study sessions
  const existingSnap = await getDocs(
    collection(db, CONFIG_COLLECTION, CONFIG_DOC_ID, SESSIONS_SUBCOLLECTION)
  );
  const existingStudySnap = await getDocs(
    collection(db, CONFIG_COLLECTION, CONFIG_DOC_ID, STUDY_SESSIONS_SUBCOLLECTION)
  );
  const batch = writeBatch(db);
  for (const d of existingSnap.docs) {
    batch.delete(d.ref);
  }
  for (const d of existingStudySnap.docs) {
    batch.delete(d.ref);
  }
  batch.set(doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID), normalizedConfig);
  for (const s of sessions) {
    batch.set(
      doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID, SESSIONS_SUBCOLLECTION, s.id),
      s
    );
  }
  for (const st of studySessions) {
    batch.set(
      doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID, STUDY_SESSIONS_SUBCOLLECTION, st.id),
      st
    );
  }
  await batch.commit();
}

/* ============================================================================
 * Study Time Tracker Actions (Open-Ended Stopwatch + Reflection Logs)
 * ========================================================================== */

export async function startStudyTimer(state: AppState, childId: ChildId): Promise<void> {
  await mutateSharedConfig(state, (cfg, nowMs) => {
    const prev = cfg.studyTimers[childId];
    if (prev.sessionStartTime !== null) return null;

    const nextTimer: StudyTimerState = {
      ...prev,
      sessionStartTime: nowMs,
      currentSessionFirstStart: prev.currentSessionFirstStart ?? nowMs,
    };

    return {
      localConfig: { ...cfg, studyTimers: { ...cfg.studyTimers, [childId]: nextTimer } },
      firestorePatch: { [`studyTimers.${childId}`]: nextTimer },
    };
  });
}

export async function pauseStudyTimer(state: AppState, childId: ChildId): Promise<void> {
  await mutateSharedConfig(state, (cfg, nowMs) => {
    const prev = cfg.studyTimers[childId];
    if (prev.sessionStartTime === null) return null;

    const segmentSecs = Math.max(0, Math.floor((nowMs - prev.sessionStartTime) / 1000));
    const nextTimer: StudyTimerState = {
      ...prev,
      sessionStartTime: null,
      accumulatedSeconds: prev.accumulatedSeconds + segmentSecs,
    };

    return {
      localConfig: { ...cfg, studyTimers: { ...cfg.studyTimers, [childId]: nextTimer } },
      firestorePatch: { [`studyTimers.${childId}`]: nextTimer },
    };
  });
}

export async function stopAndLogStudyTimer(
  state: AppState,
  childId: ChildId,
  notes: string,
  subject?: string
): Promise<void> {
  await mutateSharedConfig(state, (cfg, nowMs) => {
    const prev = cfg.studyTimers[childId];
    const runningSecs =
      prev.sessionStartTime !== null
        ? Math.max(0, Math.floor((nowMs - prev.sessionStartTime) / 1000))
        : 0;
    const totalSeconds = prev.accumulatedSeconds + runningSecs;

    if (prev.sessionStartTime === null && totalSeconds <= 0) {
      return null; // Already stopped on server
    }

    const finalSeconds = Math.max(1, totalSeconds);
    const startTs = prev.currentSessionFirstStart ?? nowMs - finalSeconds * 1000;
    const newStudySession: StudySessionLog = {
      id: generateId('study'),
      childId,
      childName: CHILDREN[childId].name,
      date: toLocalDateKey(startTs),
      startTime: startTs,
      endTime: nowMs,
      durationSeconds: finalSeconds,
      durationMinutes: Math.round((finalSeconds / 60) * 10) / 10,
      notes: notes.trim(),
      ...(subject?.trim() ? { subject: subject.trim() } : {}),
    };

    const nextTimer: StudyTimerState = {
      childId,
      sessionStartTime: null,
      accumulatedSeconds: 0,
      currentSessionFirstStart: null,
    };

    return {
      localConfig: { ...cfg, studyTimers: { ...cfg.studyTimers, [childId]: nextTimer } },
      firestorePatch: { [`studyTimers.${childId}`]: nextTimer },
      newStudySession,
    };
  });
}

/**
 * Parent-only reset: clears a stuck/accidental study stopwatch without logging a session.
 */
export async function discardStudyTimer(state: AppState, childId: ChildId): Promise<void> {
  await mutateSharedConfig(state, (cfg) => {
    const nextTimer: StudyTimerState = {
      childId,
      sessionStartTime: null,
      accumulatedSeconds: 0,
      currentSessionFirstStart: null,
    };
    return {
      localConfig: { ...cfg, studyTimers: { ...cfg.studyTimers, [childId]: nextTimer } },
      firestorePatch: { [`studyTimers.${childId}`]: nextTimer },
    };
  });
}

export async function upsertStudySessionLog(
  state: AppState,
  session: Omit<StudySessionLog, 'id'> & { id?: string }
): Promise<void> {
  const finalSession: StudySessionLog = {
    ...session,
    id: session.id || generateId('study'),
  };

  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const exists = state.studySessions.some((s) => s.id === finalSession.id);
    const nextStudy = exists
      ? state.studySessions.map((s) => (s.id === finalSession.id ? finalSession : s))
      : [finalSession, ...state.studySessions];
    nextStudy.sort((a, b) => b.startTime - a.startTime);
    const nextApp: AppState = {
      ...state,
      studySessions: nextStudy,
      updatedAt: Date.now(),
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  const ref = doc(
    db,
    CONFIG_COLLECTION,
    CONFIG_DOC_ID,
    STUDY_SESSIONS_SUBCOLLECTION,
    finalSession.id
  );
  await setDoc(ref, finalSession);
}

export async function deleteStudySessionLog(state: AppState, sessionId: string): Promise<void> {
  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const nextApp: AppState = {
      ...state,
      studySessions: state.studySessions.filter((s) => s.id !== sessionId),
      updatedAt: Date.now(),
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  const ref = doc(
    db,
    CONFIG_COLLECTION,
    CONFIG_DOC_ID,
    STUDY_SESSIONS_SUBCOLLECTION,
    sessionId
  );
  await deleteDoc(ref);
}

export async function resetDemoData(): Promise<void> {
  if (isCloudConfigured) return;
  const fresh = createDemoSeedState();
  writeLocalState(fresh);
  notifyLocalListeners(fresh);
}
