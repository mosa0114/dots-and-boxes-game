import type { GameType } from '@dots/engine';

export interface GameRegistryEntry {
  id: GameType;
  category: 'board' | 'card';
  emoji: string;
  shortAr: string;
  shortEn: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  playersAr: string;
  playersEn: string;
  badgeAr: string;
  badgeEn: string;
  maxPlayers: 2 | 4;
  supportsAntiAfk: boolean;
  quickRuleAr: string;
  quickRuleEn: string;
}

/**
 * Single Source of Truth for all games on the platform (Sprint 2 Architecture Refactor).
 * Adding a future game (Dominoes, Connect 4, Tarneeb) starts here so Hub, Leaderboard,
 * Lobby, Rules, and URL normalization stay 100% in sync.
 */
export const GAME_REGISTRY: readonly GameRegistryEntry[] = [
  {
    id: 'dots',
    category: 'board',
    emoji: '🟦',
    shortAr: 'المربعات',
    shortEn: 'Dots',
    titleAr: 'النقاط والمربعات',
    titleEn: 'Dots & Boxes',
    subtitleAr: 'ارسم خطاً، أغلق المربع بحرفك، واحصل على كومبو ناري!',
    subtitleEn: 'Connect dots, claim boxes with your letter & chain combos!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'كلاسيكي + تلميح',
    badgeEn: 'Classic + Hint',
    maxPlayers: 4,
    supportsAntiAfk: false,
    quickRuleAr: 'ارسم خطاً بين نقطتين؛ من يغلق الضلع الرابع يكسب المربع ويلعب مجدداً.',
    quickRuleEn: 'Draw one line between two dots; closing the 4th side claims the box and grants an extra turn.',
  },
  {
    id: 'ludo',
    category: 'board',
    emoji: '🎲',
    shortAr: 'لودو',
    shortEn: 'Ludo',
    titleAr: 'لعبة لودو (Ludo)',
    titleEn: 'Ludo Classic',
    subtitleAr: 'لوحة 15×15، نجوم أمان، أكل قطع الخصم، وضع سريع أو كلاسيك!',
    subtitleEn: 'Classic 15×15 board, safe stars, captures & Quick or Classic mode!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'جديد ★ كلاسيك وسريع',
    badgeEn: 'NEW ★ Classic & Quick',
    maxPlayers: 4,
    supportsAntiAfk: true,
    quickRuleAr: 'ارمِ النرد وأخرج قطعك برقم 6، احتمِ بالنجوم، وأوصل قطعك لقلب اللوحة أولاً!',
    quickRuleEn: 'Roll 6 to exit base, use safe star squares, capture rivals, and race tokens to the center home!',
  },
  {
    id: 'xo',
    category: 'board',
    emoji: '❌',
    shortAr: 'X-O',
    shortEn: 'X-O',
    titleAr: 'لعبة X - O الخارقة',
    titleEn: 'Ultimate X - O',
    subtitleAr: 'كلاسيكي 3×3، لانهائية بلا تعادل، 5×5، و Ultimate 9×9!',
    subtitleEn: 'Classic 3×3, Infinity, 5×5 & Strategic Ultimate 9×9!',
    playersAr: '2 لاعبين',
    playersEn: '2 Players',
    badgeAr: '4 أنماط + 9×9',
    badgeEn: '4 Modes + 9×9',
    maxPlayers: 2,
    supportsAntiAfk: false,
    quickRuleAr: 'كوّن خطاً متصلاً من رموزك أفقياً أو عمودياً أو قطرياً قبل خصمك.',
    quickRuleEn: 'Align your symbols horizontally, vertically, or diagonally before your opponent.',
  },
  {
    id: 'chess',
    category: 'board',
    emoji: '♔',
    shortAr: 'شطرنج',
    shortEn: 'Chess',
    titleAr: 'الشطرنج (FIDE)',
    titleEn: 'FIDE Chess',
    subtitleAr: 'ساعة 3+2 و 5+0، مقياس الأفضلية، مراجعة النقلات، وذكاء تكتيكي.',
    subtitleEn: '3+2 / 5+0 Clocks, Eval Bar, Replay Review & Tactical AI.',
    playersAr: '2 لاعبين',
    playersEn: '2 Players',
    badgeAr: 'ساعة + Replay',
    badgeEn: 'Clock + Replay',
    maxPlayers: 2,
    supportsAntiAfk: false,
    quickRuleAr: 'قواعد الشطرنج الدولية كاملة مع التبييت والأخذ بالتجاوز ومراجعة المباراة.',
    quickRuleEn: 'Full FIDE chess rules with castling, en passant, promotion, clocks & replay.',
  },
  {
    id: 'snakes',
    category: 'board',
    emoji: '🐍',
    shortAr: 'السلم',
    shortEn: 'Snakes',
    titleAr: 'السلم والثعبان',
    titleEn: 'Snakes & Ladders',
    subtitleAr: 'نرد 3D متحرك، سلالم خشبية، ثعابين منحنية، وسباق نحو 100!',
    subtitleEn: '3D tumbling dice, ladders, curvy snakes & race to 100!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'نرد 3D + 10×10',
    badgeEn: '3D Dice + 10×10',
    maxPlayers: 4,
    supportsAntiAfk: true,
    quickRuleAr: 'اصعد السلالم وتجنّب الثعابين لتكون أول من يصل إلى المربع 100.',
    quickRuleEn: 'Climb ladders, dodge snakes, and be the first to reach square 100.',
  },
  {
    id: 'uno',
    category: 'card',
    emoji: '🃏',
    shortAr: 'أونو',
    shortEn: 'UNO',
    titleAr: 'لعبة ورق أونو (UNO)',
    titleEn: 'UNO Card Game',
    subtitleAr: '108 ورقة بالقواعد الرسمية، صيحة UNO!، وتحدّي Wild +4!',
    subtitleEn: 'Official 108-card rules, UNO! catch & Wild +4 Challenge!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'القواعد الرسمية',
    badgeEn: 'Official 108',
    maxPlayers: 4,
    supportsAntiAfk: true,
    quickRuleAr: 'طابق اللون أو الرقم، كدّس +2/+4، ولا تنسَ ضغط UNO عند آخر ورقة!',
    quickRuleEn: 'Match color or value, stack +2/+4 penalties, and shout UNO! on your last card.',
  },
  {
    id: 'rummy51',
    category: 'card',
    emoji: '♠️',
    shortAr: 'هاند 51',
    shortEn: 'Rummy 51',
    titleAr: 'لعبة ورق 51 (هاند)',
    titleEn: 'Rummy 51 (Hand)',
    subtitleAr: 'طاولة جوخ فاخرة • نزول 51 نقطة، تركيب، استرجاع جوكر، وهاند ×2!',
    subtitleEn: 'Green baize table • 51-pt open, lay-offs, Joker swap & Hand ×2!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: '106 ورقة + جوكر',
    badgeEn: '106 Cards + Joker',
    maxPlayers: 4,
    supportsAntiAfk: true,
    quickRuleAr: 'اسحب ورقة، كوّن مجموعات بمجموع 51 نقطة للنزول، وتخلّص من أوراقك أولاً.',
    quickRuleEn: 'Draw, meld 51+ points of runs & sets, lay off cards, and empty your hand first.',
  },
] as const;

export const GAME_REGISTRY_MAP: Record<GameType, GameRegistryEntry> = GAME_REGISTRY.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<GameType, GameRegistryEntry>,
);

export const ALL_GAME_TYPES: readonly GameType[] = GAME_REGISTRY.map((g) => g.id);

export function normalizeGameTypeId(raw?: string | null): GameType {
  if (raw && raw in GAME_REGISTRY_MAP) return raw as GameType;
  return 'dots';
}
