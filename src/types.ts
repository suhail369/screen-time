export type ChildId = 'rehaan' | 'jahaan';

export type AccountRole = ChildId | 'parent';

export type ActivityTag = 'Gaming' | 'YouTube' | 'TV' | 'Tablet' | 'Education' | 'Other';

export type PenaltyOverflowMode = 'carryover' | 'clamp';

export type ChildStatus = 'Idle' | 'Watching Live' | 'Overwatch';

export interface ChildProfile {
  id: ChildId;
  name: string;
  age: number;
  accentColor: string;
}

export interface GlobalRules {
  defaultDailyLimitMinutes: number;
  penaltyMultiplier: number;
  penaltyOverflowMode: PenaltyOverflowMode;
  adminPin: string;
  rehaanPin: string;
  jahaanPin: string;
  requireChildPin: boolean;
}

export interface LiveTimerState {
  childId: ChildId;
  /** UTC epoch ms when current active segment started, or null if paused/idle */
  sessionStartTime: number | null;
  /** Seconds already accumulated today in paused/completed segments not yet reset for a new day */
  accumulatedSecondsToday: number;
  /** Local YYYY-MM-DD date for which accumulatedSecondsToday applies */
  lastActiveDate: string;
  /** Current selected tag for the active or next session */
  activeTag: ActivityTag;
  /** UTC epoch ms when the overall current continuous/paused session began (for log Start Time) */
  currentSessionFirstStart: number | null;
}

export interface DayOverride {
  id: string;
  childId: ChildId | 'both';
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (inclusive)
  limitMinutes: number;
  label: string;
}

export interface ManualAdjustment {
  id: string;
  childId: ChildId;
  date: string; // YYYY-MM-DD
  minutesDelta: number; // positive = bonus, negative = deduction
  reason: string;
  createdAt: number;
}

export interface SessionLog {
  id: string;
  childId: ChildId;
  date: string; // YYYY-MM-DD (local date of session)
  startTime: number; // UTC epoch ms
  endTime: number; // UTC epoch ms
  durationSeconds: number;
  tag: ActivityTag;
  /** Optional metadata captured when stopped remotely or manually edited */
  note?: string;
}

export interface StudyTimerState {
  childId: ChildId;
  /** UTC epoch ms when current active study segment started, or null if paused/idle */
  sessionStartTime: number | null;
  /** Seconds accumulated while paused in the current unlogged study session */
  accumulatedSeconds: number;
  /** UTC epoch ms when the current study session first started */
  currentSessionFirstStart: number | null;
}

export interface StudySessionLog {
  id: string;
  childId: ChildId;
  childName: string;
  date: string; // YYYY-MM-DD (local date of session)
  startTime: number; // UTC epoch ms
  endTime: number; // UTC epoch ms
  durationSeconds: number;
  durationMinutes: number;
  notes: string;
  subject?: string;
}

export type StudyPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface ForgivenPenalty {
  childId: ChildId;
  date: string; // YYYY-MM-DD
}

export interface SharedConfigState {
  rules: GlobalRules;
  timers: Record<ChildId, LiveTimerState>;
  studyTimers: Record<ChildId, StudyTimerState>;
  overrides: DayOverride[];
  adjustments: ManualAdjustment[];
  forgivenPenalties: ForgivenPenalty[];
  updatedAt: number;
}

export interface AppState extends SharedConfigState {
  sessions: SessionLog[];
  studySessions: StudySessionLog[];
}

export interface DailyComputation {
  date: string;
  childId: ChildId;
  baseLimitMinutes: number;
  overrideLabel: string | null;
  incomingPenaltyMinutes: number;
  bonusMinutes: number;
  effectiveLimitMinutes: number;
  watchedSeconds: number;
  watchedMinutes: number;
  overwatchMinutes: number;
  rawPenaltyMinutes: number;
  forgiven: boolean;
  appliedPenaltyMinutes: number;
  nextDayPenaltyDebtMinutes: number;
  withinLimit: boolean;
}

export type TimeframeFilter = '7d' | '30d' | 'all';
export type ChildFilter = 'both' | ChildId;
