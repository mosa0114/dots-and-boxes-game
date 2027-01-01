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
  /** Hide duplicate player score cards for games that render their own rich player strips */
  compactMode?: boolean;
  /** Hide duplicate turn prompt pill when the game board itself renders an authoritative turn dock */
  hideTurnBar?: boolean;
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
  seriesTargetWins?: number | null;
  roundNumber?: number;
  dotsClockMsByPlayer?: Record<string, number> | null;
  dotsClockUpdatedAt?: number | null;
  onDotsClockExpired?: () => void;
}

function formatTotalClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const ScoreBar: React.FC<ScoreBarProps> = ({
  state,
  gameType = 'dots',
  compactMode = false,
  hideTurnBar = false,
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
  seriesTargetWins = null,
  roundNumber = 1,
  dotsClockMsByPlayer = null,
  dotsClockUpdatedAt = null,
  onDotsClockExpired,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const currentPlayer = state.players[state.currentPlayerIndex];
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [liveDotsClock, setLiveDotsClock] = useState<Record<string, number> | null>(
    dotsClockMsByPlayer,
  );
  const dotsExpiredRef = React.useRef(false);

  useEffect(() => {
    dotsExpiredRef.current = false;
    if (!dotsClockMsByPlayer) {
      setLiveDotsClock(null);
      return;
    }
    if (state.status !== 'playing' || !dotsClockUpdatedAt || !currentPlayer || isAIThinking) {
      setLiveDotsClock(dotsClockMsByPlayer);
      return;
    }
    const tick = () => {
      const now = Date.now() + serverClockOffsetMs;
      const elapsed = Math.max(0, now - dotsClockUpdatedAt);
      const nextVal = Math.max(0, (dotsClockMsByPlayer[currentPlayer.id] ?? 0) - elapsed);
      setLiveDotsClock((prev) => {
        if (prev && Math.ceil((prev[currentPlayer.id] ?? 0) / 1000) === Math.ceil(nextVal / 1000)) {
          return prev;
        }
        return { ...dotsClockMsByPlayer, [currentPlayer.id]: nextVal };
      });
      if (nextVal <= 0 && !dotsExpiredRef.current) {
        dotsExpiredRef.current = true;
        onDotsClockExpired?.();
      }
    };
    tick();
    const id = window.setInterval(tick, 350);
    return () => window.clearInterval(id);
  }, [
    dotsClockMsByPlayer,
    dotsClockUpdatedAt,
    state.status,
    currentPlayer?.id,
    isAIThinking,
    serverClockOffsetMs,
    onDotsClockExpired,
  ]);

  useEffect(() => {
    if (!turnDeadline || state.status !== 'playing' || isAIThinking) {
      setRemainingSec(null);
      return;
    }
    const update = () => {
      const now = Date.now() + serverClockOffsetMs;
      const secs = Math.max(0, Math.ceil((turnDeadline - now) / 1000));
      setRemainingSec((prev) => (prev === secs ? prev : secs));
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [turnDeadline, serverClockOffsetMs, state.status, isAIThinking]);

  const isMyTurn = myPlayerId ? currentPlayer?.id === myPlayerId : true;
  const hasSeriesHistory = Boolean(
    seriesTargetWins ||
      roundNumber > 1 ||
      (seriesStats && Object.values(seriesStats).some((s) => s.gamesPlayed > 0)),
  );

  // Determine current series leader (for 👑 crown badge)
  const maxSeriesWins = Math.max(
    0,
    ...state.players.map((p) => seriesStats?.[p.id]?.wins ?? 0),
  );
  const leaders =
    maxSeriesWins > 0
      ? state.players.filter((p) => (seriesStats?.[p.id]?.wins ?? 0) === maxSeriesWins)
      : [];
  const soloLeaderId = leaders.length === 1 ? leaders[0].id : null;

  const showTurnRow =
    state.status === 'playing' && (!hideTurnBar || Boolean(toastText) || inCheck);

  if (!hasSeriesHistory && compactMode && !showTurnRow) {
    return null;
  }

  return (
    <div className="mb-3 space-y-2">
      {/* Cumulative Series / Mini-Tournament Ribbon */}
      {hasSeriesHistory && (
        <div
          data-testid="series-ribbon"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-[11px] sm:text-xs font-bold ${
            isChalk
              ? 'border-amber-300/30 bg-amber-300/12 text-amber-100'
              : 'border-amber-300/80 bg-amber-50/90 text-amber-950'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span>
              {seriesTargetWins
                ? `${t.tournamentTargetPrefix} ${seriesTargetWins} ${t.xoWinsUnit} • ${t.roundLabel} #${roundNumber}`
                : `${t.seriesTitle} • ${t.roundLabel} #${roundNumber}`}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {state.players.map((p) => {
              const st = seriesStats?.[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
              const liveTotalBoxes =
                st.totalBoxes +
                (gameType === 'dots' && state.status === 'playing' ? (state.scores[p.id] ?? 0) : 0);
              const isLeader = soloLeaderId === p.id;
              return (
                <span key={`ser-${p.id}`} className="inline-flex items-center gap-1 tabular-nums">
                  {isLeader && <span title="Leader">👑</span>}
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span>{p.name}:</span>
                  {seriesTargetWins ? (
                    <span className="inline-flex items-center gap-1">
                      <span dir="ltr" className="inline-flex items-center gap-0.5">
                        {Array.from({ length: seriesTargetWins }).map((_, pipIdx) => (
                          <span
                            key={pipIdx}
                            className={`h-2 w-2 rounded-full border ${
                              pipIdx < st.wins
                                ? 'border-amber-500 bg-amber-500'
                                : isChalk
                                  ? 'border-white/35 bg-transparent'
                                  : 'border-amber-400/70 bg-white'
                            }`}
                          />
                        ))}
                      </span>
                      <span className="font-extrabold">
                        {st.wins}/{seriesTargetWins}
                      </span>
                    </span>
                  ) : gameType !== 'dots' ? (
                    <span className="font-extrabold">
                      {st.wins} {t.xoWinsUnit}
                    </span>
                  ) : (
                    <>
                      <span className="font-extrabold">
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

      {/* Players Score Cards (omitted in compactMode to avoid duplicate player rows) */}
      {!compactMode && (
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

              <div className="flex flex-col items-end gap-0.5">
                <div className="text-xl sm:text-2xl font-extrabold tabular-nums">{score}</div>
                {liveDotsClock && typeof liveDotsClock[p.id] === 'number' && (
                  <span
                    dir="ltr"
                    className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-extrabold tabular-nums ${
                      active && liveDotsClock[p.id] <= 15_000
                        ? 'bg-rose-600 text-white animate-pulse'
                        : active
                          ? isChalk
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-slate-800 text-white'
                          : isChalk
                            ? 'bg-white/10 text-white/75'
                            : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" />
                    {formatTotalClock(liveDotsClock[p.id])}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Turn Status + Blitz Timer (hidden once match finishes or when board owns turn UI) */}
      {showTurnRow && (
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        {!hideTurnBar ? (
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
                  : gameType === 'snakes'
                    ? t.snakesYourTurn
                    : gameType === 'uno'
                      ? t.unoYourTurn
                      : gameType === 'rummy51'
                        ? t.rummy51YourTurn
                        : t.yourTurn}
            </span>
          ) : (
            <span>
              {t.playerTurn} {currentPlayer?.name} ({currentPlayer?.initial})
            </span>
          )}
        </div>
        ) : <div />}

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
      )}
    </div>
  );
};
