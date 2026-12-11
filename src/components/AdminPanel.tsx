import { useRef, useState } from 'react';
import {
  CalendarPlus,
  Download,
  HeartHandshake,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppState,
  ChildId,
  DayOverride,
  GlobalRules,
  PenaltyOverflowMode,
} from '../types';
import { formatShortDate, toLocalDateKey } from '../utils/date';
import { CHILD_IDS, CHILDREN, computeChildTimeline } from '../utils/penaltyMath';

interface AdminPanelProps {
  state: AppState;
  isDemoMode: boolean;
  onUpdateRules: (rules: GlobalRules) => Promise<void>;
  onAddOverride: (override: Omit<DayOverride, 'id'>) => Promise<void>;
  onDeleteOverride: (id: string) => Promise<void>;
  onAddAdjustment: (childId: ChildId, date: string, delta: number, reason: string) => Promise<void>;
  onDeleteAdjustment: (id: string) => Promise<void>;
  onToggleForgive: (childId: ChildId, date: string) => Promise<void>;
  onAddManualSession: () => void;
  onImportState: (imported: AppState) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

type AdminTab = 'adjustments' | 'overrides' | 'rules' | 'backup';

export function AdminPanel({
  state,
  isDemoMode,
  onUpdateRules,
  onAddOverride,
  onDeleteOverride,
  onAddAdjustment,
  onDeleteAdjustment,
  onToggleForgive,
  onAddManualSession,
  onImportState,
  onResetDemo,
}: AdminPanelProps) {
  const today = toLocalDateKey();
  const [activeTab, setActiveTab] = useState<AdminTab>('adjustments');

  // Override form state
  const [ovChild, setOvChild] = useState<ChildId | 'both'>('both');
  const [ovStart, setOvStart] = useState(today);
  const [ovEnd, setOvEnd] = useState(today);
  const [ovLimit, setOvLimit] = useState(180);
  const [ovLabel, setOvLabel] = useState('Holiday / Weekend');

  // Adjustment form state
  const [adjChild, setAdjChild] = useState<ChildId>('rehaan');
  const [adjDate, setAdjDate] = useState(today);
  const [adjDelta, setAdjDelta] = useState(15);
  const [adjReason, setAdjReason] = useState('Bonus reward');

  // Rules form state
  const [ruleLimit, setRuleLimit] = useState(state.rules.defaultDailyLimitMinutes);
  const [ruleMultiplier, setRuleMultiplier] = useState(state.rules.penaltyMultiplier);
  const [ruleOverflow, setRuleOverflow] = useState<PenaltyOverflowMode>(
    state.rules.penaltyOverflowMode
  );
  const [newPin, setNewPin] = useState(state.rules.adminPin);
  const [rehaanPin, setRehaanPin] = useState(state.rules.rehaanPin);
  const [jahaanPin, setJahaanPin] = useState(state.rules.jahaanPin);
  const [requireChildPin, setRequireChildPin] = useState(state.rules.requireChildPin);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3200);
  };

  // Find recent overwatch days across both children so parent can forgive penalties easily
  const overwatchDays = CHILD_IDS.flatMap((cid) =>
    computeChildTimeline(state, cid, Date.now(), today, today)
      .filter((d) => d.rawPenaltyMinutes > 0)
      .map((d) => ({ ...d, childName: CHILDREN[cid].name }))
  ).sort((a, b) => (a.date < b.date ? 1 : -1));

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedAdmin = newPin.replace(/\D/g, '');
    const cleanedRehaan = rehaanPin.replace(/\D/g, '');
    const cleanedJahaan = jahaanPin.replace(/\D/g, '');
    if (cleanedAdmin.length !== 4 || cleanedRehaan.length !== 4 || cleanedJahaan.length !== 4) {
      showToast('All PINs (Parent, Rehaan, Jahaan) must be 4 digits.');
      return;
    }
    await onUpdateRules({
      defaultDailyLimitMinutes: Math.max(0, Math.round(ruleLimit)),
      penaltyMultiplier: Math.max(1, Number(ruleMultiplier)),
      penaltyOverflowMode: ruleOverflow,
      adminPin: cleanedAdmin,
      rehaanPin: cleanedRehaan,
      jahaanPin: cleanedJahaan,
      requireChildPin,
    });
    showToast('Global rules & PINs saved!');
  };

  const handleAddOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ovEnd < ovStart) {
      showToast('End date must be on or after start date.');
      return;
    }
    await onAddOverride({
      childId: ovChild,
      startDate: ovStart,
      endDate: ovEnd,
      limitMinutes: Math.max(0, Math.round(ovLimit)),
      label: ovLabel.trim() || 'Special Day',
    });
    showToast('Day override added!');
  };

  const handleAddAdjustmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adjDelta === 0) return;
    await onAddAdjustment(adjChild, adjDate, Math.round(adjDelta), adjReason.trim() || 'Parent adjustment');
    showToast('Manual adjustment applied!');
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `screentime-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON backup exported!');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppState;
      if (!parsed.rules || !parsed.timers || !Array.isArray(parsed.sessions)) {
        showToast('Invalid backup file format.');
        return;
      }
      await onImportState(parsed);
      showToast('Backup imported successfully!');
    } catch {
      showToast('Failed to parse JSON backup.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'adjustments', label: 'Adjustments & Forgive', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'overrides', label: 'Holiday Overrides', icon: <CalendarPlus className="w-3.5 h-3.5" /> },
    { id: 'rules', label: 'Rules & PIN', icon: <Settings className="w-3.5 h-3.5" /> },
    { id: 'backup', label: 'Backup (JSON)', icon: <Download className="w-3.5 h-3.5" /> },
  ];

  return (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-400/70 dark:border-emerald-700/70 shadow-sm p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">Parent Admin Command Center</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Changes sync immediately to all connected devices
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {statusMsg && (
            <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
              {statusMsg}
            </span>
          )}
          <button
            type="button"
            onClick={onAddManualSession}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Session
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3 mb-5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Adjustments & Forgive */}
      {activeTab === 'adjustments' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleAddAdjustmentSubmit} className="space-y-3">
            <h3 className="text-sm font-bold">Add Bonus or Deduction Minutes</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={adjChild}
                onChange={(e) => setAdjChild(e.target.value as ChildId)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="rehaan">Rehaan</option>
                <option value="jahaan">Jahaan</option>
              </select>
              <input
                type="date"
                value={adjDate}
                onChange={(e) => setAdjDate(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Minutes (+/-)</label>
                <input
                  type="number"
                  value={adjDelta}
                  onChange={(e) => setAdjDelta(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">Reason</label>
                <input
                  type="text"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Chores, good behavior..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Apply Adjustment
            </button>

            {state.adjustments.length > 0 && (
              <div className="pt-2 space-y-1.5 max-h-40 overflow-y-auto">
                {state.adjustments.map((adj) => (
                  <div
                    key={adj.id}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"
                  >
                    <div>
                      <span className="font-bold">{CHILDREN[adj.childId].name}</span> •{' '}
                      <span>{formatShortDate(adj.date)}</span> •{' '}
                      <span
                        className={
                          adj.minutesDelta >= 0
                            ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                            : 'text-red-600 dark:text-red-400 font-bold'
                        }
                      >
                        {adj.minutesDelta > 0 ? `+${adj.minutesDelta}m` : `${adj.minutesDelta}m`}
                      </span>{' '}
                      <span className="text-slate-500">({adj.reason})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteAdjustment(adj.id)}
                      className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"
                      aria-label="Delete adjustment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Forgive Penalties List */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-purple-500" />
              Overwatch Days — Forgive Penalties
            </h3>
            {overwatchDays.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
                No overwatch penalties recorded yet. Clean record!
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {overwatchDays.map((d) => (
                  <div
                    key={`${d.childId}-${d.date}`}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 text-xs"
                  >
                    <div>
                      <span className="font-bold">{d.childName}</span> • {formatShortDate(d.date)}
                      <div className="text-slate-500 dark:text-slate-400">
                        +{d.overwatchMinutes}m overwatch →{' '}
                        <span className={d.forgiven ? 'line-through text-slate-400' : 'text-red-600 dark:text-red-400 font-semibold'}>
                          -{d.rawPenaltyMinutes}m penalty
                        </span>
                        {d.forgiven && (
                          <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                            Forgiven
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleForgive(d.childId, d.date)}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer shrink-0 ${
                        d.forgiven
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          : 'bg-purple-600 hover:bg-purple-700 text-white'
                      }`}
                    >
                      {d.forgiven ? 'Restore' : 'Forgive'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Custom Day Overrides */}
      {activeTab === 'overrides' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleAddOverrideSubmit} className="space-y-3">
            <h3 className="text-sm font-bold">Grant Special Day / Holiday Override</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Applies To</label>
                <select
                  value={ovChild}
                  onChange={(e) => setOvChild(e.target.value as ChildId | 'both')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="both">Both Kids</option>
                  <option value="rehaan">Rehaan</option>
                  <option value="jahaan">Jahaan</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Daily Limit (mins)</label>
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={ovLimit}
                  onChange={(e) => setOvLimit(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Start Date</label>
                <input
                  type="date"
                  value={ovStart}
                  onChange={(e) => setOvStart(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">End Date</label>
                <input
                  type="date"
                  value={ovEnd}
                  onChange={(e) => setOvEnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Occasion Label</label>
              <input
                type="text"
                value={ovLabel}
                onChange={(e) => setOvLabel(e.target.value)}
                placeholder="e.g., Weekend Movie Night, Winter Break"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              Save Override
            </button>
          </form>

          <div className="space-y-2">
            <h3 className="text-sm font-bold">Active Overrides</h3>
            {state.overrides.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
                No custom overrides configured.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {state.overrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs"
                  >
                    <div>
                      <span className="font-bold">{ov.label}</span> —{' '}
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {ov.limitMinutes}m/day
                      </span>
                      <div className="text-slate-500 dark:text-slate-400">
                        {ov.childId === 'both' ? 'Both Kids' : CHILDREN[ov.childId].name} •{' '}
                        {ov.startDate === ov.endDate
                          ? formatShortDate(ov.startDate)
                          : `${formatShortDate(ov.startDate)} – ${formatShortDate(ov.endDate)}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteOverride(ov.id)}
                      className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"
                      aria-label="Delete override"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Global Rules & PIN */}
      {activeTab === 'rules' && (
        <form onSubmit={handleSaveRules} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Default Daily Limit (mins)
              </label>
              <input
                type="number"
                min={5}
                max={600}
                value={ruleLimit}
                onChange={(e) => setRuleLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Overwatch Multiplier (×)
              </label>
              <input
                type="number"
                min={1}
                max={5}
                step={0.5}
                value={ruleMultiplier}
                onChange={(e) => setRuleMultiplier(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Excess Penalty Debt Mode
              </label>
              <select
                value={ruleOverflow}
                onChange={(e) => setRuleOverflow(e.target.value as PenaltyOverflowMode)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="carryover">Carry over multi-day debt</option>
                <option value="clamp">Clamp daily min to 0 mins</option>
              </select>
            </div>
          </div>

          {/* Account PINs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Parent Admin PIN (4 digits)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tracking-widest font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-blue-600 dark:text-blue-400 mb-1">
                Rehaan&apos;s PIN (4 digits)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={rehaanPin}
                onChange={(e) => setRehaanPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full rounded-xl border border-blue-200 dark:border-blue-900 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tracking-widest font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-purple-600 dark:text-purple-400 mb-1">
                Jahaan&apos;s PIN (4 digits)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={jahaanPin}
                onChange={(e) => setJahaanPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full rounded-xl border border-purple-200 dark:border-purple-900 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm tracking-widest font-mono"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={requireChildPin}
                onChange={(e) => setRequireChildPin(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Require each child&apos;s PIN to open their page (recommended on shared devices)
            </label>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Save Rules &amp; PINs
            </button>
          </div>
        </form>
      )}

      {/* Tab 4: JSON Export / Import */}
      {activeTab === 'backup' && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export JSON Backup
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer">
            <Upload className="w-4 h-4" />
            Import JSON Backup
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>

          {isDemoMode && (
            <button
              type="button"
              onClick={async () => {
                await onResetDemo();
                showToast('Demo sample data reset!');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Demo Sample Data
            </button>
          )}
        </div>
      )}
    </section>
  );
}
