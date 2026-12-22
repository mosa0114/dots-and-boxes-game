import { describe, expect, it } from 'vitest';
import { calculateEloUpdate, getRankTier, INITIAL_ELO } from './elo.js';

describe('ELO Rating Engine', () => {
  it('awards positive ELO on win and deducts on loss symmetrically against equal opponent', () => {
    const win = calculateEloUpdate(INITIAL_ELO, INITIAL_ELO, 1, 5);
    const loss = calculateEloUpdate(INITIAL_ELO, INITIAL_ELO, 0, 5);
    expect(win.delta).toBe(16);
    expect(win.newElo).toBe(1216);
    expect(loss.delta).toBe(-16);
    expect(loss.newElo).toBe(1184);
  });

  it('rewards upset wins against higher-rated opponents more heavily and maps rank tiers', () => {
    const upset = calculateEloUpdate(1200, 1600, 1, 10);
    expect(upset.delta).toBeGreaterThan(25);
    expect(getRankTier(1100).id).toBe('bronze');
    expect(getRankTier(1200).id).toBe('silver');
    expect(getRankTier(1350).id).toBe('gold');
    expect(getRankTier(1950).id).toBe('grandmaster');
  });
});
