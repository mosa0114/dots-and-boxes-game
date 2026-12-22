import React from 'react';
import { X, Flame, Trophy, Award, LayoutGrid, Hash, Crown, Dices, Layers, Spade } from 'lucide-react';
import { getRankTier, INITIAL_ELO } from '@dots/engine';
import { BADGE_CATALOG, type GuestProfile } from '../guestProfile';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface ProfileModalProps {
  profile: GuestProfile;
  theme: BoardTheme;
  lang: Lang;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ profile, theme, lang, onClose }) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const { stats } = profile;
  const winRate =
    stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;

  const gameRows = [
    { id: 'dots' as const, label: t.gameTabDots, icon: LayoutGrid, st: stats.perGame.dots },
    { id: 'xo' as const, label: t.gameTabXO, icon: Hash, st: stats.perGame.xo },
    { id: 'chess' as const, label: t.gameTabChess, icon: Crown, st: stats.perGame.chess },
    { id: 'snakes' as const, label: t.gameTabSnakes, icon: Dices, st: stats.perGame.snakes },
    { id: 'uno' as const, label: t.gameTabUno, icon: Layers, st: stats.perGame.uno },
    { id: 'rummy51' as const, label: t.gameTabRummy51, icon: Spade, st: stats.perGame.rummy51 },
  ];

  return (
    <div
      data-testid="profile-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border p-5 shadow-2xl space-y-4 ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between border-b pb-3 border-current/10">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-lg font-extrabold text-white shadow-xs"
              style={{ backgroundColor: profile.color }}
            >
              {profile.initial || (profile.name ? Array.from(profile.name)[0] : '★')}
            </span>
            <div>
              <h2 className="text-base font-extrabold">{profile.name || t.profileTitle}</h2>
              <div className="flex items-center gap-1.5 text-[11px] opacity-75">
                <code dir="ltr" className="font-mono font-bold">
                  {profile.guestId}
                </code>
                <span>•</span>
                <span>{t.profileNoLoginHint}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`rounded-lg border p-1.5 transition ${
              isChalk
                ? 'border-white/20 bg-white/10 hover:bg-white/20'
                : 'border-slate-300 bg-white hover:bg-slate-100'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div
            className={`rounded-xl border p-2.5 ${
              isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-center gap-1 text-lg font-extrabold tabular-nums">
              <Trophy className="h-4 w-4 text-amber-500" />
              {stats.wins}
            </div>
            <div className="text-[11px] font-bold opacity-70">{t.profileWins}</div>
          </div>
          <div
            className={`rounded-xl border p-2.5 ${
              isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="text-lg font-extrabold tabular-nums">{winRate}%</div>
            <div className="text-[11px] font-bold opacity-70">{t.profileWinRate}</div>
          </div>
          <div
            className={`rounded-xl border p-2.5 ${
              isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-center gap-1 text-lg font-extrabold tabular-nums">
              <Flame className="h-4 w-4 text-orange-500" />
              {stats.bestWinStreak}
            </div>
            <div className="text-[11px] font-bold opacity-70">{t.profileBestStreak}</div>
          </div>
        </div>

        {/* Per-Game Breakdown */}
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold opacity-75">{t.profilePerGame}</div>
          {gameRows.map(({ id, label, icon: Icon, st }) => (
            <div
              key={id}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
                isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Icon className="h-4 w-4 opacity-80" />
                {label}
              </span>
              <span className="inline-flex items-center gap-2 tabular-nums">
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                    isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {getRankTier(st.elo || INITIAL_ELO).icon} {st.elo || INITIAL_ELO}
                </span>
                <span className="opacity-85">
                  {st.wins} {t.guestStatsWins} / {st.played} {t.guestStatsGames}
                </span>
              </span>
            </div>
          ))}
        </div>

        {/* Unlockable Badges */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold opacity-75">
            <span className="inline-flex items-center gap-1">
              <Award className="h-4 w-4 text-amber-500" />
              {t.profileBadges}
            </span>
            <span className="tabular-nums">
              {stats.badges.length} / {BADGE_CATALOG.length}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {BADGE_CATALOG.map((badge) => {
              const unlocked = stats.badges.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`rounded-xl border p-2.5 transition ${
                    unlocked
                      ? isChalk
                        ? 'border-amber-300/60 bg-amber-300/15'
                        : 'border-amber-300 bg-amber-50/80'
                      : isChalk
                        ? 'border-white/10 bg-black/20 opacity-45'
                        : 'border-slate-200 bg-slate-50 opacity-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <span className="text-base">{badge.icon}</span>
                    <span>{lang === 'ar' ? badge.titleAr : badge.titleEn}</span>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug opacity-80">
                    {lang === 'ar' ? badge.descAr : badge.descEn}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
