import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw, Home, Users, Award, Camera, Check, Eye, Search } from 'lucide-react';
import type { GameState, GameType, PlayerInfo } from '@dots/engine';
import type { SeriesPlayerStats } from '../socket';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import { shareOrDownloadResultCard } from '../resultCard';

export interface GameOverStateView {
  players: PlayerInfo[];
  scores: Record<string, number>;
  winnerIds: string[];
}

interface GameOverModalProps {
  state: GameState | GameOverStateView;
  gameType?: GameType;
  endReasonText?: string | null;
  theme: BoardTheme;
  lang: Lang;
  isOnline?: boolean;
  isHost?: boolean;
  isSpectator?: boolean;
  spectatorQueued?: boolean;
  roundNumber?: number;
  seriesStats?: Record<string, SeriesPlayerStats>;
  tournamentWinnerId?: string | null;
  rematchReadyCount?: number;
  connectedCount?: number;
  hasRequestedRematch?: boolean;
  onRematch: () => void;
  onNewTournament?: () => void;
  onToggleSpectatorQueue?: () => void;
  onReviewMoves?: () => void;
  onBackToLobby?: () => void;
  onBackToMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  state,
  gameType = 'dots',
  endReasonText = null,
  theme,
  lang,
  isOnline,
  isHost,
  isSpectator = false,
  spectatorQueued = false,
  roundNumber = 1,
  seriesStats,
  tournamentWinnerId = null,
  rematchReadyCount = 0,
  connectedCount = 0,
  hasRequestedRematch = false,
  onRematch,
  onNewTournament,
  onToggleSpectatorQueue,
  onReviewMoves,
  onBackToLobby,
  onBackToMenu,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const isDraw = state.winnerIds.length > 1;
  const [cardStatus, setCardStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const tournamentChamp = tournamentWinnerId
    ? state.players.find((p) => p.id === tournamentWinnerId) ?? null
    : null;

  const isWinBased = gameType !== 'dots';

  const sortedPlayers = [...state.players].sort((a, b) => {
    if (isWinBased) {
      const aWin = state.winnerIds.includes(a.id) ? 1 : 0;
      const bWin = state.winnerIds.includes(b.id) ? 1 : 0;
      if (bWin !== aWin) return bWin - aWin;
    }
    return (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0);
  });
  const winner = sortedPlayers[0];

  const hasSeries = Boolean(
    seriesStats && Object.values(seriesStats).some((s) => s.gamesPlayed >= 1),
  );
  const sortedSeries = hasSeries
    ? [...state.players].sort((a, b) => {
        const sb = seriesStats?.[b.id];
        const sa = seriesStats?.[a.id];
        if (isWinBased) {
          if ((sb?.wins ?? 0) !== (sa?.wins ?? 0)) {
            return (sb?.wins ?? 0) - (sa?.wins ?? 0);
          }
          return (sb?.draws ?? 0) - (sa?.draws ?? 0);
        }
        if ((sb?.totalBoxes ?? 0) !== (sa?.totalBoxes ?? 0)) {
          return (sb?.totalBoxes ?? 0) - (sa?.totalBoxes ?? 0);
        }
        return (sb?.wins ?? 0) - (sa?.wins ?? 0);
      })
    : [];

  useEffect(() => {
    const shouldCelebrate = !isDraw && !winner?.isAI;
    if (shouldCelebrate) {
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.65 },
      });
    }
    return () => {
      try {
        confetti.reset();
      } catch {
        // ignore if canvas already cleared
      }
    };
  }, [isDraw, winner?.isAI]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isDraw ? t.drawTitle : `${t.winnerTitle} ${winner.name}`}
      data-testid="game-over-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div
        className={`w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border p-6 shadow-2xl ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        <div className="flex flex-col items-center text-center">
          <div
            className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md"
            style={{ backgroundColor: isDraw ? '#64748B' : winner.color }}
          >
            <Trophy className="h-7 w-7" />
          </div>

          <h2 className="text-2xl font-extrabold">
            {isDraw ? t.drawTitle : `${t.winnerTitle} ${winner.name}`}
          </h2>

          {endReasonText && (
            <div
              data-testid="gameover-reason"
              className={`mt-1 inline-flex items-center rounded-full px-3 py-0.5 text-xs font-extrabold ${
                isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-blue-100 text-blue-800'
              }`}
            >
              {endReasonText}
            </div>
          )}

          {tournamentChamp && (
            <div
              data-testid="tournament-champion-banner"
              className={`mt-2 w-full rounded-xl border px-3 py-2 text-sm font-extrabold ${
                isChalk
                  ? 'border-amber-300 bg-amber-300/20 text-amber-100'
                  : 'border-amber-400 bg-amber-100 text-amber-900'
              }`}
            >
              {t.tournamentChampionTitle} {tournamentChamp.name}
            </div>
          )}

          {!isDraw && (
            <div
              className="mt-1 text-3xl font-bold font-hand-ar"
              style={{ color: isChalk ? '#FDE047' : winner.color }}
            >
              {winner.initial}
            </div>
          )}
        </div>

        {/* Current Match Scorecard */}
        <div className="mt-4 space-y-2">
          <div className="text-xs font-bold opacity-70">
            {t.finalScores} ({t.roundLabel} #{roundNumber})
          </div>
          {sortedPlayers.map((p) => {
            const isWin = state.winnerIds.includes(p.id);
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2 ${
                  isWin
                    ? isChalk
                      ? 'border-amber-300/60 bg-white/10'
                      : 'border-blue-300 bg-blue-50/70'
                    : isChalk
                      ? 'border-white/15 bg-black/20'
                      : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-lg font-bold text-white font-hand-ar"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.initial}
                  </span>
                  <span className="font-bold">{p.name}</span>
                </div>
                <span className="font-extrabold tabular-nums">
                  {isWinBased
                    ? isWin
                      ? isDraw
                        ? t.drawTitle
                        : t.winnerTitle
                      : '—'
                    : `${state.scores[p.id] ?? 0} ${t.boxesCount}`}
                </span>
              </div>
            );
          })}
        </div>

        {/* Cumulative Continuous Series Standings */}
        {hasSeries && seriesStats && (
          <div
            className={`mt-4 rounded-xl border p-3 space-y-1.5 ${
              isChalk
                ? 'border-amber-300/30 bg-amber-300/10'
                : 'border-amber-300/80 bg-amber-50/70'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 text-xs font-extrabold ${
                isChalk ? 'text-amber-200' : 'text-amber-800'
              }`}
            >
              <Award className="h-4 w-4" />
              <span>{t.seriesTitle}</span>
            </div>
            {sortedSeries.map((p, idx) => {
              const st = seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
              return (
                <div
                  key={`series-${p.id}`}
                  className="flex items-center justify-between text-xs font-bold"
                >
                  <div className="flex items-center gap-2">
                    <span className="opacity-65">#{idx + 1}</span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span>
                      {p.name} ({p.initial})
                    </span>
                  </div>
                  <div className="tabular-nums">
                    {isWinBased ? (
                      <span className="font-extrabold">
                        {st.wins} {t.xoWinsUnit}
                      </span>
                    ) : (
                      <>
                        <span className="font-extrabold">
                          {st.totalBoxes} {t.boxesCount}
                        </span>{' '}
                        <span className="opacity-75">
                          • {st.wins} {t.seriesWinsShort}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2">
          {/* Share Result Card PNG */}
          <button
            type="button"
            data-testid="share-result-card-btn"
            disabled={cardStatus === 'saving'}
            onClick={async () => {
              setCardStatus('saving');
              const gameTitle =
                gameType === 'chess'
                  ? t.chessTitle
                  : gameType === 'xo'
                    ? t.xoTitle
                    : gameType === 'snakes'
                      ? t.snakesTitle
                      : gameType === 'ludo'
                        ? t.ludoTitle
                        : gameType === 'uno'
                        ? t.unoTitle
                        : gameType === 'rummy51'
                          ? t.rummy51Title
                          : t.appTitle;
              const headline = isDraw ? t.drawTitle : `${t.winnerTitle} ${winner.name}`;
              await shareOrDownloadResultCard({
                lang,
                gameType,
                gameTitle,
                headline,
                subtitle: endReasonText,
                roundNumber,
                players: state.players,
                scores: state.scores,
                winnerIds: state.winnerIds,
                seriesStats,
                tournamentChampionName: tournamentChamp?.name ?? null,
              });
              setCardStatus('saved');
              window.setTimeout(() => setCardStatus('idle'), 2400);
            }}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-extrabold transition ${
              isChalk
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            {cardStatus === 'saved' ? (
              <>
                <Check className="h-4 w-4" />
                {t.resultCardSaved}
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" />
                {t.shareResultCard}
              </>
            )}
          </button>

          {onReviewMoves && (
            <button
              type="button"
              data-testid="chess-review-btn"
              onClick={onReviewMoves}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                isChalk
                  ? 'border-amber-300/40 bg-amber-300/15 text-amber-100 hover:bg-amber-300/25'
                  : 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
              }`}
            >
              <Search className="h-4 w-4" />
              {t.chessReplayBtn}
            </button>
          )}

          {isSpectator ? (
            onToggleSpectatorQueue && (
              <button
                type="button"
                data-testid="spectator-queue-btn"
                onClick={onToggleSpectatorQueue}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold text-white transition ${
                  spectatorQueued
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <Eye className="h-4 w-4" />
                {spectatorQueued ? t.spectatorQueueActive : t.spectatorQueueJoin}
              </button>
            )
          ) : tournamentChamp && onNewTournament && (!isOnline || isHost) ? (
            <button
              type="button"
              data-testid="new-tournament-btn"
              onClick={onNewTournament}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-400"
            >
              <Trophy className="h-4 w-4" />
              {t.tournamentNewBtn}
            </button>
          ) : (
            <button
              type="button"
              disabled={isOnline && hasRequestedRematch}
              onClick={onRematch}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-65"
            >
              <RotateCcw className="h-4 w-4" />
              {isOnline && hasRequestedRematch
                ? `${t.waitingRematch} (${rematchReadyCount}/${connectedCount})`
                : isOnline && rematchReadyCount > 0
                  ? `${t.rematch} (${rematchReadyCount}/${connectedCount})`
                  : t.rematch}
            </button>
          )}

          <div className="flex gap-2">
            {isOnline && isHost && onBackToLobby && (
              <button
                type="button"
                onClick={onBackToLobby}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                  isChalk
                    ? 'border-white/20 bg-white/10 hover:bg-white/20'
                    : 'border-slate-300 bg-white hover:bg-slate-100'
                }`}
              >
                <Users className="h-4 w-4" />
                {t.backToLobby}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToMenu}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                isChalk
                  ? 'border-white/20 bg-white/10 hover:bg-white/20'
                  : 'border-slate-300 bg-white hover:bg-slate-100'
              }`}
            >
              <Home className="h-4 w-4" />
              {t.backToMenu}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
