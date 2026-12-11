import { ArrowRight, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import type { AccountRole, AppState, ChildId } from '../types';
import { formatCountdown, formatMinutesLabel } from '../utils/date';
import { CHILD_IDS, CHILDREN, getChildLiveStatus } from '../utils/penaltyMath';

interface ProfileGateProps {
  state: AppState;
  nowMs: number;
  onSelectAccount: (role: AccountRole) => void;
}

const CARD_STYLES: Record<
  ChildId,
  {
    border: string;
    avatar: string;
    button: string;
    badge: string;
  }
> = {
  rehaan: {
    border: 'border-blue-200 dark:border-blue-900/70 hover:border-blue-400 dark:hover:border-blue-600',
    avatar: 'bg-gradient-to-br from-blue-500 to-indigo-600',
    button: 'bg-blue-600 hover:bg-blue-700 text-white',
    badge: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
  },
  jahaan: {
    border: 'border-purple-200 dark:border-purple-900/70 hover:border-purple-400 dark:hover:border-purple-600',
    avatar: 'bg-gradient-to-br from-purple-500 to-fuchsia-600',
    button: 'bg-purple-600 hover:bg-purple-700 text-white',
    badge: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300',
  },
};

export function ProfileGate({ state, nowMs, onSelectAccount }: ProfileGateProps) {
  const { requireChildPin } = state.rules;

  return (
    <div className="max-w-4xl mx-auto w-full py-6 sm:py-10 space-y-8">
      <div className="text-center space-y-2 px-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <UserCheck className="w-3.5 h-3.5" />
          Separate Profiles — Controls Isolated Per Account
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Who is using ScreenTime Tracker?
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
          Choose your own account to view and manage only your timer. You can also bookmark{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-xs">
            ?profile=rehaan
          </code>{' '}
          or{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-xs">
            ?profile=jahaan
          </code>{' '}
          on each child&apos;s device.
        </p>
      </div>

      {/* Kid Profile Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {CHILD_IDS.map((childId) => {
          const profile = CHILDREN[childId];
          const style = CARD_STYLES[childId];
          const live = getChildLiveStatus(state, childId, nowMs);

          return (
            <button
              key={childId}
              type="button"
              onClick={() => onSelectAccount(childId)}
              className={`text-left rounded-3xl bg-white dark:bg-slate-900 border-2 ${style.border} p-6 shadow-sm transition-all flex flex-col justify-between gap-5 cursor-pointer group`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-14 h-14 rounded-2xl ${style.avatar} text-white font-bold text-xl flex items-center justify-center shadow-sm shrink-0`}
                  >
                    {profile.name[0]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-bold">{profile.name}</h3>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${style.badge}`}>
                        Age {profile.age}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Personal timer &amp; watch history
                    </p>
                  </div>
                </div>

                {requireChildPin && (
                  <span className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    <Lock className="w-4 h-4" />
                  </span>
                )}
              </div>

              {/* Read-only live status summary */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400 block">Status</span>
                  <span
                    className={`font-bold ${
                      live.status === 'Overwatch'
                        ? 'text-red-600 dark:text-red-400'
                        : live.status === 'Watching Live'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {live.status}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block">
                    {live.isOverwatch ? 'Overwatch' : 'Remaining Today'}
                  </span>
                  <span className="font-bold tabular-nums text-sm">
                    {live.isOverwatch
                      ? `+${formatCountdown(live.remainingSeconds)}`
                      : formatCountdown(live.remainingSeconds)}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      / {formatMinutesLabel(live.today.effectiveLimitMinutes)}
                    </span>
                  </span>
                </div>
              </div>

              <div
                className={`w-full py-3 px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-opacity group-hover:opacity-95 ${style.button}`}
              >
                <span>{requireChildPin ? `Unlock ${profile.name}'s Timer` : `Open ${profile.name}'s Timer`}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Parent Dashboard Card */}
      <button
        type="button"
        onClick={() => onSelectAccount('parent')}
        className="w-full text-left rounded-3xl bg-gradient-to-r from-slate-900 to-slate-800 dark:from-slate-900 dark:to-slate-800 border-2 border-emerald-500/40 hover:border-emerald-400 text-white p-5 sm:p-6 shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer group"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold">Parent Dashboard &amp; Admin Controls</h3>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Monitor Rehaan &amp; Jahaan live, remotely pause/stop timers, set overrides, and manage PINs
            </p>
          </div>
        </div>
        <div className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 group-hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shrink-0">
          <Lock className="w-4 h-4" />
          <span>Parent Sign In</span>
        </div>
      </button>
    </div>
  );
}
