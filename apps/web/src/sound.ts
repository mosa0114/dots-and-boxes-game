// Procedural Web Audio API sound effects (pen stroke on paper, box chime, win fanfare)
import { triggerNativeImpact } from './nativeBridge';

let audioCtx: AudioContext | null = null;
let muted = false;
let cachedPenBuffer: AudioBuffer | null = null;
let cachedCardBuffer: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundMuted(value: boolean) {
  muted = value;
}

export function isSoundMuted(): boolean {
  return muted;
}

export type HapticKind = 'tap' | 'box' | 'combo' | 'check' | 'win';

export function triggerHaptic(kind: HapticKind) {
  if (muted) return;
  if (triggerNativeImpact(kind === 'tap' ? 'LIGHT' : kind === 'win' || kind === 'combo' ? 'HEAVY' : 'MEDIUM')) {
    return;
  }
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  if ('userActivation' in navigator && !navigator.userActivation?.hasBeenActive) return;
  const pattern =
    kind === 'tap'
      ? 12
      : kind === 'box'
        ? [18, 28, 22]
        : kind === 'combo'
          ? [22, 30, 32, 30, 40]
          : kind === 'check'
            ? [28, 40, 38]
            : [30, 50, 30, 50, 65];
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported browsers
  }
}

/** Crisp short pen-on-paper scratch sound (uses cached AudioBuffer — zero per-tap allocation!) */
export function playPenStroke() {
  triggerHaptic('tap');
  const ctx = getCtx();
  if (!ctx) return;

  if (!cachedPenBuffer) {
    const duration = 0.065;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.22;
    }
    cachedPenBuffer = buffer;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = cachedPenBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800 + Math.random() * 400;
  filter.Q.value = 1.6;

  noise.connect(filter);
  filter.connect(ctx.destination);
  noise.start();
}

/** Pleasant upward chime when claiming 1 or 2 boxes, ascending pitch with combo streak */
export function playBoxClosed(count = 1, streak = 1) {
  triggerHaptic(streak >= 3 ? 'combo' : 'box');
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const pitchBoost = Math.pow(1.06, Math.min(8, Math.max(0, streak - 1)));
  const baseNotes = count >= 2 ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25];
  const notes = baseNotes.map((f) => f * pitchBoost);

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.06);
    gain.gain.setValueAtTime(0.001, now + idx * 0.06);
    gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.06 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.06);
    osc.stop(now + idx * 0.06 + 0.24);
  });
}

/** Soft chime when host switches the lobby game or a check alert triggers */
export function playNotifyChime(isAlert = false) {
  triggerHaptic(isAlert ? 'check' : 'tap');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const freqs = isAlert ? [440, 587.33] : [587.33, 783.99];
  freqs.forEach((f, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now + i * 0.07);
    gain.gain.setValueAtTime(0.001, now + i * 0.07);
    gain.gain.exponentialRampToValueAtTime(0.1, now + i * 0.07 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.07);
    osc.stop(now + i * 0.07 + 0.24);
  });
}

/** Celebratory chord on game completion */
export function playWinFanfare() {
  triggerHaptic('win');
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.09);
    gain.gain.setValueAtTime(0.001, now + i * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.09 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.09);
    osc.stop(now + i * 0.09 + 0.55);
  });
}

/** Tactile wooden dice rattle sound */
export function playDiceRoll() {
  triggerHaptic('tap');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 4; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 + Math.random() * 240, now + i * 0.045);
    gain.gain.setValueAtTime(0.001, now + i * 0.045);
    gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.045 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.045);
    osc.stop(now + i * 0.045 + 0.045);
  }
}

/** Cheerful ascending arpeggio when climbing a ladder */
export function playLadderClimb() {
  triggerHaptic('combo');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [392, 493.88, 587.33, 783.99, 987.77];
  notes.forEach((f, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now + i * 0.055);
    gain.gain.setValueAtTime(0.001, now + i * 0.055);
    gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.055 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.055);
    osc.stop(now + i * 0.055 + 0.18);
  });
}

/** Playful descending slide when bitten by a snake */
export function playSnakeSlide() {
  triggerHaptic('check');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.36);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.4);
}

/** Crisp card snap / flick sound for UNO and Rummy 51 (cached AudioBuffer!) */
export function playCardFlip() {
  triggerHaptic('tap');
  const ctx = getCtx();
  if (!ctx) return;
  if (!cachedCardBuffer) {
    const duration = 0.055;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 1.8);
      data[i] = (Math.random() * 2 - 1) * env * 0.28;
    }
    cachedCardBuffer = buffer;
  }
  const src = ctx.createBufferSource();
  src.buffer = cachedCardBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 1100;
  src.connect(filter);
  filter.connect(ctx.destination);
  src.start();
}

/** Energetic double-chime for calling UNO! or landing a 51 meld */
export function playUnoShout() {
  triggerHaptic('combo');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [659.25, 880, 1174.66].forEach((f, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now + i * 0.065);
    gain.gain.setValueAtTime(0.001, now + i * 0.065);
    gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.065 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.065);
    osc.stop(now + i * 0.065 + 0.27);
  });
}

/** Punchy UNO card slap onto the discard stack */
export function playUnoCardSlap() {
  playCardFlip();
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}

/** Crisp double-block tone for UNO Skip (⊘) */
export function playUnoSkip() {
  triggerHaptic('check');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [440, 311.13].forEach((f, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(f, now + i * 0.08);
    gain.gain.setValueAtTime(0.001, now + i * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.07, now + i * 0.08 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.08);
    osc.stop(now + i * 0.08 + 0.1);
  });
}

/** Swirling pitch bend for UNO Reverse (⇄) */
export function playUnoReverse() {
  triggerHaptic('tap');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(340, now);
  osc.frequency.exponentialRampToValueAtTime(680, now + 0.11);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.11, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

/** Rapid cascading flips when hit with +2 / +4 / +6 penalty */
export function playUnoPenalty(count = 2) {
  triggerHaptic('check');
  const ctx = getCtx();
  if (!ctx) return;
  const steps = Math.min(6, Math.max(2, count));
  const now = ctx.currentTime;
  for (let i = 0; i < steps; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(310 - i * 24, now + i * 0.065);
    gain.gain.setValueAtTime(0.001, now + i * 0.065);
    gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.065 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.065);
    osc.stop(now + i * 0.065 + 0.08);
  }
}

/** Shimmering chord on Wild color selection */
export function playUnoWildColor() {
  triggerHaptic('combo');
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now + i * 0.04);
    gain.gain.setValueAtTime(0.001, now + i * 0.04);
    gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.04 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.04);
    osc.stop(now + i * 0.04 + 0.24);
  });
}
