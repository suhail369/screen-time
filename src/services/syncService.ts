import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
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
} from '../types';
import { toLocalDateKey } from '../utils/date';
import { getActiveSegmentSeconds } from '../utils/penaltyMath';
import { createDemoSeedState, createInitialConfigState } from './demoSeed';
import { getFirestoreDb, isCloudConfigured } from './firebase';

const LOCAL_STORAGE_KEY = 'screentime_tracker_state_v1';
const CONFIG_COLLECTION = 'screentime';
const CONFIG_DOC_ID = 'shared';
const SESSIONS_SUBCOLLECTION = 'sessions';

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
  };
}

function readLocalState(): AppState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.rules && parsed.timers) {
        return normalizeConfigState(parsed);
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
          callbacks.onState(normalizeConfigState(JSON.parse(e.newValue) as AppState));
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

  let latestConfig: SharedConfigState | null = null;
  let latestSessions: SessionLog[] = [];
  let initializingDoc = false;

  const emitCombined = () => {
    if (!latestConfig) return;
    callbacks.onStatus('cloud-live');
    callbacks.onState({
      ...latestConfig,
      sessions: latestSessions,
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

  return () => {
    unsubConfig();
    unsubSessions();
  };
}

async function saveConfigPartial(
  currentState: AppState,
  updater: (config: SharedConfigState) => SharedConfigState
): Promise<void> {
  const { sessions: _sessions, ...currentConfig } = currentState;
  const nextConfig = updater({
    ...currentConfig,
    updatedAt: Date.now(),
  });

  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const nextApp: AppState = {
      ...nextConfig,
      sessions: currentState.sessions,
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  const configRef = doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID);
  await setDoc(configRef, nextConfig);
}

async function persistSessionAndConfig(
  currentState: AppState,
  newSession: SessionLog | null,
  updater: (config: SharedConfigState) => SharedConfigState
): Promise<void> {
  const { sessions, ...currentConfig } = currentState;
  const nextConfig = updater({
    ...currentConfig,
    updatedAt: Date.now(),
  });

  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const nextSessions = newSession ? [newSession, ...sessions] : sessions;
    const nextApp: AppState = {
      ...nextConfig,
      sessions: nextSessions,
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  const batch = writeBatch(db);
  const configRef = doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID);
  batch.set(configRef, nextConfig);

  if (newSession) {
    const sessionRef = doc(
      db,
      CONFIG_COLLECTION,
      CONFIG_DOC_ID,
      SESSIONS_SUBCOLLECTION,
      newSession.id
    );
    batch.set(sessionRef, newSession);
  }
  await batch.commit();
}

/**
 * Starts (or resumes) a child's timer.
 * Stores UTC `sessionStartTime` so all connected devices tick locally with zero per-second writes.
 */
export async function startChildTimer(state: AppState, childId: ChildId): Promise<void> {
  const nowMs = Date.now();
  const todayDate = toLocalDateKey(nowMs);
  const prev = state.timers[childId];
  if (prev.sessionStartTime !== null) return; // Already running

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

  await persistSessionAndConfig(state, staleSession, (cfg) => ({
    ...cfg,
    timers: { ...cfg.timers, [childId]: nextTimer },
  }));
}

/**
 * Pauses a running timer and banks elapsed seconds into `accumulatedSecondsToday`.
 */
export async function pauseChildTimer(
  state: AppState,
  childId: ChildId,
  _remoteNote?: string
): Promise<void> {
  const nowMs = Date.now();
  const todayDate = toLocalDateKey(nowMs);
  const prev = state.timers[childId];
  if (prev.sessionStartTime === null) return;

  const segmentSecs = getActiveSegmentSeconds(prev, nowMs);
  const baseSecs = prev.lastActiveDate === todayDate ? prev.accumulatedSecondsToday : 0;

  const nextTimer: LiveTimerState = {
    ...prev,
    sessionStartTime: null,
    accumulatedSecondsToday: baseSecs + segmentSecs,
    lastActiveDate: todayDate,
  };

  await saveConfigPartial(state, (cfg) => ({
    ...cfg,
    timers: { ...cfg.timers, [childId]: nextTimer },
  }));
}

/**
 * Stops the active/paused timer, writes a SessionLog to the database, and resets the live timer.
 */
export async function stopAndLogChildTimer(
  state: AppState,
  childId: ChildId,
  note?: string
): Promise<void> {
  const nowMs = Date.now();
  const todayDate = toLocalDateKey(nowMs);
  const prev = state.timers[childId];

  const runningSecs = getActiveSegmentSeconds(prev, nowMs);
  const bankedSecs = prev.accumulatedSecondsToday;
  const totalSeconds = bankedSecs + runningSecs;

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

  await persistSessionAndConfig(state, newSession, (cfg) => ({
    ...cfg,
    timers: { ...cfg.timers, [childId]: nextTimer },
  }));
}

export async function setChildActivityTag(
  state: AppState,
  childId: ChildId,
  tag: ActivityTag
): Promise<void> {
  await saveConfigPartial(state, (cfg) => ({
    ...cfg,
    timers: {
      ...cfg.timers,
      [childId]: {
        ...cfg.timers[childId],
        activeTag: tag,
      },
    },
  }));
}

export async function updateGlobalRules(state: AppState, rules: GlobalRules): Promise<void> {
  await saveConfigPartial(state, (cfg) => ({
    ...cfg,
    rules,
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
  await saveConfigPartial(state, (cfg) => ({
    ...cfg,
    overrides: [...cfg.overrides, newOverride],
  }));
}

export async function deleteDayOverride(state: AppState, overrideId: string): Promise<void> {
  await saveConfigPartial(state, (cfg) => ({
    ...cfg,
    overrides: cfg.overrides.filter((o) => o.id !== overrideId),
  }));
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
  await saveConfigPartial(state, (cfg) => ({
    ...cfg,
    adjustments: [newAdj, ...cfg.adjustments],
  }));
}

export async function deleteManualAdjustment(state: AppState, adjId: string): Promise<void> {
  await saveConfigPartial(state, (cfg) => ({
    ...cfg,
    adjustments: cfg.adjustments.filter((a) => a.id !== adjId),
  }));
}

export async function toggleForgivenPenalty(
  state: AppState,
  childId: ChildId,
  date: string
): Promise<void> {
  await saveConfigPartial(state, (cfg) => {
    const exists = cfg.forgivenPenalties.some(
      (f) => f.childId === childId && f.date === date
    );
    return {
      ...cfg,
      forgivenPenalties: exists
        ? cfg.forgivenPenalties.filter((f) => !(f.childId === childId && f.date === date))
        : [...cfg.forgivenPenalties, { childId, date }],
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
  const { sessions, ...config } = imported;
  const normalizedConfig: SharedConfigState = normalizeConfigState({
    ...config,
    updatedAt: Date.now(),
  });

  const db = getFirestoreDb();
  if (!isCloudConfigured || !db) {
    const nextApp: AppState = {
      ...normalizedConfig,
      sessions: [...sessions].sort((a, b) => b.startTime - a.startTime),
    };
    writeLocalState(nextApp);
    notifyLocalListeners(nextApp);
    return;
  }

  // Replace Firestore config and sync sessions
  const existingSnap = await getDocs(
    collection(db, CONFIG_COLLECTION, CONFIG_DOC_ID, SESSIONS_SUBCOLLECTION)
  );
  const batch = writeBatch(db);
  for (const d of existingSnap.docs) {
    batch.delete(d.ref);
  }
  batch.set(doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID), normalizedConfig);
  for (const s of sessions) {
    batch.set(
      doc(db, CONFIG_COLLECTION, CONFIG_DOC_ID, SESSIONS_SUBCOLLECTION, s.id),
      s
    );
  }
  await batch.commit();
}

export async function resetDemoData(): Promise<void> {
  if (isCloudConfigured) return;
  const fresh = createDemoSeedState();
  writeLocalState(fresh);
  notifyLocalListeners(fresh);
}
