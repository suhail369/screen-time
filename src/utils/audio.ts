/**
 * Synthesizes clean audio alerts using Web Audio API (no external audio assets required).
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.16
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Gentle two-note chime played when 5 minutes remain.
 */
export function playFiveMinuteWarningChime(): void {
  try {
    playTone(587.33, 0, 0.25, 'sine', 0.14); // D5
    playTone(880.0, 0.2, 0.45, 'sine', 0.14); // A5
  } catch {
    // Ignore autoplay blocks gracefully
  }
}

/**
 * Distinct three-pulse alarm played when timer hits 0:00 (entering overwatch).
 */
export function playOverwatchAlarm(): void {
  try {
    playTone(659.25, 0, 0.18, 'triangle', 0.2); // E5
    playTone(523.25, 0.2, 0.18, 'triangle', 0.2); // C5
    playTone(659.25, 0.42, 0.18, 'triangle', 0.22); // E5
    playTone(440.0, 0.64, 0.4, 'sawtooth', 0.12); // A4
  } catch {
    // Ignore autoplay blocks gracefully
  }
}
