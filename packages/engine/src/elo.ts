export const INITIAL_ELO = 1200;
export const MIN_ELO = 600;

export interface RankTier {
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'grandmaster';
  icon: string;
  labelAr: string;
  labelEn: string;
  color: string;
  minElo: number;
}

export const RANK_TIERS: RankTier[] = [
  { id: 'bronze', icon: '🥉', labelAr: 'برونزي', labelEn: 'Bronze', color: '#B45309', minElo: 0 },
  { id: 'silver', icon: '🥈', labelAr: 'فضي', labelEn: 'Silver', color: '#64748B', minElo: 1150 },
  { id: 'gold', icon: '🥇', labelAr: 'ذهبي', labelEn: 'Gold', color: '#D97706', minElo: 1300 },
  { id: 'platinum', icon: '💎', labelAr: 'بلاتيني', labelEn: 'Platinum', color: '#0284C7', minElo: 1500 },
  { id: 'diamond', icon: '💠', labelAr: 'ماسي', labelEn: 'Diamond', color: '#7C3AED', minElo: 1700 },
  { id: 'grandmaster', icon: '👑', labelAr: 'أسطوري', labelEn: 'Grandmaster', color: '#DC2626', minElo: 1900 },
];

export function getRankTier(elo: number): RankTier {
  let matched = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (elo >= tier.minElo) matched = tier;
  }
  return matched;
}

/**
 * Standard ELO update with dynamic K-factor (Glicko-inspired provisional boost for new players).
 * outcome: 1 = win, 0.5 = draw, 0 = loss.
 */
export function calculateEloUpdate(
  currentElo: number,
  opponentElo: number,
  outcome: 1 | 0.5 | 0,
  gamesPlayed = 0,
): { newElo: number; delta: number } {
  const k = gamesPlayed < 20 ? 32 : gamesPlayed < 50 ? 24 : 16;
  const expected = 1 / (1 + Math.pow(10, (opponentElo - currentElo) / 400));
  const rawDelta = Math.round(k * (outcome - expected));
  const newElo = Math.max(MIN_ELO, currentElo + rawDelta);
  return { newElo, delta: newElo - currentElo };
}
