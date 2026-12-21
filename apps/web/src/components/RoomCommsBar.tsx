import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Headphones,
  VolumeX,
  MessageCircle,
  Send,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { ChatMessage } from '../socket';
import type { VoiceStateSnapshot } from '../voiceChat';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface RoomCommsBarProps {
  lang: Lang;
  theme: BoardTheme;
  myPlayerId: string;
  messages: ChatMessage[];
  voiceState: VoiceStateSnapshot;
  activeVoiceCount: number;
  onSendChat: (text: string) => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMicMute: () => void;
  onToggleSpeakerMute: () => void;
}

const QUICK_PHRASES_AR = ['يلعب! 🔥', 'ممتاز 👏', 'لحظة ⏳', 'جولة ثانية؟ 🔄'];
const QUICK_PHRASES_EN = ['Nice! 🔥', 'Well played 👏', 'Wait ⏳', 'Rematch? 🔄'];

export const RoomCommsBar: React.FC<RoomCommsBarProps> = ({
  lang,
  theme,
  myPlayerId,
  messages,
  voiceState,
  activeVoiceCount,
  onSendChat,
  onJoinVoice,
  onLeaveVoice,
  onToggleMicMute,
  onToggleSpeakerMute,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [seenCount, setSeenCount] = useState(messages.length);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatOpen) {
      setSeenCount(messages.length);
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    }
  }, [chatOpen, messages.length]);

  const unread = chatOpen ? 0 : Math.max(0, messages.length - seenCount);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSendChat(cleaned);
    setDraft('');
  };

  const cardCls = isChalk
    ? 'border-white/15 bg-black/25 text-white'
    : 'border-slate-300/80 bg-white/85 text-slate-800';

  const quickPhrases = lang === 'ar' ? QUICK_PHRASES_AR : QUICK_PHRASES_EN;

  return (
    <section className={`mt-3 rounded-xl border p-2.5 sm:p-3 space-y-2.5 ${cardCls}`}>
      {/* Controls Row: Voice Chat + Chat Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Voice Chat Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!voiceState.joined ? (
            <button
              type="button"
              onClick={onJoinVoice}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-95"
            >
              <Mic className="h-3.5 w-3.5" />
              <span>{t.voiceJoin}</span>
              {activeVoiceCount > 0 && (
                <span className="rounded-full bg-white/25 px-1.5 py-0.2 text-[10px]">
                  {activeVoiceCount}
                </span>
              )}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMicMute}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white transition active:scale-95 ${
                  voiceState.micMuted
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-400/50'
                }`}
              >
                {voiceState.micMuted ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" />
                    <span>{t.voiceMicMuted}</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5 animate-pulse" />
                    <span>{t.voiceMicLive}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleSpeakerMute}
                title={voiceState.speakerMuted ? t.voiceSpeakerMuted : t.voiceSpeakerOn}
                className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition ${
                  isChalk
                    ? 'border-white/20 bg-white/10 hover:bg-white/20'
                    : 'border-slate-300 bg-white hover:bg-slate-50'
                }`}
              >
                {voiceState.speakerMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-500" />
                ) : (
                  <Headphones className="h-3.5 w-3.5 text-emerald-600" />
                )}
              </button>

              <button
                type="button"
                onClick={onLeaveVoice}
                title={t.voiceLeave}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.voiceLeave}</span>
              </button>

              <span className="text-[11px] font-semibold opacity-75">
                {voiceState.connectedPeers.length > 0
                  ? `${t.voiceConnected} (${voiceState.connectedPeers.length + 1})`
                  : t.voiceWaitingPeer}
              </span>
            </>
          )}
        </div>

        {/* Toggle Text Chat Button */}
        <button
          type="button"
          onClick={() => setChatOpen((v) => !v)}
          className={`relative inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
            isChalk
              ? 'border-white/20 bg-white/10 hover:bg-white/20'
              : 'border-slate-300 bg-white hover:bg-slate-50'
          }`}
        >
          <MessageCircle
            className={`h-3.5 w-3.5 ${isChalk ? 'text-amber-300' : 'text-blue-600'}`}
          />
          <span>{t.chatTitle}</span>
          {unread > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
              {unread}
            </span>
          )}
          {chatOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {voiceState.error && (
        <div
          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
            isChalk ? 'bg-rose-500/20 text-rose-200' : 'bg-rose-50 text-rose-700'
          }`}
        >
          {voiceState.error === 'MIC_UNSUPPORTED' ? t.voiceUnsupported : t.voiceMicDenied}
        </div>
      )}

      {/* Collapsible Live Text Chat Drawer */}
      {chatOpen && (
        <div className="space-y-2 border-t pt-2.5 border-current/10">
          {/* Quick phrases */}
          <div className="flex flex-wrap gap-1">
            {quickPhrases.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onSendChat(phrase)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition active:scale-95 ${
                  isChalk
                    ? 'border-white/15 bg-white/10 hover:bg-white/20'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                {phrase}
              </button>
            ))}
          </div>

          {/* Messages feed */}
          <div
            ref={listRef}
            className={`max-h-40 overflow-y-auto rounded-lg border p-2 space-y-1.5 ${
              isChalk ? 'border-white/10 bg-black/30' : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            {messages.length === 0 ? (
              <p className="py-3 text-center text-xs opacity-60">{t.chatEmpty}</p>
            ) : (
              messages.map((m) => {
                const isMine = m.playerId === myPlayerId;
                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2 text-xs ${isMine ? 'flex-row' : 'flex-row'}`}
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-bold text-white font-hand-ar"
                      style={{ backgroundColor: m.playerColor }}
                    >
                      {m.playerInitial}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="font-bold me-1.5">{m.playerName}:</span>
                      <span className="break-words opacity-90">{m.text}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Input form */}
          <form onSubmit={handleSubmit} className="flex gap-1.5">
            <input
              type="text"
              maxLength={240}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t.chatPlaceholder}
              className={`flex-1 rounded-lg border px-3 py-1.5 text-xs outline-none transition ${
                isChalk
                  ? 'border-white/20 bg-black/30 text-white placeholder:text-white/40 focus:border-amber-300'
                  : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-600'
              }`}
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label={t.chatSend}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{t.chatSend}</span>
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
