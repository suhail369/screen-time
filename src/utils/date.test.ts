import { describe, expect, it } from 'vitest';
import {
  addDays,
  enumerateDateRange,
  formatCountdown,
  formatDurationSummary,
  formatMinutesLabel,
  formatStopwatch,
} from './date';

describe('date & formatting utilities', () => {
  it('adds days across month and year boundaries accurately', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('enumerates inclusive date ranges and rejects inverted ranges', () => {
    expect(enumerateDateRange('2026-12-10', '2026-12-12')).toEqual([
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ]);
    expect(enumerateDateRange('2026-12-12', '2026-12-10')).toEqual([]);
  });

  it('formats countdown, stopwatch, and duration summaries consistently', () => {
    expect(formatCountdown(65)).toBe('01:05');
    expect(formatCountdown(3665)).toBe('1:01:05');
    expect(formatStopwatch(0)).toBe('00:00:00');
    expect(formatStopwatch(65)).toBe('00:01:05');
    expect(formatStopwatch(3665)).toBe('01:01:05');
    expect(formatDurationSummary(7200)).toBe('2h 00m');
    expect(formatDurationSummary(2700)).toBe('45m');
    expect(formatMinutesLabel(90)).toBe('1h 30m');
  });
});
