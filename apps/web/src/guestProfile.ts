import { calculateEloUpdate, INITIAL_ELO, PEN_COLORS, type GameType } from '@dots/engine';

export type BadgeId =
  | 'first_win'
  | 'streak_3'
  | 'box_master_50'
  | 'combo_4'
  | 'chess_quick_mate'
  | 'ultimate_xo_win'
  | 'snakes_winner'
  | 'uno_king'
  | 'rummy51_hand'
  | 'all_rounder'
  | 'veteran_10';

export interface BadgeDef {
  id: BadgeId;
  icon: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}

export const BADGE_CATALOG: BadgeDef[] = [
  {
    id: 'first_win',
    icon: '🏆',
    titleAr: 'أول انتصار',
    titleEn: 'First Victory',
    descAr: 'فز بأول مباراة لك على المنصة',
    descEn: 'Win your first match',
  },
  {
    id: 'streak_3',
    icon: '🔥',
    titleAr: 'سلسلة نارية',
    titleEn: 'On Fire',
    descAr: 'حقق 3 انتصارات متتالية',
    descEn: 'Win 3 matches in a row',
  },
  {
    id: 'box_master_50',
    icon: '📦',
    titleAr: 'سيد المربعات',
    titleEn: 'Box Master',
    descAr: 'أغلق 50 مربعاً إجمالاً',
    descEn: 'Close 50 total boxes',
  },
  {
    id: 'combo_4',
    icon: '⚡',
    titleAr: 'كومبو خاطف ×4',
    titleEn: 'Combo ×4',
    descAr: 'أغلق 4 مربعات متتالية في دور واحد',
    descEn: 'Close 4+ boxes in a single turn',
  },
  {
    id: 'chess_quick_mate',
    icon: '♔',
    titleAr: 'كش مات سريع',
    titleEn: 'Speed Mate',
    descAr: 'فز في الشطرنج بكش مات في أقل من 10 نقلات',
    descEn: 'Checkmate in under 10 full moves',
  },
  {
    id: 'ultimate_xo_win',
    icon: '🧩',
    titleAr: 'بطل X-O الخارقة',
    titleEn: 'Ultimate Tactician',
    descAr: 'فز بمباراة Ultimate X-O 9×9',
    descEn: 'Win an Ultimate X-O 9×9 match',
  },
  {
    id: 'snakes_winner',
    icon: '🐍',
    titleAr: 'قاهر الثعابين',
    titleEn: 'Ladder Legend',
    descAr: 'صل إلى مربع 100 وفز في السلم والثعبان',
    descEn: 'Reach square 100 in Snakes & Ladders',
  },
  {
    id: 'uno_king',
    icon: '🃏',
    titleAr: 'ملك الأونو',
    titleEn: 'UNO Champion',
    descAr: 'فز بجولة في لعبة ورق أونو',
    descEn: 'Win a round of UNO',
  },
  {
    id: 'rummy51_hand',
    icon: '👑',
    titleAr: 'أستاذ 51',
    titleEn: 'Rummy 51 Master',
    descAr: 'فز بجولة في لعبة ورق 51',
    descEn: 'Win a round of Rummy 51',
  },
  {
    id: 'all_rounder',
    icon: '🎯',
    titleAr: 'اللاعب الشامل',
    titleEn: 'All-Rounder',
    descAr: 'جرّب 3 ألعاب مختلفة على الأقل',
    descEn: 'Play at least 3 different games',
  },
  {
    id: 'veteran_10',
    icon: '🌟',
    titleAr: 'مخضرم الدفتر',
    titleEn: 'Notebook Veteran',
    descAr: 'أكمل 10 مباريات على المنصة',
    descEn: 'Complete 10 matches',
  },
];

export interface PerGameStats {
  played: number;
  wins: number;
  draws: number;
  elo: number;
}

export interface GuestStats {
  gamesPlayed: number;
  wins: number;
  draws: number;
  boxesClosed: number;
  currentWinStreak: number;
  bestWinStreak: number;
  maxComboStreak: number;
  perGame: Record<GameType, PerGameStats>;
  badges: BadgeId[];
}

export interface GuestProfile {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  stats: GuestStats;
  createdAt: number;
}

const PROFILE_STORAGE_KEY = 'dots_boxes_guest_account_v1';

function generateGuestId(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `G-${hex.slice(0, 6)}`;
}

function emptyPerGame(): Record<GameType, PerGameStats> {
  return {
    dots: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    xo: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    chess: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    snakes: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    uno: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    rummy51: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
  };
}

function createFreshProfile(): GuestProfile {
  return {
    guestId: generateGuestId(),
    name: '',
    initial: '',
    color: PEN_COLORS[0].hex,
    stats: {
      gamesPlayed: 0,
      wins: 0,
      draws: 0,
      boxesClosed: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      maxComboStreak: 0,
      perGame: emptyPerGame(),
      badges: [],
    },
    createdAt: Date.now(),
  };
}

export function loadGuestProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) {
      const fresh = createFreshProfile();
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<GuestProfile>;
    const rawPerGame = parsed.stats?.perGame;
    const perGame: Record<GameType, PerGameStats> = {
      dots: {
        played: Number(rawPerGame?.dots?.played) || 0,
        wins: Number(rawPerGame?.dots?.wins) || 0,
        draws: Number(rawPerGame?.dots?.draws) || 0,
        elo: Number(rawPerGame?.dots?.elo) || INITIAL_ELO,
      },
      xo: {
        played: Number(rawPerGame?.xo?.played) || 0,
        wins: Number(rawPerGame?.xo?.wins) || 0,
        draws: Number(rawPerGame?.xo?.draws) || 0,
        elo: Number(rawPerGame?.xo?.elo) || INITIAL_ELO,
      },
      chess: {
        played: Number(rawPerGame?.chess?.played) || 0,
        wins: Number(rawPerGame?.chess?.wins) || 0,
        draws: Number(rawPerGame?.chess?.draws) || 0,
        elo: Number(rawPerGame?.chess?.elo) || INITIAL_ELO,
      },
      snakes: {
        played: Number(rawPerGame?.snakes?.played) || 0,
        wins: Number(rawPerGame?.snakes?.wins) || 0,
        draws: Number(rawPerGame?.snakes?.draws) || 0,
        elo: Number(rawPerGame?.snakes?.elo) || INITIAL_ELO,
      },
      uno: {
        played: Number(rawPerGame?.uno?.played) || 0,
        wins: Number(rawPerGame?.uno?.wins) || 0,
        draws: Number(rawPerGame?.uno?.draws) || 0,
        elo: Number(rawPerGame?.uno?.elo) || INITIAL_ELO,
      },
      rummy51: {
        played: Number(rawPerGame?.rummy51?.played) || 0,
        wins: Number(rawPerGame?.rummy51?.wins) || 0,
        draws: Number(rawPerGame?.rummy51?.draws) || 0,
        elo: Number(rawPerGame?.rummy51?.elo) || INITIAL_ELO,
      },
    };
    const profile: GuestProfile = {
      guestId:
        typeof parsed.guestId === 'string' && parsed.guestId ? parsed.guestId : generateGuestId(),
      name: typeof parsed.name === 'string' ? parsed.name : '',
      initial: typeof parsed.initial === 'string' ? parsed.initial : '',
      color: typeof parsed.color === 'string' && parsed.color ? parsed.color : PEN_COLORS[0].hex,
      stats: {
        gamesPlayed: Number(parsed.stats?.gamesPlayed) || 0,
        wins: Number(parsed.stats?.wins) || 0,
        draws: Number(parsed.stats?.draws) || 0,
        boxesClosed: Number(parsed.stats?.boxesClosed) || 0,
        currentWinStreak: Number(parsed.stats?.currentWinStreak) || 0,
        bestWinStreak: Number(parsed.stats?.bestWinStreak) || 0,
        maxComboStreak: Number(parsed.stats?.maxComboStreak) || 0,
        perGame,
        badges: Array.isArray(parsed.stats?.badges) ? (parsed.stats.badges as BadgeId[]) : [],
      },
      createdAt: Number(parsed.createdAt) || Date.now(),
    };
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    return profile;
  } catch {
    return createFreshProfile();
  }
}

export function saveGuestProfile(profile: GuestProfile): GuestProfile {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
  return profile;
}

export function updateGuestIdentity(
  patch: Partial<Pick<GuestProfile, 'name' | 'initial' | 'color'>>,
): GuestProfile {
  const current = loadGuestProfile();
  const next: GuestProfile = {
    ...current,
    name: patch.name !== undefined ? patch.name.trim().slice(0, 18) : current.name,
    initial:
      patch.initial !== undefined
        ? Array.from(patch.initial.trim()).slice(0, 2).join('')
        : current.initial,
    color: patch.color !== undefined ? patch.color : current.color,
  };
  return saveGuestProfile(next);
}

export function recordGuestMatchResult(opts: {
  gameType?: GameType;
  won: boolean;
  draw: boolean;
  boxesClosed: number;
  maxCombo?: number;
  chessQuickMate?: boolean;
  ultimateXOWin?: boolean;
}): GuestProfile {
  const current = loadGuestProfile();
  const gt: GameType = opts.gameType ?? 'dots';

  const nextWinStreak = opts.won
    ? current.stats.currentWinStreak + 1
    : opts.draw
      ? current.stats.currentWinStreak
      : 0;
  const nextBestStreak = Math.max(current.stats.bestWinStreak, nextWinStreak);
  const nextMaxCombo = Math.max(current.stats.maxComboStreak, opts.maxCombo ?? 0);
  const nextBoxes = current.stats.boxesClosed + Math.max(0, opts.boxesClosed);
  const nextGamesPlayed = current.stats.gamesPlayed + 1;
  const nextWins = current.stats.wins + (opts.won ? 1 : 0);

  const prevGame = current.stats.perGame[gt] ?? { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO };
  const outcome: 1 | 0.5 | 0 = opts.won ? 1 : opts.draw ? 0.5 : 0;
  const { newElo } = calculateEloUpdate(prevGame.elo || INITIAL_ELO, INITIAL_ELO, outcome, prevGame.played);
  const nextPerGame: Record<GameType, PerGameStats> = {
    ...current.stats.perGame,
    [gt]: {
      played: prevGame.played + 1,
      wins: prevGame.wins + (opts.won ? 1 : 0),
      draws: prevGame.draws + (opts.draw ? 1 : 0),
      elo: newElo,
    },
  };

  const badgeSet = new Set<BadgeId>(current.stats.badges);
  if (nextWins >= 1) badgeSet.add('first_win');
  if (nextBestStreak >= 3) badgeSet.add('streak_3');
  if (nextBoxes >= 50) badgeSet.add('box_master_50');
  if (nextMaxCombo >= 4) badgeSet.add('combo_4');
  if (opts.chessQuickMate && opts.won) badgeSet.add('chess_quick_mate');
  if (opts.ultimateXOWin && opts.won) badgeSet.add('ultimate_xo_win');
  if (gt === 'snakes' && opts.won) badgeSet.add('snakes_winner');
  if (gt === 'uno' && opts.won) badgeSet.add('uno_king');
  if (gt === 'rummy51' && opts.won) badgeSet.add('rummy51_hand');
  const playedKinds = Object.values(nextPerGame).filter((g) => g.played >= 1).length;
  if (playedKinds >= 3) {
    badgeSet.add('all_rounder');
  }
  if (nextGamesPlayed >= 10) badgeSet.add('veteran_10');

  const next: GuestProfile = {
    ...current,
    stats: {
      gamesPlayed: nextGamesPlayed,
      wins: nextWins,
      draws: current.stats.draws + (opts.draw ? 1 : 0),
      boxesClosed: nextBoxes,
      currentWinStreak: nextWinStreak,
      bestWinStreak: nextBestStreak,
      maxComboStreak: nextMaxCombo,
      perGame: nextPerGame,
      badges: Array.from(badgeSet),
    },
  };
  return saveGuestProfile(next);
}

export function clearGuestFields(): GuestProfile {
  const current = loadGuestProfile();
  const next: GuestProfile = {
    ...current,
    name: '',
    initial: '',
  };
  return saveGuestProfile(next);
}
