import React, { useState } from 'react';
import { Award, LogIn, Play, ShieldCheck, Sparkles, Trophy, Users } from 'lucide-react';
import { getRankTier, INITIAL_ELO, type GameType } from '@dots/engine';
import type { GuestProfile } from '../guestProfile';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import { normalizeRoomCode } from '../firebaseRoom';

interface GameHubProps {
  lang: Lang;
  theme: BoardTheme;
  guestProfile: GuestProfile;
  serverConnected: boolean;
  quickJoinError?: string | null;
  quickJoinBusy?: boolean;
  onSelectGame: (game: GameType) => void;
  onQuickJoinCode: (code: string) => void;
  onClearQuickJoinError?: () => void;
  onOpenProfile: () => void;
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
  quickJoinError = null,
  quickJoinBusy = false,
  onSelectGame,
  onQuickJoinCode,
  onClearQuickJoinError,
  onOpenProfile,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const [quickCode, setQuickCode] = useState('');

  // Highest ELO across all 6 games
  const topElo = Math.max(
    ...Object.values(guestProfile.stats.perGame).map((g) => g.elo || INITIAL_ELO),
  );
  const topTier = getRankTier(topElo);

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(quickCode);
    if (cleaned.length >= 4) {
      onQuickJoinCode(cleaned);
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((card) => {
          const gStats = guestProfile.stats.perGame[card.id];
          const elo = gStats?.elo || INITIAL_ELO;
          const tier = getRankTier(elo);
          return (
            <button
              key={card.id}
              type="button"
              data-testid={`hub-card-${card.id}`}
              onClick={() => onSelectGame(card.id)}
              className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 text-start transition-all duration-200 hover:-translate-y-1 hover:shadow-xl active:scale-[0.99] cursor-pointer ${
                isChalk
                  ? 'border-white/15 bg-black/25 text-white'
                  : 'border-slate-200/90 bg-white text-slate-900 shadow-xs'
              } ${card.borderAccent}`}
            >
              {/* Visual Artwork Header */}
              <div
                className={`relative flex h-24 w-full items-center justify-between bg-gradient-to-br ${card.gradient} px-4 text-white`}
              >
                <div className="space-y-1 z-10 max-w-[62%]">
                  <span className="inline-block rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black backdrop-blur-xs">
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

              {/* Description + Meta Footer */}
              <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
                <p className={`text-xs leading-relaxed ${isChalk ? 'text-slate-300' : 'text-slate-600'}`}>
                  {lang === 'ar' ? card.subtitleAr : card.subtitleEn}
                </p>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-current/10">
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1 opacity-75">
                      <Users className="h-3 w-3" />
                      {lang === 'ar' ? card.playersAr : card.playersEn}
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                        isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {tier.icon} {elo}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-extrabold text-white transition group-hover:bg-blue-700">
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
    <div data-testid="arcade-game-hub" className="space-y-5">
      {/* Player Rank & Anti-Cheat Trust Hero */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          isChalk
            ? 'border-amber-300/25 bg-gradient-to-br from-emerald-950/70 to-black/35 text-white'
            : 'border-blue-200/90 bg-gradient-to-br from-blue-50/90 via-white to-amber-50/70 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-xl font-extrabold text-white shadow-md transition hover:scale-105 cursor-pointer"
            style={{ backgroundColor: guestProfile.color }}
          >
            {guestProfile.initial || (guestProfile.name ? Array.from(guestProfile.name)[0] : '★')}
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold">
                {guestProfile.name
                  ? lang === 'ar'
                    ? `أهلاً بك، ${guestProfile.name}!`
                    : `Welcome back, ${guestProfile.name}!`
                  : lang === 'ar'
                    ? 'أهلاً بك في صالة الألعاب!'
                    : 'Welcome to the Arcade Hub!'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-black ${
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
                className={`inline-flex items-center gap-1 ${
                  isChalk ? 'text-emerald-300' : 'text-emerald-700'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'لعب عادل وآمن' : 'Fair Play Verified'}
              </span>
            </div>
          </div>
        </div>

        {/* Compact Quick Join Room by Code */}
        <div className="w-full sm:w-auto space-y-1.5">
          <form onSubmit={handleQuickJoin} className="flex w-full sm:w-auto items-center gap-1.5">
            <input
              type="text"
              value={quickCode}
              onChange={(e) => {
                const raw = e.target.value;
                onClearQuickJoinError?.();
                setQuickCode(
                  raw.includes('http') || raw.includes('room=')
                    ? normalizeRoomCode(raw)
                    : raw.toUpperCase(),
                );
              }}
              placeholder={lang === 'ar' ? 'كود غرفة (K7M4)' : 'Room code'}
              className={`w-full sm:w-36 rounded-xl border px-3 py-2 text-center font-mono text-xs font-bold uppercase outline-none ${
                isChalk
                  ? 'border-white/20 bg-black/35 text-white placeholder:text-white/45'
                  : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
              }`}
            />
            <button
              type="submit"
              disabled={!serverConnected || quickJoinBusy || normalizeRoomCode(quickCode).length < 4}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-45 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              {quickJoinBusy ? '...' : lang === 'ar' ? 'انضم' : 'Join'}
            </button>
          </form>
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

      {/* Category 1: Board & Strategy */}
      {renderSection(
        lang === 'ar' ? '🎲 ألعاب اللوح والاستراتيجية' : '🎲 Board & Strategy Games',
        HUB_CARDS.filter((c) => c.category === 'board'),
      )}

      {/* Category 2: Card Games */}
      {renderSection(
        lang === 'ar' ? '🃏 ألعاب الورق الكلاسيكية' : '🃏 Classic Card Games',
        HUB_CARDS.filter((c) => c.category === 'card'),
      )}

      {/* Platform Highlights Footer */}
      <div
        className={`rounded-xl border px-3.5 py-2.5 text-[11px] font-semibold flex flex-wrap items-center justify-center gap-x-4 gap-y-1 ${
          isChalk
            ? 'border-white/15 bg-black/20 text-slate-300'
            : 'border-slate-200 bg-slate-50/90 text-slate-600'
        }`}
      >
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          {lang === 'ar' ? 'بدون تسجيل دخول — حساب فوري' : 'Zero-login instant profile'}
        </span>
        <span>•</span>
        <span>{lang === 'ar' ? 'غرف خاصة + QR + صوت + شات' : 'Private Rooms + QR + Voice + Chat'}</span>
        <span>•</span>
        <span>{lang === 'ar' ? 'تصنيف ELO لكل لعبة' : 'Per-Game ELO Rating'}</span>
      </div>
    </div>
  );
};
