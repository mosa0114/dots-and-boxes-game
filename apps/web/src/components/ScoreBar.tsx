import React, { useEffect, useState } from 'react';
import { Clock, Sparkles, WifiOff, Bot } from 'lucide-react';
import type { GameState } from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface ScoreBarProps {
  state: GameState;
  theme: BoardTheme;
  lang: Lang;
  myPlayerId?: string;
  isAIThinking?: boolean;
  turnDeadline?: number | null;
  serverClockOffsetMs?: number;
  toastText?: string | null;
}

export const ScoreBar: React.FC<ScoreBarProps> = ({
  state,
  theme,
  lang,
  myPlayerId,
  isAIThinking,
  turnDeadline,
  serverClockOffsetMs = 0,
  toastText,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const currentPlayer = state.players[state.currentPlayerIndex];
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  useEffect(() => {
    if (!turnDeadline || state.status !== 'playing') {
      setRemainingSec(null);
      return;
    }
    const update = () => {
      const now = Date.now() + serverClockOffsetMs;
      const secs = Math.max(0, Math.ceil((turnDeadline - now) / 1000));
      setRemainingSec(secs);
    };
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [turnDeadline, serverClockOffsetMs, state.status]);

  const isMyTurn = myPlayerId ? currentPlayer?.id === myPlayerId : true;

  return (
    <div className="mb-4 space-y-2.5">
      {/* Players Score Cards */}
      <div
        className={`grid gap-2 ${
          state.players.length === 2
            ? 'grid-cols-2'
            : state.players.length === 3
              ? 'grid-cols-3'
              : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {state.players.map((p, idx) => {
          const active = state.status === 'playing' && idx === state.currentPlayerIndex;
          const score = state.scores[p.id] ?? 0;
          const isMe = myPlayerId && p.id === myPlayerId;
          const offline = p.connected === false;

          return (
            <div
              key={p.id}
              className={`relative flex items-center justify-between rounded-xl border px-3 py-2 transition-all ${
                active
                  ? isChalk
                    ? 'border-amber-300 bg-white/15 shadow-sm'
                    : 'border-slate-800 bg-white shadow-sm ring-2 ring-blue-500/25'
                  : isChalk
                    ? 'border-white/15 bg-black/20 opacity-80'
                    : 'border-slate-300/70 bg-white/60 opacity-80'
              }`}
              style={active ? { borderBottomWidth: '4px', borderBottomColor: p.color } : undefined}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg font-bold text-white shadow-xs font-hand-ar"
                  style={{ backgroundColor: p.color }}
                >
                  {p.initial}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs sm:text-sm font-bold truncate">
                    <span className="truncate">{p.name}</span>
                    {p.isAI && <Bot className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                    {offline && <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-500" />}
                  </div>
                  {isMe && (
                    <span
                      className={`text-[10px] font-semibold ${
                        isChalk ? 'text-amber-200' : 'text-blue-700'
                      }`}
                    >
                      {t.youBadge}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-xl sm:text-2xl font-extrabold tabular-nums">{score}</div>
            </div>
          );
        })}
      </div>

      {/* Turn Status + Blitz Timer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-1 font-bold ${
            isChalk ? 'bg-white/10 text-amber-100' : 'bg-slate-900/5 text-slate-800'
          }`}
        >
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: currentPlayer?.color ?? '#1D4ED8' }}
          />
          {isAIThinking ? (
            <span>{t.aiThinking}</span>
          ) : myPlayerId && isMyTurn ? (
            <span>{t.yourTurn}</span>
          ) : (
            <span>
              {t.playerTurn} {currentPlayer?.name} ({currentPlayer?.initial})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {toastText && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              {toastText}
            </span>
          )}

          {remainingSec !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold tabular-nums ${
                remainingSec <= 5
                  ? 'bg-rose-600 text-white animate-pulse'
                  : isChalk
                    ? 'bg-white/15 text-white'
                    : 'bg-slate-800 text-white'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {remainingSec}s
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
