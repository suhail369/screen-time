import {
  AlertTriangle,
  Cloud,
  CloudOff,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SyncStatus } from '../services/syncService';
import type { AccountRole } from '../types';
import { CHILDREN } from '../utils/penaltyMath';

interface HeaderProps {
  syncStatus: SyncStatus;
  syncError?: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  activeAccount: AccountRole | null;
  onSwitchAccount: () => void;
  onRequestParentLogin: () => void;
}

export function Header({
  syncStatus,
  syncError,
  darkMode,
  onToggleDarkMode,
  soundEnabled,
  onToggleSound,
  activeAccount,
  onSwitchAccount,
  onRequestParentLogin,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center text-white shadow-sm shrink-0">
            <Timer className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                ScreenTime Tracker
              </h1>
              {activeAccount && (
                <span
                  className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    activeAccount === 'rehaan'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                      : activeAccount === 'jahaan'
                        ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                        : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {activeAccount === 'parent'
                    ? 'Parent Admin'
                    : `${CHILDREN[activeAccount].name}'s Page`}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {syncStatus === 'cloud-live' && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <Cloud className="w-3 h-3" />
                  Live Cloud Sync
                </span>
              )}
              {syncStatus === 'cloud-connecting' && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                  <Cloud className="w-3 h-3 animate-pulse" />
                  Connecting to Cloud...
                </span>
              )}
              {syncStatus === 'cloud-error' && (
                <span
                  className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium truncate"
                  title={syncError}
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Sync Error
                </span>
              )}
              {syncStatus === 'demo-local' && (
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium">
                  <CloudOff className="w-3 h-3" />
                  Local Demo
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            title={soundEnabled ? 'Mute alert chimes' : 'Unmute alert chimes'}
            aria-label={soundEnabled ? 'Mute alert chimes' : 'Unmute alert chimes'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {activeAccount !== 'parent' && (
            <button
              type="button"
              onClick={onRequestParentLogin}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 text-xs sm:text-sm font-semibold shadow-sm transition-opacity cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Parent</span>
            </button>
          )}

          {activeAccount && (
            <button
              type="button"
              onClick={onSwitchAccount}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              title="Lock & Switch Account"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch</span>
            </button>
          )}
        </div>
      </div>

      {/* Demo Mode Banner */}
      {syncStatus === 'demo-local' && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-t border-amber-200/80 dark:border-amber-800/50 px-4 py-1.5 text-center text-xs text-amber-800 dark:text-amber-200">
          Local Demo Mode — Add Cloud Keys to Sync Across Devices
        </div>
      )}

      {/* Cloud Sync Error Banner */}
      {syncStatus === 'cloud-error' && (
        <div className="bg-red-50 dark:bg-red-950/50 border-t border-red-200 dark:border-red-800 px-4 py-1.5 text-center text-xs text-red-700 dark:text-red-300">
          Firestore connection issue: {syncError || 'Check your Firebase config and Firestore security rules.'}
        </div>
      )}
    </header>
  );
}
