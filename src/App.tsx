import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Layers, Monitor } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { ChildCard } from './components/ChildCard';
import { EditSessionModal } from './components/EditSessionModal';
import { Header } from './components/Header';
import { PinModal } from './components/PinModal';
import { ProfileGate } from './components/ProfileGate';
import { StudyDashboard } from './components/StudyDashboard';
import { StudyLogModal } from './components/StudyLogModal';
import { StudyTimerCard } from './components/StudyTimerCard';
import { isCloudConfigured } from './services/firebase';
import {
  addDayOverride,
  addManualAdjustment,
  deleteDayOverride,
  deleteManualAdjustment,
  deleteSessionLog,
  deleteStudySessionLog,
  discardChildTimer,
  discardStudyTimer,
  importFullAppState,
  pauseChildTimer,
  pauseStudyTimer,
  resetDemoData,
  setChildActivityTag,
  startChildTimer,
  startStudyTimer,
  stopAndLogChildTimer,
  stopAndLogStudyTimer,
  subscribeToAppState,
  toggleForgivenPenalty,
  updateGlobalRules,
  upsertSessionLog,
  upsertStudySessionLog,
  type SyncStatus,
} from './services/syncService';
import type {
  AccountRole,
  ActivityTag,
  AppState,
  ChildId,
  SessionLog,
  StudySessionLog,
} from './types';
import { playFiveMinuteWarningChime, playOverwatchAlarm } from './utils/audio';
import { formatDurationSummary, toLocalDateKey } from './utils/date';
import {
  CHILD_IDS,
  CHILDREN,
  computeChildTimeline,
  getChildLiveStatus,
} from './utils/penaltyMath';
import { getPreviousWeekSummary, getStudyElapsedSeconds } from './utils/studyAnalytics';

const SESSION_ACCOUNT_KEY = 'screentime_unlocked_account';
type TrackerModule = 'screentime' | 'study' | 'all';

function getUrlProfileParam(): AccountRole | null {
  const val = new URLSearchParams(window.location.search).get('profile');
  if (val === 'rehaan' || val === 'jahaan' || val === 'parent') return val;
  return null;
}

function setUrlProfileParam(role: AccountRole | null): void {
  const url = new URL(window.location.href);
  if (role) {
    url.searchParams.set('profile', role);
  } else {
    url.searchParams.delete('profile');
  }
  window.history.replaceState({}, '', url.toString());
}

export function App() {
  const [appState, setAppState] = useState<AppState | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isCloudConfigured ? 'cloud-connecting' : 'demo-local'
  );
  const [syncError, setSyncError] = useState<string | undefined>(undefined);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeModule, setActiveModule] = useState<TrackerModule>('screentime');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('screentime_dark_mode');
    if (saved !== null) return saved === 'true';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('screentime_sound_enabled');
    return saved !== null ? saved === 'true' : true;
  });

  const [activeAccount, setActiveAccount] = useState<AccountRole | null>(() => {
    const saved = sessionStorage.getItem(SESSION_ACCOUNT_KEY);
    const urlParam = getUrlProfileParam();
    if (saved === 'rehaan' || saved === 'jahaan' || saved === 'parent') {
      if (!urlParam || urlParam === saved) return saved;
    }
    return null;
  });

  const [pendingRole, setPendingRole] = useState<AccountRole | null>(null);
  const urlHandledRef = useRef(false);

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<SessionLog | null>(null);

  // Study Log Modal state (either stopping a live stopwatch or admin adding/editing)
  const [studyModalOpen, setStudyModalOpen] = useState(false);
  const [liveStudyStop, setLiveStudyStop] = useState<{
    childId: ChildId;
    elapsedSeconds: number;
  } | null>(null);
  const [editingStudySession, setEditingStudySession] = useState<StudySessionLog | null>(null);
  const [busyChildren, setBusyChildren] = useState<Record<ChildId, boolean>>({
    rehaan: false,
    jahaan: false,
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const busyRef = useRef<Record<ChildId, boolean>>({ rehaan: false, jahaan: false });

  const prevRemainingRef = useRef<Record<ChildId, number | null>>({
    rehaan: null,
    jahaan: null,
  });

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('screentime_dark_mode', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('screentime_sound_enabled', String(soundEnabled));
  }, [soundEnabled]);

  // Subscribe to Firestore or Local Demo store
  useEffect(() => {
    const unsubscribe = subscribeToAppState({
      onState: (next) => setAppState(next),
      onStatus: (status, err) => {
        setSyncStatus(status);
        setSyncError(err);
      },
    });
    return unsubscribe;
  }, []);

  const activateAccount = useCallback((role: AccountRole) => {
    setActiveAccount(role);
    sessionStorage.setItem(SESSION_ACCOUNT_KEY, role);
    setUrlProfileParam(role);
    setPendingRole(null);
  }, []);

  const handleSelectAccount = useCallback(
    (role: AccountRole, stateSnapshot?: AppState | null) => {
      const current = stateSnapshot ?? appState;
      if (!current) return;
      if (role !== 'parent' && !current.rules.requireChildPin) {
        activateAccount(role);
        return;
      }
      setPendingRole(role);
    },
    [appState, activateAccount]
  );

  // Handle direct URL parameter (?profile=rehaan | ?profile=jahaan | ?profile=parent) on first load
  useEffect(() => {
    if (!appState || urlHandledRef.current) return;
    urlHandledRef.current = true;
    const urlRole = getUrlProfileParam();
    if (urlRole && activeAccount !== urlRole) {
      handleSelectAccount(urlRole, appState);
    }
  }, [appState, activeAccount, handleSelectAccount]);

  const handleSwitchAccount = () => {
    setActiveAccount(null);
    sessionStorage.removeItem(SESSION_ACCOUNT_KEY);
    setUrlProfileParam(null);
    setPendingRole(null);
  };

  // Live clock ticker (ticks every 500ms while any screen or study timer is active, or 15s when idle)
  const anyScreenRunning = Boolean(
    appState &&
      (appState.timers.rehaan.sessionStartTime !== null ||
        appState.timers.jahaan.sessionStartTime !== null)
  );
  const anyStudyRunning = Boolean(
    appState &&
      (appState.studyTimers.rehaan.sessionStartTime !== null ||
        appState.studyTimers.jahaan.sessionStartTime !== null)
  );
  const anyTimerRunning = anyScreenRunning || anyStudyRunning;

  useEffect(() => {
    const intervalMs = anyTimerRunning ? 500 : 15000;
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [anyTimerRunning]);

  // Audio alerts scoped to the active account (for screen-time limits)
  useEffect(() => {
    if (!appState || !activeAccount) return;
    const watchedChildren: ChildId[] =
      activeAccount === 'parent' ? CHILD_IDS : [activeAccount];

    for (const childId of watchedChildren) {
      const live = getChildLiveStatus(appState, childId, nowMs);
      const prev = prevRemainingRef.current[childId];
      const curr = live.remainingSeconds;

      if (soundEnabled && live.isRunning && prev !== null) {
        if (prev > 300 && curr <= 300 && curr > 0) {
          playFiveMinuteWarningChime();
        } else if (prev > 0 && curr <= 0) {
          playOverwatchAlarm();
        }
      }
      prevRemainingRef.current[childId] = curr;
    }
  }, [appState, activeAccount, nowMs, soundEnabled]);

  const pendingWeeklySummary = useMemo(() => {
    if (!appState || !pendingRole || pendingRole === 'parent') return null;
    const todayDate = toLocalDateKey(nowMs);
    const timeline = computeChildTimeline(appState, pendingRole, nowMs, todayDate, todayDate);
    return getPreviousWeekSummary(timeline, appState.studySessions, pendingRole, todayDate);
  }, [appState, pendingRole, nowMs]);

  if (!appState) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 mx-auto animate-pulse" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading ScreenTime Tracker...
          </p>
        </div>
      </div>
    );
  }

  const runChildAction = async (childId: ChildId, fn: () => Promise<void>) => {
    if (busyRef.current[childId]) return;
    busyRef.current[childId] = true;
    setBusyChildren((prev) => ({ ...prev, [childId]: true }));
    setActionError(null);
    try {
      await fn();
      setNowMs(Date.now());
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to sync timer action. Check connection.'
      );
    } finally {
      busyRef.current[childId] = false;
      setBusyChildren((prev) => ({ ...prev, [childId]: false }));
    }
  };

  const handleStart = async (childId: ChildId) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await runChildAction(childId, () => startChildTimer(appState, childId));
  };

  const handlePause = async (childId: ChildId) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await runChildAction(childId, () => pauseChildTimer(appState, childId));
  };

  const handleStop = async (childId: ChildId, isRemoteForce = false) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await runChildAction(childId, () =>
      stopAndLogChildTimer(
        appState,
        childId,
        isRemoteForce ? 'Force-stopped by Parent' : undefined
      )
    );
  };

  const handleDiscardScreen = async (childId: ChildId) => {
    if (activeAccount !== 'parent') return;
    await runChildAction(childId, () => discardChildTimer(appState, childId));
  };

  const handleChangeTag = async (childId: ChildId, tag: ActivityTag) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await runChildAction(childId, () => setChildActivityTag(appState, childId, tag));
  };

  // Study timer handlers
  const handleStartStudy = async (childId: ChildId) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await runChildAction(childId, () => startStudyTimer(appState, childId));
  };

  const handlePauseStudy = async (childId: ChildId) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await runChildAction(childId, () => pauseStudyTimer(appState, childId));
  };

  const handleDiscardStudy = async (childId: ChildId) => {
    if (activeAccount !== 'parent') return;
    await runChildAction(childId, () => discardStudyTimer(appState, childId));
  };

  const handleRequestStopAndLogStudy = async (childId: ChildId) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await runChildAction(childId, async () => {
      const currentNow = Date.now();
      const timer = appState.studyTimers[childId];
      const elapsedSeconds = getStudyElapsedSeconds(timer, currentNow);
      if (timer.sessionStartTime !== null) {
        await pauseStudyTimer(appState, childId);
      }
      setEditingStudySession(null);
      setLiveStudyStop({ childId, elapsedSeconds });
      setStudyModalOpen(true);
    });
  };

  const isParent = activeAccount === 'parent';
  const visibleChildren: ChildId[] = isParent
    ? CHILD_IDS
    : activeAccount
      ? [activeAccount]
      : [];

  const screenLiveVisible = visibleChildren.some(
    (cid) => appState.timers[cid].sessionStartTime !== null
  );
  const studyLiveVisible = visibleChildren.some(
    (cid) => appState.studyTimers[cid].sessionStartTime !== null
  );

  // If a child logs in while 'all' was somehow selected, normalize back to 'screentime'
  const effectiveModule: TrackerModule =
    !isParent && activeModule === 'all' ? 'screentime' : activeModule;

  const getPinModalConfig = () => {
    if (pendingRole === 'rehaan' || pendingRole === 'jahaan') {
      const childName = CHILDREN[pendingRole].name;
      const summaryNode = pendingWeeklySummary ? (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-2">
          <div className="font-bold text-slate-700 dark:text-slate-200">
            {childName}&apos;s Weekly Summary (Previous 7 Days)
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block">Screen Time</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {formatDurationSummary(pendingWeeklySummary.totalScreenSeconds)}
              </span>
              <span className="block text-[10px] text-emerald-600 dark:text-emerald-400">
                {pendingWeeklySummary.cleanDaysCount}/7 clean
              </span>
            </div>
            <div className="rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 block">Study Time</span>
              <span className="font-bold text-teal-700 dark:text-teal-300">
                {formatDurationSummary(pendingWeeklySummary.totalStudySeconds)}
              </span>
              <span className="block text-[10px] text-slate-400">Last 7 days</span>
            </div>
          </div>
        </div>
      ) : null;

      return {
        title: `Open ${childName}'s Dashboard`,
        subtitle: `Enter ${childName}'s 4-digit password to choose a timer`,
        summaryNode,
        expectedPins: [
          pendingRole === 'rehaan' ? appState.rules.rehaanPin : appState.rules.jahaanPin,
          appState.rules.adminPin,
        ],
      };
    }
    return {
      title: 'Parent Admin Mode',
      subtitle: 'Enter your 4-digit Parent password to view all data & controls',
      summaryNode: undefined,
      expectedPins: [appState.rules.adminPin],
    };
  };

  const pinConfig = getPinModalConfig();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Header
        syncStatus={syncStatus}
        syncError={syncError}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((s) => !s)}
        activeAccount={activeAccount}
        onSwitchAccount={handleSwitchAccount}
        onRequestParentLogin={() => handleSelectAccount('parent')}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {actionError && (
          <div className="rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-700 dark:text-red-300 font-semibold">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="px-2 py-1 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/60 text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        {!activeAccount ? (
          <ProfileGate
            state={appState}
            nowMs={nowMs}
            onSelectAccount={(role) => handleSelectAccount(role)}
          />
        ) : (
          <>
            {/* Timer & Report Selector */}
            <div className="flex flex-col items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Select Timer &amp; Report
              </span>
              <div className="inline-flex flex-wrap justify-center rounded-2xl bg-slate-200/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1.5 gap-1.5 shadow-xs">
                <button
                  type="button"
                  onClick={() => setActiveModule('screentime')}
                  className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    effectiveModule === 'screentime'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Monitor className="w-4 h-4" />
                  <span>Screen Time Timer</span>
                  {screenLiveVisible && (
                    <span
                      className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"
                      title="Screen timer active"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveModule('study')}
                  className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    effectiveModule === 'study'
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Study Timer</span>
                  {studyLiveVisible && (
                    <span
                      className="w-2 h-2 rounded-full bg-amber-300 animate-pulse"
                      title="Study stopwatch active"
                    />
                  )}
                </button>

                {isParent && (
                  <button
                    type="button"
                    onClick={() => setActiveModule('all')}
                    className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      effectiveModule === 'all'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>All Data &amp; Reports</span>
                  </button>
                )}
              </div>
            </div>

            {/* Screen Time Timer & Screen Time Report */}
            {(effectiveModule === 'screentime' || effectiveModule === 'all') && (
              <>
                <div
                  className={
                    visibleChildren.length === 1
                      ? 'max-w-xl mx-auto w-full'
                      : 'grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6'
                  }
                >
                  {visibleChildren.map((childId) => (
                    <ChildCard
                      key={childId}
                      state={appState}
                      childId={childId}
                      nowMs={nowMs}
                      isAdmin={isParent}
                      isBusy={busyChildren[childId]}
                      onStart={handleStart}
                      onPause={handlePause}
                      onStop={handleStop}
                      onDiscard={isParent ? handleDiscardScreen : undefined}
                      onChangeTag={handleChangeTag}
                      onQuickAdjustment={(cid, delta, reason) =>
                        addManualAdjustment(appState, {
                          childId: cid,
                          date: toLocalDateKey(nowMs),
                          minutesDelta: delta,
                          reason,
                        })
                      }
                      onForgiveToday={(cid, date) => toggleForgivenPenalty(appState, cid, date)}
                    />
                  ))}
                </div>

                {isParent && (
                  <AdminPanel
                    state={appState}
                    isDemoMode={!isCloudConfigured}
                    onUpdateRules={(rules) => updateGlobalRules(appState, rules)}
                    onAddOverride={(ov) => addDayOverride(appState, ov)}
                    onDeleteOverride={(id) => deleteDayOverride(appState, id)}
                    onAddAdjustment={(childId, date, minutesDelta, reason) =>
                      addManualAdjustment(appState, { childId, date, minutesDelta, reason })
                    }
                    onDeleteAdjustment={(id) => deleteManualAdjustment(appState, id)}
                    onToggleForgive={(cid, date) => toggleForgivenPenalty(appState, cid, date)}
                    onAddManualSession={() => {
                      setEditingSession(null);
                      setSessionModalOpen(true);
                    }}
                    onImportState={(imported) => importFullAppState(imported)}
                    onResetDemo={() => resetDemoData()}
                  />
                )}

                <AnalyticsDashboard
                  state={appState}
                  nowMs={nowMs}
                  isAdmin={isParent}
                  lockedChildId={isParent ? undefined : activeAccount}
                  onEditSession={(session) => {
                    setEditingSession(session);
                    setSessionModalOpen(true);
                  }}
                  onDeleteSession={(id) => deleteSessionLog(appState, id)}
                />
              </>
            )}

            {/* Study Time Timer & Study Report (Separate) */}
            {(effectiveModule === 'study' || effectiveModule === 'all') && (
              <>
                <div
                  className={
                    visibleChildren.length === 1
                      ? 'max-w-xl mx-auto w-full'
                      : 'grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6'
                  }
                >
                  {visibleChildren.map((childId) => (
                    <StudyTimerCard
                      key={childId}
                      state={appState}
                      childId={childId}
                      nowMs={nowMs}
                      isAdmin={isParent}
                      isBusy={busyChildren[childId]}
                      onStart={handleStartStudy}
                      onPause={handlePauseStudy}
                      onRequestStopAndLog={handleRequestStopAndLogStudy}
                      onDiscard={isParent ? handleDiscardStudy : undefined}
                    />
                  ))}
                </div>

                <StudyDashboard
                  state={appState}
                  nowMs={nowMs}
                  isAdmin={isParent}
                  lockedChildId={isParent ? undefined : activeAccount}
                  onAddStudySession={() => {
                    setLiveStudyStop(null);
                    setEditingStudySession(null);
                    setStudyModalOpen(true);
                  }}
                  onEditStudySession={(session) => {
                    setLiveStudyStop(null);
                    setEditingStudySession(session);
                    setStudyModalOpen(true);
                  }}
                  onDeleteStudySession={(id) => deleteStudySessionLog(appState, id)}
                />
              </>
            )}
          </>
        )}
      </main>

      <PinModal
        isOpen={pendingRole !== null}
        title={pinConfig.title}
        subtitle={pinConfig.subtitle}
        summaryNode={pinConfig.summaryNode}
        expectedPins={pinConfig.expectedPins}
        onSuccess={() => {
          if (pendingRole) activateAccount(pendingRole);
        }}
        onClose={() => setPendingRole(null)}
      />

      <EditSessionModal
        isOpen={sessionModalOpen}
        initialSession={editingSession}
        onSave={(session) => upsertSessionLog(appState, session)}
        onClose={() => setSessionModalOpen(false)}
      />

      <StudyLogModal
        isOpen={studyModalOpen}
        liveStopContext={liveStudyStop}
        editingSession={editingStudySession}
        isAdmin={isParent}
        onSaveLiveStop={async (cid, notes, subject) => {
          await stopAndLogStudyTimer(appState, cid, notes, subject);
          setNowMs(Date.now());
        }}
        onSaveEditedSession={(session) => upsertStudySessionLog(appState, session)}
        onClose={() => setStudyModalOpen(false)}
      />
    </div>
  );
}

export default App;
