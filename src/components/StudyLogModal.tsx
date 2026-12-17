import { useEffect, useState } from 'react';
import { BookOpen, X, Zap } from 'lucide-react';
import type { ChildId, StudySessionLog } from '../types';
import {
  formatDurationSummary,
  formatStopwatch,
  parseLocalDateKey,
  toLocalDateKey,
} from '../utils/date';
import { CHILDREN } from '../utils/penaltyMath';
import { computePotentialTimeSavedSeconds } from '../utils/studyAnalytics';

const STUDY_SUBJECTS = [
  'Math',
  'Science',
  'Reading',
  'English',
  'Coding',
  'Homework',
  'Other',
] as const;

interface StudyLogModalProps {
  isOpen: boolean;
  /** Live stopwatch stop mode: childId + elapsedSeconds */
  liveStopContext: { childId: ChildId; elapsedSeconds: number } | null;
  /** Admin edit/create mode */
  editingSession: StudySessionLog | null;
  isAdmin: boolean;
  onSaveLiveStop: (childId: ChildId, notes: string, subject: string) => Promise<void>;
  onSaveEditedSession: (session: Omit<StudySessionLog, 'id'> & { id?: string }) => Promise<void>;
  onClose: () => void;
}

function toTimeInputValue(epochMs: number): string {
  const d = new Date(epochMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function StudyLogModal({
  isOpen,
  liveStopContext,
  editingSession,
  isAdmin,
  onSaveLiveStop,
  onSaveEditedSession,
  onClose,
}: StudyLogModalProps) {
  const [childId, setChildId] = useState<ChildId>('rehaan');
  const [date, setDate] = useState<string>(toLocalDateKey());
  const [startClock, setStartClock] = useState<string>('15:30');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [subject, setSubject] = useState<string>('Homework');
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const isLiveMode = liveStopContext !== null;

  useEffect(() => {
    if (!isOpen) return;
    if (liveStopContext) {
      setChildId(liveStopContext.childId);
      setSubject('Homework');
      setNotes('');
    } else if (editingSession) {
      setChildId(editingSession.childId);
      setDate(editingSession.date);
      setStartClock(toTimeInputValue(editingSession.startTime));
      setDurationMinutes(Math.max(1, Math.round(editingSession.durationSeconds / 60)));
      setSubject(editingSession.subject || 'Homework');
      setNotes(editingSession.notes || '');
    } else {
      setChildId('rehaan');
      setDate(toLocalDateKey());
      setStartClock('15:30');
      setDurationMinutes(30);
      setSubject('Homework');
      setNotes('');
    }
  }, [isOpen, liveStopContext, editingSession]);

  if (!isOpen) return null;

  const previewSeconds = isLiveMode
    ? Math.max(1, liveStopContext.elapsedSeconds)
    : Math.max(60, Math.round(durationMinutes * 60));
  const savedSeconds = computePotentialTimeSavedSeconds(previewSeconds);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isLiveMode && liveStopContext) {
        await onSaveLiveStop(liveStopContext.childId, notes, subject);
      } else {
        const [hh, mm] = startClock.split(':').map(Number);
        const baseDate = parseLocalDateKey(date);
        baseDate.setHours(hh || 0, mm || 0, 0, 0);
        const startTime = baseDate.getTime();
        const durationSeconds = Math.max(60, Math.round(durationMinutes * 60));
        await onSaveEditedSession({
          ...(editingSession ? { id: editingSession.id } : {}),
          childId,
          childName: CHILDREN[childId].name,
          date,
          startTime,
          endTime: startTime + durationSeconds * 1000,
          durationSeconds,
          durationMinutes: Math.round((durationSeconds / 60) * 10) / 10,
          notes: notes.trim(),
          subject,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold">
              {isLiveMode
                ? `Log ${CHILDREN[liveStopContext.childId].name}'s Study Time`
                : editingSession
                  ? 'Edit Study Session'
                  : 'Add Study Session'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reflect on what you studied and how focused you felt
            </p>
          </div>
        </div>

        {/* Duration + 2x Speed Saved Preview */}
        <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900/70 p-3.5 mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase text-teal-700 dark:text-teal-300">
              Logged Duration
            </div>
            <div className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {isLiveMode
                ? formatStopwatch(liveStopContext.elapsedSeconds)
                : formatDurationSummary(previewSeconds)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" />
              Potential Save (2× speed)
            </div>
            <div className="text-sm font-bold text-teal-700 dark:text-teal-300">
              {formatDurationSummary(savedSeconds)}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Manual/Admin Date & Duration Fields */}
          {!isLiveMode && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Child</label>
                  <select
                    value={childId}
                    disabled={!isAdmin}
                    onChange={(e) => setChildId(e.target.value as ChildId)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="rehaan">{CHILDREN.rehaan.name}</option>
                    <option value="jahaan">{CHILDREN.jahaan.name}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={startClock}
                    onChange={(e) => setStartClock(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Subject Pills */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Subject / Focus
            </label>
            <div className="flex flex-wrap gap-1.5">
              {STUDY_SUBJECTS.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubject(subj)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    subject === subj
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>

          {/* Reflection Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Notes &amp; Reflection
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What did you study? Any distractions? What can you improve next time?"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              {isLiveMode ? 'Keep Studying' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Study Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
