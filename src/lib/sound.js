/** Gentle synthesized chimes — no audio files needed. */

let ctx = null;
let enabled = true;

export function setSoundEnabled(on) {
  enabled = Boolean(on);
}

function ensureContext() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(frequency, startAt, duration, peak = 0.12) {
  const audio = ensureContext();
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "sine";
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, audio.currentTime + startAt);
  gain.gain.exponentialRampToValueAtTime(peak, audio.currentTime + startAt + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + startAt + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(audio.currentTime + startAt);
  osc.stop(audio.currentTime + startAt + duration + 0.05);
}

/** Soft two-note "you did it" chime. */
export function playStepChime() {
  if (!enabled) return;
  tone(659.25, 0, 0.35); // E5
  tone(880.0, 0.13, 0.5); // A5
}

/** Bigger three-note celebration for finishing the whole day. */
export function playDayChime() {
  if (!enabled) return;
  tone(523.25, 0, 0.3); // C5
  tone(659.25, 0.12, 0.3); // E5
  tone(783.99, 0.24, 0.6); // G5
}

/** Tiny tick when a timer finishes. */
export function playTimerDone() {
  if (!enabled) return;
  tone(987.77, 0, 0.2, 0.09); // B5
  tone(1318.5, 0.1, 0.35, 0.09); // E6
}
