import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { ChildCard } from './components/ChildCard';
import { EditSessionModal } from './components/EditSessionModal';
import { Header } from './components/Header';
import { PinModal } from './components/PinModal';
import { ProfileGate } from './components/ProfileGate';
import { isCloudConfigured } from './services/firebase';
import {
  addDayOverride,
  addManualAdjustment,
  deleteDayOverride,
  deleteManualAdjustment,
  deleteSessionLog,
  importFullAppState,
  pauseChildTimer,
  resetDemoData,
  setChildActivityTag,
  startChildTimer,
  stopAndLogChildTimer,
  subscribeToAppState,
  toggleForgivenPenalty,
  updateGlobalRules,
  upsertSessionLog,
  type SyncStatus,
} from './services/syncService';
import type { AccountRole, ActivityTag, AppState, ChildId, SessionLog } from './types';
import { playFiveMinuteWarningChime, playOverwatchAlarm } from './utils/audio';
import { toLocalDateKey } from './utils/date';
import { CHILD_IDS, CHILDREN, getChildLiveStatus } from './utils/penaltyMath';

const SESSION_ACCOUNT_KEY = 'screentime_unlocked_account';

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

  // Live clock ticker (ticks every 500ms while any timer is active, or 15s when idle)
  const anyTimerRunning = Boolean(
    appState &&
      (appState.timers.rehaan.sessionStartTime !== null ||
        appState.timers.jahaan.sessionStartTime !== null)
  );

  useEffect(() => {
    const intervalMs = anyTimerRunning ? 500 : 15000;
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [anyTimerRunning]);

  // Audio alerts scoped to the active account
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

  const handleStart = async (childId: ChildId) => {
    // Extra guard: a child account can only control its own timer
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await startChildTimer(appState, childId);
    setNowMs(Date.now());
  };

  const handlePause = async (childId: ChildId) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await pauseChildTimer(appState, childId);
    setNowMs(Date.now());
  };

  const handleStop = async (childId: ChildId, isRemoteForce = false) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await stopAndLogChildTimer(
      appState,
      childId,
      isRemoteForce ? 'Force-stopped by Parent' : undefined
    );
    setNowMs(Date.now());
  };

  const handleChangeTag = async (childId: ChildId, tag: ActivityTag) => {
    if (activeAccount !== 'parent' && activeAccount !== childId) return;
    await setChildActivityTag(appState, childId, tag);
  };

  const isParent = activeAccount === 'parent';
  const visibleChildren: ChildId[] = isParent
    ? CHILD_IDS
    : activeAccount
      ? [activeAccount]
      : [];

  const getPinModalConfig = () => {
    if (pendingRole === 'rehaan') {
      return {
        title: `Unlock ${CHILDREN.rehaan.name}'s Timer`,
        subtitle: `Enter ${CHILDREN.rehaan.name}'s 4-digit PIN (or Parent PIN)`,
        expectedPins: [appState.rules.rehaanPin, appState.rules.adminPin],
      };
    }
    if (pendingRole === 'jahaan') {
      return {
        title: `Unlock ${CHILDREN.jahaan.name}'s Timer`,
        subtitle: `Enter ${CHILDREN.jahaan.name}'s 4-digit PIN (or Parent PIN)`,
        expectedPins: [appState.rules.jahaanPin, appState.rules.adminPin],
      };
    }
    return {
      title: 'Parent Admin Mode',
      subtitle: 'Enter your 4-digit Parent PIN to manage both timers & rules',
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
        {!activeAccount ? (
          <ProfileGate
            state={appState}
            nowMs={nowMs}
            onSelectAccount={(role) => handleSelectAccount(role)}
          />
        ) : (
          <>
            {/* Live Child Cards (single card on child's page, side-by-side on Parent Dashboard) */}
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
                  onStart={handleStart}
                  onPause={handlePause}
                  onStop={handleStop}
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

            {/* Admin Panel (Parent Dashboard only) */}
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

            {/* Analytics & History (scoped to child on kid's page, full on Parent Dashboard) */}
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
      </main>

      <PinModal
        isOpen={pendingRole !== null}
        title={pinConfig.title}
        subtitle={pinConfig.subtitle}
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
    </div>
  );
}

export default App;
