import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ActivityTag, ChildId, SessionLog } from '../types';
import { parseLocalDateKey, toLocalDateKey } from '../utils/date';
import { ACTIVITY_TAGS, CHILDREN } from '../utils/penaltyMath';

interface EditSessionModalProps {
  isOpen: boolean;
  initialSession: SessionLog | null;
  onSave: (session: Omit<SessionLog, 'id'> & { id?: string }) => Promise<void>;
  onClose: () => void;
}

function toTimeInputValue(epochMs: number): string {
  const d = new Date(epochMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function EditSessionModal({
  isOpen,
  initialSession,
  onSave,
  onClose,
}: EditSessionModalProps) {
  const [childId, setChildId] = useState<ChildId>('rehaan');
  const [date, setDate] = useState<string>(toLocalDateKey());
  const [startClock, setStartClock] = useState<string>('16:00');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [tag, setTag] = useState<ActivityTag>('Gaming');
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialSession) {
      setChildId(initialSession.childId);
      setDate(initialSession.date);
      setStartClock(toTimeInputValue(initialSession.startTime));
      setDurationMinutes(Math.max(1, Math.round(initialSession.durationSeconds / 60)));
      setTag(initialSession.tag);
      setNote(initialSession.note || '');
    } else {
      setChildId('rehaan');
      setDate(toLocalDateKey());
      setStartClock('16:00');
      setDurationMinutes(30);
      setTag('Gaming');
      setNote('');
    }
  }, [isOpen, initialSession]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (durationMinutes <= 0) return;

    setSaving(true);
    try {
      const [hh, mm] = startClock.split(':').map(Number);
      const baseDate = parseLocalDateKey(date);
      baseDate.setHours(hh || 0, mm || 0, 0, 0);
      const startTime = baseDate.getTime();
      const durationSeconds = Math.round(durationMinutes * 60);
      const endTime = startTime + durationSeconds * 1000;

      await onSave({
        ...(initialSession ? { id: initialSession.id } : {}),
        childId,
        date,
        startTime,
        endTime,
        durationSeconds,
        tag,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h3 className="text-lg font-bold mb-4">
          {initialSession ? 'Edit Session Log' : 'Add Manual Session'}
        </h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Child
              </label>
              <select
                value={childId}
                onChange={(e) => setChildId(e.target.value as ChildId)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="rehaan">{CHILDREN.rehaan.name}</option>
                <option value="jahaan">{CHILDREN.jahaan.name}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Date
              </label>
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
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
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
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Duration (minutes)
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

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Activity Tag
            </label>
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value as ActivityTag)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            >
              {ACTIVITY_TAGS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              placeholder="e.g., Adjusted by parent"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
