import React, { useEffect, useState } from 'react';
import { Clock, Sparkles, Bot, Trophy } from 'lucide-react';
import type { GameState, GameType, PlayerInfo } from '@dots/engine';
import type { SeriesPlayerStats } from '../socket';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

export interface ScoreBarGameView {
  players: PlayerInfo[];
  currentPlayerIndex: number;
  scores: Record<string, number>;
  status: 'playing' | 'finished';
}

interface ScoreBarProps {
  state: GameState | ScoreBarGameView;
  gameType?: GameType;
  theme: BoardTheme;
  lang: Lang;
  isOnline?: boolean;
  myPlayerId?: string;
  isAIThinking?: boolean;
  turnDeadline?: number | null;
  serverClockOffsetMs?: number;
  toastText?: string | null;
  inCheck?: boolean;
  seriesStats?: Record<string, SeriesPlayerStats>;
  roundNumber?: number;
}

export const ScoreBar: React.FC<ScoreBarProps> = ({
  state,
  gameType = 'dots',
  theme,
  lang,
  isOnline = false,
  myPlayerId,
  isAIThinking,
  turnDeadline,
  serverClockOffsetMs = 0,
  toastText,
  inCheck = false,
  seriesStats,
  roundNumber = 1,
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
  const hasSeriesHistory = Boolean(
    seriesStats && Object.values(seriesStats).some((s) => s.gamesPlayed > 0),
  );

  return (
    <div className="mb-4 space-y-2.5">
      {/* Cumulative Series Ribbon when playing continuous rounds */}
      {hasSeriesHistory && seriesStats && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-[11px] sm:text-xs font-bold ${
            isChalk
              ? 'border-amber-300/25 bg-amber-300/10 text-amber-100'
              : 'border-amber-300/70 bg-amber-50/80 text-amber-950'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            {t.seriesTitle} ({t.roundLabel} #{roundNumber})
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {state.players.map((p) => {
              const st = seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
              const liveTotalBoxes = st.totalBoxes + (gameType === 'dots' && state.status === 'playing' ? (state.scores[p.id] ?? 0) : 0);
              return (
                <span key={`ser-${p.id}`} className="inline-flex items-center gap-1 tabular-nums">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <span>{p.name}:</span>
                  {gameType === 'xo' || gameType === 'chess' ? (
                    <span>
                      {st.wins} {t.xoWinsUnit}
                    </span>
                  ) : (
                    <>
                      <span>
                        {liveTotalBoxes} {t.boxesCount}
                      </span>
                      <span className="opacity-70">
                        ({st.wins} {t.seriesWinsShort})
                      </span>
                    </>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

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
          const online = p.connected !== false;
          const st = seriesStats?.[p.id];

          return (
            <div
              key={p.id}
              className={`relative flex items-center justify-between rounded-xl border px-3 py-2 transition-all ${
                active
                  ? isChalk
                    ? 'border-amber-300 bg-white/15 shadow-sm'
                    : 'border-slate-800 bg-white shadow-sm ring-2 ring-blue-500/25'
                  : isChalk
                    ? 'border-white/15 bg-black/20 opacity-85'
                    : 'border-slate-300/70 bg-white/65 opacity-85'
              }`}
              style={active ? { borderBottomWidth: '4px', borderBottomColor: p.color } : undefined}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative shrink-0">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-lg font-bold text-white shadow-xs font-hand-ar"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.initial}
                  </span>
                  {isOnline && (
                    <span
                      title={online ? t.onlineBadge : t.offlineBadge}
                      className={`absolute -bottom-1 -end-1 h-3 w-3 rounded-full border-2 border-white ${
                        online ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs sm:text-sm font-bold truncate">
                    <span className="truncate">{p.name}</span>
                    {p.isAI && <Bot className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                    {isMe && (
                      <span className={isChalk ? 'text-amber-200' : 'text-blue-700'}>
                        {t.youBadge}
                      </span>
                    )}
                    {isOnline && (
                      <span
                        data-testid={`presence-${p.id}`}
                        className={`inline-flex items-center gap-0.5 ${
                          online
                            ? isChalk
                              ? 'text-emerald-300'
                              : 'text-emerald-700'
                            : isChalk
                              ? 'text-rose-300'
                              : 'text-rose-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            online ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                        {online ? t.onlineBadge : t.offlineBadge}
                      </span>
                    )}
                    {st && st.gamesPlayed > 0 && gameType === 'dots' && (
                      <span className="opacity-70">
                        ∑{st.totalBoxes + (state.status === 'playing' ? score : 0)}
                      </span>
                    )}
                  </div>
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
            <span>
              {gameType === 'chess'
                ? t.chessYourTurn
                : gameType === 'xo'
                  ? t.xoYourTurn
                  : t.yourTurn}
            </span>
          ) : (
            <span>
              {t.playerTurn} {currentPlayer?.name} ({currentPlayer?.initial})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {inCheck && state.status === 'playing' && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white animate-pulse">
              {t.chessCheck}
            </span>
          )}
          {toastText && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                isChalk
                  ? 'bg-amber-400/20 text-amber-200'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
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
