import React, { useEffect, useMemo, useState } from 'react';
import { Flag, RotateCw, AlertTriangle } from 'lucide-react';
import {
  CHESS_PIECE_POINTS,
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
  onMove: (move: ChessMoveInput) => void;
  onResign?: () => void;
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

const ChessPieceSvg: React.FC<{
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  color: 'w' | 'b';
  className?: string;
}> = ({ type, color, className = 'w-full h-full' }) => {
  const isWhite = color === 'w';
  const fill = isWhite ? '#FFFFFF' : '#1E293B';
  const stroke = isWhite ? '#1E293B' : '#0F172A';
  const accent = isWhite ? '#1E293B' : '#F8FAFC';

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className} select-none pointer-events-none drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.32)]`}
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
            <>
              <path d="M14 16.5h17M14 29.5h17M12 32h21" fill="none" stroke={accent} strokeWidth="1.15" />
            </>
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
};

export const ChessBoard: React.FC<ChessBoardProps> = ({
  state,
  theme,
  lang,
  canInteract,
  defaultFlipped = false,
  onMove,
  onResign,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';

  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [manualFlip, setManualFlip] = useState(false);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(
    null,
  );
  const [confirmResign, setConfirmResign] = useState(false);

  const flipped = defaultFlipped ? !manualFlip : manualFlip;
  const activeTurnColor: 'w' | 'b' = state.currentPlayerIndex === 0 ? 'w' : 'b';

  // Reset selection whenever position changes
  useEffect(() => {
    setSelectedSq(null);
    setPendingPromotion(null);
  }, [state.fen]);

  // Auto-reset resign confirmation after 3.5s
  useEffect(() => {
    if (!confirmResign) return;
    const timer = window.setTimeout(() => setConfirmResign(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmResign]);

  const boardMatrix = useMemo(() => getChessBoardMatrix(state.fen), [state.fen]);

  const legalMovesFromSelected = useMemo<LegalChessMove[]>(() => {
    if (!selectedSq || !canInteract || state.status !== 'playing') return [];
    return getLegalChessMoves(state.fen, selectedSq);
  }, [selectedSq, canInteract, state.status, state.fen]);

  const legalByTarget = useMemo(() => {
    const map = new Map<string, LegalChessMove>();
    for (const m of legalMovesFromSelected) {
      if (!map.has(m.to)) map.set(m.to, m);
    }
    return map;
  }, [legalMovesFromSelected]);

  // Find checked king square
  const checkedKingSq = useMemo(() => {
    if (!state.inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = boardMatrix[r][c];
        if (cell && cell.type === 'k' && cell.color === activeTurnColor) {
          return cell.square;
        }
      }
    }
    return null;
  }, [boardMatrix, state.inCheck, activeTurnColor]);

  // Material advantage & sorted captured pieces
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

  const handleSquareClick = (sq: string, piece: { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' } | null) => {
    if (!canInteract || state.status !== 'playing') return;

    // 1. If a piece is already selected and user taps a legal target square -> move!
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

    // 2. Deselect if clicking the same square
    if (selectedSq === sq) {
      setSelectedSq(null);
      return;
    }

    // 3. Select own piece whose turn it is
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

  // Build ordered 8x8 display coordinates based on orientation
  const rowIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const topColor: 'w' | 'b' = flipped ? 'w' : 'b';
  const bottomColor: 'w' | 'b' = flipped ? 'b' : 'w';

  const renderCapturedStrip = (color: 'w' | 'b') => {
    const player = color === 'w' ? state.players[0] : state.players[1];
    const captures = color === 'w' ? materialStats.whiteCaptures : materialStats.blackCaptures;
    const capturedPieceColor: 'w' | 'b' = color === 'w' ? 'b' : 'w';
    const lead = color === 'w' ? materialStats.whiteLead : materialStats.blackLead;

    return (
      <div
        className={`flex min-h-[28px] items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-xs ${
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
      </div>
    );
  };

  // Format history into numbered move pairs ("1. e4 e5")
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

  return (
    <div className="w-full max-w-[520px] mx-auto space-y-2.5 select-none">
      {/* Check Alert Banner */}
      {state.inCheck && state.status === 'playing' && (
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

      {/* Top Player Captured Strip */}
      {renderCapturedStrip(topColor)}

      {/* 8x8 Chessboard (always LTR so a1 is bottom-left for White) */}
      <div className="relative">
        <div
          dir="ltr"
          data-testid="chess-board"
          data-flipped={flipped ? 'true' : 'false'}
          className={`grid grid-cols-8 grid-rows-8 aspect-square w-full overflow-hidden rounded-xl border-4 shadow-lg ${squarePalette.frame}`}
        >
          {rowIndices.map((r, visualRow) =>
            colIndices.map((c, visualCol) => {
              const file = String.fromCharCode(97 + c);
              const rank = String(8 - r);
              const sq = `${file}${rank}`;
              const isLight = (r + c) % 2 === 0;
              const cell = boardMatrix[r][c];
              const isSelected = selectedSq === sq;
              const isLastFrom = state.lastMove?.from === sq;
              const isLastTo = state.lastMove?.to === sq;
              const legalMove = legalByTarget.get(sq);
              const isCheckedKing = checkedKingSq === sq;

              const isOwnMovable =
                canInteract && state.status === 'playing' && cell?.color === activeTurnColor;

              return (
                <button
                  key={sq}
                  type="button"
                  data-testid={`chess-sq-${sq}`}
                  data-piece={cell ? `${cell.color}${cell.type}` : ''}
                  aria-label={`${sq}${cell ? ` ${cell.color}${cell.type}` : ''}`}
                  onClick={() => handleSquareClick(sq, cell)}
                  className={`relative aspect-square w-full h-full flex items-center justify-center p-0.5 transition-transform focus:outline-none ${
                    isOwnMovable || legalMove ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  style={{
                    backgroundColor: isLight ? squarePalette.light : squarePalette.dark,
                  }}
                >
                  {/* Last move highlight */}
                  {(isLastFrom || isLastTo) && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-amber-300/40"
                    />
                  )}

                  {/* Selected square highlight */}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-yellow-400/50 ring-2 ring-inset ring-yellow-500"
                    />
                  )}

                  {/* King in check pulse */}
                  {isCheckedKing && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-rose-500/60 ring-2 ring-inset ring-rose-500 animate-pulse"
                    />
                  )}

                  {/* Legal move indicator */}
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

                  {/* Rank coordinate (left edge) */}
                  {visualCol === 0 && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-bold leading-none ${
                        isLight ? squarePalette.coordLight : squarePalette.coordDark
                      }`}
                    >
                      {rank}
                    </span>
                  )}

                  {/* File coordinate (bottom edge) */}
                  {visualRow === 7 && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-bold leading-none ${
                        isLight ? squarePalette.coordLight : squarePalette.coordDark
                      }`}
                    >
                      {file}
                    </span>
                  )}

                  {/* Piece SVG */}
                  {cell && (
                    <div
                      className={`relative z-20 h-[86%] w-[86%] transition-transform ${
                        isSelected ? 'scale-110 -translate-y-0.5' : ''
                      }`}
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

      {/* Bottom Player Captured Strip */}
      {renderCapturedStrip(bottomColor)}

      {/* Compact Board Controls + Move History */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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

      {/* Compact SAN Move History */}
      {movePairs.length > 0 && (
        <div
          dir="ltr"
          className={`rounded-xl border px-3 py-2 text-xs font-mono ${
            isChalk
              ? 'border-white/15 bg-black/25 text-emerald-100/90'
              : 'border-slate-300/70 bg-white/70 text-slate-700'
          }`}
        >
          <div className="mb-1 text-[10px] font-sans font-bold opacity-65">
            {t.chessMovesHistory} ({state.moveCount})
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 max-h-20 overflow-y-auto">
            {movePairs.map((pair) => (
              <span key={pair.num} className="inline-flex items-center gap-1">
                <span className="opacity-55">{pair.num}.</span>
                <span className="font-bold">{pair.white}</span>
                {pair.black && <span>{pair.black}</span>}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
