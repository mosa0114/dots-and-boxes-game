import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { GameType } from '@dots/engine';
import type { FriendRecord, GuestProfile } from '../guestProfile';
import {
  lookupFriendByCode,
  normalizeFriendCode,
  subscribeFriendsPresence,
  type PublicFriendProfile,
} from '../firebaseSocial';
import { GAME_REGISTRY_MAP } from '../gameRegistry';
import type { BoardTheme, Lang } from '../i18n';

interface FriendsModalProps {
  profile: GuestProfile;
  theme: BoardTheme;
  lang: Lang;
  activeRoom?: { code: string; gameType: GameType } | null;
  onAddFriend: (friend: Omit<FriendRecord, 'addedAt'>) => void;
  onRemoveFriend: (guestId: string) => void;
  onInviteFriend?: (friendGuestId: string) => Promise<boolean>;
  onJoinFriendRoom?: (roomCode: string, gameType: GameType) => void;
  onClose: () => void;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({
  profile,
  theme,
  lang,
  activeRoom = null,
  onAddFriend,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
  onClose,
}) => {
  const isChalk = theme === 'chalkboard';
  const [tab, setTab] = useState<'friends' | 'recent'>('friends');
  const [codeInput, setCodeInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [invitedMap, setInvitedMap] = useState<Record<string, boolean>>({});
  const [presenceMap, setPresenceMap] = useState<Record<string, PublicFriendProfile>>({});

  useEffect(() => {
    const ids = profile.friends.map((f) => f.guestId);
    return subscribeFriendsPresence(ids, setPresenceMap);
  }, [profile.friends]);

  const cardSurface = isChalk
    ? 'border-white/15 bg-black/25'
    : 'border-slate-200 bg-white';

  const handleCopyMyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.guestId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleAddByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const gid = normalizeFriendCode(codeInput);
    if (!gid) {
      setFeedback({
        ok: false,
        text: lang === 'ar' ? 'أدخل كود صداقة صحيحاً مثل G-A1B2C3' : 'Enter a valid Friend Code like G-A1B2C3',
      });
      return;
    }
    if (gid === profile.guestId) {
      setFeedback({
        ok: false,
        text: lang === 'ar' ? 'لا يمكنك إضافة نفسك كصديق' : 'You cannot add yourself',
      });
      return;
    }
    setLookupBusy(true);
    setFeedback(null);
    const live = await lookupFriendByCode(gid);
    onAddFriend({
      guestId: gid,
      name: live?.name || gid,
      initial: live?.initial || '★',
      color: live?.color || '#2563EB',
    });
    setCodeInput('');
    setLookupBusy(false);
    setFeedback({
      ok: true,
      text: live
        ? lang === 'ar'
          ? `تمت إضافة ${live.name} إلى أصدقائك`
          : `Added ${live.name} to your friends`
        : lang === 'ar'
          ? `تم حفظ ${gid} في قائمة أصدقائك`
          : `Saved ${gid} to your friends list`,
    });
  };

  const handleSendInvite = async (gid: string) => {
    if (!onInviteFriend) return;
    const ok = await onInviteFriend(gid);
    if (ok) {
      setInvitedMap((prev) => ({ ...prev, [gid]: true }));
      window.setTimeout(() => {
        setInvitedMap((prev) => ({ ...prev, [gid]: false }));
      }, 4000);
    } else {
      setFeedback({
        ok: false,
        text: lang === 'ar' ? 'تعذّر إرسال الدعوة — تأكد من الاتصال' : 'Could not send invite — check connection',
      });
    }
  };

  const friendIdSet = new Set(profile.friends.map((f) => f.guestId));

  return (
    <div
      data-testid="friends-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3.5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-md max-h-[86dvh] overflow-y-auto rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-4 ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-3 border-current/10">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold">
                {activeRoom
                  ? lang === 'ar'
                    ? 'دعوة الأصدقاء للغرفة'
                    : 'Invite Friends to Room'
                  : lang === 'ar'
                    ? 'الأصدقاء والدعوات'
                    : 'Friends & Direct Invites'}
              </h2>
              <p className="text-[11px] opacity-70">
                {activeRoom
                  ? lang === 'ar'
                    ? `الغرفة الحالية: ${activeRoom.code}`
                    : `Current room: ${activeRoom.code}`
                  : lang === 'ar'
                    ? 'أضف أصدقاءك بكودهم وادعهم بضغطة واحدة'
                    : 'Add friends by code & invite them in 1 tap'}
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

        {/* My Friend Code Strip */}
        <div className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${cardSurface}`}>
          <div className="min-w-0">
            <div className="text-[11px] font-bold opacity-70">
              {lang === 'ar' ? 'كود الصداقة الخاص بك' : 'Your Friend Code'}
            </div>
            <code
              dir="ltr"
              data-testid="my-friend-code"
              className="font-mono text-base font-black tracking-wider text-blue-600 dark:text-amber-300"
            >
              {profile.guestId}
            </code>
          </div>
          <button
            type="button"
            onClick={handleCopyMyCode}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
          >
            {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedId ? (lang === 'ar' ? 'نُسخ' : 'Copied') : (lang === 'ar' ? 'نسخ' : 'Copy')}</span>
          </button>
        </div>

        {/* Add Friend Form */}
        <form onSubmit={handleAddByCode} className="flex gap-2">
          <input
            type="text"
            dir="ltr"
            data-testid="add-friend-code-input"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="G-A1B2C3"
            maxLength={10}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-mono font-bold uppercase outline-none ${
              isChalk
                ? 'border-white/20 bg-black/30 text-white placeholder:text-white/40'
                : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
            }`}
          />
          <button
            type="submit"
            disabled={lookupBusy}
            data-testid="add-friend-submit-btn"
            className="btn-game-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'إضافة' : 'Add'}</span>
          </button>
        </form>

        {feedback && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
              feedback.ok
                ? isChalk
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : isChalk
                  ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Tabs: My Friends vs Recent Opponents */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-current/10 p-1 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`rounded-lg py-1.5 cursor-pointer transition ${
              tab === 'friends'
                ? 'bg-blue-600 text-white'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            {lang === 'ar' ? `أصدقائي (${profile.friends.length})` : `Friends (${profile.friends.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('recent')}
            className={`rounded-lg py-1.5 cursor-pointer transition ${
              tab === 'recent'
                ? 'bg-blue-600 text-white'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            {lang === 'ar'
              ? `لعبت معهم (${profile.recentPlayers.length})`
              : `Recent (${profile.recentPlayers.length})`}
          </button>
        </div>

        {/* Tab Content */}
        {tab === 'friends' ? (
          profile.friends.length === 0 ? (
            <div className={`rounded-xl border p-5 text-center text-xs opacity-75 ${cardSurface}`}>
              {lang === 'ar'
                ? 'لا يوجد أصدقاء بعد — شارك كودك أو أضف صديقاً بكوده أو من داخل أي غرفة'
                : 'No friends yet — share your code or add friends from any room'}
            </div>
          ) : (
            <div className="space-y-2">
              {profile.friends.map((fr) => {
                const live = presenceMap[fr.guestId];
                const isOnline = Boolean(live?.online && Date.now() - (live.updatedAt || 0) < 10 * 60 * 1000);
                const liveName = live?.name || fr.name;
                const liveColor = live?.color || fr.color;
                const liveInitial = live?.initial || fr.initial;
                const friendRoom = isOnline && live?.inRoomCode ? live.inRoomCode : null;
                const friendGame = live?.inGameType ?? 'dots';
                const invited = Boolean(invitedMap[fr.guestId]);

                return (
                  <div
                    key={fr.guestId}
                    data-testid={`friend-row-${fr.guestId}`}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${cardSurface}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold text-white font-hand-ar"
                          style={{ backgroundColor: liveColor }}
                        >
                          {liveInitial}
                        </span>
                        <span
                          className={`absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-white ${
                            isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{liveName}</div>
                        <div className="text-[10px] opacity-70 flex items-center gap-1.5">
                          <code dir="ltr" className="font-mono">{fr.guestId}</code>
                          <span>•</span>
                          <span className={isOnline ? 'text-emerald-600 font-bold' : ''}>
                            {friendRoom
                              ? lang === 'ar'
                                ? `في غرفة ${GAME_REGISTRY_MAP[friendGame]?.shortAr ?? ''}`
                                : `In ${GAME_REGISTRY_MAP[friendGame]?.shortEn ?? ''} room`
                              : isOnline
                                ? lang === 'ar'
                                  ? 'متصل الآن'
                                  : 'Online'
                                : lang === 'ar'
                                  ? 'غير متصل'
                                  : 'Offline'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeRoom && onInviteFriend && (
                        <button
                          type="button"
                          data-testid={`invite-friend-${fr.guestId}`}
                          disabled={invited}
                          onClick={() => handleSendInvite(fr.guestId)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold text-white transition cursor-pointer ${
                            invited
                              ? 'bg-emerald-600 opacity-90'
                              : 'bg-blue-600 hover:bg-blue-700'
                          }`}
                        >
                          {invited ? <Check className="h-3 w-3" /> : <Send className="h-3 w-3" />}
                          <span>
                            {invited
                              ? lang === 'ar'
                                ? 'أُرسلت'
                                : 'Sent'
                              : lang === 'ar'
                                ? 'دعوة'
                                : 'Invite'}
                          </span>
                        </button>
                      )}
                      {!activeRoom && friendRoom && onJoinFriendRoom && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onJoinFriendRoom(friendRoom, friendGame);
                          }}
                          className="btn-game-success rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer"
                        >
                          {lang === 'ar' ? 'انضم' : 'Join'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveFriend(fr.guestId)}
                        aria-label={lang === 'ar' ? 'حذف صديق' : 'Remove friend'}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : profile.recentPlayers.length === 0 ? (
          <div className={`rounded-xl border p-5 text-center text-xs opacity-75 ${cardSurface}`}>
            <Clock className="h-5 w-5 mx-auto mb-1.5 opacity-60" />
            {lang === 'ar'
              ? 'اللاعبون الذين تلعب معهم أونلاين سيظهرون هنا لإضافتهم بضغطة واحدة'
              : 'Players you match with online appear here so you can add them in 1 tap'}
          </div>
        ) : (
          <div className="space-y-2">
            {profile.recentPlayers.map((rp) => {
              const already = friendIdSet.has(rp.guestId);
              return (
                <div
                  key={rp.guestId}
                  className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${cardSurface}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold text-white font-hand-ar"
                      style={{ backgroundColor: rp.color }}
                    >
                      {rp.initial}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">{rp.name}</div>
                      <code dir="ltr" className="font-mono text-[10px] opacity-65">
                        {rp.guestId}
                      </code>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={already}
                    onClick={() => onAddFriend(rp)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                      already
                        ? 'bg-emerald-500/15 text-emerald-600 cursor-default'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {already ? <Check className="h-3 w-3" /> : <UserPlus className="h-3 w-3" />}
                    <span>
                      {already
                        ? lang === 'ar'
                          ? 'صديق'
                          : 'Added'
                        : lang === 'ar'
                          ? 'إضافة'
                          : 'Add'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
