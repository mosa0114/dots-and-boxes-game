import React, { useMemo, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Coins,
  Gift,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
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
  quickJoinError?: string | null;
  quickJoinBusy?: boolean;
  onSelectGame: (game: GameType) => void;
  onQuickJoinCode: (code: string) => void;
  onClearQuickJoinError?: () => void;
  onOpenProfile: () => void;
  onOpenQuestsShop?: (tab?: 'quests' | 'shop') => void;
  onOpenLeaderboard?: (tab?: 'quickmatch' | 'leaderboard') => void;
}

interface HubCardSpec {
  id: GameType;
  category: 'board' | 'card';
  titleAr: React.ReactNode;
  titleEn: string;
  searchKeywords: string;
  subtitleAr: string;
  subtitleEn: string;
  playersAr: string;
  playersEn: string;
  /** Quiet parchment-tinted preview surface (keeps chrome calm while art carries the craft) */
  artBgLight: string;
  artBgDark: string;
  art: React.ReactNode;
}

const HUB_CARDS: HubCardSpec[] = [
  {
    id: 'dots',
    category: 'board',
    titleAr: 'النقاط والمربعات',
    titleEn: 'Dots & Boxes',
    searchKeywords: 'النقاط والمربعات dots boxes مربعات',
    subtitleAr: 'أغلق الضلع الرابع لتحجز المربع بحرفك وتتابع الدور',
    subtitleEn: 'Close the fourth side to claim boxes and chain turns',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 players',
    artBgLight: 'bg-[#F3F6FC]',
    artBgDark: 'bg-white/[0.06]',
    art: (
      <svg viewBox="0 0 88 64" className="h-14 w-[76px]" aria-hidden="true">
        <rect x="16" y="10" width="28" height="28" rx="4" fill="#DBEAFE" />
        <line x1="16" y1="10" x2="44" y2="10" stroke="#1D4ED8" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="16" y1="10" x2="16" y2="38" stroke="#1D4ED8" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="44" y1="10" x2="44" y2="38" stroke="#DC2626" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="16" y1="38" x2="44" y2="38" stroke="#1D4ED8" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="44" y1="38" x2="72" y2="38" stroke="#DC2626" strokeWidth="3.5" strokeLinecap="round" />
        <text x="30" y="29" textAnchor="middle" fill="#1D4ED8" fontSize="15" fontWeight="700">ع</text>
        {[16, 44, 72].flatMap((x) =>
          [10, 38, 54].map((y) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="3.2" fill="#334155" />
          )),
        )}
      </svg>
    ),
  },
  {
    id: 'ludo',
    category: 'board',
    titleAr: (
      <>
        لودو <span className="opacity-65 font-medium">(<bdi dir="ltr">Ludo</bdi>)</span>
      </>
    ),
    titleEn: 'Ludo',
    searchKeywords: 'لودو ludo نرد',
    subtitleAr: 'لوحة 15×15، نجوم أمان، ووضع سريع أو كلاسيكي',
    subtitleEn: 'Classic 15×15 board, safe stars, and quick or full matches',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 players',
    artBgLight: 'bg-[#FAF6EF]',
    artBgDark: 'bg-white/[0.06]',
    art: (
      <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden="true">
        <rect x="3" y="3" width="58" height="58" rx="9" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
        <rect x="7" y="7" width="20" height="20" rx="4" fill="#DC2626" />
        <rect x="37" y="7" width="20" height="20" rx="4" fill="#16A34A" />
        <rect x="37" y="37" width="20" height="20" rx="4" fill="#EAB308" />
        <rect x="7" y="37" width="20" height="20" rx="4" fill="#2563EB" />
        <polygon points="27,27 32,32 27,37" fill="#DC2626" />
        <polygon points="27,27 37,27 32,32" fill="#16A34A" />
        <polygon points="37,27 37,37 32,32" fill="#EAB308" />
        <polygon points="27,37 37,37 32,32" fill="#2563EB" />
        <circle cx="17" cy="17" r="4.5" fill="#FFFFFF" />
        <circle cx="47" cy="47" r="4.5" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'xo',
    category: 'board',
    titleAr: (
      <>
        إكس أو <span className="opacity-65 font-medium">(<bdi dir="ltr">X-O</bdi>)</span>
      </>
    ),
    titleEn: 'Tic-Tac-Toe',
    searchKeywords: 'اكس او xo tic tac toe x-o',
    subtitleAr: 'كلاسيكي 3×3، لانهائية، 5×5، ولوحة 9×9 الخارقة',
    subtitleEn: 'Classic 3×3, Infinity, 5×5, and 9×9 Ultimate grid',
    playersAr: 'لاعبان',
    playersEn: '2 players',
    artBgLight: 'bg-[#F5F3FA]',
    artBgDark: 'bg-white/[0.06]',
    art: (
      <svg viewBox="0 0 88 64" className="h-14 w-[76px]" aria-hidden="true">
        <line x1="34" y1="8" x2="34" y2="56" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="54" y1="8" x2="54" y2="56" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="16" y1="24" x2="72" y2="24" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="16" y1="40" x2="72" y2="40" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M21 12 L29 20 M29 12 L21 20" stroke="#1D4ED8" strokeWidth="3" strokeLinecap="round" />
        <path d="M40 28 L48 36 M48 28 L40 36" stroke="#1D4ED8" strokeWidth="3" strokeLinecap="round" />
        <path d="M59 44 L67 52 M67 44 L59 52" stroke="#1D4ED8" strokeWidth="3" strokeLinecap="round" />
        <circle cx="63" cy="16" r="4.5" fill="none" stroke="#DC2626" strokeWidth="2.8" />
        <circle cx="25" cy="48" r="4.5" fill="none" stroke="#DC2626" strokeWidth="2.8" />
      </svg>
    ),
  },
  {
    id: 'chess',
    category: 'board',
    titleAr: (
      <>
        الشطرنج <span className="opacity-65 font-medium">(<bdi dir="ltr">FIDE</bdi>)</span>
      </>
    ),
    titleEn: 'Chess',
    searchKeywords: 'شطرنج chess fide',
    subtitleAr: 'ساعات بليتز ورابيد، مقياس أفضلية، ومراجعة النقلات',
    subtitleEn: 'Blitz and rapid clocks, evaluation bar, and move replay',
    playersAr: 'لاعبان',
    playersEn: '2 players',
    artBgLight: 'bg-[#F2F6F4]',
    artBgDark: 'bg-white/[0.06]',
    art: (
      <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden="true">
        <rect x="6" y="6" width="52" height="52" rx="8" fill="#E8ECE9" stroke="#CBD5E1" strokeWidth="1.5" />
        <rect x="6" y="6" width="26" height="26" rx="4" fill="#334155" />
        <rect x="32" y="32" width="26" height="26" rx="4" fill="#334155" />
        <text x="19" y="25" textAnchor="middle" fill="#F8FAFC" fontSize="19">♔</text>
        <text x="45" y="51" textAnchor="middle" fill="#F8FAFC" fontSize="19">♛</text>
      </svg>
    ),
  },
  {
    id: 'snakes',
    category: 'board',
    titleAr: 'السلم والثعبان',
    titleEn: 'Snakes & Ladders',
    searchKeywords: 'السلم والثعبان snakes ladders درج ثعبان',
    subtitleAr: 'لوحة 10×10 ونرد ثلاثي الأبعاد في سباق إلى المربع 100',
    subtitleEn: '10×10 board with 3D dice in a race to square 100',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 players',
    artBgLight: 'bg-[#FAF5EE]',
    artBgDark: 'bg-white/[0.06]',
    art: (
      <svg viewBox="0 0 80 64" className="h-14 w-[70px]" aria-hidden="true">
        <rect x="6" y="6" width="68" height="52" rx="8" fill="#FFFDF7" stroke="#E2D9C8" strokeWidth="1.8" />
        {/* Wooden Ladder */}
        <line x1="20" y1="50" x2="32" y2="14" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="30" y1="52" x2="42" y2="16" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="22" y1="43" x2="32" y2="45" stroke="#D97706" strokeWidth="2.2" />
        <line x1="25" y1="33" x2="35" y2="35" stroke="#D97706" strokeWidth="2.2" />
        <line x1="28" y1="23" x2="38" y2="25" stroke="#D97706" strokeWidth="2.2" />
        {/* Curvy Vector Snake */}
        <path
          d="M 56 16 C 64 24, 46 32, 56 42 C 62 48, 52 52, 48 52"
          fill="none"
          stroke="#059669"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <circle cx="56" cy="15" r="4" fill="#059669" />
        <circle cx="55" cy="14" r="1" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'uno',
    category: 'card',
    titleAr: (
      <>
        أونو <span className="opacity-65 font-medium">(<bdi dir="ltr">UNO</bdi>)</span>
      </>
    ),
    titleEn: 'UNO',
    searchKeywords: 'اونو أونو uno ورق',
    subtitleAr: '108 أوراق بالقواعد الرسمية مع تكديس السحب وتحدي +4',
    subtitleEn: 'Official 108-card rules with draw stacking and +4 challenge',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 players',
    artBgLight: 'bg-[#FBF3F4]',
    artBgDark: 'bg-white/[0.06]',
    art: (
      <div dir="ltr" className="flex items-center justify-center -space-x-2.5">
        <span className="flex h-12 w-8 -rotate-12 items-center justify-center rounded-lg border-2 border-white bg-[#1D4ED8] text-xs font-bold text-white shadow-xs">
          +2
        </span>
        <span className="z-10 flex h-13 w-9 items-center justify-center rounded-lg border-2 border-white bg-[#0F172A] text-xs font-bold text-[#FACC15] shadow-sm">
          +4
        </span>
        <span className="flex h-12 w-8 rotate-12 items-center justify-center rounded-lg border-2 border-white bg-[#DC2626] text-xs font-bold text-white shadow-xs">
          7
        </span>
      </div>
    ),
  },
  {
    id: 'rummy51',
    category: 'card',
    titleAr: 'هاند 51',
    titleEn: 'Rummy 51',
    searchKeywords: 'هاند 51 رومي rummy ورق',
    subtitleAr: '106 أوراق، ترتيب ذكي للمجموعات، ونزول 51 بلمسة واحدة',
    subtitleEn: '106 cards, automatic meld grouping, and one-tap 51 open',
    playersAr: '2–4 لاعبين',
    playersEn: '2–4 players',
    artBgLight: 'bg-[#F1F6F3]',
    artBgDark: 'bg-white/[0.06]',
    art: (
      <div dir="ltr" className="flex items-center justify-center -space-x-2.5">
        <span className="flex h-12 w-8 -rotate-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-900 shadow-xs">
          A♠
        </span>
        <span className="z-10 flex h-13 w-9 items-center justify-center rounded-lg border border-amber-400 bg-[#7F1D1D] text-xs font-bold text-amber-200 shadow-sm">
          51
        </span>
        <span className="flex h-12 w-8 rotate-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-rose-600 shadow-xs">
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
  quickJoinError = null,
  quickJoinBusy = false,
  onSelectGame,
  onQuickJoinCode,
  onClearQuickJoinError,
  onOpenProfile,
  onOpenQuestsShop,
  onOpenLeaderboard,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const [searchOrCode, setSearchOrCode] = useState('');
  const claimableCount = countClaimableRewards(guestProfile);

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
        c.searchKeywords.toLowerCase().includes(q) ||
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

  const DirectionChevron = lang === 'ar' ? ChevronLeft : ChevronRight;

  const renderSection = (heading: string, items: HubCardSpec[]) => (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="text-[15px] sm:text-base font-semibold tracking-normal">{heading}</h2>
        <span className="text-xs font-medium opacity-55 tabular-nums">
          {items.length}
        </span>
      </div>
      <div className="@container grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((card, idx) => {
          const gStats = guestProfile.stats.perGame[card.id];
          const elo = gStats?.elo || INITIAL_ELO;
          const isFeaturedFullRow = items.length % 2 === 1 && idx === 0;
          return (
            <button
              key={card.id}
              type="button"
              data-testid={`hub-card-${card.id}`}
              onClick={() => onSelectGame(card.id)}
              className={`game-hub-card micro-squash group flex items-center gap-3.5 rounded-2xl border p-3.5 text-start cursor-pointer ${
                isFeaturedFullRow ? 'sm:col-span-2' : ''
              } ${
                isChalk
                  ? 'border-white/12 bg-white/[0.04] text-white hover:border-amber-300/50 hover:bg-white/[0.07]'
                  : 'border-slate-200/90 bg-white text-slate-900 hover:border-blue-500/70'
              }`}
            >
              {/* Crafted Game Artwork Frame (The single visual moment per card) */}
              <div
                className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-[1.03] ${
                  isChalk
                    ? `${card.artBgDark} border-white/10`
                    : `${card.artBgLight} border-slate-200/70`
                }`}
              >
                {card.art}
              </div>

              {/* Clean Editorial Text Column */}
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold leading-snug truncate">
                    {lang === 'ar' ? card.titleAr : card.titleEn}
                  </h3>
                  <DirectionChevron className="h-4 w-4 shrink-0 opacity-40 transition-transform duration-200 group-hover:opacity-90 group-hover:-translate-x-0.5 rtl:group-hover:-translate-x-0.5 ltr:group-hover:translate-x-0.5" />
                </div>

                <p
                  className={`text-[12.5px] leading-relaxed line-clamp-2 ${
                    isChalk ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {lang === 'ar' ? card.subtitleAr : card.subtitleEn}
                </p>

                <div className="flex items-center gap-3 pt-0.5 text-[11.5px] font-medium opacity-65 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {lang === 'ar' ? card.playersAr : card.playersEn}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5" />
                    <bdi dir="ltr">{elo}</bdi>
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );

  const actionPillCls = isChalk
    ? 'border-white/12 bg-white/[0.04] text-slate-100 hover:bg-white/[0.09] hover:border-white/25'
    : 'border-slate-200/90 bg-white text-slate-800 hover:border-blue-400/70 hover:bg-slate-50/80';

  return (
    <div data-testid="arcade-game-hub" className="@container animate-view-in space-y-5">
      {/* Quiet Stationery Identity Bar + Expanding Search / Room Code */}
      <div
        className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
          isChalk
            ? 'border-white/12 bg-white/[0.04] text-white'
            : 'border-slate-200/90 bg-white text-slate-900'
        }`}
      >
        <button
          type="button"
          data-testid="hub-profile-btn"
          onClick={onOpenProfile}
          className="flex items-center gap-3 text-start group cursor-pointer"
        >
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white font-hand-ar ${getAvatarFrameRingClass(guestProfile.cosmetics?.equippedFrame)}`}
            style={{ backgroundColor: guestProfile.color }}
          >
            {guestProfile.initial || (guestProfile.name ? Array.from(guestProfile.name)[0] : '★')}
          </span>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold leading-tight">
                <bdi>{guestProfile.name || (lang === 'ar' ? 'لاعب جديد' : 'Player')}</bdi>
              </span>
              <span
                className={`text-[11px] font-medium tabular-nums ${
                  isChalk ? 'text-amber-200/90' : 'text-slate-500'
                }`}
              >
                {lang === 'ar' ? topTier.labelAr : topTier.labelEn} · <bdi dir="ltr">{topElo}</bdi>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium opacity-70 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Trophy className="h-3.5 w-3.5" />
                {guestProfile.stats.wins} {t.guestStatsWins}
              </span>
              <span className="inline-flex items-center gap-1">
                <Award className="h-3.5 w-3.5" />
                {guestProfile.stats.badges.length}
              </span>
              <span
                data-testid="hub-coins-pill"
                className={`inline-flex items-center gap-1 font-semibold opacity-100 ${
                  isChalk ? 'text-amber-300' : 'text-amber-700'
                }`}
              >
                <Coins className="h-3.5 w-3.5" />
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
            triggerLabel={lang === 'ar' ? 'بحث أو كود' : 'Search or code'}
            placeholder={lang === 'ar' ? 'اسم لعبة أو كود (K7M4)' : 'Game name or code'}
            joinLabel={lang === 'ar' ? 'انضم' : 'Join'}
            isChalk={isChalk}
          />
          {quickJoinError && (
            <div
              role="alert"
              data-testid="hub-quick-join-error"
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                isChalk ? 'bg-rose-500/25 text-rose-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {quickJoinError}
            </div>
          )}
        </div>
      </div>

      {/* Quiet, Aligned 3-Action Bar (Zero pastel rainbow, zero text clipping on 390px!) */}
      <div className="grid grid-cols-3 gap-2">
        <MagneticButton
          type="button"
          data-testid="hub-quickmatch-btn"
          onClick={() => onOpenLeaderboard?.('quickmatch')}
          className={`relative flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold cursor-pointer ${actionPillCls}`}
        >
          <Zap className="h-4 w-4 text-blue-600 dark:text-amber-300 shrink-0" />
          <span className="truncate">{lang === 'ar' ? 'مباراة سريعة' : 'Quick match'}</span>
          {publicRoomsCount > 0 && (
            <span className="rounded-full bg-blue-600 px-1.5 text-[10px] font-semibold text-white tabular-nums">
              {publicRoomsCount}
            </span>
          )}
        </MagneticButton>

        <MagneticButton
          type="button"
          data-testid="hub-quests-shop-btn"
          onClick={() => onOpenQuestsShop?.('quests')}
          className={`relative flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold cursor-pointer ${actionPillCls}`}
        >
          <Gift className="h-4 w-4 shrink-0 opacity-75" />
          <span className="truncate">{lang === 'ar' ? 'المهام' : 'Quests'}</span>
          {claimableCount > 0 && (
            <span
              data-testid="hub-rewards-badge"
              className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white tabular-nums"
            >
              {claimableCount}
            </span>
          )}
        </MagneticButton>

        <MagneticButton
          type="button"
          data-testid="hub-leaderboard-btn"
          onClick={() => onOpenLeaderboard?.('leaderboard')}
          className={`relative flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold cursor-pointer ${actionPillCls}`}
        >
          <Trophy className="h-4 w-4 shrink-0 opacity-75" />
          <span className="truncate">{lang === 'ar' ? 'الصدارة' : 'Rankings'}</span>
        </MagneticButton>
      </div>

      {/* Category 1: Board & Strategy */}
      {filteredCards.some((c) => c.category === 'board') &&
        renderSection(
          lang === 'ar' ? 'ألعاب اللوح والاستراتيجية' : 'Board & strategy',
          filteredCards.filter((c) => c.category === 'board'),
        )}

      {/* Category 2: Card Games */}
      {filteredCards.some((c) => c.category === 'card') &&
        renderSection(
          lang === 'ar' ? 'ألعاب الورق' : 'Card games',
          filteredCards.filter((c) => c.category === 'card'),
        )}

      {filteredCards.length === 0 && (
        <div className="rounded-xl border border-current/10 p-6 text-center text-xs font-medium opacity-70">
          {lang === 'ar'
            ? 'لا توجد لعبة مطابقة — أدخل كود غرفة من 4 أحرف للانضمام'
            : 'No matching game — enter a 4-character room code to join'}
        </div>
      )}
    </div>
  );
};
