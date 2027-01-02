import React, { useEffect, useState } from 'react';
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
  Coins,
  Copy,
  KeyRound,
  Upload,
} from 'lucide-react';
import { getRankTier, INITIAL_ELO, PEN_COLORS } from '@dots/engine';
import {
  BADGE_CATALOG,
  exportProfileBackupCode,
  getAvatarFrameRingClass,
  importProfileBackupCode,
  type GuestProfile,
} from '../guestProfile';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import { SquashSwitch } from './MicroInteractions';

interface ProfileModalProps {
  profile: GuestProfile;
  theme: BoardTheme;
  lang: Lang;
  initialEditing?: boolean;
  onUpdateProfile?: (patch: { name?: string; initial?: string; color?: string }) => void;
  onRestoreProfile?: (profile: GuestProfile) => void;
  onToggleLeaderboardOptIn?: (enabled: boolean) => Promise<void> | void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  theme,
  lang,
  initialEditing = false,
  onUpdateProfile,
  onRestoreProfile,
  onToggleLeaderboardOptIn,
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
  const [showBackup, setShowBackup] = useState(false);
  const [copiedFriendId, setCopiedFriendId] = useState(false);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [restoreInput, setRestoreInput] = useState('');
  const [restoreStatus, setRestoreStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopyBackup = async () => {
    const code = exportProfileBackupCode(profile);
    try {
      await navigator.clipboard.writeText(code);
      setCopiedBackup(true);
      window.setTimeout(() => setCopiedBackup(false), 2000);
    } catch {
      setRestoreStatus({ ok: false, msg: lang === 'ar' ? 'انسخ الكود يدوياً من الحقل' : 'Copy manually' });
    }
  };

  const handleRestoreCode = () => {
    const res = importProfileBackupCode(restoreInput);
    if (!res.ok) {
      setRestoreStatus({
        ok: false,
        msg:
          lang === 'ar'
            ? 'كود الاستعادة غير صالح — تأكد أنه يبدأ بـ DBV1:'
            : 'Invalid backup code — must start with DBV1:',
      });
      return;
    }
    onRestoreProfile?.(res.profile);
    setRestoreInput('');
    setRestoreStatus({
      ok: true,
      msg:
        lang === 'ar'
          ? `تمت استعادة حساب «${res.profile.name || res.profile.guestId}» بنجاح! ✨`
          : `Restored "${res.profile.name || res.profile.guestId}" successfully! ✨`,
    });
  };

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
    { id: 'ludo' as const, label: t.gameTabLudo, icon: Dices, st: stats.perGame.ludo },
    { id: 'uno' as const, label: t.gameTabUno, icon: Layers, st: stats.perGame.uno },
    { id: 'rummy51' as const, label: t.gameTabRummy51, icon: Spade, st: stats.perGame.rummy51 },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={profile.name || t.profileTitle}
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
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold text-white shadow-xs font-hand-ar ${getAvatarFrameRingClass(profile.cosmetics?.equippedFrame)}`}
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
              <div className="flex items-center gap-1.5 text-[11px] opacity-75">
                <button
                  type="button"
                  data-testid="profile-copy-friend-id"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(profile.guestId);
                      setCopiedFriendId(true);
                      window.setTimeout(() => setCopiedFriendId(false), 1600);
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-current/15 px-1.5 py-0.5 hover:bg-current/5 cursor-pointer"
                  title={lang === 'ar' ? 'نسخ كود الصداقة' : 'Copy Friend Code'}
                >
                  <code dir="ltr" className="font-mono font-bold">
                    {profile.guestId}
                  </code>
                  {copiedFriendId ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3 opacity-70" />
                  )}
                </button>
                <span>•</span>
                <span className="inline-flex items-center gap-0.5 font-black text-amber-500">
                  <Coins className="h-3 w-3" /> {profile.coins}
                </span>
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

        {/* Opt-in Leaderboard Privacy Toggle */}
        {onToggleLeaderboardOptIn && (
          <div
            className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 ${
              isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-slate-50/80'
            }`}
          >
            <div className="text-xs leading-snug">
              <div className="font-bold">
                {lang === 'ar' ? 'إظهار اسمي في لوحة الصدارة' : 'Show my name on Leaderboards'}
              </div>
              <div className="text-[11px] opacity-70">
                {profile.showOnLeaderboard
                  ? lang === 'ar'
                    ? 'مفعّل — يمكنك إيقافه لإخفاء اسمك فوراً'
                    : 'Enabled — toggle off anytime to hide your name'
                  : lang === 'ar'
                    ? 'مخفي افتراضياً حفاظاً على خصوصيتك'
                    : 'Hidden by default for your privacy'}
              </div>
            </div>
            <SquashSwitch
              testId="profile-leaderboard-optin"
              checked={Boolean(profile.showOnLeaderboard)}
              onChange={(v) => onToggleLeaderboardOptIn(v)}
              label=""
              accent="emerald"
            />
          </div>
        )}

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

        {/* Portable Account Backup / Restore (No Login Needed!) */}
        {onRestoreProfile && (
          <div className="border-t pt-3 border-current/10 space-y-2.5">
            <button
              type="button"
              data-testid="profile-backup-toggle"
              onClick={() => setShowBackup((s) => !s)}
              className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer ${
                isChalk
                  ? 'border-white/15 bg-black/20 hover:bg-black/30'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-blue-500" />
                {lang === 'ar' ? 'نقل وحفظ الحساب لهاتف آخر (كود الاستعادة)' : 'Backup / Transfer Account Code'}
              </span>
              <span className="opacity-65">{showBackup ? '▲' : '▼'}</span>
            </button>

            {showBackup && (
              <div
                data-testid="profile-backup-panel"
                className={`rounded-xl border p-3 space-y-2.5 ${
                  isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-white'
                }`}
              >
                <p className="text-[11px] opacity-75 leading-relaxed">
                  {lang === 'ar'
                    ? 'احفظ كود حسابك لنقل نقاط ELO والأوسمة والعملات والمقتنيات لأي هاتف آخر بدون تسجيل دخول.'
                    : 'Copy your portable backup code to move ELO, badges, coins & skins to any other phone with zero login.'}
                </p>
                <button
                  type="button"
                  data-testid="profile-copy-backup-btn"
                  onClick={handleCopyBackup}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {copiedBackup ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedBackup
                    ? lang === 'ar'
                      ? 'تم نسخ كود الاستعادة ✓'
                      : 'Backup Code Copied ✓'
                    : lang === 'ar'
                      ? 'نسخ كود حسابي الاحتياطي'
                      : 'Copy My Backup Code'}
                </button>

                <div className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    dir="ltr"
                    data-testid="profile-restore-input"
                    value={restoreInput}
                    onChange={(e) => {
                      setRestoreInput(e.target.value);
                      setRestoreStatus(null);
                    }}
                    placeholder="DBV1:eyJndWVzdElk..."
                    className={`flex-1 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] outline-none ${inputCls}`}
                  />
                  <button
                    type="button"
                    data-testid="profile-restore-btn"
                    disabled={!restoreInput.trim()}
                    onClick={handleRestoreCode}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {lang === 'ar' ? 'استعادة' : 'Restore'}
                  </button>
                </div>

                {restoreStatus && (
                  <div
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                      restoreStatus.ok
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                        : 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {restoreStatus.msg}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
