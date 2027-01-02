import { describe, expect, it } from 'vitest';
import {
  computeNextServerElo,
  extractBearerToken,
  SlidingRateLimiter,
  verifyPlayerAuthFrame,
} from './edgeSecurity';

describe('Edge Worker Security Primitives (v42)', () => {
  it('enforces sliding-window rate limits and bounds map size under IP-spray load', () => {
    const limiter = new SlidingRateLimiter(5);
    const t0 = 1_000_000;

    expect(limiter.allow('ip:1', 2, 10_000, t0)).toBe(true);
    expect(limiter.allow('ip:1', 2, 10_000, t0 + 100)).toBe(true);
    expect(limiter.allow('ip:1', 2, 10_000, t0 + 200)).toBe(false);
    // Window expires -> allowed again
    expect(limiter.allow('ip:1', 2, 10_000, t0 + 10_500)).toBe(true);

    // Spray 20 distinct IPs -> map size stays strictly <= maxKeys (5)
    for (let i = 0; i < 20; i++) {
      limiter.allow(`spray:${i}`, 5, 10_000, t0 + 10_600);
    }
    expect(limiter.size).toBeLessThanOrEqual(5);
  });

  it('extracts valid Bearer tokens and rejects malformed or short headers', () => {
    expect(extractBearerToken(null)).toBeNull();
    expect(extractBearerToken('Basic abc123')).toBeNull();
    expect(extractBearerToken('Bearer short')).toBeNull();
    expect(extractBearerToken('Bearer 0123456789abcdef0123456789abcdef')).toBe(
      '0123456789abcdef0123456789abcdef',
    );
  });

  it('verifies first-frame WebSocket auth with constant-time token comparison', () => {
    const players = [
      { id: 'p_1', token: 'a1b2c3d4e5f6a1b2c3d4e5f6' },
      { id: 'p_2', token: 'ffffffffffffffffffffffff' },
    ];
    expect(
      verifyPlayerAuthFrame({ type: 'auth', playerId: 'p_1', token: 'a1b2c3d4e5f6a1b2c3d4e5f6' }, players),
    ).toEqual({ ok: true, playerId: 'p_1' });

    expect(
      verifyPlayerAuthFrame({ type: 'auth', playerId: 'p_1', token: 'wrong_token_value_123456' }, players),
    ).toEqual({ ok: false });

    expect(
      verifyPlayerAuthFrame({ type: 'room:action', playerId: 'p_1', token: 'a1b2c3d4e5f6a1b2c3d4e5f6' }, players),
    ).toEqual({ ok: false });
  });

  it('computes server-authoritative ELO within safe bounds [400, 3500]', () => {
    const winElo = computeNextServerElo(1200, 1200, 1);
    const lossElo = computeNextServerElo(1200, 1200, 0);
    expect(winElo).toBeGreaterThan(1200);
    expect(lossElo).toBeLessThan(1200);
    expect(computeNextServerElo(3500, 3500, 1)).toBeLessThanOrEqual(3500);
    expect(computeNextServerElo(400, 400, 0)).toBeGreaterThanOrEqual(400);
  });
});
