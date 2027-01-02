import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Globe, LogIn, RefreshCw, Trophy, Users, WifiOff, X, Zap } from 'lucide-react';
import { getRankTier, type GameType } from '@dots/engine';
import {
  fetchLeaderboard,
  getCurrentWeekKey,
  type LeaderboardEntry,
  type PublicRoomListing,
} from '../firebaseLeaderboard';
import { getAvatarFrameRingClass, type GuestProfile } from '../guestProfile';
import { GAME_REGISTRY } from '../gameRegistry';
import type { BoardTheme, Lang } from '../i18n';
import {
  ElasticTabs,
  MorphProgressButton,
  ShimmerListSkeleton,
  SquashSwitch,
} from './MicroInteractions';

interface LeaderboardModalProps {
  profile: GuestProfile;
  theme: BoardTheme;
  lang: Lang;
  initialTab?: 'quickmatch' | 'leaderboard';
  initialGame?: GameType;
  serverConnected: boolean;
  publicRooms: PublicRoomListing[];
  quickMatchBusy?: boolean;
  onToggleLeaderboardOptIn?: (enabled: boolean) => Promise<void> | void;
  onQuickMatch: (gameType: GameType) => void;
  onJoinPublicRoom: (code: string, gameType: GameType) => void;
  onClose: () => void;
}

const GAME_OPTIONS = GAME_REGISTRY.map((g) => ({
  id: g.id,
  icon: g.emoji,
  ar: g.shortAr,
  en: g.shortEn,
}));

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  profile,
  theme,
  lang,
  initialTab = 'quickmatch',
  initialGame = 'dots',
  serverConnected,
  publicRooms,
  quickMatchBusy = false,
  onToggleLeaderboardOptIn,
  onQuickMatch,
  onJoinPublicRoom,
  onClose,
}) => {
  const isChalk = theme === 'chalkboard';
  const [tab, setTab] = useState<'quickmatch' | 'leaderboard'>(initialTab);
  const [selectedGame, setSelectedGame] = useState<GameType>(initialGame);
  const [scope, setScope] = useState<'weekly' | 'global'>('weekly');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadBoard = async (g: GameType, s: 'weekly' | 'global') => {
    setLoading(true);
    const res = await fetchLeaderboard(g, s, 25);
    setEntries(res.entries);
    setPermissionDenied(Boolean(res.permissionDenied));
    setLoading(false);
  };

  useEffect(() => {
    if (tab === 'leaderboard' && serverConnected) {
      loadBoard(selectedGame, scope);
    }
  }, [tab, selectedGame, scope, serverConnected]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const cardSurface = isChalk
    ? 'border-white/15 bg-black/25'
    : 'border-slate-200 bg-white';

  const matchingRooms = publicRooms.filter((r) => r.gameType === selectedGame);
  const otherRooms = publicRooms.filter((r) => r.gameType !== selectedGame);
  const orderedRooms = [...matchingRooms, ...otherRooms];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'المباراة السريعة والصدارة' : 'Quick Match & Leaderboard'}
      data-testid="leaderboard-quickmatch-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3.5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-4 ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-3 border-current/10">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow">
              {tab === 'quickmatch' ? <Zap className="h-5 w-5" /> : <Trophy className="h-5 w-5" />}
            </span>
            <div>
              <h2 className="text-base font-extrabold">
                {tab === 'quickmatch'
                  ? lang === 'ar'
                    ? 'مباراة سريعة والغرف المفتوحة'
                    : 'Quick Match & Public Rooms'
                  : lang === 'ar'
                    ? 'لوحة الصدارة العالمية'
                    : 'Global & Weekly Leaderboard'}
              </h2>
              <p className="text-[11px] opacity-70">
                {tab === 'quickmatch'
                  ? lang === 'ar'
                    ? 'انضم لغرفة عامة أو افتح غرفة فورية ينضم لها الآخرون'
                    : 'Join an open room or auto-match with players worldwide'
                  : lang === 'ar'
                    ? `موسم ${getCurrentWeekKey()} • التصنيف حسب نقاط ELO`
                    : `Season ${getCurrentWeekKey()} • Ranked by ELO`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`rounded-lg border p-1.5 cursor-pointer ${
              isChalk
                ? 'border-white/20 bg-white/10 hover:bg-white/20'
                : 'border-slate-300 bg-white hover:bg-slate-100'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Elastic Sliding Tab Switcher */}
        <ElasticTabs
          isChalk={isChalk}
          activeId={tab}
          onChange={setTab}
          items={[
            {
              id: 'quickmatch',
              label: lang === 'ar' ? 'مباراة سريعة' : 'Quick Match',
              icon: <Zap className="h-3.5 w-3.5" />,
              badge: publicRooms.length,
              testId: 'tab-quickmatch',
            },
            {
              id: 'leaderboard',
              label: lang === 'ar' ? 'لوحة الصدارة' : 'Leaderboard',
              icon: <Trophy className="h-3.5 w-3.5" />,
              testId: 'tab-leaderboard',
            },
          ]}
        />

        {/* Game Selector Pills */}
        <div className="flex flex-wrap gap-1.5">
          {GAME_OPTIONS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGame(g.id)}
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                selectedGame === g.id
                  ? isChalk
                    ? 'border-amber-300 bg-amber-300/20 text-amber-200'
                    : 'border-blue-600 bg-blue-50 text-blue-700'
                  : isChalk
                    ? 'border-white/15 bg-black/20 text-white/75 hover:text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {g.icon} {lang === 'ar' ? g.ar : g.en}
            </button>
          ))}
        </div>

        {!serverConnected ? (
          <div className={`rounded-2xl border p-6 text-center space-y-2 ${cardSurface}`}>
            <WifiOff className="h-8 w-8 mx-auto text-amber-500" />
            <div className="text-sm font-extrabold">
              {lang === 'ar' ? 'أنت غير متصل بالإنترنت حالياً' : 'You are currently offline'}
            </div>
            <p className="text-xs opacity-75">
              {lang === 'ar'
                ? 'المباراة السريعة ولوحة الصدارة تحتاج اتصالاً بالإنترنت. يمكنك الاستمرار باللعب ضد الروبوتات بدون نت!'
                : 'Quick Match & Leaderboards require an internet connection. Offline Robot AI games still work anytime!'}
            </p>
          </div>
        ) : tab === 'quickmatch' ? (
          /* TAB 1: QUICK MATCH + LIVE PUBLIC ROOMS */
          <div className="space-y-3.5">
            <MorphProgressButton
              testId="quickmatch-go-btn"
              loading={quickMatchBusy}
              onClick={() => onQuickMatch(selectedGame)}
              icon={<Zap className="h-4 w-4" />}
              label={
                lang === 'ar'
                  ? `العب الآن — ${GAME_OPTIONS.find((x) => x.id === selectedGame)?.ar}`
                  : `Play Now — ${GAME_OPTIONS.find((x) => x.id === selectedGame)?.en}`
              }
              loadingLabel={lang === 'ar' ? 'جاري البحث عن غرفة...' : 'Finding match...'}
            />

            <p className="text-[11px] opacity-70 text-center">
              {lang === 'ar'
                ? 'تلقائياً ينقلك لأقرب غرفة مفتوحة أو ينشئ غرفة عامة بمؤقت دور 20 ثانية (ضد التوقف).'
                : 'Automatically joins an open lobby or opens a public room with a 20s Anti-AFK turn timer.'}
            </p>

            {/* Open Public Rooms List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold opacity-80">
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-emerald-500" />
                  {lang === 'ar' ? 'الغرف العامة المتاحة الآن' : 'Live Open Public Rooms'}
                </span>
                <span className="tabular-nums opacity-70">{orderedRooms.length}</span>
              </div>

              {orderedRooms.length === 0 ? (
                <div className={`rounded-xl border p-4 text-center text-xs opacity-75 ${cardSurface}`}>
                  {lang === 'ar'
                    ? 'لا توجد غرف عامة منتظرة الآن — اضغط «العب الآن» أعلاه لفتح أول غرفة فوراً!'
                    : 'No open public lobbies right now — tap Play Now above to host the first one!'}
                </div>
              ) : (
                <div className="space-y-2">
                  {orderedRooms.map((rm) => {
                    const gInfo = GAME_OPTIONS.find((x) => x.id === rm.gameType);
                    return (
                      <div
                        key={rm.code}
                        data-testid={`public-room-row-${rm.code}`}
                        className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${cardSurface}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white"
                            style={{ backgroundColor: rm.hostColor || '#2563EB' }}
                          >
                            {rm.hostInitial || '★'}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold">
                              <span className="truncate">{rm.hostName}</span>
                              <span className="rounded-md bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-black text-blue-600 dark:text-blue-300">
                                {gInfo?.icon} {lang === 'ar' ? gInfo?.ar : gInfo?.en}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] opacity-70 mt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <Users className="h-3 w-3" />
                                {rm.playerCount}/{rm.maxPlayers}
                              </span>
                              <code className="font-mono font-bold">{rm.code}</code>
                              {rm.antiAfkSeconds && <span>⏱ {rm.antiAfkSeconds}s</span>}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onJoinPublicRoom(rm.code, rm.gameType)}
                          className="btn-game-success inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          {lang === 'ar' ? 'انضم' : 'Join'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* TAB 2: WEEKLY / GLOBAL LEADERBOARD */
          <div className="space-y-3">
            {/* Opt-In Privacy Consent Banner (Names stay hidden until player explicitly consents!) */}
            {onToggleLeaderboardOptIn && (
              <div
                data-testid="leaderboard-privacy-box"
                className={`rounded-xl border p-3 space-y-2 ${
                  profile.showOnLeaderboard
                    ? isChalk
                      ? 'border-emerald-400/40 bg-emerald-500/10'
                      : 'border-emerald-200 bg-emerald-50/75'
                    : cardSurface
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {profile.showOnLeaderboard ? (
                      <Eye className="h-4 w-4 mt-0.5 shrink-0 text-emerald-500" />
                    ) : (
                      <EyeOff className="h-4 w-4 mt-0.5 shrink-0 opacity-65" />
                    )}
                    <div className="text-[11px] leading-snug">
                      <div className="font-extrabold">
                        {profile.showOnLeaderboard
                          ? lang === 'ar'
                            ? 'اسمك ظاهر في لوحة الصدارة'
                            : 'Your name is visible on leaderboards'
                          : lang === 'ar'
                            ? 'اسمك مخفي عن لوحة الصدارة'
                            : 'Your name is hidden from leaderboards'}
                      </div>
                      <p className="opacity-70 mt-0.5">
                        {lang === 'ar'
                          ? 'لا نعرض اسم أي لاعب إلا بموافقته — يمكنك الإظهار أو الإخفاء في أي لحظة'
                          : 'Names are hidden by default — opt in anytime and turn off whenever you want'}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0" data-testid="leaderboard-optin-toggle">
                    <SquashSwitch
                      checked={Boolean(profile.showOnLeaderboard)}
                      onChange={async (checked) => {
                        await onToggleLeaderboardOptIn(checked);
                        if (serverConnected) {
                          loadBoard(selectedGame, scope);
                        }
                      }}
                      label=""
                      accent="emerald"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-current/15 overflow-hidden text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setScope('weekly')}
                  className={`px-3 py-1.5 cursor-pointer ${
                    scope === 'weekly'
                      ? 'bg-blue-600 text-white'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {lang === 'ar' ? 'هذا الأسبوع' : 'Weekly'}
                </button>
                <button
                  type="button"
                  onClick={() => setScope('global')}
                  className={`px-3 py-1.5 cursor-pointer ${
                    scope === 'global'
                      ? 'bg-blue-600 text-white'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {lang === 'ar' ? 'العالمي' : 'All-Time'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => loadBoard(selectedGame, scope)}
                className="inline-flex items-center gap-1 text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                {lang === 'ar' ? 'تحديث' : 'Refresh'}
              </button>
            </div>

            {loading ? (
              <ShimmerListSkeleton rows={4} isChalk={isChalk} />
            ) : permissionDenied ? (
              <div className={`animate-content-reveal rounded-xl border p-5 text-center text-xs leading-relaxed opacity-85 ${cardSurface}`}>
                {lang === 'ar'
                  ? 'لوحة الصدارة العالمية قيد التفعيل على السيرفر — تُحفظ نقاطك ورتبتك محلياً وتُرفع تلقائياً فور التفعيل'
                  : 'Global leaderboard is awaiting server rules activation — your ELO is saved locally'}
              </div>
            ) : entries.length === 0 ? (
              <div className={`animate-content-reveal rounded-xl border p-6 text-center text-xs opacity-75 ${cardSurface}`}>
                {lang === 'ar'
                  ? 'لا توجد نتائج بعد — أكمل أول مباراة لتتصدر! 🏆'
                  : 'No scores yet — finish a match to take #1! 🏆'}
              </div>
            ) : (
              <div className="animate-content-reveal space-y-1.5">
                {entries.map((entry, idx) => {
                  const isMe = entry.guestId === profile.guestId;
                  const rankBadge = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  const tier = getRankTier(entry.elo);
                  return (
                    <div
                      key={`${entry.guestId}_${idx}`}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                        isMe
                          ? isChalk
                            ? 'border-amber-300 bg-amber-300/15'
                            : 'border-blue-500 bg-blue-50'
                          : cardSurface
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 text-center text-sm font-black tabular-nums">
                          {rankBadge}
                        </span>
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white ${getAvatarFrameRingClass(entry.frame)}`}
                          style={{ backgroundColor: entry.color }}
                        >
                          {entry.initial}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-extrabold truncate">
                            <span className="truncate">{entry.name}</span>
                            {isMe && (
                              <span className="rounded-full bg-blue-600 px-1.5 py-0.2 text-[9px] text-white">
                                {lang === 'ar' ? 'أنت' : 'You'}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] opacity-70 tabular-nums">
                            {entry.wins} {lang === 'ar' ? 'فوز' : 'W'} / {entry.played}{' '}
                            {lang === 'ar' ? 'مباراة' : 'G'}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-lg px-2 py-1 text-xs font-black tabular-nums ${
                          isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {tier.icon} {entry.elo}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
