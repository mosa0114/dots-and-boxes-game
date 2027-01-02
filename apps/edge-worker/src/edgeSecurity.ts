import { calculateEloUpdate, INITIAL_ELO } from '@dots/engine';
import { constantTimeEqual } from './roomEngine';

/**
 * Bounded sliding-window rate limiter safe against IP-spray memory exhaustion.
 */
export class SlidingRateLimiter {
  private readonly windows = new Map<string, number[]>();
  private readonly maxKeys: number;

  constructor(maxKeys = 5_000) {
    this.maxKeys = maxKeys;
  }

  allow(key: string, maxRequests: number, windowMs: number, now = Date.now()): boolean {
    const existing = this.windows.get(key);
    const active = existing ? existing.filter((ts) => now - ts < windowMs) : [];
    if (active.length >= maxRequests) {
      this.windows.set(key, active);
      return false;
    }
    active.push(now);
    this.windows.set(key, active);

    if (this.windows.size > this.maxKeys) {
      this.prune(windowMs, now);
    }
    return true;
  }

  prune(maxAgeMs = 60_000, now = Date.now()): number {
    let removed = 0;
    for (const [k, list] of this.windows.entries()) {
      const fresh = list.filter((ts) => now - ts < maxAgeMs);
      if (fresh.length === 0) {
        this.windows.delete(k);
        removed++;
      } else {
        this.windows.set(k, fresh);
      }
    }
    // Hard eviction of oldest entries if still above cap
    while (this.windows.size > this.maxKeys) {
      const firstKey = this.windows.keys().next().value;
      if (firstKey === undefined) break;
      this.windows.delete(firstKey);
      removed++;
    }
    return removed;
  }

  get size(): number {
    return this.windows.size;
  }
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return null;
  const token = trimmed.slice(7).trim();
  if (token.length < 16 || token.length > 256) return null;
  return token;
}

export function verifyPlayerAuthFrame(
  msg: { type?: unknown; playerId?: unknown; token?: unknown },
  players: ReadonlyArray<{ id: string; token: string }>,
): { ok: true; playerId: string } | { ok: false } {
  if (msg.type !== 'auth' || typeof msg.playerId !== 'string' || typeof msg.token !== 'string') {
    return { ok: false };
  }
  const pid = msg.playerId;
  const tok = msg.token;
  const found = players.find((p) => p.id === pid && constantTimeEqual(p.token, tok));
  return found ? { ok: true, playerId: found.id } : { ok: false };
}

export function computeNextServerElo(
  currentElo: number | null | undefined,
  opponentAvgElo: number,
  outcome: 1 | 0.5 | 0,
): number {
  const base = Number.isFinite(currentElo) ? Number(currentElo) : INITIAL_ELO;
  const { newElo } = calculateEloUpdate(base, opponentAvgElo, outcome);
  return Math.max(400, Math.min(3500, Math.round(newElo)));
}
