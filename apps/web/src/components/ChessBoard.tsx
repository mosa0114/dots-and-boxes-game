import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Flag,
  RotateCw,
  AlertTriangle,
  Handshake,
  Undo2,
  BarChart3,
  Clock,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Trophy,
} from 'lucide-react';
import {
  CHESS_PIECE_POINTS,
  evaluateChessFen,
  getChessBoardMatrix,
  getLegalChessMoves,
  type ChessMoveInput,
  type ChessPromotion,
  type ChessState,
  type LegalChessMove,
} from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface ChessBoardProps {
  state: ChessState;
  theme: BoardTheme;
  lang: Lang;
  canInteract: boolean;
  defaultFlipped?: boolean;
  myPlayerId?: string;
  showEvalBarOption?: boolean;
  canUndo?: boolean;
  canOfferDraw?: boolean;
  replayMode?: boolean;
  serverClockOffsetMs?: number;
  onMove: (move: ChessMoveInput) => void;
  onResign?: () => void;
  onOfferDraw?: () => void;
  onRespondDraw?: (accept: boolean) => void;
  onUndo?: () => void;
  onClockExpired?: () => void;
  onExitReplay?: () => void;
}

const PROMO_CHOICES: ChessPromotion[] = ['q', 'r', 'b', 'n'];

const PIECE_SORT_ORDER: Record<string, number> = {
  q: 5,
  r: 4,
  b: 3,
  n: 2,
  p: 1,
  k: 0,
};

function formatClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (clamped < 10_000) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

const ChessPieceSvg = React.memo<{
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  color: 'w' | 'b';
  className?: string;
}>(({ type, color, className = 'w-full h-full' }) => {
  const isWhite = color === 'w';
  const fill = isWhite ? '#FFFFFF' : '#1E293B';
  const stroke = isWhite ? '#1E293B' : '#0F172A';
  const accent = isWhite ? '#1E293B' : '#F8FAFC';

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className} select-none pointer-events-none`}
      aria-hidden="true"
    >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      )}

      {type === 'r' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          {!isWhite && (
            <path d="M14 16.5h17M14 29.5h17M12 32h21" fill="none" stroke={accent} strokeWidth="1.15" />
          )}
        </g>
      )}

      {type === 'n' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="9.5" cy="25.5" r="0.8" fill={accent} stroke="none" />
          <circle cx="15" cy="15.5" r="1.2" fill={accent} stroke="none" />
          {!isWhite && (
            <path
              d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z"
              fill={accent}
              stroke="none"
              opacity="0.35"
            />
          )}
        </g>
      )}

      {type === 'b' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke={accent} strokeWidth="1.5" />
        </g>
      )}

      {type === 'q' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="14" cy="9" r="2.5" />
          <circle cx="22.5" cy="8" r="2.5" />
          <circle cx="31" cy="9" r="2.5" />
          <circle cx="39" cy="12" r="2.5" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          {!isWhite && (
            <path
              d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"
              fill="none"
              stroke={accent}
              strokeWidth="1.25"
            />
          )}
        </g>
      )}

      {type === 'k' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="2" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path
            d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0"
            fill="none"
            stroke={accent}
            strokeWidth="1.25"
          />
        </g>
      )}
    </svg>
  );
});

/** Isolated ticking chess clock badge so ticking NEVER re-renders the 64-square board or 32 SVG pieces! */
const ChessClockPill = React.memo<{
  color: 'w' | 'b';
  baseMs: number;
  clockUpdatedAt: number | null;
  isActiveClock: boolean;
  isPlaying: boolean;
  isChalk: boolean;
  serverClockOffsetMs: number;
  onClockExpired?: () => void;
}>(({ color, baseMs, clockUpdatedAt, isActiveClock, isPlaying, isChalk, serverClockOffsetMs, onClockExpired }) => {
  const [displayMs, setDisplayMs] = useState(baseMs);
  const expiredRef = useRef(false);

  useEffect(() => {
    expiredRef.current = false;
    setDisplayMs(baseMs);
    if (!isPlaying || !isActiveClock || !clockUpdatedAt) return;
    const tick = () => {
      const now = Date.now() + serverClockOffsetMs;
      const next = Math.max(0, baseMs - Math.max(0, now - clockUpdatedAt));
      setDisplayMs((prev) => (Math.floor(prev / 100) === Math.floor(next / 100) && next > 0 ? prev : next));
      if (next <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onClockExpired?.();
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [baseMs, clockUpdatedAt, isActiveClock, isPlaying, serverClockOffsetMs, onClockExpired]);

  const isLowTime = displayMs <= 15_000;
  return (
    <span
      dir="ltr"
      data-testid={`chess-clock-${color}`}
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
        isLowTime && isActiveClock
          ? 'bg-rose-600 text-white'
          : isActiveClock
            ? isChalk
              ? 'bg-amber-300 text-slate-950'
              : 'bg-slate-900 text-white'
            : isChalk
              ? 'bg-white/10 text-white/75'
              : 'bg-slate-200 text-slate-700'
      }`}
    >
      <Clock className="h-3 w-3" />
      {formatClockMs(displayMs)}
    </span>
  );
});

export const ChessBoard: React.FC<ChessBoardProps> = ({
  state,
  theme,
  lang,
  canInteract,
  defaultFlipped = false,
  myPlayerId,
  showEvalBarOption = false,
  canUndo = false,
  canOfferDraw = false,
  replayMode = false,
  serverClockOffsetMs = 0,
  onMove,
  onResign,
  onOfferDraw,
  onRespondDraw,
  onUndo,
  onClockExpired,
  onExitReplay,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';

  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [dragFromSq, setDragFromSq] = useState<string | null>(null);
  const [manualFlip, setManualFlip] = useState(false);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(
    null,
  );
  const [confirmResign, setConfirmResign] = useState(false);
  const [showEvalBar, setShowEvalBar] = useState(showEvalBarOption);

  // Replay index into state.fenHistory
  const fenHistory = state.fenHistory && state.fenHistory.length > 0 ? state.fenHistory : [state.fen];
  const lastMoveHistory =
    state.lastMoveHistory && state.lastMoveHistory.length === fenHistory.length
      ? state.lastMoveHistory
      : fenHistory.map((_, idx) => (idx === fenHistory.length - 1 ? state.lastMove : null));

  const [replayIdx, setReplayIdx] = useState<number>(fenHistory.length - 1);
  useEffect(() => {
    setReplayIdx(fenHistory.length - 1);
  }, [fenHistory.length, replayMode]);

  const isViewingPast = replayMode && replayIdx < fenHistory.length - 1;
  const displayFen = replayMode ? (fenHistory[replayIdx] ?? state.fen) : state.fen;
  const displayLastMove = replayMode ? (lastMoveHistory[replayIdx] ?? null) : state.lastMove;
  const effectiveInteract = canInteract && !replayMode && state.status === 'playing';

  const flipped = defaultFlipped ? !manualFlip : manualFlip;
  const activeTurnColor: 'w' | 'b' = state.currentPlayerIndex === 0 ? 'w' : 'b';

  useEffect(() => {
    setSelectedSq(null);
    setPendingPromotion(null);
  }, [state.fen]);

  useEffect(() => {
    if (!confirmResign) return;
    const timer = window.setTimeout(() => setConfirmResign(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmResign]);

  const boardMatrix = useMemo(() => getChessBoardMatrix(displayFen), [displayFen]);

  const evalResult = useMemo(() => {
    if (!showEvalBar) return null;
    return evaluateChessFen(displayFen);
  }, [showEvalBar, displayFen]);

  // White fill percentage (5% to 95%)
  const whiteEvalPct = useMemo(() => {
    if (!evalResult) return 50;
    if (evalResult.isMate) return evalResult.mateFor === 'w' ? 98 : 2;
    const pawns = evalResult.centipawns / 100;
    const sigmoid = 1 / (1 + Math.exp(-0.55 * pawns));
    return Math.max(5, Math.min(95, Math.round(sigmoid * 100)));
  }, [evalResult]);

  const legalMovesFromSelected = useMemo<LegalChessMove[]>(() => {
    if (!selectedSq || !effectiveInteract) return [];
    return getLegalChessMoves(state.fen, selectedSq);
  }, [selectedSq, effectiveInteract, state.fen]);

  const legalByTarget = useMemo(() => {
    const map = new Map<string, LegalChessMove>();
    for (const m of legalMovesFromSelected) {
      if (!map.has(m.to)) map.set(m.to, m);
    }
    return map;
  }, [legalMovesFromSelected]);

  const checkedKingSq = useMemo(() => {
    if (isViewingPast || !state.inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = boardMatrix[r][c];
        if (cell && cell.type === 'k' && cell.color === activeTurnColor) {
          return cell.square;
        }
      }
    }
    return null;
  }, [boardMatrix, state.inCheck, activeTurnColor, isViewingPast]);

  const materialStats = useMemo(() => {
    const whitePts = state.capturedByWhite.reduce((sum, p) => sum + CHESS_PIECE_POINTS[p], 0);
    const blackPts = state.capturedByBlack.reduce((sum, p) => sum + CHESS_PIECE_POINTS[p], 0);
    const sortFn = (a: string, b: string) => (PIECE_SORT_ORDER[b] ?? 0) - (PIECE_SORT_ORDER[a] ?? 0);
    return {
      whiteCaptures: [...state.capturedByWhite].sort(sortFn),
      blackCaptures: [...state.capturedByBlack].sort(sortFn),
      whiteLead: Math.max(0, whitePts - blackPts),
      blackLead: Math.max(0, blackPts - whitePts),
    };
  }, [state.capturedByWhite, state.capturedByBlack]);

  const squarePalette = useMemo(() => {
    if (theme === 'chalkboard') {
      return {
        light: '#3E6555',
        dark: '#1E362C',
        frame: 'border-emerald-200/35 bg-[#162720]',
        coordLight: 'text-emerald-100/80',
        coordDark: 'text-emerald-100/75',
      };
    }
    if (theme === 'graph') {
      return {
        light: '#EBF3FC',
        dark: '#6D8EB4',
        frame: 'border-blue-400/50 bg-[#3B597C]',
        coordLight: 'text-slate-600',
        coordDark: 'text-white/85',
      };
    }
    return {
      light: '#F6EFE2',
      dark: '#A8825E',
      frame: 'border-amber-900/30 bg-[#6E4E33]',
      coordLight: 'text-amber-900/75',
      coordDark: 'text-amber-50/85',
    };
  }, [theme]);

  const handleSquareClick = (
    sq: string,
    piece: { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' } | null,
  ) => {
    if (!effectiveInteract) return;

    if (selectedSq && legalByTarget.has(sq)) {
      const legal = legalByTarget.get(sq)!;
      if (legal.isPromotion) {
        setPendingPromotion({ from: selectedSq, to: sq });
        return;
      }
      setSelectedSq(null);
      onMove({ from: selectedSq, to: sq });
      return;
    }

    if (selectedSq === sq) {
      setSelectedSq(null);
      return;
    }

    if (piece && piece.color === activeTurnColor) {
      setSelectedSq(sq);
      return;
    }

    setSelectedSq(null);
  };

  const handleChoosePromotion = (promo: ChessPromotion) => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    setSelectedSq(null);
    onMove({ from, to, promotion: promo });
  };

  const rowIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const topColor: 'w' | 'b' = flipped ? 'w' : 'b';
  const bottomColor: 'w' | 'b' = flipped ? 'b' : 'w';

  const renderPlayerStrip = (color: 'w' | 'b') => {
    const idx: 0 | 1 = color === 'w' ? 0 : 1;
    const player = state.players[idx];
    const captures = color === 'w' ? materialStats.whiteCaptures : materialStats.blackCaptures;
    const capturedPieceColor: 'w' | 'b' = color === 'w' ? 'b' : 'w';
    const lead = color === 'w' ? materialStats.whiteLead : materialStats.blackLead;
    const clockVal = state.clockMs ? state.clockMs[idx] : null;
    const isActiveClock = state.status === 'playing' && state.currentPlayerIndex === idx;

    return (
      <div
        className={`flex min-h-[34px] items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-xs ${
          isChalk
            ? 'border-white/15 bg-black/25 text-white/90'
            : 'border-slate-300/70 bg-white/75 text-slate-800'
        }`}
      >
        <div className="flex items-center gap-1.5 font-bold truncate">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: player.color }}
          />
          <span className="truncate">{player.name}</span>
          <span className="opacity-65 text-[11px]">
            ({color === 'w' ? t.chessWhite : t.chessBlack})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 flex-wrap justify-end">
            {captures.map((p, i) => (
              <span key={`${color}-${p}-${i}`} className="inline-block h-4 w-4">
                <ChessPieceSvg type={p} color={capturedPieceColor} />
              </span>
            ))}
            {lead > 0 && (
              <span
                className={`ms-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                  isChalk
                    ? 'bg-emerald-400/20 text-emerald-300'
                    : 'bg-emerald-600/20 text-emerald-700'
                }`}
              >
                +{lead}
              </span>
            )}
          </div>

          {clockVal !== null && (
            <ChessClockPill
              color={color}
              baseMs={clockVal}
              clockUpdatedAt={state.clockUpdatedAt}
              isActiveClock={isActiveClock}
              isPlaying={state.status === 'playing'}
              isChalk={isChalk}
              serverClockOffsetMs={serverClockOffsetMs}
              onClockExpired={onClockExpired}
            />
          )}
        </div>
      </div>
    );
  };

  const movePairs = useMemo(() => {
    const pairs: { num: number; white: string; black?: string }[] = [];
    for (let i = 0; i < state.history.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        white: state.history[i],
        black: state.history[i + 1],
      });
    }
    return pairs;
  }, [state.history]);

  const incomingDrawOffer = Boolean(
    state.status === 'playing' &&
      state.drawOfferBy &&
      (!myPlayerId || state.drawOfferBy !== myPlayerId) &&
      onRespondDraw,
  );
  const myPendingDrawOffer = Boolean(
    state.status === 'playing' && state.drawOfferBy && myPlayerId && state.drawOfferBy === myPlayerId,
  );

  return (
    <div className="w-full max-w-[560px] mx-auto space-y-2.5 select-none">
      {/* Replay Banner */}
      {replayMode && (
        <div
          data-testid="chess-replay-bar"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold ${
            isChalk
              ? 'border-amber-300/40 bg-amber-300/15 text-amber-100'
              : 'border-blue-300 bg-blue-50 text-blue-900'
          }`}
        >
          <span>
            {t.chessReplayBanner} ({replayIdx}/{fenHistory.length - 1})
          </span>
          <div className="flex items-center gap-1" dir="ltr">
            <button
              type="button"
              data-testid="replay-first"
              disabled={replayIdx <= 0}
              onClick={() => setReplayIdx(0)}
              className="rounded-md border border-current/20 p-1 disabled:opacity-35"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="replay-prev"
              disabled={replayIdx <= 0}
              onClick={() => setReplayIdx((i) => Math.max(0, i - 1))}
              className="rounded-md border border-current/20 p-1 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="replay-next"
              disabled={replayIdx >= fenHistory.length - 1}
              onClick={() => setReplayIdx((i) => Math.min(fenHistory.length - 1, i + 1))}
              className="rounded-md border border-current/20 p-1 disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="replay-last"
              disabled={replayIdx >= fenHistory.length - 1}
              onClick={() => setReplayIdx(fenHistory.length - 1)}
              className="rounded-md border border-current/20 p-1 disabled:opacity-35"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
          {onExitReplay && (
            <button
              type="button"
              data-testid="replay-exit-btn"
              onClick={onExitReplay}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-white"
            >
              <Trophy className="h-3.5 w-3.5" />
              {t.chessReplayBackToResult}
            </button>
          )}
        </div>
      )}

      {/* Incoming Draw Offer Alert */}
      {incomingDrawOffer && (
        <div
          data-testid="chess-draw-offer-banner"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold ${
            isChalk
              ? 'border-amber-300/60 bg-amber-300/20 text-amber-100'
              : 'border-amber-400 bg-amber-50 text-amber-900'
          }`}
        >
          <span>{t.chessDrawIncoming}</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              data-testid="chess-draw-accept"
              onClick={() => onRespondDraw?.(true)}
              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-extrabold text-white hover:bg-emerald-700"
            >
              {t.chessDrawAccept}
            </button>
            <button
              type="button"
              data-testid="chess-draw-decline"
              onClick={() => onRespondDraw?.(false)}
              className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-extrabold text-white hover:bg-rose-700"
            >
              {t.chessDrawDecline}
            </button>
          </div>
        </div>
      )}

      {/* Check Alert Banner */}
      {state.inCheck && state.status === 'playing' && !isViewingPast && (
        <div
          data-testid="chess-check-banner"
          className={`flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs sm:text-sm font-extrabold animate-pulse ${
            isChalk ? 'text-rose-200' : 'text-rose-700'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          <span>{t.chessCheck}</span>
        </div>
      )}

      {/* Top Player Strip (Name + Captures + Chess Clock) */}
      {renderPlayerStrip(topColor)}

      {/* Board Row: Optional Eval Bar + 8x8 Chessboard */}
      <div className="flex items-stretch gap-2" dir="ltr">
        {showEvalBar && evalResult && (
          <div
            data-testid="chess-eval-bar"
            title={t.chessEvalToggle}
            className="relative flex w-5 sm:w-6 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-500/50 bg-slate-900 shadow-inner"
          >
            <div
              className="w-full bg-slate-800 transition-all duration-300"
              style={{ height: `${flipped ? whiteEvalPct : 100 - whiteEvalPct}%` }}
            />
            <div
              className="w-full bg-amber-50 transition-all duration-300 flex-1"
            />
            <span
              className={`pointer-events-none absolute inset-x-0 text-center font-mono text-[8px] sm:text-[9px] font-extrabold ${
                evalResult.centipawns >= 0
                  ? flipped
                    ? 'top-1 text-slate-900'
                    : 'bottom-1 text-slate-900'
                  : flipped
                    ? 'bottom-1 text-white'
                    : 'top-1 text-white'
              }`}
            >
              {evalResult.isMate
                ? 'M'
                : `${evalResult.centipawns > 0 ? '+' : ''}${(evalResult.centipawns / 100).toFixed(1)}`}
            </span>
          </div>
        )}

        <div className="arena-chess-walnut relative flex-1 min-w-0 rounded-2xl p-2 sm:p-2.5 border border-amber-200/25">
          <div
            dir="ltr"
            data-testid="chess-board"
            data-flipped={flipped ? 'true' : 'false'}
            className={`grid grid-cols-8 grid-rows-8 aspect-square w-full overflow-hidden rounded-lg border-2 shadow-inner ${squarePalette.frame}`}
          >
            {rowIndices.map((r, visualRow) =>
              colIndices.map((c, visualCol) => {
                const file = String.fromCharCode(97 + c);
                const rank = String(8 - r);
                const sq = `${file}${rank}`;
                const isLight = (r + c) % 2 === 0;
                const cell = boardMatrix[r][c];
                const isSelected = selectedSq === sq;
                const isLastFrom = displayLastMove?.from === sq;
                const isLastTo = displayLastMove?.to === sq;
                const legalMove = legalByTarget.get(sq);
                const isCheckedKing = checkedKingSq === sq;

                const isOwnMovable = effectiveInteract && cell?.color === activeTurnColor;

                return (
                  <button
                    key={sq}
                    type="button"
                    data-testid={`chess-sq-${sq}`}
                    data-piece={cell ? `${cell.color}${cell.type}` : ''}
                    aria-label={`${sq}${cell ? ` ${cell.color}${cell.type}` : ''}`}
                    onClick={() => handleSquareClick(sq, cell)}
                    onDragOver={(e) => {
                      if (dragFromSq && legalByTarget.has(sq)) {
                        e.preventDefault();
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragFromSq && legalByTarget.has(sq)) {
                        handleSquareClick(sq, cell);
                      }
                      setDragFromSq(null);
                    }}
                    className={`relative aspect-square w-full h-full flex items-center justify-center p-0.5 transition-transform focus:outline-none ${
                      isOwnMovable || legalMove ? 'cursor-pointer' : 'cursor-default'
                    }`}
                    style={{
                      backgroundColor: isLight ? squarePalette.light : squarePalette.dark,
                    }}
                  >
                    {(isLastFrom || isLastTo) && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-amber-300/40"
                      />
                    )}
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-yellow-400/50 ring-2 ring-inset ring-yellow-500"
                      />
                    )}
                    {isCheckedKing && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-rose-500/60 ring-2 ring-inset ring-rose-500 animate-pulse"
                      />
                    )}
                    {legalMove && !cell && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none z-10 w-[28%] aspect-square rounded-full ${
                          isChalk ? 'bg-amber-300/65' : 'bg-slate-900/30'
                        }`}
                      />
                    )}
                    {legalMove && cell && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-1 z-10 rounded-full border-[4px] border-rose-500/75"
                      />
                    )}
                    {visualCol === 0 && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-[1px] left-[2px] text-[8px] sm:text-[10px] font-bold leading-none opacity-80 ${
                          isLight ? squarePalette.coordLight : squarePalette.coordDark
                        }`}
                      >
                        {rank}
                      </span>
                    )}
                    {visualRow === 7 && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute bottom-[1px] right-[2px] text-[8px] sm:text-[10px] font-bold leading-none opacity-80 ${
                          isLight ? squarePalette.coordLight : squarePalette.coordDark
                        }`}
                      >
                        {file}
                      </span>
                    )}
                    {cell && (
                      <div
                        draggable={isOwnMovable}
                        onDragStart={() => {
                          if (!isOwnMovable) return;
                          setDragFromSq(sq);
                          setSelectedSq(sq);
                        }}
                        onDragEnd={() => setDragFromSq(null)}
                        className={`relative z-20 h-[84%] w-[84%] transition-transform ${
                          isSelected ? 'scale-110 -translate-y-0.5' : ''
                        } ${isOwnMovable ? 'cursor-grab active:cursor-grabbing' : ''}`}
                      >
                        <ChessPieceSvg type={cell.type} color={cell.color} />
                      </div>
                    )}
                  </button>
                );
              }),
            )}
          </div>

          {/* Pawn Promotion Picker Overlay */}
          {pendingPromotion && (
            <div
              data-testid="chess-promotion-modal"
              className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-black/55 backdrop-blur-[1px] p-4"
            >
              <div
                className={`rounded-2xl border p-4 shadow-xl text-center space-y-3 ${
                  isChalk
                    ? 'border-amber-200/30 bg-[#1c3129] text-white'
                    : 'border-slate-300 bg-white text-slate-900'
                }`}
              >
                <div className="text-sm font-extrabold">{t.chessPromotionTitle}</div>
                <div className="grid grid-cols-4 gap-2">
                  {PROMO_CHOICES.map((promo) => (
                    <button
                      key={promo}
                      type="button"
                      data-testid={`promote-${promo}`}
                      onClick={() => handleChoosePromotion(promo)}
                      className={`flex h-14 w-14 items-center justify-center rounded-xl border p-1.5 transition hover:scale-105 ${
                        isChalk
                          ? 'border-white/25 bg-white/10 hover:bg-amber-300/20'
                          : 'border-slate-300 bg-amber-50/70 hover:bg-blue-50 hover:border-blue-500'
                      }`}
                    >
                      <ChessPieceSvg type={promo} color={activeTurnColor} />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPromotion(null)}
                  className="text-xs font-bold opacity-70 hover:opacity-100 underline"
                >
                  {t.chessCancel}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Player Strip */}
      {renderPlayerStrip(bottomColor)}

      {/* Action Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="chess-flip-btn"
            onClick={() => setManualFlip((f) => !f)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
              isChalk
                ? 'border-white/20 bg-white/10 hover:bg-white/20'
                : 'border-slate-300 bg-white hover:bg-slate-50'
            }`}
          >
            <RotateCw className="h-3.5 w-3.5" />
            {t.chessFlipBoard}
          </button>

          {showEvalBarOption && (
            <button
              type="button"
              data-testid="chess-eval-toggle"
              onClick={() => setShowEvalBar((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                showEvalBar
                  ? isChalk
                    ? 'border-amber-300 bg-amber-300/20 text-amber-200'
                    : 'border-blue-500 bg-blue-50 text-blue-700'
                  : isChalk
                    ? 'border-white/20 bg-white/10'
                    : 'border-slate-300 bg-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              {t.chessEvalToggle}
            </button>
          )}

          {canUndo && onUndo && state.status === 'playing' && fenHistory.length > 1 && (
            <button
              type="button"
              data-testid="chess-undo-btn"
              onClick={onUndo}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                isChalk
                  ? 'border-white/20 bg-white/10 hover:bg-white/20'
                  : 'border-slate-300 bg-white hover:bg-slate-50'
              }`}
            >
              <Undo2 className="h-3.5 w-3.5" />
              {t.chessUndoBtn}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canOfferDraw && onOfferDraw && state.status === 'playing' && !incomingDrawOffer && (
            <button
              type="button"
              data-testid="chess-draw-offer-btn"
              disabled={myPendingDrawOffer}
              onClick={onOfferDraw}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                isChalk
                  ? 'border-amber-300/40 bg-amber-300/15 text-amber-200 hover:bg-amber-300/25'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Handshake className="h-3.5 w-3.5" />
              {myPendingDrawOffer ? t.chessDrawOffered : t.chessDrawOfferBtn}
            </button>
          )}

          {onResign && state.status === 'playing' && (
            confirmResign ? (
              <button
                type="button"
                data-testid="chess-resign-confirm"
                onClick={() => {
                  setConfirmResign(false);
                  onResign();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-700"
              >
                <Flag className="h-3.5 w-3.5" />
                {t.chessResignConfirm}
              </button>
            ) : (
              <button
                type="button"
                data-testid="chess-resign-btn"
                onClick={() => setConfirmResign(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/10 px-2.5 py-1.5 text-xs font-bold transition hover:bg-rose-500/20 ${
                  isChalk ? 'text-rose-200' : 'text-rose-700'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {t.chessResign}
              </button>
            )
          )}
        </div>
      </div>

      {/* Compact 1-Line Horizontal SAN Move Strip (Lichess style) */}
      {movePairs.length > 0 && (
        <div
          dir="ltr"
          className={`flex items-center gap-2 overflow-x-auto whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-mono ${
            isChalk
              ? 'border-white/15 bg-black/25 text-emerald-100/90'
              : 'border-slate-300/70 bg-white/75 text-slate-700'
          }`}
        >
          <span className="shrink-0 text-[10px] font-sans font-bold opacity-60">
            {t.chessMovesHistory} ({state.moveCount}):
          </span>
          {movePairs.map((pair) => (
            <span
              key={pair.num}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-current/5 px-1.5 py-0.5"
            >
              <span className="opacity-55">{pair.num}.</span>
              <span className="font-bold">{pair.white}</span>
              {pair.black && <span>{pair.black}</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
