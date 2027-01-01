import React, { useMemo, useState } from 'react';
import { Award, Coins, Gift, Play, Trophy, Users, Zap } from 'lucide-react';
import { getRankTier, INITIAL_ELO, type GameType } from '@dots/engine';
import {
  countClaimableRewards,
  getAvatarFrameRingClass,
  type GuestProfile,
} from '../guestProfile';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import { normalizeRoomCode } from '../firebaseRoom';
import { MagneticButton, MorphSearchAction } from './MicroInteractions';

interface GameHubProps {
  lang: Lang;
  theme: BoardTheme;
  guestProfile: GuestProfile;
  serverConnected: boolean;
  publicRoomsCount?: number;
  pendingFriendRequestsCount?: number;
  quickJoinError?: string | null;
  quickJoinBusy?: boolean;
  onSelectGame: (game: GameType) => void;
  onQuickJoinCode: (code: string) => void;
  onClearQuickJoinError?: () => void;
  onOpenProfile: () => void;
  onOpenQuestsShop?: (tab?: 'quests' | 'shop') => void;
  onOpenLeaderboard?: (tab?: 'quickmatch' | 'leaderboard') => void;
  onOpenFriends?: () => void;
}

interface HubCardSpec {
  id: GameType;
  category: 'board' | 'card';
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  playersAr: string;
  playersEn: string;
  badgeAr: string;
  badgeEn: string;
  gradient: string;
  borderAccent: string;
  art: React.ReactNode;
}

const HUB_CARDS: HubCardSpec[] = [
  {
    id: 'dots',
    category: 'board',
    titleAr: 'النقاط والمربعات',
    titleEn: 'Dots & Boxes',
    subtitleAr: 'ارسم خطاً، أغلق المربع بحرفك، واحصل على كومبو ناري!',
    subtitleEn: 'Connect dots, claim boxes with your letter & chain combos!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'كلاسيكي + تلميح',
    badgeEn: 'Classic + Hint',
    gradient: 'from-blue-600 via-blue-700 to-indigo-800',
    borderAccent: 'hover:border-blue-500',
    art: (
      <svg viewBox="0 0 96 64" className="h-14 w-20 drop-shadow">
        <rect x="20" y="10" width="28" height="28" rx="4" fill="rgba(255,255,255,0.22)" />
        <line x1="20" y1="10" x2="48" y2="10" stroke="#93C5FD" strokeWidth="4" strokeLinecap="round" />
        <line x1="20" y1="10" x2="20" y2="38" stroke="#93C5FD" strokeWidth="4" strokeLinecap="round" />
        <line x1="48" y1="10" x2="48" y2="38" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
        <line x1="20" y1="38" x2="48" y2="38" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
        <line x1="48" y1="38" x2="76" y2="38" stroke="#FCA5A5" strokeWidth="4" strokeLinecap="round" />
        <text x="34" y="29" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="900">ع</text>
        {[20, 48, 76].flatMap((x) =>
          [10, 38, 56].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" fill="#FFFFFF" />),
        )}
      </svg>
    ),
  },
  {
    id: 'ludo',
    category: 'board',
    titleAr: 'لعبة لودو (Ludo)',
    titleEn: 'Ludo Classic',
    subtitleAr: 'لوحة 15×15، نجوم أمان، أكل قطع الخصم، ووضع سريع أو كلاسيك!',
    subtitleEn: 'Classic 15×15 board, safe ★ stars, rival captures & Quick mode!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'جديد ★ كلاسيك وسريع',
    badgeEn: 'NEW ★ Classic & Quick',
    gradient: 'from-red-600 via-amber-500 to-emerald-600',
    borderAccent: 'hover:border-amber-500',
    art: (
      <svg viewBox="0 0 72 72" className="h-14 w-14 drop-shadow">
        <rect x="4" y="4" width="64" height="64" rx="10" fill="#FFFFFF" stroke="rgba(255,255,255,0.6)" strokeWidth="2" />
        <rect x="8" y="8" width="22" height="22" rx="5" fill="#DC2626" />
        <rect x="42" y="8" width="22" height="22" rx="5" fill="#16A34A" />
        <rect x="42" y="42" width="22" height="22" rx="5" fill="#EAB308" />
        <rect x="8" y="42" width="22" height="22" rx="5" fill="#2563EB" />
        <polygon points="30,30 36,36 30,42" fill="#DC2626" />
        <polygon points="30,30 42,30 36,36" fill="#16A34A" />
        <polygon points="42,30 42,42 36,36" fill="#EAB308" />
        <polygon points="30,42 42,42 36,36" fill="#2563EB" />
        <circle cx="19" cy="19" r="5" fill="#FFFFFF" />
        <circle cx="53" cy="53" r="5" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'xo',
    category: 'board',
    titleAr: 'لعبة X - O الخارقة',
    titleEn: 'Ultimate X - O',
    subtitleAr: 'كلاسيكي 3×3، لانهائية بلا تعادل، 5×5، و Ultimate 9×9!',
    subtitleEn: 'Classic 3×3, Infinity, 5×5 & Strategic Ultimate 9×9!',
    playersAr: '2 لاعبين',
    playersEn: '2 Players',
    badgeAr: '4 أنماط + 9×9',
    badgeEn: '4 Modes + 9×9',
    gradient: 'from-violet-600 via-purple-700 to-fuchsia-800',
    borderAccent: 'hover:border-violet-500',
    art: (
      <svg viewBox="0 0 96 64" className="h-14 w-20 drop-shadow">
        <line x1="36" y1="8" x2="36" y2="56" stroke="rgba(255,255,255,0.45)" strokeWidth="3" strokeLinecap="round" />
        <line x1="60" y1="8" x2="60" y2="56" stroke="rgba(255,255,255,0.45)" strokeWidth="3" strokeLinecap="round" />
        <line x1="16" y1="24" x2="80" y2="24" stroke="rgba(255,255,255,0.45)" strokeWidth="3" strokeLinecap="round" />
        <line x1="16" y1="40" x2="80" y2="40" stroke="rgba(255,255,255,0.45)" strokeWidth="3" strokeLinecap="round" />
        <path d="M21 12 L31 20 M31 12 L21 20" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M43 28 L53 36 M53 28 L43 36" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M65 44 L75 52 M75 44 L65 52" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="70" cy="16" r="5" fill="none" stroke="#67E8F9" strokeWidth="3.2" />
        <circle cx="26" cy="48" r="5" fill="none" stroke="#67E8F9" strokeWidth="3.2" />
      </svg>
    ),
  },
  {
    id: 'chess',
    category: 'board',
    titleAr: 'الشطرنج (FIDE)',
    titleEn: 'FIDE Chess',
    subtitleAr: 'ساعة 3+2 و 5+0، مقياس الأفضلية، مراجعة النقلات، وذكاء تكتيكي.',
    subtitleEn: '3+2 / 5+0 Clocks, Eval Bar, Replay Review & Tactical AI.',
    playersAr: '2 لاعبين',
    playersEn: '2 Players',
    badgeAr: 'ساعة + Replay',
    badgeEn: 'Clock + Replay',
    gradient: 'from-emerald-700 via-teal-800 to-slate-900',
    borderAccent: 'hover:border-emerald-500',
    art: (
      <div className="flex items-center justify-center gap-1 text-3xl text-amber-100 drop-shadow">
        <span className="rounded-lg bg-white/15 px-2 py-1">♔</span>
        <span className="rounded-lg bg-black/25 px-2 py-1 text-amber-300">♛</span>
      </div>
    ),
  },
  {
    id: 'snakes',
    category: 'board',
    titleAr: 'السلم والثعبان',
    titleEn: 'Snakes & Ladders',
    subtitleAr: 'نرد 3D متحرك، سلالم خشبية، ثعابين منحنية، وسباق نحو 100!',
    subtitleEn: '3D tumbling dice, ladders, curvy snakes & race to 100!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'نرد 3D + 10×10',
    badgeEn: '3D Dice + 10×10',
    gradient: 'from-amber-500 via-orange-600 to-rose-700',
    borderAccent: 'hover:border-amber-500',
    art: (
      <div className="flex items-center justify-center gap-1.5 text-2xl drop-shadow">
        <span className="rounded-xl bg-white/20 px-2 py-1">🪜</span>
        <span className="rounded-xl bg-white/25 px-2 py-1">🎲</span>
        <span className="rounded-xl bg-white/20 px-2 py-1">🐍</span>
      </div>
    ),
  },
  {
    id: 'uno',
    category: 'card',
    titleAr: 'لعبة ورق أونو (UNO)',
    titleEn: 'UNO Card Game',
    subtitleAr: '108 ورقة بالقواعد الرسمية، صيحة UNO!، وتحدّي Wild +4!',
    subtitleEn: 'Official 108-card rules, UNO! catch & Wild +4 Challenge!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: 'القواعد الرسمية',
    badgeEn: 'Official 108',
    gradient: 'from-rose-600 via-red-600 to-amber-600',
    borderAccent: 'hover:border-rose-500',
    art: (
      <div dir="ltr" className="flex items-center justify-center -space-x-3">
        <span className="flex h-12 w-9 -rotate-12 items-center justify-center rounded-lg border-2 border-white bg-blue-600 text-sm font-black text-white shadow">
          +2
        </span>
        <span className="z-10 flex h-13 w-10 items-center justify-center rounded-lg border-2 border-white bg-slate-900 text-xs font-black text-amber-300 shadow-lg">
          +4
        </span>
        <span className="flex h-12 w-9 rotate-12 items-center justify-center rounded-lg border-2 border-white bg-emerald-500 text-sm font-black text-white shadow">
          7
        </span>
      </div>
    ),
  },
  {
    id: 'rummy51',
    category: 'card',
    titleAr: 'لعبة ورق 51 (هاند)',
    titleEn: 'Rummy 51 (Hand)',
    subtitleAr: 'طاولة جوخ فاخرة • نزول 51 نقطة، تركيب، استرجاع جوكر، وهاند ×2!',
    subtitleEn: 'Green baize table • 51-pt open, lay-offs, Joker swap & Hand ×2!',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 Players',
    badgeAr: '106 ورقة + جوكر',
    badgeEn: '106 Cards + Joker',
    gradient: 'from-emerald-800 via-green-900 to-slate-950',
    borderAccent: 'hover:border-emerald-500',
    art: (
      <div dir="ltr" className="flex items-center justify-center -space-x-2.5">
        <span className="flex h-12 w-9 -rotate-12 items-center justify-center rounded-lg border border-slate-300 bg-white text-xs font-black text-slate-900 shadow">
          A♠
        </span>
        <span className="z-10 flex h-13 w-10 items-center justify-center rounded-lg border-2 border-amber-400 bg-white text-lg shadow-lg">
          🃏
        </span>
        <span className="flex h-12 w-9 rotate-12 items-center justify-center rounded-lg border border-slate-300 bg-white text-xs font-black text-rose-600 shadow">
          K♥
        </span>
      </div>
    ),
  },
];

export const GameHub: React.FC<GameHubProps> = ({
  lang,
  theme,
  guestProfile,
  serverConnected,
  publicRoomsCount = 0,
  pendingFriendRequestsCount = 0,
  quickJoinError = null,
  quickJoinBusy = false,
  onSelectGame,
  onQuickJoinCode,
  onClearQuickJoinError,
  onOpenProfile,
  onOpenQuestsShop,
  onOpenLeaderboard,
  onOpenFriends,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const [searchOrCode, setSearchOrCode] = useState('');
  const claimableCount = countClaimableRewards(guestProfile);

  // Highest ELO across all 7 games
  const topElo = Math.max(
    ...Object.values(guestProfile.stats.perGame).map((g) => g.elo || INITIAL_ELO),
  );
  const topTier = getRankTier(topElo);

  const normalizedCandidateCode = normalizeRoomCode(searchOrCode);
  const looksLikeRoomCode =
    serverConnected &&
    normalizedCandidateCode.length >= 4 &&
    /^[A-Za-z0-9٠-٩۰-۹\s:/?.=&_-]+$/.test(searchOrCode.trim());

  const filteredCards = useMemo(() => {
    const q = searchOrCode.trim().toLowerCase();
    if (!q || looksLikeRoomCode) return HUB_CARDS;
    return HUB_CARDS.filter(
      (c) =>
        c.titleAr.toLowerCase().includes(q) ||
        c.titleEn.toLowerCase().includes(q) ||
        c.subtitleAr.toLowerCase().includes(q) ||
        c.id.includes(q),
    );
  }, [searchOrCode, looksLikeRoomCode]);

  const handleQuickJoin = () => {
    if (normalizedCandidateCode.length >= 4) {
      onQuickJoinCode(normalizedCandidateCode);
    }
  };

  const renderSection = (heading: string, items: HubCardSpec[]) => (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm sm:text-base font-extrabold tracking-tight">{heading}</h2>
        <span className="text-[11px] font-bold opacity-65">
          {items.length} {lang === 'ar' ? 'ألعاب' : 'Games'}
        </span>
      </div>
      <div className="@container grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {items.map((card, idx) => {
          const gStats = guestProfile.stats.perGame[card.id];
          const elo = gStats?.elo || INITIAL_ELO;
          const tier = getRankTier(elo);
          const isFeaturedSpan = items.length % 2 === 1 && idx === 0;
          return (
            <button
              key={card.id}
              type="button"
              data-testid={`hub-card-${card.id}`}
              onClick={() => onSelectGame(card.id)}
              className={`game-hub-card micro-squash group relative flex flex-col overflow-hidden rounded-[18px] border-2 text-start cursor-pointer ${
                isFeaturedSpan ? 'sm:col-span-2' : ''
              } ${
                isChalk
                  ? 'border-white/15 bg-black/25 text-white'
                  : 'border-slate-200/90 bg-white text-slate-900'
              } ${card.borderAccent}`}
            >
              {/* Visual Artwork Header */}
              <div
                className={`relative flex h-24 w-full items-center justify-between bg-gradient-to-br ${card.gradient} px-4 text-white`}
              >
                <div className="space-y-1 z-10 max-w-[62%]">
                  <span className="inline-block rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-black">
                    {lang === 'ar' ? card.badgeAr : card.badgeEn}
                  </span>
                  <h3 className="text-base sm:text-lg font-extrabold leading-tight">
                    {lang === 'ar' ? card.titleAr : card.titleEn}
                  </h3>
                </div>
                <div className="transition-transform duration-200 group-hover:scale-110">
                  {card.art}
                </div>
              </div>

              {/* Compact 1-Line Subtitle + Meta Footer (minimal copy, maximum clarity) */}
              <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                <p className={`text-[11.5px] leading-snug line-clamp-1 ${isChalk ? 'text-slate-300' : 'text-slate-600'}`}>
                  {lang === 'ar' ? card.subtitleAr : card.subtitleEn}
                </p>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-current/10">
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1 opacity-75">
                      <Users className="h-3 w-3" />
                      {lang === 'ar' ? card.playersAr : card.playersEn}
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                        isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {tier.icon} {elo}
                    </span>
                  </div>

                  <span className="btn-game-primary inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-extrabold">
                    <Play className="h-3 w-3" />
                    {lang === 'ar' ? 'العب' : 'Play'}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <div data-testid="arcade-game-hub" className="@container animate-view-in space-y-5">
      {/* Compact Player Rank Hero + Quick Join */}
      <div
        className={`rounded-[18px] border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
          isChalk
            ? 'border-amber-300/25 bg-gradient-to-br from-emerald-950/70 to-black/35 text-white shadow-md'
            : 'border-blue-200/90 bg-gradient-to-br from-blue-50/90 via-white to-amber-50/60 text-slate-900 shadow-xs'
        }`}
      >
        <button
          type="button"
          data-testid="hub-profile-btn"
          onClick={onOpenProfile}
          className="flex items-center gap-3 text-start group cursor-pointer"
        >
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow-sm transition-transform group-hover:scale-105 font-hand-ar ${getAvatarFrameRingClass(guestProfile.cosmetics?.equippedFrame)}`}
            style={{ backgroundColor: guestProfile.color }}
          >
            {guestProfile.initial || (guestProfile.name ? Array.from(guestProfile.name)[0] : '★')}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm sm:text-base font-extrabold">
                {guestProfile.name || (lang === 'ar' ? 'لاعب جديد' : 'New Player')}
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  isChalk ? 'bg-white/10 text-amber-200' : 'bg-blue-100/80 text-blue-700'
                }`}
              >
                {lang === 'ar' ? 'تعديل ✎' : 'Edit ✎'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                  isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-amber-100 text-amber-900'
                }`}
              >
                {topTier.icon} {lang === 'ar' ? topTier.labelAr : topTier.labelEn} · {topElo}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold opacity-75">
              <span className="inline-flex items-center gap-1">
                <Trophy className="h-3 w-3 text-amber-500" />
                {guestProfile.stats.wins} {t.guestStatsWins}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Award className="h-3 w-3 text-blue-500" />
                {guestProfile.stats.badges.length} {lang === 'ar' ? 'أوسمة' : 'badges'}
              </span>
              <span>•</span>
              <span
                data-testid="hub-coins-pill"
                className="inline-flex items-center gap-1 font-black text-amber-600 dark:text-amber-300 opacity-100"
              >
                <Coins className="h-3 w-3 text-amber-500" />
                {guestProfile.coins}
              </span>
            </div>
          </div>
        </button>

        {/* Morphing Action -> Live Search / Room Code Bar */}
        <div className="w-full sm:w-auto space-y-1.5 flex flex-col items-end">
          <MorphSearchAction
            value={searchOrCode}
            onChange={(raw) => {
              onClearQuickJoinError?.();
              setSearchOrCode(
                raw.includes('http') || raw.includes('room=') ? normalizeRoomCode(raw) : raw,
              );
            }}
            onSubmitCode={handleQuickJoin}
            canJoinCode={looksLikeRoomCode}
            joinBusy={quickJoinBusy}
            triggerLabel={lang === 'ar' ? 'بحث أو كود غرفة' : 'Search or Code'}
            placeholder={lang === 'ar' ? 'ابحث عن لعبة أو أدخل كود (K7M4P2)' : 'Search game or room code (K7M4P2)'}
            joinLabel={lang === 'ar' ? 'انضم' : 'Join'}
            isChalk={isChalk}
          />
          {quickJoinError && (
            <div
              role="alert"
              data-testid="hub-quick-join-error"
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                isChalk ? 'bg-rose-500/25 text-rose-200' : 'bg-rose-100 text-rose-700'
              }`}
            >
              {quickJoinError}
            </div>
          )}
        </div>
      </div>

      {/* Compact Quick-Action Strip with Magnetic Hover + Squash */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <MagneticButton
          type="button"
          data-testid="hub-quickmatch-btn"
          onClick={() => onOpenLeaderboard?.('quickmatch')}
          className={`relative flex items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2.5 text-xs font-extrabold cursor-pointer ${
            isChalk
              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
          }`}
        >
          <Zap className="h-4 w-4 text-emerald-500 shrink-0" />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'مباراة سريعة' : 'Quick Match'}</span>
          {publicRoomsCount > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.2 text-[10px] font-black text-white">
              {publicRoomsCount}
            </span>
          )}
        </MagneticButton>

        <MagneticButton
          type="button"
          data-testid="hub-friends-btn"
          onClick={() => onOpenFriends?.()}
          className={`relative flex items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2.5 text-xs font-extrabold cursor-pointer ${
            isChalk
              ? 'border-violet-400/35 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25'
              : 'border-violet-200 bg-violet-50 text-violet-900 hover:bg-violet-100'
          }`}
        >
          <Users className="h-4 w-4 text-violet-500 shrink-0" />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'الأصدقاء' : 'Friends'}</span>
          {guestProfile.friends.length > 0 && pendingFriendRequestsCount === 0 && (
            <span className="rounded-full bg-violet-600 px-1.5 py-0.2 text-[10px] font-black text-white">
              {guestProfile.friends.length}
            </span>
          )}
          {pendingFriendRequestsCount > 0 && (
            <span
              data-testid="hub-friend-requests-badge"
              className="absolute -top-1.5 -end-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white shadow animate-pulse"
            >
              {pendingFriendRequestsCount}
            </span>
          )}
        </MagneticButton>

        <MagneticButton
          type="button"
          data-testid="hub-quests-shop-btn"
          onClick={() => onOpenQuestsShop?.('quests')}
          className={`relative flex items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2.5 text-xs font-extrabold cursor-pointer ${
            isChalk
              ? 'border-amber-300/35 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25'
              : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
          }`}
        >
          <Gift className="h-4 w-4 text-amber-500 shrink-0" />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'المتجر والمهام' : 'Shop & Quests'}</span>
          {claimableCount > 0 && (
            <span
              data-testid="hub-rewards-badge"
              className="absolute -top-1.5 -end-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white shadow animate-pulse"
            >
              {claimableCount}
            </span>
          )}
        </MagneticButton>

        <MagneticButton
          type="button"
          data-testid="hub-leaderboard-btn"
          onClick={() => onOpenLeaderboard?.('leaderboard')}
          className={`relative flex items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2.5 text-xs font-extrabold cursor-pointer ${
            isChalk
              ? 'border-blue-300/35 bg-blue-500/15 text-blue-100 hover:bg-blue-500/25'
              : 'border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100'
          }`}
        >
          <Trophy className="h-4 w-4 text-blue-500 shrink-0" />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'الصدارة' : 'Rankings'}</span>
        </MagneticButton>
      </div>

      {/* Category 1: Board & Strategy */}
      {filteredCards.some((c) => c.category === 'board') &&
        renderSection(
          lang === 'ar' ? '🎲 ألعاب اللوح والاستراتيجية' : '🎲 Board & Strategy',
          filteredCards.filter((c) => c.category === 'board'),
        )}

      {/* Category 2: Card Games */}
      {filteredCards.some((c) => c.category === 'card') &&
        renderSection(
          lang === 'ar' ? '🃏 ألعاب الورق' : '🃏 Card Games',
          filteredCards.filter((c) => c.category === 'card'),
        )}

      {filteredCards.length === 0 && (
        <div className="rounded-2xl border border-current/10 p-6 text-center text-xs font-bold opacity-70">
          {lang === 'ar' ? 'لا توجد لعبة مطابقة — جرّب كود غرفة من 4 أحرف' : 'No matching game — try a 4-char room code'}
        </div>
      )}
    </div>
  );
};
