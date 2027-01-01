import {
  calculateEloUpdate,
  INITIAL_ELO,
  PEN_COLORS,
  sanitizeDisplayText,
  type GameType,
} from '@dots/engine';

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
  | 'ludo_champion'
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
    id: 'ludo_champion',
    icon: '🎲',
    titleAr: 'ملك اللودو',
    titleEn: 'Ludo Monarch',
    descAr: 'أوصل قطعك لقلب اللوحة وفز في لودو',
    descEn: 'Win a match of Ludo Classic or Quick',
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

/* ─────────────────────────────────────────────────────────────
 * Cosmetics Catalog (100% Free — unlocked with earned Coins!)
 * ───────────────────────────────────────────────────────────── */

export type CardBackSkinId = 'classic' | 'royal_gold' | 'neon_cyber' | 'emerald_arabesque';
export type AvatarFrameId = 'none' | 'gold_crown' | 'emerald_aura' | 'crimson_flame';
export type ArenaSkinId = 'default' | 'midnight_velvet' | 'mahogany_club';

export interface CosmeticItem<T extends string = string> {
  id: T;
  category: 'cardBack' | 'frame' | 'arena';
  price: number;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  previewGradient: string;
  accentHex: string;
}

export const CARD_BACK_CATALOG: CosmeticItem<CardBackSkinId>[] = [
  {
    id: 'classic',
    category: 'cardBack',
    price: 0,
    titleAr: 'الكلاسيكي الأصلي',
    titleEn: 'Original Classic',
    descAr: 'الظهر الأصلي لأونو وهاند 51',
    descEn: 'Original UNO & Rummy 51 card backs',
    previewGradient: 'from-slate-900 via-rose-800 to-amber-500',
    accentHex: '#E11D48',
  },
  {
    id: 'royal_gold',
    category: 'cardBack',
    price: 150,
    titleAr: 'الذهبي الملكي',
    titleEn: 'Royal Gold',
    descAr: 'أوراق سوداء مطعّمة بالذهب الفاخر',
    descEn: 'Obsidian cards embossed with royal gold',
    previewGradient: 'from-neutral-950 via-amber-700 to-yellow-300',
    accentHex: '#F59E0B',
  },
  {
    id: 'neon_cyber',
    category: 'cardBack',
    price: 220,
    titleAr: 'نيون سايبر',
    titleEn: 'Cyber Neon',
    descAr: 'توهج أزرق وبنفسجي عصري لأوراق اللعب',
    descEn: 'Electric cyan & magenta futuristic back',
    previewGradient: 'from-indigo-950 via-fuchsia-700 to-cyan-400',
    accentHex: '#22D3EE',
  },
  {
    id: 'emerald_arabesque',
    category: 'cardBack',
    price: 300,
    titleAr: 'زمردي أرابيسك',
    titleEn: 'Emerald Arabesque',
    descAr: 'زخرفة عربية زمردية فاخرة بحواف ذهبية',
    descEn: 'Luxury emerald & gold geometric arabesque',
    previewGradient: 'from-emerald-950 via-emerald-700 to-amber-300',
    accentHex: '#10B981',
  },
];

export const AVATAR_FRAME_CATALOG: CosmeticItem<AvatarFrameId>[] = [
  {
    id: 'none',
    category: 'frame',
    price: 0,
    titleAr: 'بدون إطار',
    titleEn: 'No Frame',
    descAr: 'مظهر بسيط ونظيف',
    descEn: 'Clean minimalist avatar',
    previewGradient: 'from-slate-300 to-slate-400',
    accentHex: '#94A3B8',
  },
  {
    id: 'gold_crown',
    category: 'frame',
    price: 120,
    titleAr: 'إطار التاج الذهبي',
    titleEn: 'Golden Crown',
    descAr: 'حلقة ذهبية لامعة حول رمزك',
    descEn: 'Radiant golden champion ring',
    previewGradient: 'from-amber-300 via-yellow-500 to-amber-700',
    accentHex: '#F59E0B',
  },
  {
    id: 'emerald_aura',
    category: 'frame',
    price: 180,
    titleAr: 'هالة الزمرد',
    titleEn: 'Emerald Aura',
    descAr: 'إطار زمردي متوهج لأبطال الورق',
    descEn: 'Glowing emerald VIP ring',
    previewGradient: 'from-emerald-300 via-teal-500 to-emerald-800',
    accentHex: '#10B981',
  },
  {
    id: 'crimson_flame',
    category: 'frame',
    price: 260,
    titleAr: 'لهب الأبطال',
    titleEn: 'Champion Flame',
    descAr: 'إطار قرمزي ناري للمنافسين الأشداء',
    descEn: 'Fiery crimson-gold competitive ring',
    previewGradient: 'from-rose-500 via-orange-500 to-amber-300',
    accentHex: '#F43F5E',
  },
];

export const ARENA_SKIN_CATALOG: CosmeticItem<ArenaSkinId>[] = [
  {
    id: 'default',
    category: 'arena',
    price: 0,
    titleAr: 'الطاولة الافتراضية',
    titleEn: 'Classic Arena',
    descAr: 'جوخ زمردي لهاند 51 وزرقاء ملكية لأونو',
    descEn: 'Signature emerald baize & royal blue UNO',
    previewGradient: 'from-emerald-900 via-blue-900 to-slate-950',
    accentHex: '#0EA5E9',
  },
  {
    id: 'midnight_velvet',
    category: 'arena',
    price: 200,
    titleAr: 'مخمل منتصف الليل',
    titleEn: 'Midnight Velvet',
    descAr: 'طاولة نيلية داكنة فخمة ومريحة للعين',
    descEn: 'Deep indigo royal velvet card table',
    previewGradient: 'from-indigo-950 via-violet-950 to-slate-950',
    accentHex: '#6366F1',
  },
  {
    id: 'mahogany_club',
    category: 'arena',
    price: 280,
    titleAr: 'نادي الماهوجني الملكي',
    titleEn: 'Royal Mahogany Club',
    descAr: 'طاولة عنابية دافئة بأجواء المجالس الفاخرة',
    descEn: 'Warm burgundy & gold VIP club felt',
    previewGradient: 'from-rose-950 via-red-950 to-amber-950',
    accentHex: '#B45309',
  },
];

export function getAvatarFrameRingClass(frame?: AvatarFrameId): string {
  if (frame === 'gold_crown') {
    return 'ring-3 ring-amber-400 ring-offset-2 ring-offset-transparent shadow-[0_0_16px_rgba(245,158,11,0.55)]';
  }
  if (frame === 'emerald_aura') {
    return 'ring-3 ring-emerald-400 ring-offset-2 ring-offset-transparent shadow-[0_0_16px_rgba(16,185,129,0.55)]';
  }
  if (frame === 'crimson_flame') {
    return 'ring-3 ring-rose-500 ring-offset-2 ring-offset-transparent shadow-[0_0_18px_rgba(244,63,94,0.6)]';
  }
  return '';
}

/* ─────────────────────────────────────────────────────────────
 * Daily Quests & 7-Day Login Streak
 * ───────────────────────────────────────────────────────────── */

export type DailyQuestKind =
  | 'play_any_2'
  | 'win_any_1'
  | 'win_any_2'
  | 'play_card_1'
  | 'close_boxes_10'
  | 'play_distinct_2';

export interface DailyQuestProgress {
  id: DailyQuestKind;
  titleAr: string;
  titleEn: string;
  icon: string;
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface DailyQuestsState {
  date: string; // YYYY-MM-DD
  playedGameTypesToday: GameType[];
  quests: DailyQuestProgress[];
}

export interface LoginStreakState {
  count: number; // 1..7+
  lastClaimDate: string | null; // YYYY-MM-DD
}

export const STREAK_REWARDS = [30, 50, 75, 100, 150, 200, 350] as const;

export function getTodayDateKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getYesterdayDateKey(now = Date.now()): string {
  return getTodayDateKey(now - 24 * 60 * 60 * 1000);
}

const QUEST_POOL: Omit<DailyQuestProgress, 'progress' | 'claimed'>[] = [
  {
    id: 'play_any_2',
    icon: '🎮',
    titleAr: 'العب مباراتين اليوم',
    titleEn: 'Play 2 matches today',
    target: 2,
    rewardCoins: 60,
  },
  {
    id: 'win_any_1',
    icon: '🏆',
    titleAr: 'حقق انتصاراً واحداً في أي لعبة',
    titleEn: 'Win 1 match in any game',
    target: 1,
    rewardCoins: 80,
  },
  {
    id: 'play_card_1',
    icon: '🃏',
    titleAr: 'العب جولة أونو أو هاند 51',
    titleEn: 'Play a round of UNO or Rummy 51',
    target: 1,
    rewardCoins: 75,
  },
  {
    id: 'play_distinct_2',
    icon: '🎯',
    titleAr: 'جرّب لعبتين مختلفتين اليوم',
    titleEn: 'Play 2 different games today',
    target: 2,
    rewardCoins: 90,
  },
  {
    id: 'close_boxes_10',
    icon: '📦',
    titleAr: 'أغلق 10 مربعات في النقاط والمربعات',
    titleEn: 'Close 10 boxes in Dots & Boxes',
    target: 10,
    rewardCoins: 85,
  },
  {
    id: 'win_any_2',
    icon: '🔥',
    titleAr: 'فز في مباراتين اليوم',
    titleEn: 'Win 2 matches today',
    target: 2,
    rewardCoins: 120,
  },
];

function generateDailyQuests(dateKey: string): DailyQuestsState {
  // Deterministic daily rotation seeded by YYYY-MM-DD (always includes 1 play + 1 win + 1 rotating specialty)
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) | 0;
  }
  const specials = QUEST_POOL.slice(2);
  const pick3 = specials[Math.abs(hash) % specials.length];
  const chosen = [QUEST_POOL[0], QUEST_POOL[1], pick3];
  return {
    date: dateKey,
    playedGameTypesToday: [],
    quests: chosen.map((q) => ({ ...q, progress: 0, claimed: false })),
  };
}

export interface CosmeticsState {
  ownedCardBacks: CardBackSkinId[];
  equippedCardBack: CardBackSkinId;
  ownedFrames: AvatarFrameId[];
  equippedFrame: AvatarFrameId;
  ownedArenaSkins: ArenaSkinId[];
  equippedArenaSkin: ArenaSkinId;
}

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

export interface FriendRecord {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  addedAt: number;
}

export interface GuestProfile {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  /** Opt-in privacy flag: OFF by default so names stay hidden on public leaderboards until user consents */
  showOnLeaderboard: boolean;
  friends: FriendRecord[];
  recentPlayers: FriendRecord[];
  blockedIds: string[];
  coins: number;
  loginStreak: LoginStreakState;
  dailyQuests: DailyQuestsState;
  cosmetics: CosmeticsState;
  stats: GuestStats;
  createdAt: number;
}

const PROFILE_STORAGE_KEY = 'dots_boxes_guest_account_v1';
const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 31 unambiguous chars (31^8 = 852.9B space!)
const FRIEND_ID_REGEX = /^G-[A-Z0-9]{6,8}$/i;

function generateGuestId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
  }
  return `G-${code}`;
}

function emptyPerGame(): Record<GameType, PerGameStats> {
  return {
    dots: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    xo: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    chess: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    snakes: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    uno: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    rummy51: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
    ludo: { played: 0, wins: 0, draws: 0, elo: INITIAL_ELO },
  };
}

function defaultCosmetics(): CosmeticsState {
  return {
    ownedCardBacks: ['classic'],
    equippedCardBack: 'classic',
    ownedFrames: ['none'],
    equippedFrame: 'none',
    ownedArenaSkins: ['default'],
    equippedArenaSkin: 'default',
  };
}

function createFreshProfile(): GuestProfile {
  return {
    guestId: generateGuestId(),
    name: '',
    initial: '',
    color: PEN_COLORS[0].hex,
    showOnLeaderboard: false,
    friends: [],
    recentPlayers: [],
    blockedIds: [],
    coins: 150, // Welcome starter coins
    loginStreak: { count: 0, lastClaimDate: null },
    dailyQuests: generateDailyQuests(getTodayDateKey()),
    cosmetics: defaultCosmetics(),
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

function normalizeProfile(parsed: Partial<GuestProfile>): GuestProfile {
  const today = getTodayDateKey();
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
    ludo: {
      played: Number(rawPerGame?.ludo?.played) || 0,
      wins: Number(rawPerGame?.ludo?.wins) || 0,
      draws: Number(rawPerGame?.ludo?.draws) || 0,
      elo: Number(rawPerGame?.ludo?.elo) || INITIAL_ELO,
    },
  };

  const rawCos = parsed.cosmetics;
  const ownedCardBacks: CardBackSkinId[] = Array.isArray(rawCos?.ownedCardBacks)
    ? Array.from(new Set<CardBackSkinId>(['classic', ...rawCos.ownedCardBacks]))
    : ['classic'];
  const ownedFrames: AvatarFrameId[] = Array.isArray(rawCos?.ownedFrames)
    ? Array.from(new Set<AvatarFrameId>(['none', ...rawCos.ownedFrames]))
    : ['none'];
  const ownedArenaSkins: ArenaSkinId[] = Array.isArray(rawCos?.ownedArenaSkins)
    ? Array.from(new Set<ArenaSkinId>(['default', ...rawCos.ownedArenaSkins]))
    : ['default'];

  const cosmetics: CosmeticsState = {
    ownedCardBacks,
    equippedCardBack:
      rawCos?.equippedCardBack && ownedCardBacks.includes(rawCos.equippedCardBack)
        ? rawCos.equippedCardBack
        : 'classic',
    ownedFrames,
    equippedFrame:
      rawCos?.equippedFrame && ownedFrames.includes(rawCos.equippedFrame)
        ? rawCos.equippedFrame
        : 'none',
    ownedArenaSkins,
    equippedArenaSkin:
      rawCos?.equippedArenaSkin && ownedArenaSkins.includes(rawCos.equippedArenaSkin)
        ? rawCos.equippedArenaSkin
        : 'default',
  };

  const dailyQuests =
    parsed.dailyQuests && parsed.dailyQuests.date === today && Array.isArray(parsed.dailyQuests.quests)
      ? parsed.dailyQuests
      : generateDailyQuests(today);

  const loginStreak: LoginStreakState = {
    count: Math.max(0, Number(parsed.loginStreak?.count) || 0),
    lastClaimDate:
      typeof parsed.loginStreak?.lastClaimDate === 'string' ? parsed.loginStreak.lastClaimDate : null,
  };

  // Existing pre-v30 players upgrading get welcome coins + bonus based on past wins
  const prevWins = Number(parsed.stats?.wins) || 0;
  const coins =
    typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
      ? Math.max(0, Math.floor(parsed.coins))
      : 150 + prevWins * 15;

  const safeColor =
    typeof parsed.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(parsed.color)
      ? parsed.color
      : PEN_COLORS[0].hex;
  const safeGuestId =
    typeof parsed.guestId === 'string' && FRIEND_ID_REGEX.test(parsed.guestId)
      ? parsed.guestId.toUpperCase()
      : generateGuestId();

  const normalizeFriendList = (raw: unknown, maxLen: number): FriendRecord[] => {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: FriendRecord[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<FriendRecord>;
      const gid =
        typeof rec.guestId === 'string' && FRIEND_ID_REGEX.test(rec.guestId.trim())
          ? rec.guestId.trim().toUpperCase()
          : '';
      if (!gid || gid === safeGuestId || seen.has(gid)) continue;
      seen.add(gid);
      const name = sanitizeDisplayText(typeof rec.name === 'string' ? rec.name : '', 18) || gid;
      const initial =
        sanitizeDisplayText(typeof rec.initial === 'string' ? rec.initial : '', 2) ||
        Array.from(name)[0] ||
        '★';
      const color =
        typeof rec.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(rec.color)
          ? rec.color
          : PEN_COLORS[0].hex;
      out.push({
        guestId: gid,
        name,
        initial,
        color,
        addedAt: Number(rec.addedAt) || Date.now(),
      });
      if (out.length >= maxLen) break;
    }
    return out;
  };

  const blockedIds: string[] = Array.isArray(parsed.blockedIds)
    ? Array.from(
        new Set(
          parsed.blockedIds
            .filter((x): x is string => typeof x === 'string' && FRIEND_ID_REGEX.test(x.trim()))
            .map((x) => x.trim().toUpperCase())
            .filter((x) => x !== safeGuestId),
        ),
      ).slice(0, 100)
    : [];

  return {
    guestId: safeGuestId,
    name: sanitizeDisplayText(typeof parsed.name === 'string' ? parsed.name : '', 18),
    initial: sanitizeDisplayText(typeof parsed.initial === 'string' ? parsed.initial : '', 2),
    color: safeColor,
    showOnLeaderboard: parsed.showOnLeaderboard === true,
    friends: normalizeFriendList(parsed.friends, 60),
    recentPlayers: normalizeFriendList(parsed.recentPlayers, 15),
    blockedIds,
    coins,
    loginStreak,
    dailyQuests,
    cosmetics,
    stats: {
      gamesPlayed: Number(parsed.stats?.gamesPlayed) || 0,
      wins: prevWins,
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
    const profile = normalizeProfile(parsed);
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
    name:
      patch.name !== undefined
        ? sanitizeDisplayText(patch.name, 18)
        : current.name,
    initial:
      patch.initial !== undefined
        ? sanitizeDisplayText(patch.initial, 2)
        : current.initial,
    color:
      patch.color !== undefined && /^#[0-9A-Fa-f]{6}$/.test(patch.color)
        ? patch.color
        : current.color,
  };
  return saveGuestProfile(next);
}

/** Count of claimable rewards right now (daily login streak + completed unclaimed quests) */
export function countClaimableRewards(profile: GuestProfile): number {
  const today = getTodayDateKey();
  let count = 0;
  if (profile.loginStreak.lastClaimDate !== today) count += 1;
  for (const q of profile.dailyQuests.quests) {
    if (!q.claimed && q.progress >= q.target) count += 1;
  }
  return count;
}

export function claimDailyLoginReward(): { profile: GuestProfile; coinsEarned: number; dayIndex: number } {
  const current = loadGuestProfile();
  const today = getTodayDateKey();
  if (current.loginStreak.lastClaimDate === today) {
    return { profile: current, coinsEarned: 0, dayIndex: Math.max(1, current.loginStreak.count) };
  }
  const yesterday = getYesterdayDateKey();
  const nextCount =
    current.loginStreak.lastClaimDate === yesterday ? current.loginStreak.count + 1 : 1;
  const rewardIdx = (nextCount - 1) % STREAK_REWARDS.length;
  const coinsEarned = STREAK_REWARDS[rewardIdx];

  const next: GuestProfile = {
    ...current,
    coins: current.coins + coinsEarned,
    loginStreak: {
      count: nextCount,
      lastClaimDate: today,
    },
  };
  return { profile: saveGuestProfile(next), coinsEarned, dayIndex: rewardIdx + 1 };
}

export function claimDailyQuestReward(questId: DailyQuestKind): {
  profile: GuestProfile;
  coinsEarned: number;
} {
  const current = loadGuestProfile();
  let coinsEarned = 0;
  const nextQuests = current.dailyQuests.quests.map((q) => {
    if (q.id === questId && !q.claimed && q.progress >= q.target) {
      coinsEarned = q.rewardCoins;
      return { ...q, claimed: true };
    }
    return q;
  });
  if (coinsEarned === 0) return { profile: current, coinsEarned: 0 };

  const next: GuestProfile = {
    ...current,
    coins: current.coins + coinsEarned,
    dailyQuests: {
      ...current.dailyQuests,
      quests: nextQuests,
    },
  };
  return { profile: saveGuestProfile(next), coinsEarned };
}

export function purchaseOrEquipCosmetic(
  category: 'cardBack' | 'frame' | 'arena',
  id: string,
): { ok: boolean; profile: GuestProfile; reason?: 'INSUFFICIENT_COINS' | 'NOT_FOUND' } {
  const current = loadGuestProfile();
  const cos = { ...current.cosmetics };

  if (category === 'cardBack') {
    const item = CARD_BACK_CATALOG.find((x) => x.id === id);
    if (!item) return { ok: false, profile: current, reason: 'NOT_FOUND' };
    if (cos.ownedCardBacks.includes(item.id)) {
      cos.equippedCardBack = item.id;
      return { ok: true, profile: saveGuestProfile({ ...current, cosmetics: cos }) };
    }
    if (current.coins < item.price) {
      return { ok: false, profile: current, reason: 'INSUFFICIENT_COINS' };
    }
    cos.ownedCardBacks = [...cos.ownedCardBacks, item.id];
    cos.equippedCardBack = item.id;
    return {
      ok: true,
      profile: saveGuestProfile({ ...current, coins: current.coins - item.price, cosmetics: cos }),
    };
  }

  if (category === 'frame') {
    const item = AVATAR_FRAME_CATALOG.find((x) => x.id === id);
    if (!item) return { ok: false, profile: current, reason: 'NOT_FOUND' };
    if (cos.ownedFrames.includes(item.id)) {
      cos.equippedFrame = item.id;
      return { ok: true, profile: saveGuestProfile({ ...current, cosmetics: cos }) };
    }
    if (current.coins < item.price) {
      return { ok: false, profile: current, reason: 'INSUFFICIENT_COINS' };
    }
    cos.ownedFrames = [...cos.ownedFrames, item.id];
    cos.equippedFrame = item.id;
    return {
      ok: true,
      profile: saveGuestProfile({ ...current, coins: current.coins - item.price, cosmetics: cos }),
    };
  }

  const item = ARENA_SKIN_CATALOG.find((x) => x.id === id);
  if (!item) return { ok: false, profile: current, reason: 'NOT_FOUND' };
  if (cos.ownedArenaSkins.includes(item.id)) {
    cos.equippedArenaSkin = item.id;
    return { ok: true, profile: saveGuestProfile({ ...current, cosmetics: cos }) };
  }
  if (current.coins < item.price) {
    return { ok: false, profile: current, reason: 'INSUFFICIENT_COINS' };
  }
  cos.ownedArenaSkins = [...cos.ownedArenaSkins, item.id];
  cos.equippedArenaSkin = item.id;
  return {
    ok: true,
    profile: saveGuestProfile({ ...current, coins: current.coins - item.price, cosmetics: cos }),
  };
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
  const { newElo } = calculateEloUpdate(
    prevGame.elo || INITIAL_ELO,
    INITIAL_ELO,
    outcome,
    prevGame.played,
  );
  const nextPerGame: Record<GameType, PerGameStats> = {
    ...current.stats.perGame,
    [gt]: {
      played: prevGame.played + 1,
      wins: prevGame.wins + (opts.won ? 1 : 0),
      draws: prevGame.draws + (opts.draw ? 1 : 0),
      elo: newElo,
    },
  };

  // Update Daily Quests progress
  const today = getTodayDateKey();
  const dq =
    current.dailyQuests.date === today ? current.dailyQuests : generateDailyQuests(today);
  const playedTodaySet = new Set<GameType>(dq.playedGameTypesToday);
  playedTodaySet.add(gt);
  const playedTodayArr = Array.from(playedTodaySet);

  const updatedQuests = dq.quests.map((q) => {
    if (q.claimed) return q;
    let nextProg = q.progress;
    if (q.id === 'play_any_2') nextProg = Math.min(q.target, q.progress + 1);
    else if ((q.id === 'win_any_1' || q.id === 'win_any_2') && opts.won) {
      nextProg = Math.min(q.target, q.progress + 1);
    } else if (q.id === 'play_card_1' && (gt === 'uno' || gt === 'rummy51')) {
      nextProg = Math.min(q.target, q.progress + 1);
    } else if (q.id === 'close_boxes_10' && gt === 'dots') {
      nextProg = Math.min(q.target, q.progress + Math.max(0, opts.boxesClosed));
    } else if (q.id === 'play_distinct_2') {
      nextProg = Math.min(q.target, playedTodayArr.length);
    }
    return { ...q, progress: nextProg };
  });

  // Match coins (+25 win, +15 draw, +10 participation)
  const matchCoins = opts.won ? 25 : opts.draw ? 15 : 10;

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
  if (gt === 'ludo' && opts.won) badgeSet.add('ludo_champion');
  const playedKinds = Object.values(nextPerGame).filter((g) => g.played >= 1).length;
  if (playedKinds >= 3) {
    badgeSet.add('all_rounder');
  }
  if (nextGamesPlayed >= 10) badgeSet.add('veteran_10');

  const next: GuestProfile = {
    ...current,
    coins: current.coins + matchCoins,
    dailyQuests: {
      date: today,
      playedGameTypesToday: playedTodayArr,
      quests: updatedQuests,
    },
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

/** Portable Base64-UTF8 Account Backup Code (works 100% offline across phones without login!) */
export function exportProfileBackupCode(profile: GuestProfile): string {
  const json = JSON.stringify(profile);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `DBV1:${btoa(bin)}`;
}

export function importProfileBackupCode(
  rawCode: string,
): { ok: true; profile: GuestProfile } | { ok: false; error: string } {
  try {
    const trimmed = rawCode.trim();
    if (trimmed.length > 8192 || !trimmed.startsWith('DBV1:')) {
      return { ok: false, error: 'INVALID_PREFIX' };
    }
    const b64 = trimmed.slice(5).replace(/\s+/g, '');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<GuestProfile>;
    if (!parsed || typeof parsed !== 'object' || !parsed.guestId) {
      return { ok: false, error: 'INVALID_PAYLOAD' };
    }
    const restored = saveGuestProfile(normalizeProfile(parsed));
    return { ok: true, profile: restored };
  } catch {
    return { ok: false, error: 'DECODE_ERROR' };
  }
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

export function setLeaderboardOptIn(enabled: boolean): GuestProfile {
  const current = loadGuestProfile();
  return saveGuestProfile({
    ...current,
    showOnLeaderboard: Boolean(enabled),
  });
}

export function addFriendToProfile(friend: Omit<FriendRecord, 'addedAt'>): GuestProfile {
  const current = loadGuestProfile();
  const gid = friend.guestId.trim().toUpperCase();
  if (!FRIEND_ID_REGEX.test(gid) || gid === current.guestId) return current;
  const cleanName = sanitizeDisplayText(friend.name, 18) || gid;
  const cleanInitial =
    sanitizeDisplayText(friend.initial, 2) || Array.from(cleanName)[0] || '★';
  const cleanColor = /^#[0-9A-Fa-f]{6}$/.test(friend.color) ? friend.color : PEN_COLORS[0].hex;
  const filtered = current.friends.filter((f) => f.guestId !== gid);
  const next: GuestProfile = {
    ...current,
    friends: [
      { guestId: gid, name: cleanName, initial: cleanInitial, color: cleanColor, addedAt: Date.now() },
      ...filtered,
    ].slice(0, 60),
  };
  return saveGuestProfile(next);
}

export function removeFriendFromProfile(guestId: string): GuestProfile {
  const current = loadGuestProfile();
  const gid = guestId.trim().toUpperCase();
  return saveGuestProfile({
    ...current,
    friends: current.friends.filter((f) => f.guestId !== gid),
  });
}

export function syncFriendsFromCloud(cloudFriends: FriendRecord[]): GuestProfile {
  const current = loadGuestProfile();
  const blocked = new Set(current.blockedIds);
  const clean = cloudFriends.filter((f) => !blocked.has(f.guestId) && f.guestId !== current.guestId);
  return saveGuestProfile({
    ...current,
    friends: clean.slice(0, 60),
  });
}

export function blockPlayerInProfile(guestId: string): GuestProfile {
  const current = loadGuestProfile();
  const gid = guestId.trim().toUpperCase();
  if (!FRIEND_ID_REGEX.test(gid) || gid === current.guestId) return current;
  return saveGuestProfile({
    ...current,
    friends: current.friends.filter((f) => f.guestId !== gid),
    blockedIds: Array.from(new Set([gid, ...current.blockedIds])).slice(0, 100),
  });
}

export function unblockPlayerInProfile(guestId: string): GuestProfile {
  const current = loadGuestProfile();
  const gid = guestId.trim().toUpperCase();
  return saveGuestProfile({
    ...current,
    blockedIds: current.blockedIds.filter((id) => id !== gid),
  });
}

export function recordRecentOnlinePlayers(
  players: Array<{ guestId?: string; name: string; initial: string; color: string; isBot?: boolean }>,
): GuestProfile {
  const current = loadGuestProfile();
  let list = [...current.recentPlayers];
  for (const p of players) {
    if (p.isBot || !p.guestId) continue;
    const gid = p.guestId.trim().toUpperCase();
    if (!FRIEND_ID_REGEX.test(gid) || gid === current.guestId) continue;
    const cleanName = sanitizeDisplayText(p.name, 18) || gid;
    const cleanInitial = sanitizeDisplayText(p.initial, 2) || Array.from(cleanName)[0] || '★';
    const cleanColor = /^#[0-9A-Fa-f]{6}$/.test(p.color) ? p.color : PEN_COLORS[0].hex;
    list = list.filter((x) => x.guestId !== gid);
    list.unshift({
      guestId: gid,
      name: cleanName,
      initial: cleanInitial,
      color: cleanColor,
      addedAt: Date.now(),
    });
  }
  return saveGuestProfile({
    ...current,
    recentPlayers: list.slice(0, 15),
  });
}
