import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Copy,
  Check,
  Share2,
  QrCode,
  Play,
  LogOut,
  Crown,
  Smartphone,
  Eye,
  Sparkles,
  Bot,
  UserPlus,
  UserMinus,
  Users,
} from 'lucide-react';
import { CHESS_CLOCK_PRESETS, PEN_COLORS, PRESET_GRIDS, XO_MODE_PRESETS } from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import type { PublicRoomState, RoomSettings } from '../socket';
import type { TransportMode } from '../roomTransport';
import { MagneticButton, SquashSwitch, VelocitySlider } from './MicroInteractions';

interface OnlineLobbyProps {
  room: PublicRoomState;
  myPlayerId: string;
  isSpectator?: boolean;
  gameSwitchNotice?: string | null;
  lang: Lang;
  theme: BoardTheme;
  transportMode?: TransportMode;
  onUpdateProfile: (patch: { name?: string; initial?: string; color?: string }) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onAddBotPlayer?: () => void;
  onRemovePlayer?: (playerId: string) => void;
  onOpenInviteFriends?: () => void;
  onAddFriendPlayer?: (player: { guestId: string; name: string; initial: string; color: string }) => void;
  friendIds?: string[];
  outgoingRequestIds?: string[];
  onToggleSpectatorQueue?: () => void;
  onPlayBotFallback?: () => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export const OnlineLobby: React.FC<OnlineLobbyProps> = ({
  room,
  myPlayerId,
  isSpectator = false,
  gameSwitchNotice = null,
  lang,
  theme,
  transportMode = 'socket',
  onUpdateProfile,
  onUpdateSettings,
  onAddBotPlayer,
  onRemovePlayer,
  onOpenInviteFriends,
  onAddFriendPlayer,
  friendIds = [],
  outgoingRequestIds = [],
  onToggleSpectatorQueue,
  onPlayBotFallback,
  onStartGame,
  onLeaveRoom,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const me = room.players.find((p) => p.id === myPlayerId);
  const mySpec = room.spectators?.find((s) => s.id === myPlayerId);
  const isHost = Boolean(me?.isHost);

  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(() => room.players.length < 2);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [useLanUrl, setUseLanUrl] = useState(false);

  // Auto-collapse QR once a second player joins so "Start Match" sits immediately above the fold
  useEffect(() => {
    if (room.players.length >= 2) {
      setShowQr(false);
    }
  }, [room.players.length]);

  const [editName, setEditName] = useState(me?.name ?? '');
  const [editInitial, setEditInitial] = useState(me?.initial ?? '');
  const [profileWarn, setProfileWarn] = useState<string | null>(null);
  const [soloWaitSec, setSoloWaitSec] = useState(0);

  // Track solo waiting time in public Quick Match rooms so we offer an instant Bot fallback after 8s!
  useEffect(() => {
    if (!isHost || room.players.length >= 2) {
      setSoloWaitSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setSoloWaitSec((s) => Math.min(99, s + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isHost, room.players.length]);

  const otherPlayers = room.players.filter((p) => p.id !== myPlayerId);
  const takenColors = new Set(otherPlayers.map((p) => p.color));
  const takenInitials = new Set(otherPlayers.map((p) => p.initial.trim().toLowerCase()));

  useEffect(() => {
    if (me) {
      setEditName(me.name);
      setEditInitial(me.initial);
    }
  }, [me?.name, me?.initial]);

  // If opened on localhost (with Node server), fetch LAN IP so a second phone on Wi-Fi can scan the QR code!
  useEffect(() => {
    if (transportMode !== 'socket') return;
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      fetch('/api/network-info')
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { lanIps?: string[] } | null) => {
          if (data?.lanIps && data.lanIps.length > 0) {
            setLanIp(data.lanIps[0]);
            setUseLanUrl(true);
          }
        })
        .catch(() => {});
    }
  }, [transportMode]);

  const baseOrigin =
    useLanUrl && lanIp
      ? `${window.location.protocol}//${lanIp}${window.location.port ? `:${window.location.port}` : ''}`
      : window.location.origin;

  const basePath = window.location.pathname || '/';
  const inviteUrl = `${baseOrigin}${basePath}?room=${room.code}&game=${room.settings.gameType ?? 'dots'}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback
    }
  };

  const handleShare = async () => {
    const gameLabel =
      room.settings.gameType === 'chess'
        ? t.chessTitle
        : room.settings.gameType === 'xo'
          ? t.xoTitle
          : room.settings.gameType === 'snakes'
            ? t.snakesTitle
            : room.settings.gameType === 'ludo'
              ? t.ludoTitle
              : room.settings.gameType === 'uno'
              ? t.unoTitle
              : room.settings.gameType === 'rummy51'
                ? t.rummy51Title
                : t.appTitle;
    const shareText =
      lang === 'ar'
        ? `تعال العب معي «${gameLabel}»! كود الغرفة: ${room.code}`
        : `Join my ${gameLabel} room! Code: ${room.code}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: gameLabel, text: shareText, url: inviteUrl });
        return;
      } catch {
        // user cancelled
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${inviteUrl}`)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const cardCls = isChalk
    ? 'border-white/15 bg-black/20'
    : 'border-slate-300/80 bg-white/80';

  const inputCls = isChalk
    ? 'border-white/20 bg-black/30 text-white'
    : 'border-slate-300 bg-white text-slate-900';

  return (
    <div className="space-y-4">
      {/* Guest Game Switch Notice Banner */}
      {gameSwitchNotice && (
        <div
          data-testid="lobby-game-switch-banner"
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold ${
            isChalk
              ? 'border-amber-300/60 bg-amber-300/15 text-amber-100'
              : 'border-blue-300 bg-blue-50 text-blue-900'
          }`}
        >
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>{gameSwitchNotice}</span>
        </div>
      )}

      {/* Room Code & Invite Card */}
      <section className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold opacity-75">{t.roomCode}</div>
            <div
              data-testid="lobby-room-code"
              className={`font-mono text-3xl font-extrabold tracking-[0.22em] ${
                isChalk ? 'text-amber-300' : 'text-blue-600'
              }`}
            >
              {room.code}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {onOpenInviteFriends && (
              <button
                type="button"
                data-testid="lobby-invite-friends-btn"
                onClick={onOpenInviteFriends}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-violet-700 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'دعوة صديق' : 'Invite Friend'}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t.copied : t.copyLink}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              {t.shareInvite}
            </button>
            <button
              type="button"
              onClick={() => setShowQr((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition ${
                isChalk
                  ? 'border-white/20 bg-white/10 hover:bg-white/20'
                  : 'border-slate-300 bg-white hover:bg-slate-50'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              {showQr ? t.hideQr : t.showQr}
            </button>
          </div>
        </div>

        {/* Invite Link + Optional LAN IP Toggle */}
        <div
          dir="ltr"
          className={`rounded-lg border px-3 py-2 font-mono text-xs break-all ${
            isChalk ? 'border-white/15 bg-black/25 text-emerald-100' : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}
        >
          {inviteUrl}
        </div>

        {transportMode === 'firebase' && (
          <p className="text-[11px] opacity-75">{t.cloudRoomTip}</p>
        )}

        {lanIp && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-85">
            <span className="inline-flex items-center gap-1">
              <Smartphone className="h-3.5 w-3.5 text-blue-500" />
              {t.lanTip} <code dir="ltr" className="font-mono font-bold">{lanIp}</code>
            </span>
            <button
              type="button"
              onClick={() => setUseLanUrl((v) => !v)}
              className="underline font-bold"
            >
              {useLanUrl ? 'localhost' : `LAN (${lanIp})`}
            </button>
          </div>
        )}

        {showQr && (
          <div className="flex flex-col items-center justify-center rounded-xl bg-white p-4 text-slate-800 shadow-inner">
            <QRCodeSVG value={inviteUrl} size={156} level="M" includeMargin />
            <p className="mt-2 text-xs font-semibold text-slate-600 text-center">{t.qrHint}</p>
          </div>
        )}
      </section>

      {/* Players Roster */}
      <section className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-2 opacity-85">
            <span>
              {room.players.length} / {room.settings.maxPlayers} {t.playersUnit}
            </span>
            {room.players.length >= 2 && room.players.length < room.settings.maxPlayers && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                {lang === 'ar' ? 'جاهز للبدء بالعدد الحالي' : 'Ready to start now'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isHost && onAddBotPlayer && room.players.length < room.settings.maxPlayers && (
              <button
                type="button"
                data-testid="lobby-add-bot-btn"
                onClick={onAddBotPlayer}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                  isChalk
                    ? 'border-amber-300/45 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                    : 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? '+ إضافة بوت للمقعد الفارغ' : '+ Add AI Bot'}</span>
              </button>
            )}
            {room.players.length < 2 && (
              <span
                className={`animate-pulse ${isChalk ? 'text-amber-300' : 'text-amber-700'}`}
              >
                {t.waitingPlayers}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2">
          {room.players.map((p) => {
            const isMe = p.id === myPlayerId;
            const upperGid = p.guestId?.toUpperCase() ?? '';
            const isAlreadyFriend = Boolean(upperGid && friendIds.includes(upperGid));
            const isRequestPending = Boolean(upperGid && outgoingRequestIds.includes(upperGid));
            return (
              <div
                key={p.id}
                data-testid={`lobby-player-row-${p.id}`}
                className={`rounded-xl border p-3 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-lg font-bold text-white font-hand-ar"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.initial}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                        <span>{p.name}</span>
                        {p.isBot && (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] ${
                              isChalk
                                ? 'bg-violet-400/20 text-violet-200'
                                : 'bg-violet-100 text-violet-800'
                            }`}
                          >
                            <Bot className="h-3 w-3" />
                            {lang === 'ar' ? 'بوت ذكي' : 'AI Bot'}
                          </span>
                        )}
                        {p.isHost && (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] ${
                              isChalk
                                ? 'bg-amber-400/20 text-amber-200'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            <Crown className="h-3 w-3" />
                            {t.hostBadge}
                          </span>
                        )}
                        {isMe && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              isChalk
                                ? 'bg-sky-400/20 text-sky-200'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {t.youBadge}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            p.connected
                              ? isChalk
                                ? 'text-emerald-300'
                                : 'text-emerald-700'
                              : isChalk
                                ? 'text-rose-300'
                                : 'text-rose-600'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              p.connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                            }`}
                          />
                          {p.isBot
                            ? lang === 'ar'
                              ? 'جاهز دائماً'
                              : 'Always Ready'
                            : p.connected
                              ? t.onlineBadge
                              : t.offlineBadge}
                        </span>
                        {room.seriesStats?.[p.id]?.gamesPlayed ? (
                          <span className="opacity-75">
                            {room.settings.gameType === 'dots'
                              ? `• ${room.seriesStats[p.id].totalBoxes} ${t.boxesCount} (${room.seriesStats[p.id].wins} ${t.seriesWinsShort})`
                              : `• ${room.seriesStats[p.id].wins} ${t.xoWinsUnit}`}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Quick Per-Seat Actions: Add Friend or Host Remove Bot / Missing Player */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isMe && !p.isBot && p.guestId && onAddFriendPlayer && (
                      <button
                        type="button"
                        disabled={isAlreadyFriend || isRequestPending}
                        onClick={() =>
                          onAddFriendPlayer({
                            guestId: p.guestId!,
                            name: p.name,
                            initial: p.initial,
                            color: p.color,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                          isAlreadyFriend
                            ? 'bg-emerald-500/15 text-emerald-600 cursor-default'
                            : isRequestPending
                              ? 'bg-amber-500/15 text-amber-700 cursor-default'
                              : isChalk
                                ? 'bg-white/10 text-amber-200 hover:bg-white/20'
                                : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                        }`}
                      >
                        {isAlreadyFriend ? <Check className="h-3 w-3" /> : <UserPlus className="h-3 w-3" />}
                        <span>
                          {isAlreadyFriend
                            ? lang === 'ar'
                              ? 'صديق'
                              : 'Friend'
                            : isRequestPending
                              ? lang === 'ar'
                                ? 'أُرسل الطلب'
                                : 'Sent'
                              : lang === 'ar'
                                ? 'طلب صداقة'
                                : 'Add'}
                        </span>
                      </button>
                    )}
                    {isHost && !p.isHost && onRemovePlayer && (
                      <button
                        type="button"
                        data-testid={`lobby-remove-player-${p.id}`}
                        onClick={() => onRemovePlayer(p.id)}
                        title={lang === 'ar' ? 'إزالة من الغرفة' : 'Remove from room'}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300/60 bg-rose-500/10 px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <UserMinus className="h-3 w-3" />
                        <span>{lang === 'ar' ? 'إزالة' : 'Remove'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live self-customization inside lobby (with unique symbol & color conflict protection) */}
                {isMe && (
                  <div className="mt-3 space-y-2 border-t pt-2.5 border-current/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={16}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={() => {
                          if (editName.trim()) onUpdateProfile({ name: editName.trim() });
                        }}
                        className={`w-32 rounded-md border px-2 py-1 text-xs font-semibold outline-none ${inputCls}`}
                      />
                      {room.settings.gameType === 'dots' && (
                        <input
                          type="text"
                          maxLength={2}
                          value={editInitial}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditInitial(val);
                            const cleaned = val.trim();
                            if (!cleaned) return;
                            if (takenInitials.has(cleaned.toLowerCase())) {
                              setProfileWarn(t.errInitialTaken);
                              return;
                            }
                            setProfileWarn(null);
                            onUpdateProfile({ initial: cleaned });
                          }}
                          className={`w-12 rounded-md border px-1 py-1 text-center text-sm font-bold font-hand-ar outline-none ${inputCls}`}
                        />
                      )}
                      <div className="flex gap-1.5">
                        {PEN_COLORS.map((c) => {
                          const taken = takenColors.has(c.hex);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              disabled={taken}
                              title={taken ? t.colorTakenHint : lang === 'ar' ? c.nameAr : c.nameEn}
                              onClick={() => {
                                if (taken) {
                                  setProfileWarn(t.errColorTaken);
                                  return;
                                }
                                setProfileWarn(null);
                                onUpdateProfile({ color: c.hex });
                              }}
                              className={`relative h-6 w-6 rounded-full transition ${
                                p.color === c.hex
                                  ? 'ring-2 ring-offset-1 ring-blue-500 scale-110'
                                  : taken
                                    ? 'opacity-25 cursor-not-allowed'
                                    : 'opacity-80 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                      </div>
                    </div>
                    {profileWarn && (
                      <div
                        className={`text-[11px] font-semibold ${
                          isChalk ? 'text-rose-300' : 'text-rose-600'
                        }`}
                      >
                        {profileWarn}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Spectators List (if any) */}
      {room.spectators && room.spectators.length > 0 && (
        <section className={`rounded-xl border p-3.5 space-y-2 ${cardCls}`}>
          <div className="flex items-center justify-between text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              {room.spectators.length} {t.spectatorsCountLabel}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {room.spectators.map((s) => (
              <span
                key={s.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
                  isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-white'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                <span>{s.name}</span>
                {s.wantsToPlayNext && (
                  <span className="text-[10px] text-emerald-500 font-extrabold">★</span>
                )}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Host Settings Quick Tweak */}
      {isHost && (
        <section className={`rounded-xl border p-3.5 space-y-2.5 ${cardCls}`}>
          {room.settings.gameType === 'chess' ? (
            <div className="space-y-2 text-xs">
              <p className="font-semibold opacity-80">{t.chessLobbyHint}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold opacity-80">{t.chessClockLabel}</span>
                <div className="flex flex-wrap gap-1.5">
                  {CHESS_CLOCK_PRESETS.map((preset) => {
                    const cc = room.settings.chessClock ?? null;
                    const active =
                      (cc === null && preset.clock === null) ||
                      (cc !== null &&
                        preset.clock !== null &&
                        cc.initialSec === preset.clock.initialSec &&
                        cc.incrementSec === preset.clock.incrementSec);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateSettings({ chessClock: preset.clock })}
                        className={`rounded-md border px-2.5 py-1 font-semibold transition ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : isChalk
                              ? 'border-white/20 bg-white/10'
                              : 'border-slate-300 bg-white'
                        }`}
                      >
                        {lang === 'ar' ? preset.labelAr : preset.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : room.settings.gameType === 'xo' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold opacity-80">{t.xoModeLabel}</span>
              <div className="flex flex-wrap gap-1.5">
                {XO_MODE_PRESETS.map((preset) => {
                  const active = (room.settings.xoMode ?? 'classic-3') === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateSettings({ xoMode: preset.id })}
                      className={`rounded-md border px-2.5 py-1 font-semibold transition ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : isChalk
                            ? 'border-white/20 bg-white/10'
                            : 'border-slate-300 bg-white'
                      }`}
                    >
                      {lang === 'ar' ? preset.labelAr : preset.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : room.settings.gameType === 'snakes' ? (
            <div className="space-y-2.5">
              <SquashSwitch
                checked={room.settings.snakesExtraTurnOnSix ?? true}
                onChange={(v) => onUpdateSettings({ snakesExtraTurnOnSix: v })}
                label={t.snakesExtraTurnOnSixLabel}
              />
              <SquashSwitch
                checked={room.settings.snakesExactFinish ?? true}
                onChange={(v) => onUpdateSettings({ snakesExactFinish: v })}
                label={t.snakesExactFinishLabel}
              />
              {(room.settings.snakesExtraTurnOnSix ?? true) && (
                <SquashSwitch
                  checked={room.settings.snakesTripleSixPenalty ?? true}
                  onChange={(v) => onUpdateSettings({ snakesTripleSixPenalty: v })}
                  label={t.snakesTripleSixLabel}
                />
              )}
            </div>
          ) : room.settings.gameType === 'ludo' ? (
            <SquashSwitch
              testId="lobby-ludo-quick-toggle"
              checked={Boolean(room.settings.ludoQuickMode)}
              onChange={(v) => onUpdateSettings({ ludoQuickMode: v })}
              label={t.ludoQuickModeLabel}
              accent="amber"
            />
          ) : room.settings.gameType === 'uno' ? (
            <SquashSwitch
              checked={room.settings.unoAllowStacking ?? true}
              onChange={(v) => onUpdateSettings({ unoAllowStacking: v })}
              label={t.unoStackingLabel}
              accent="amber"
            />
          ) : room.settings.gameType === 'rummy51' ? (
            <p className="text-xs font-semibold opacity-80">{t.rummy51RulesHint}</p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold opacity-80">{t.gridSize}</span>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_GRIDS.map((g) => {
                  const active =
                    room.settings.boxRows === g.boxRows && room.settings.boxCols === g.boxCols;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onUpdateSettings({ boxRows: g.boxRows, boxCols: g.boxCols })}
                      className={`rounded-md border px-2.5 py-1 font-semibold transition ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : isChalk
                            ? 'border-white/20 bg-white/10'
                            : 'border-slate-300 bg-white'
                      }`}
                    >
                      {g.id}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Flexible Max Players Control inside Lobby (2 / 3 / 4 seats for 2-4P games!) */}
          {room.settings.gameType !== 'chess' && room.settings.gameType !== 'xo' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 border-current/10 text-xs">
              <span className="font-bold opacity-80">
                {lang === 'ar' ? 'عدد المقاعد بالغرفة' : 'Room Seats'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[2, 3, 4].map((cnt) => {
                  const active = (room.settings.maxPlayers || 2) === cnt;
                  const tooSmall = cnt < room.players.length;
                  return (
                    <button
                      key={`seats-${cnt}`}
                      type="button"
                      disabled={tooSmall}
                      data-testid={`lobby-max-players-${cnt}`}
                      onClick={() => onUpdateSettings({ maxPlayers: cnt })}
                      className={`rounded-md border px-2.5 py-1 font-semibold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : isChalk
                            ? 'border-white/20 bg-white/10'
                            : 'border-slate-300 bg-white'
                      }`}
                    >
                      {cnt} {lang === 'ar' ? 'لاعبين' : 'P'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mini-Tournament Quick Tweak */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 border-current/10 text-xs">
            <span className="font-bold opacity-80">{t.tournamentLabel}</span>
            <div className="flex flex-wrap gap-1.5">
              {([null, 2, 3] as (number | null)[]).map((target) => {
                const active = (room.settings.seriesTargetWins ?? null) === target;
                return (
                  <button
                    key={String(target)}
                    type="button"
                    onClick={() => onUpdateSettings({ seriesTargetWins: target })}
                    className={`rounded-md border px-2.5 py-1 font-semibold transition ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : isChalk
                          ? 'border-white/20 bg-white/10'
                          : 'border-slate-300 bg-white'
                    }`}
                  >
                    {target === null
                      ? t.tournamentOpen
                      : target === 2
                        ? t.tournamentBo3
                        : t.tournamentBo5}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Public Open Room SquashSwitch + Anti-AFK VelocitySlider */}
          <div className="space-y-3 border-t pt-2.5 border-current/10">
            <SquashSwitch
              testId="lobby-public-toggle"
              checked={Boolean(room.settings.isPublic)}
              onChange={(v) => onUpdateSettings({ isPublic: v })}
              accent="emerald"
              label={
                lang === 'ar'
                  ? '🌐 غرفة عامة مفتوحة في المباراة السريعة'
                  : '🌐 Public Open Room (Quick Match)'
              }
            />

            {(room.settings.gameType === 'uno' ||
              room.settings.gameType === 'rummy51' ||
              room.settings.gameType === 'snakes' ||
              room.settings.gameType === 'ludo') && (
              <VelocitySlider
                testId="lobby-antiafk-slider"
                isChalk={isChalk}
                label={lang === 'ar' ? '⏱ مؤقت الدور التلقائي' : '⏱ Auto-Play Turn Timer'}
                selectedIndex={[null, 15, 20, 30].indexOf(room.settings.antiAfkSeconds ?? null) < 0
                  ? 0
                  : [null, 15, 20, 30].indexOf(room.settings.antiAfkSeconds ?? null)}
                onChangeIndex={(idx) =>
                  onUpdateSettings({ antiAfkSeconds: ([null, 15, 20, 30] as (number | null)[])[idx] ?? null })
                }
                options={[
                  { value: 0, label: lang === 'ar' ? 'بدون' : 'Off' },
                  { value: 15, label: '15s' },
                  { value: 20, label: '20s' },
                  { value: 30, label: '30s' },
                ]}
              />
            )}
          </div>
        </section>
      )}

      {/* Instant AI Bot Fallback Banner when Host is waiting alone in a Public / Quick Match room */}
      {isHost && room.players.length < 2 && onPlayBotFallback && (room.settings.isPublic || soloWaitSec >= 8) && (
        <div
          data-testid="lobby-bot-fallback-banner"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            isChalk
              ? 'border-amber-300/30 bg-amber-400/10 text-amber-100'
              : 'border-blue-200 bg-blue-50/80 text-slate-800'
          }`}
        >
          <span className="font-medium">
            {soloWaitSec < 8
              ? lang === 'ar'
                ? `بانتظار خصم حقيقي (${soloWaitSec}ث) — أو ابدأ فوراً ضد الكمبيوتر`
                : `Waiting for a live player (${soloWaitSec}s) — or play vs AI now`
              : lang === 'ar'
                ? 'لم ينضم أحد بعد — العب فوراً ضد روبوت ذكي'
                : 'No live opponent yet — jump straight into an AI match'}
          </span>
          <button
            type="button"
            data-testid="lobby-play-bot-btn"
            onClick={onPlayBotFallback}
            className="micro-squash inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'العب ضد روبوت الآن' : 'Play vs AI now'}</span>
          </button>
        </div>
      )}

      {/* Lobby Controls */}
      <div className="flex gap-2">
        {isSpectator ? (
          onToggleSpectatorQueue && (
            <button
              type="button"
              data-testid="spectator-queue-btn"
              onClick={onToggleSpectatorQueue}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold text-white transition ${
                mySpec?.wantsToPlayNext
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <Eye className="h-4 w-4" />
              {mySpec?.wantsToPlayNext ? t.spectatorQueueActive : t.spectatorQueueJoin}
            </button>
          )
        ) : isHost ? (
          <MagneticButton
            type="button"
            disabled={room.players.length < 2}
            onClick={onStartGame}
            className="btn-game-primary flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm sm:text-base font-extrabold disabled:opacity-50 cursor-pointer"
          >
            <Play className="h-5 w-5" />
            {room.players.length < 2 ? t.needTwoPlayers : t.startMatch}
          </MagneticButton>
        ) : (
          <div
            className={`flex flex-1 items-center justify-center rounded-xl border px-4 py-3 text-sm font-bold ${cardCls}`}
          >
            {room.players.length >= 2 ? t.waitingHostStart : t.waitingPlayers}
          </div>
        )}

        <button
          type="button"
          onClick={onLeaveRoom}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-3 text-sm font-bold transition ${
            isChalk
              ? 'border-rose-400/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
              : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
          }`}
        >
          <LogOut className="h-4 w-4" />
          {t.leaveRoom}
        </button>
      </div>
    </div>
  );
};
