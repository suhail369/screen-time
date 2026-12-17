/**
 * Formats a Date (or epoch ms) into local YYYY-MM-DD.
 */
export function toLocalDateKey(input: Date | number = new Date()): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date at midnight.
 */
export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Adds `deltaDays` to a YYYY-MM-DD date string and returns YYYY-MM-DD.
 */
export function addDays(dateKey: string, deltaDays: number): string {
  const d = parseLocalDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateKey(d);
}

/**
 * Generates an inclusive ascending array of YYYY-MM-DD strings from startDate to endDate.
 */
export function enumerateDateRange(startDate: string, endDate: string): string[] {
  if (startDate > endDate) return [];
  const result: string[] = [];
  let cursor = startDate;
  // Safety guard against malformed huge ranges
  for (let i = 0; i < 3660 && cursor <= endDate; i++) {
    result.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return result;
}

/**
 * Formats seconds as MM:SS or HH:MM:SS. Negative inputs are formatted without sign.
 */
export function formatCountdown(totalSeconds: number): string {
  const abs = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats seconds always as HH:MM:SS for count-up study stopwatch.
 */
export function formatStopwatch(totalSeconds: number): string {
  const abs = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats seconds as human-readable "Xh Ym" (e.g., "2h 00m", "45m", "1h 15m").
 */
export function formatDurationSummary(totalSeconds: number): string {
  const totalMins = Math.round(Math.max(0, totalSeconds) / 60);
  if (totalMins < 60) return `${totalMins}m`;
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/**
 * Formats an epoch timestamp into readable local time (e.g., "4:15 PM").
 */
export function formatClockTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Formats a YYYY-MM-DD string into short display label (e.g., "Dec 11").
 */
export function formatShortDate(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/**
 * Formats minutes cleanly (e.g., "60m" or "1h 15m").
 */
export function formatMinutesLabel(minutes: number): string {
  const rounded = Math.round(minutes);
  if (Math.abs(rounded) < 60) return `${rounded}m`;
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h ${m}m`;
}
