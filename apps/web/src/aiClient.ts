import {
  chooseAIMove,
  chooseChessAIMove,
  chooseLudoAIMove,
  chooseRummy51AIMove,
  chooseUnoAIMove,
  chooseXOAIMove,
  type AIDifficulty,
  type ChessMoveInput,
  type GameState,
  type LudoState,
  type Move,
  type Rummy51AIDecision,
  type Rummy51State,
  type UnoAIDecision,
  type UnoState,
  type XOMove,
  type XOState,
} from '@dots/engine';

export type AIRequestPayload =
  | { kind: 'dots'; state: GameState; difficulty: AIDifficulty }
  | { kind: 'xo'; state: XOState; difficulty: AIDifficulty }
  | { kind: 'chess'; fen: string; difficulty: AIDifficulty }
  | { kind: 'uno'; state: UnoState; difficulty: AIDifficulty }
  | { kind: 'rummy51'; state: Rummy51State; difficulty: AIDifficulty }
  | { kind: 'ludo'; state: LudoState; difficulty: AIDifficulty };

export type AIResultFor<T extends AIRequestPayload> = T extends { kind: 'dots' }
  ? Move | null
  : T extends { kind: 'xo' }
    ? XOMove | null
    : T extends { kind: 'chess' }
      ? ChessMoveInput | null
      : T extends { kind: 'uno' }
        ? UnoAIDecision | null
        : T extends { kind: 'rummy51' }
          ? Rummy51AIDecision | null
          : T extends { kind: 'ludo' }
            ? number | null
            : never;

function runOnMainThread(req: AIRequestPayload): unknown {
  if (req.kind === 'xo') return chooseXOAIMove(req.state, req.difficulty);
  if (req.kind === 'chess') return chooseChessAIMove(req.fen, req.difficulty);
  if (req.kind === 'uno') return chooseUnoAIMove(req.state, req.difficulty);
  if (req.kind === 'rummy51') return chooseRummy51AIMove(req.state, req.difficulty);
  if (req.kind === 'ludo') return chooseLudoAIMove(req.state, req.difficulty);
  return chooseAIMove(req.state, req.difficulty);
}

let sharedWorker: Worker | null = null;
let workerFailed = false;
let nextReqId = 1;

interface PendingEntry {
  req: AIRequestPayload;
  resolve: (move: unknown) => void;
  timer: number;
}

const pending = new Map<number, PendingEntry>();

function failWorkerAndFlushPending() {
  workerFailed = true;
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {
      // ignore
    }
    sharedWorker = null;
  }
  const entries = Array.from(pending.entries());
  pending.clear();
  for (const [, entry] of entries) {
    window.clearTimeout(entry.timer);
    window.setTimeout(() => {
      try {
        entry.resolve(runOnMainThread(entry.req));
      } catch {
        entry.resolve(null);
      }
    }, 0);
  }
}

function getOrSpawnWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (!sharedWorker) {
    try {
      const w = new Worker(new URL('./workers/ai.worker.ts', import.meta.url), {
        type: 'module',
      });
      w.addEventListener('message', (ev: MessageEvent<{ requestId: number; move: unknown }>) => {
        const entry = pending.get(ev.data?.requestId);
        if (!entry) return;
        pending.delete(ev.data.requestId);
        window.clearTimeout(entry.timer);
        entry.resolve(ev.data.move);
      });
      w.addEventListener('error', () => {
        failWorkerAndFlushPending();
      });
      w.addEventListener('messageerror', () => {
        failWorkerAndFlushPending();
      });
      sharedWorker = w;
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return sharedWorker;
}

/**
 * Bulletproof AI solver: uses Web Worker when available for 60 FPS UI, and
 * automatically falls back to main-thread @dots/engine computation on any
 * offline worker-load error, iOS WebView restriction, or timeout.
 * Guarantees Robots NEVER freeze online or offline!
 */
export function requestAIMove<T extends AIRequestPayload>(
  req: T,
): Promise<AIResultFor<T>> {
  return new Promise((resolve) => {
    const worker = getOrSpawnWorker();
    if (!worker) {
      window.setTimeout(() => {
        try {
          resolve(runOnMainThread(req) as AIResultFor<T>);
        } catch {
          resolve(null as AIResultFor<T>);
        }
      }, 0);
      return;
    }

    const requestId = nextReqId++;
    const timeoutMs = req.kind === 'chess' ? 3500 : 1400;
    const timer = window.setTimeout(() => {
      if (!pending.has(requestId)) return;
      pending.delete(requestId);
      // Worker stalled or failed silently to load offline -> permanently switch to reliable main-thread solver
      failWorkerAndFlushPending();
      try {
        resolve(runOnMainThread(req) as AIResultFor<T>);
      } catch {
        resolve(null as AIResultFor<T>);
      }
    }, timeoutMs);

    pending.set(requestId, {
      req,
      resolve: resolve as (m: unknown) => void,
      timer,
    });

    try {
      worker.postMessage({ ...req, requestId });
    } catch {
      pending.delete(requestId);
      window.clearTimeout(timer);
      failWorkerAndFlushPending();
      try {
        resolve(runOnMainThread(req) as AIResultFor<T>);
      } catch {
        resolve(null as AIResultFor<T>);
      }
    }
  });
}

export function disposeAIWorker() {
  for (const [, entry] of pending.entries()) {
    window.clearTimeout(entry.timer);
  }
  pending.clear();
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {
      // ignore
    }
    sharedWorker = null;
  }
}
