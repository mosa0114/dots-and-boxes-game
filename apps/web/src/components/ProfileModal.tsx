import React, { useState } from 'react';
import {
  X,
  Flame,
  Trophy,
  Award,
  LayoutGrid,
  Hash,
  Crown,
  Dices,
  Layers,
  Spade,
  Pencil,
  Check,
} from 'lucide-react';
import { getRankTier, INITIAL_ELO, PEN_COLORS } from '@dots/engine';
import { BADGE_CATALOG, type GuestProfile } from '../guestProfile';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface ProfileModalProps {
  profile: GuestProfile;
  theme: BoardTheme;
  lang: Lang;
  initialEditing?: boolean;
  onUpdateProfile?: (patch: { name?: string; initial?: string; color?: string }) => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  theme,
  lang,
  initialEditing = false,
  onUpdateProfile,
  onClose,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const { stats } = profile;
  const winRate =
    stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;

  const [editing, setEditing] = useState(initialEditing || !profile.name.trim());
  const [editName, setEditName] = useState(profile.name);
  const [editInitial, setEditInitial] = useState(profile.initial);
  const [editColor, setEditColor] = useState(profile.color || PEN_COLORS[0].hex);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = editName.trim();
    if (!cleanName) return;
    const cleanInitial =
      Array.from(editInitial.trim()).slice(0, 2).join('') || Array.from(cleanName)[0] || '★';
    onUpdateProfile?.({ name: cleanName, initial: cleanInitial, color: editColor });
    setEditName(cleanName);
    setEditInitial(cleanInitial);
    setEditing(false);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const inputCls = isChalk
    ? 'border-white/20 bg-black/35 text-white placeholder:text-white/40 focus:border-amber-300'
    : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-600';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border p-5 shadow-2xl space-y-4 ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between border-b pb-3 border-current/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold text-white shadow-xs font-hand-ar"
              style={{ backgroundColor: editing ? editColor : profile.color }}
            >
              {(editing ? editInitial : profile.initial) ||
                ((editing ? editName : profile.name)
                  ? Array.from(editing ? editName : profile.name)[0]
                  : '★')}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-extrabold truncate">
                  {profile.name || t.profileTitle}
                </h2>
                {savedFeedback && (
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white">
                    {lang === 'ar' ? 'تم الحفظ ✓' : 'Saved ✓'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] opacity-70">
                <code dir="ltr" className="font-mono font-bold">
                  {profile.guestId}
                </code>
                <span>•</span>
                <span>{t.profileNoLoginHint}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onUpdateProfile && !editing && (
              <button
                type="button"
                data-testid="profile-edit-toggle"
                onClick={() => setEditing(true)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  isChalk
                    ? 'border-amber-300/40 bg-amber-300/15 text-amber-200 hover:bg-amber-300/25'
                    : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'تعديل' : 'Edit'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className={`rounded-lg border p-1.5 transition cursor-pointer ${
                isChalk
                  ? 'border-white/20 bg-white/10 hover:bg-white/20'
                  : 'border-slate-300 bg-white hover:bg-slate-100'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Inline Editable Identity Form */}
        {editing && onUpdateProfile && (
          <form
            onSubmit={handleSaveIdentity}
            data-testid="profile-edit-form"
            className={`rounded-xl border p-3.5 space-y-3 ${
              isChalk ? 'border-amber-300/35 bg-black/25' : 'border-blue-200 bg-blue-50/50'
            }`}
          >
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-[11px] font-bold opacity-80">
                  {t.yourName}
                </label>
                <input
                  type="text"
                  maxLength={18}
                  data-testid="profile-name-input"
                  value={editName}
                  placeholder={t.yourNamePlaceholder}
                  onChange={(e) => setEditName(e.target.value)}
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-sm font-semibold outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold opacity-80">
                  {lang === 'ar' ? 'الرمز' : 'Symbol'}
                </label>
                <input
                  type="text"
                  maxLength={2}
                  data-testid="profile-initial-input"
                  value={editInitial}
                  placeholder={lang === 'ar' ? 'ع / M' : 'M'}
                  onChange={(e) => setEditInitial(e.target.value)}
                  className={`w-full rounded-lg border px-2 py-1.5 text-center text-base font-bold font-hand-ar outline-none ${inputCls}`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5">
                {PEN_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={lang === 'ar' ? c.nameAr : c.nameEn}
                    onClick={() => setEditColor(c.hex)}
                    className={`h-6 w-6 rounded-full transition-transform cursor-pointer ${
                      editColor === c.hex
                        ? 'ring-2 ring-offset-2 ring-blue-500 scale-110'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditName(profile.name);
                    setEditInitial(profile.initial);
                    setEditColor(profile.color);
                    setEditing(false);
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  data-testid="profile-save-btn"
                  disabled={!editName.trim()}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-700 disabled:opacity-45 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  {lang === 'ar' ? 'حفظ' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        )}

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
                  className={`rounded-xl border p-2.5 ${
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
