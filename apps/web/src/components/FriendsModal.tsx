import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Copy,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { GameType } from '@dots/engine';
import type { FriendRecord, GuestProfile } from '../guestProfile';
import {
  subscribeFriendsPresence,
  type IncomingFriendRequest,
  type OutgoingFriendRequest,
  type PublicFriendProfile,
  type SendFriendRequestResult,
} from '../firebaseSocial';
import { GAME_REGISTRY_MAP } from '../gameRegistry';
import type { BoardTheme, Lang } from '../i18n';

interface FriendsModalProps {
  profile: GuestProfile;
  theme: BoardTheme;
  lang: Lang;
  activeRoom?: { code: string; gameType: GameType } | null;
  incomingRequests: IncomingFriendRequest[];
  outgoingRequests: OutgoingFriendRequest[];
  socialPermissionDenied?: boolean;
  onSendFriendRequest: (
    code: string,
    hint?: { name?: string; initial?: string; color?: string },
  ) => Promise<SendFriendRequestResult>;
  onAcceptRequest: (req: IncomingFriendRequest) => Promise<boolean>;
  onDeclineOrCancelRequest: (otherGuestId: string) => Promise<boolean>;
  onUnfriend: (friendGuestId: string) => Promise<boolean>;
  onBlockPlayer: (guestId: string) => Promise<void> | void;
  onUnblockPlayer: (guestId: string) => void;
  onInviteFriend?: (friendGuestId: string) => Promise<boolean>;
  onJoinFriendRoom?: (roomCode: string, gameType: GameType) => void;
  onClose: () => void;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({
  profile,
  theme,
  lang,
  activeRoom = null,
  incomingRequests,
  outgoingRequests,
  socialPermissionDenied = false,
  onSendFriendRequest,
  onAcceptRequest,
  onDeclineOrCancelRequest,
  onUnfriend,
  onBlockPlayer,
  onUnblockPlayer,
  onInviteFriend,
  onJoinFriendRoom,
  onClose,
}) => {
  const isChalk = theme === 'chalkboard';
  const [tab, setTab] = useState<'friends' | 'requests' | 'recent'>(() =>
    incomingRequests.length > 0 && !activeRoom ? 'requests' : 'friends',
  );
  const [codeInput, setCodeInput] = useState('');
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [invitedMap, setInvitedMap] = useState<Record<string, boolean>>({});
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'unfriend' | 'block';
    guestId: string;
    name: string;
  } | null>(null);
  const [showBlocked, setShowBlocked] = useState(false);
  const [presenceMap, setPresenceMap] = useState<Record<string, PublicFriendProfile>>({});

  const friendIdsKey = useMemo(
    () =>
      profile.friends
        .map((f) => f.guestId)
        .sort()
        .join(','),
    [profile.friends],
  );

  useEffect(() => {
    const ids = friendIdsKey ? friendIdsKey.split(',') : [];
    return subscribeFriendsPresence(ids, setPresenceMap);
  }, [friendIdsKey]);

  // Clear stale request feedback automatically when switching tabs or when a friend accepts!
  useEffect(() => {
    setFeedback(null);
  }, [tab, profile.friends.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const cardSurface = isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-white';
  const friendIdSet = useMemo(() => new Set(profile.friends.map((f) => f.guestId)), [profile.friends]);
  const outgoingSet = useMemo(
    () => new Set(outgoingRequests.map((r) => r.toGuestId)),
    [outgoingRequests],
  );
  const incomingMap = useMemo(
    () => new Map(incomingRequests.map((r) => [r.fromGuestId, r])),
    [incomingRequests],
  );

  // Sort friends: In-Room -> Online -> Offline
  const sortedFriends = useMemo(() => {
    const now = Date.now();
    const score = (fr: FriendRecord) => {
      const live = presenceMap[fr.guestId];
      const online = Boolean(live?.online && now - (live.updatedAt || 0) < 10 * 60 * 1000);
      if (online && live?.inRoomCode) return 3;
      if (online) return 2;
      return 1;
    };
    return [...profile.friends].sort((a, b) => score(b) - score(a) || b.addedAt - a.addedAt);
  }, [profile.friends, presenceMap]);

  const mapReqError = (err: Extract<SendFriendRequestResult, { ok: false }>['error']): string => {
    if (err === 'INVALID_CODE') {
      return lang === 'ar'
        ? 'أدخل كود صداقة صحيحاً مثل G-A1B2C3D4'
        : 'Enter a valid Friend Code like G-A1B2C3D4';
    }
    if (err === 'SELF_ADD') {
      return lang === 'ar' ? 'لا يمكنك إرسال طلب صداقة لنفسك' : 'You cannot add yourself';
    }
    if (err === 'ALREADY_FRIENDS') {
      return lang === 'ar' ? 'أنتما أصدقاء بالفعل' : 'You are already friends';
    }
    if (err === 'ALREADY_SENT') {
      return lang === 'ar' ? 'أرسلت طلباً لهذا اللاعب مسبقاً — بانتظار موافقته' : 'Request already sent — awaiting reply';
    }
    if (err === 'BLOCKED') {
      return lang === 'ar' ? 'هذا اللاعب محظور — ألغِ الحظر أولاً' : 'This player is blocked — unblock first';
    }
    if (err === 'PERMISSION_DENIED') {
      return lang === 'ar'
        ? 'يرجى نشر قواعد database.rules.json المحدّثة في Firebase لتفعيل طلبات الصداقة'
        : 'Publish updated database.rules.json in Firebase to enable friend requests';
    }
    return lang === 'ar' ? 'تعذّر إرسال الطلب — تحقق من الاتصال' : 'Could not send request — check connection';
  };

  const handleCopyMyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.guestId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSendByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyCode('FORM');
    setFeedback(null);
    const res = await onSendFriendRequest(codeInput);
    setBusyCode(null);
    if (res.ok) {
      setCodeInput('');
      setFeedback({
        ok: true,
        text:
          res.status === 'auto_accepted'
            ? lang === 'ar'
              ? `أصبحتما أصدقاء مع ${res.targetName}`
              : `You are now friends with ${res.targetName}`
            : lang === 'ar'
              ? `تم إرسال طلب صداقة إلى ${res.targetName} — بانتظار موافقته`
              : `Friend request sent to ${res.targetName} — awaiting approval`,
      });
    } else {
      setFeedback({ ok: false, text: mapReqError(res.error) });
    }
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

  const pendingTotal = incomingRequests.length + outgoingRequests.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'الأصدقاء وطلبات الصداقة' : 'Friends & Requests'}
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
                    ? 'الأصدقاء وطلبات الصداقة'
                    : 'Friends & Requests'}
              </h2>
              <p className="text-[11px] opacity-70">
                {activeRoom
                  ? lang === 'ar'
                    ? `الغرفة الحالية: ${activeRoom.code}`
                    : `Current room: ${activeRoom.code}`
                  : lang === 'ar'
                    ? 'أرسل طلب صداقة ليوافق الطرف الآخر وادعُ أصدقاءك مباشرة'
                    : 'Send mutual friend requests & invite friends in 1 tap'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border p-1.5 cursor-pointer ${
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
              className={`font-mono text-base font-black tracking-wider ${
                isChalk ? 'text-amber-300' : 'text-blue-600'
              }`}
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

        {/* Send Friend Request Form */}
        <form onSubmit={handleSendByCode} className="flex gap-2">
          <input
            type="text"
            dir="ltr"
            data-testid="add-friend-code-input"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="G-A1B2C3D4"
            maxLength={12}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-mono font-bold uppercase outline-none ${
              isChalk
                ? 'border-white/20 bg-black/30 text-white placeholder:text-white/40'
                : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
            }`}
          />
          <button
            type="submit"
            disabled={busyCode === 'FORM'}
            data-testid="add-friend-submit-btn"
            className="btn-game-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'إرسال طلب' : 'Send Request'}</span>
          </button>
        </form>

        {socialPermissionDenied && (
          <div
            className={`rounded-xl border px-3 py-2 text-[11px] font-bold ${
              isChalk
                ? 'border-amber-300/40 bg-amber-400/15 text-amber-100'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            {lang === 'ar'
              ? 'طلبات الصداقة بانتظار نشر قواعد database.rules.json في Firebase Console'
              : 'Friend requests await publishing updated database.rules.json in Firebase Console'}
          </div>
        )}

        {feedback && (
          <div
            data-testid="friends-feedback-banner"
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

        {/* Confirmation Banner for Unfriend / Block */}
        {confirmAction && (
          <div
            data-testid="friends-confirm-banner"
            className={`rounded-xl border-2 p-3 space-y-2 text-xs ${
              confirmAction.kind === 'block'
                ? 'border-rose-400 bg-rose-500/10'
                : 'border-amber-400 bg-amber-500/10'
            }`}
          >
            <div className="font-extrabold flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
              <span>
                {confirmAction.kind === 'block'
                  ? lang === 'ar'
                    ? `حظر «${confirmAction.name}»؟ لن يتمكن من إرسال طلبات أو دعوات لك.`
                    : `Block ${confirmAction.name}? They won't be able to send requests or invites.`
                  : lang === 'ar'
                    ? `إزالة «${confirmAction.name}» من قائمة الأصدقاء؟`
                    : `Remove ${confirmAction.name} from your friends?`}
              </span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                  isChalk ? 'border-white/20 hover:bg-white/10' : 'border-slate-300 bg-white'
                }`}
              >
                {lang === 'ar' ? 'تراجع' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="friends-confirm-execute-btn"
                onClick={async () => {
                  const act = confirmAction;
                  setConfirmAction(null);
                  if (act.kind === 'block') {
                    await onBlockPlayer(act.guestId);
                  } else {
                    await onUnfriend(act.guestId);
                  }
                }}
                className="rounded-lg bg-rose-600 px-3 py-1 font-extrabold text-white hover:bg-rose-700 cursor-pointer"
              >
                {confirmAction.kind === 'block'
                  ? lang === 'ar'
                    ? 'تأكيد الحظر'
                    : 'Confirm Block'
                  : lang === 'ar'
                    ? 'تأكيد الإزالة'
                    : 'Confirm Remove'}
              </button>
            </div>
          </div>
        )}

        {/* 3 Primary Tabs: Friends | Requests (with live badge!) | Recent */}
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-current/10 p-1 text-[11px] sm:text-xs font-extrabold">
          <button
            type="button"
            data-testid="friends-tab-list"
            onClick={() => setTab('friends')}
            className={`rounded-lg py-1.5 cursor-pointer transition ${
              tab === 'friends' ? 'bg-blue-600 text-white' : 'opacity-70 hover:opacity-100'
            }`}
          >
            {lang === 'ar' ? `أصدقائي (${profile.friends.length})` : `Friends (${profile.friends.length})`}
          </button>
          <button
            type="button"
            data-testid="friends-tab-requests"
            onClick={() => setTab('requests')}
            className={`relative rounded-lg py-1.5 cursor-pointer transition inline-flex items-center justify-center gap-1 ${
              tab === 'requests' ? 'bg-blue-600 text-white' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <span>{lang === 'ar' ? 'الطلبات' : 'Requests'}</span>
            {pendingTotal > 0 && (
              <span
                data-testid="friends-requests-badge"
                className={`rounded-full px-1.5 text-[10px] font-black ${
                  incomingRequests.length > 0
                    ? 'bg-rose-600 text-white'
                    : tab === 'requests'
                      ? 'bg-white/25 text-white'
                      : 'bg-slate-500/20'
                }`}
              >
                {pendingTotal}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="friends-tab-recent"
            onClick={() => setTab('recent')}
            className={`rounded-lg py-1.5 cursor-pointer transition ${
              tab === 'recent' ? 'bg-blue-600 text-white' : 'opacity-70 hover:opacity-100'
            }`}
          >
            {lang === 'ar' ? `لعبت معهم (${profile.recentPlayers.length})` : `Recent (${profile.recentPlayers.length})`}
          </button>
        </div>

        {/* TAB 1: MUTUAL FRIENDS LIST */}
        {tab === 'friends' && (
          sortedFriends.length === 0 ? (
            <div className={`rounded-xl border p-5 text-center text-xs opacity-75 ${cardSurface}`}>
              {lang === 'ar'
                ? 'لا يوجد أصدقاء بعد — شارك كودك أو أرسل طلب صداقة ليوافق صديقك وتظهران لبعضكما'
                : 'No friends yet — share your code or send a friend request to connect'}
            </div>
          ) : (
            <div className="space-y-2">
              {sortedFriends.map((fr) => {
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

                    <div className="flex items-center gap-1 shrink-0">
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
                        onClick={() =>
                          setConfirmAction({ kind: 'unfriend', guestId: fr.guestId, name: liveName })
                        }
                        title={lang === 'ar' ? 'إلغاء الصداقة' : 'Unfriend'}
                        className="rounded-lg p-1.5 opacity-65 hover:opacity-100 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({ kind: 'block', guestId: fr.guestId, name: liveName })
                        }
                        title={lang === 'ar' ? 'حظر' : 'Block'}
                        className="rounded-lg p-1.5 opacity-65 hover:opacity-100 hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                      >
                        <Ban className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* TAB 2: INCOMING & OUTGOING FRIEND REQUESTS */}
        {tab === 'requests' && (
          <div className="space-y-3">
            {/* Incoming */}
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold opacity-75">
                {lang === 'ar'
                  ? `طلبات واردة (${incomingRequests.length})`
                  : `Incoming Requests (${incomingRequests.length})`}
              </div>
              {incomingRequests.length === 0 ? (
                <div className={`rounded-xl border p-3.5 text-center text-xs opacity-70 ${cardSurface}`}>
                  {lang === 'ar' ? 'لا توجد طلبات صداقة واردة حالياً' : 'No incoming friend requests'}
                </div>
              ) : (
                incomingRequests.map((req) => (
                  <div
                    key={req.fromGuestId}
                    data-testid={`incoming-req-${req.fromGuestId}`}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${cardSurface}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white font-hand-ar"
                        style={{ backgroundColor: req.fromColor }}
                      >
                        {req.fromInitial}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{req.fromName}</div>
                        <code dir="ltr" className="font-mono text-[10px] opacity-65">
                          {req.fromGuestId}
                        </code>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-testid={`accept-req-${req.fromGuestId}`}
                        disabled={busyCode === req.fromGuestId}
                        onClick={async () => {
                          setBusyCode(req.fromGuestId);
                          await onAcceptRequest(req);
                          setBusyCode(null);
                        }}
                        className="btn-game-success inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{lang === 'ar' ? 'قبول' : 'Accept'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`decline-req-${req.fromGuestId}`}
                        disabled={busyCode === req.fromGuestId}
                        onClick={async () => {
                          setBusyCode(req.fromGuestId);
                          await onDeclineOrCancelRequest(req.fromGuestId);
                          setBusyCode(null);
                        }}
                        className="rounded-lg border border-rose-300/60 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                      >
                        {lang === 'ar' ? 'رفض' : 'Decline'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Outgoing */}
            <div className="space-y-2 border-t pt-3 border-current/10">
              <div className="text-[11px] font-extrabold opacity-75">
                {lang === 'ar'
                  ? `طلبات أرسلتها (${outgoingRequests.length})`
                  : `Sent Requests (${outgoingRequests.length})`}
              </div>
              {outgoingRequests.length === 0 ? (
                <div className={`rounded-xl border p-3.5 text-center text-xs opacity-70 ${cardSurface}`}>
                  {lang === 'ar' ? 'لا توجد طلبات معلّقة أرسلتها' : 'No pending sent requests'}
                </div>
              ) : (
                outgoingRequests.map((req) => (
                  <div
                    key={req.toGuestId}
                    data-testid={`outgoing-req-${req.toGuestId}`}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${cardSurface}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white font-hand-ar"
                        style={{ backgroundColor: req.toColor }}
                      >
                        {req.toInitial}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{req.toName}</div>
                        <div className="text-[10px] opacity-65">
                          <code dir="ltr" className="font-mono">{req.toGuestId}</code> •{' '}
                          {lang === 'ar' ? 'بانتظار الموافقة' : 'Pending'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`cancel-req-${req.toGuestId}`}
                      onClick={() => onDeclineOrCancelRequest(req.toGuestId)}
                      className="rounded-lg border border-current/20 px-2.5 py-1 text-[11px] font-bold opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      {lang === 'ar' ? 'إلغاء الطلب' : 'Cancel'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: RECENT PLAYERS */}
        {tab === 'recent' && (
          profile.recentPlayers.length === 0 ? (
            <div className={`rounded-xl border p-5 text-center text-xs opacity-75 ${cardSurface}`}>
              <Clock className="h-5 w-5 mx-auto mb-1.5 opacity-60" />
              {lang === 'ar'
                ? 'اللاعبون الذين تلعب معهم أونلاين سيظهرون هنا لإرسال طلب صداقة بضغطة واحدة'
                : 'Players you match with online appear here so you can send a request in 1 tap'}
            </div>
          ) : (
            <div className="space-y-2">
              {profile.recentPlayers.map((rp) => {
                const isFriend = friendIdSet.has(rp.guestId);
                const isSent = outgoingSet.has(rp.guestId);
                const hasIncoming = incomingMap.get(rp.guestId);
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
                    {isFriend ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-extrabold text-emerald-600">
                        <UserCheck className="h-3.5 w-3.5" />
                        {lang === 'ar' ? 'صديق' : 'Friend'}
                      </span>
                    ) : hasIncoming ? (
                      <button
                        type="button"
                        onClick={() => onAcceptRequest(hasIncoming)}
                        className="btn-game-success rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer"
                      >
                        {lang === 'ar' ? 'قبول الطلب' : 'Accept'}
                      </button>
                    ) : isSent ? (
                      <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                        {lang === 'ar' ? 'بانتظار الموافقة' : 'Sent'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await onSendFriendRequest(rp.guestId, rp);
                          if (!res.ok) setFeedback({ ok: false, text: mapReqError(res.error) });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <UserPlus className="h-3 w-3" />
                        <span>{lang === 'ar' ? 'طلب صداقة' : 'Add'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* Quiet Blocked Users Footer Drawer */}
        {profile.blockedIds.length > 0 && (
          <div className="border-t pt-2.5 border-current/10 space-y-2">
            <button
              type="button"
              onClick={() => setShowBlocked((v) => !v)}
              className="text-[11px] font-bold opacity-65 hover:opacity-100 cursor-pointer"
            >
              {lang === 'ar'
                ? `قائمة المحظورين (${profile.blockedIds.length}) ${showBlocked ? '▴' : '▾'}`
                : `Blocked users (${profile.blockedIds.length}) ${showBlocked ? '▴' : '▾'}`}
            </button>
            {showBlocked && (
              <div className="space-y-1.5">
                {profile.blockedIds.map((gid) => (
                  <div
                    key={gid}
                    className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between text-xs ${cardSurface}`}
                  >
                    <code dir="ltr" className="font-mono font-bold">{gid}</code>
                    <button
                      type="button"
                      onClick={() => onUnblockPlayer(gid)}
                      className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      {lang === 'ar' ? 'إلغاء الحظر' : 'Unblock'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
