// Procedural Web Audio API sound effects (pen stroke on paper, box chime, win fanfare)

let audioCtx: AudioContext | null = null;
let muted = false;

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

/** Crisp short pen-on-paper scratch sound */
export function playPenStroke() {
  const ctx = getCtx();
  if (!ctx) return;

  const duration = 0.065;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const env = Math.sin((i / bufferSize) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env * 0.22;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800 + Math.random() * 400;
  filter.Q.value = 1.6;

  noise.connect(filter);
  filter.connect(ctx.destination);
  noise.start();
}

/** Pleasant upward chime when claiming 1 or 2 boxes */
export function playBoxClosed(count = 1) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = count >= 2 ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25];

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.065);
    gain.gain.setValueAtTime(0.001, now + idx * 0.065);
    gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.065 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.065);
    osc.stop(now + idx * 0.065 + 0.24);
  });

  if (
    typeof navigator !== 'undefined' &&
    'vibrate' in navigator &&
    (!('userActivation' in navigator) || navigator.userActivation?.hasBeenActive)
  ) {
    try {
      navigator.vibrate(count >= 2 ? [25, 35, 45] : 25);
    } catch {
      // ignore
    }
  }
}

/** Celebratory chord on game completion */
export function playWinFanfare() {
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
