import { Chess, type Color, type Move as ChessJsMove, type PieceSymbol, type Square } from 'chess.js';
import type { AIDifficulty, PlayerInfo } from './types.js';

export type ChessPromotion = 'q' | 'r' | 'b' | 'n';

export interface ChessClockConfig {
  initialSec: number;
  incrementSec: number;
}

export const CHESS_CLOCK_PRESETS = [
  { id: 'off', labelAr: 'بدون ساعة', labelEn: 'No Clock', clock: null },
  { id: '3+2', labelAr: '3+2 بليتز', labelEn: '3+2 Blitz', clock: { initialSec: 180, incrementSec: 2 } },
  { id: '5+0', labelAr: '5+0 سريع', labelEn: '5+0 Blitz', clock: { initialSec: 300, incrementSec: 0 } },
  { id: '10+0', labelAr: '10+0 رابيد', labelEn: '10+0 Rapid', clock: { initialSec: 600, incrementSec: 0 } },
] as const;

export interface ChessMoveInput {
  from: string;
  to: string;
  promotion?: ChessPromotion;
}

export interface ChessConfig {
  blitzSeconds: number | null;
  clock?: ChessClockConfig | null;
  players: [PlayerInfo, PlayerInfo]; // [White, Black]
  initialFen?: string;
}

export type ChessEndReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'insufficient'
  | 'draw'
  | 'agreed-draw'
  | 'resign'
  | 'timeout';

export interface ChessLastMove {
  from: string;
  to: string;
  san: string;
  captured?: PieceSymbol;
  playerId: string;
}

export interface ChessState {
  fen: string;
  blitzSeconds: number | null;
  clockConfig: ChessClockConfig | null;
  clockMs: [number, number] | null; // [White remaining ms, Black remaining ms]
  clockUpdatedAt: number | null;
  players: [PlayerInfo, PlayerInfo];
  currentPlayerIndex: 0 | 1;
  moveCount: number;
  history: string[];
  fenHistory: string[];
  lastMoveHistory: (ChessLastMove | null)[];
  lastMove: ChessLastMove | null;
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  inCheck: boolean;
  drawOfferBy: string | null;
  status: 'playing' | 'finished';
  endReason: ChessEndReason | null;
  winnerIds: string[];
}

export type ChessMoveResult =
  | { ok: true; state: ChessState }
  | { ok: false; error: string };

export interface LegalChessMove {
  from: string;
  to: string;
  san: string;
  captured?: PieceSymbol;
  isPromotion: boolean;
}

export function createChessState(config: ChessConfig, nowMs: number = Date.now()): ChessState {
  const game = config.initialFen ? new Chess(config.initialFen) : new Chess();
  const turnIndex: 0 | 1 = game.turn() === 'w' ? 0 : 1;
  const initialFen = game.fen();
  const clockConfig = config.clock && config.clock.initialSec > 0 ? config.clock : null;
  const clockMs: [number, number] | null = clockConfig
    ? [clockConfig.initialSec * 1000, clockConfig.initialSec * 1000]
    : null;

  return {
    fen: initialFen,
    blitzSeconds: config.blitzSeconds,
    clockConfig,
    clockMs,
    clockUpdatedAt: clockMs ? nowMs : null,
    players: [
      { ...config.players[0], initial: '♔' },
      { ...config.players[1], initial: '♚' },
    ],
    currentPlayerIndex: turnIndex,
    moveCount: 0,
    history: [],
    fenHistory: [initialFen],
    lastMoveHistory: [null],
    lastMove: null,
    capturedByWhite: [],
    capturedByBlack: [],
    inCheck: game.inCheck(),
    drawOfferBy: null,
    status: 'playing',
    endReason: null,
    winnerIds: [],
  };
}

export function getChessBoardMatrix(fen: string): ({ type: PieceSymbol; color: Color; square: string } | null)[][] {
  const game = new Chess(fen);
  return game.board().map((row, r) =>
    row.map((cell, c) => {
      if (!cell) return null;
      const file = String.fromCharCode(97 + c);
      const rank = String(8 - r);
      return { type: cell.type, color: cell.color, square: `${file}${rank}` };
    }),
  );
}

export function getLegalChessMoves(fen: string, fromSquare?: string): LegalChessMove[] {
  const game = new Chess(fen);
  const rawMoves = fromSquare
    ? game.moves({ square: fromSquare as Square, verbose: true })
    : game.moves({ verbose: true });

  return rawMoves.map((m) => ({
    from: m.from,
    to: m.to,
    san: m.san,
    captured: m.captured,
    isPromotion: Boolean(m.promotion),
  }));
}

export function applyChessMove(
  state: ChessState,
  move: ChessMoveInput,
  expectedPlayerId?: string,
  nowMs: number = Date.now(),
): ChessMoveResult {
  if (state.status !== 'playing') {
    return { ok: false, error: 'GAME_FINISHED' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (expectedPlayerId && currentPlayer.id !== expectedPlayerId) {
    return { ok: false, error: 'NOT_YOUR_TURN' };
  }

  const game = new Chess(state.fen);
  let played: ChessJsMove;
  try {
    played = game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? 'q',
    });
  } catch {
    return { ok: false, error: 'ILLEGAL_MOVE' };
  }

  if (!played) {
    return { ok: false, error: 'ILLEGAL_MOVE' };
  }

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (played.captured) {
    if (played.color === 'w') capturedByWhite.push(played.captured);
    else capturedByBlack.push(played.captured);
  }

  let status: 'playing' | 'finished' = 'playing';
  let endReason: ChessEndReason | null = null;
  let winnerIds: string[] = [];

  if (game.isCheckmate()) {
    status = 'finished';
    endReason = 'checkmate';
    winnerIds = [currentPlayer.id];
  } else if (game.isStalemate()) {
    status = 'finished';
    endReason = 'stalemate';
    winnerIds = [state.players[0].id, state.players[1].id];
  } else if (game.isThreefoldRepetition()) {
    status = 'finished';
    endReason = 'threefold';
    winnerIds = [state.players[0].id, state.players[1].id];
  } else if (game.isInsufficientMaterial()) {
    status = 'finished';
    endReason = 'insufficient';
    winnerIds = [state.players[0].id, state.players[1].id];
  } else if (game.isDraw()) {
    status = 'finished';
    endReason = 'draw';
    winnerIds = [state.players[0].id, state.players[1].id];
  }

  const nextIndex: 0 | 1 = status === 'finished' ? state.currentPlayerIndex : game.turn() === 'w' ? 0 : 1;
  const newFen = game.fen();
  const moveRecord: ChessLastMove = {
    from: played.from,
    to: played.to,
    san: played.san,
    ...(played.captured ? { captured: played.captured } : {}),
    playerId: currentPlayer.id,
  };

  let nextClockMs: [number, number] | null = state.clockMs
    ? [state.clockMs[0], state.clockMs[1]]
    : null;
  if (nextClockMs && state.clockConfig) {
    const idx = state.currentPlayerIndex;
    const elapsed = state.clockUpdatedAt ? Math.max(0, nowMs - state.clockUpdatedAt) : 0;
    const afterDeduct = Math.max(0, nextClockMs[idx] - elapsed);
    if (afterDeduct <= 0 && status === 'playing') {
      // Flag fell before move completed!
      nextClockMs[idx] = 0;
      const winner = state.players[1 - idx];
      return {
        ok: true,
        state: {
          ...state,
          clockMs: nextClockMs,
          clockUpdatedAt: null,
          drawOfferBy: null,
          status: 'finished',
          endReason: 'timeout',
          winnerIds: [winner.id],
        },
      };
    }
    nextClockMs[idx] = afterDeduct + state.clockConfig.incrementSec * 1000;
  }

  return {
    ok: true,
    state: {
      ...state,
      fen: newFen,
      clockMs: nextClockMs,
      clockUpdatedAt: nextClockMs ? (status === 'finished' ? null : nowMs) : null,
      currentPlayerIndex: nextIndex,
      moveCount: state.moveCount + 1,
      history: [...state.history, played.san],
      fenHistory: [...(state.fenHistory ?? [state.fen]), newFen],
      lastMoveHistory: [...(state.lastMoveHistory ?? [null]), moveRecord],
      lastMove: moveRecord,
      capturedByWhite,
      capturedByBlack,
      inCheck: game.inCheck(),
      drawOfferBy: null,
      status,
      endReason,
      winnerIds,
    },
  };
}

export function offerChessDraw(state: ChessState, playerId: string): ChessMoveResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  if (!state.players.some((p) => p.id === playerId)) {
    return { ok: false, error: 'PLAYER_NOT_FOUND' };
  }
  return {
    ok: true,
    state: {
      ...state,
      drawOfferBy: playerId,
    },
  };
}

export function respondChessDraw(
  state: ChessState,
  respondingPlayerId: string,
  accept: boolean,
): ChessMoveResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  if (!state.drawOfferBy || state.drawOfferBy === respondingPlayerId) {
    return { ok: false, error: 'NO_DRAW_OFFER' };
  }
  if (!accept) {
    return { ok: true, state: { ...state, drawOfferBy: null } };
  }
  return {
    ok: true,
    state: {
      ...state,
      drawOfferBy: null,
      clockUpdatedAt: null,
      status: 'finished',
      endReason: 'agreed-draw',
      winnerIds: [state.players[0].id, state.players[1].id],
    },
  };
}

export function timeoutChessGame(state: ChessState, timedOutPlayerId: string): ChessMoveResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const idx = state.players.findIndex((p) => p.id === timedOutPlayerId);
  if (idx === -1) return { ok: false, error: 'PLAYER_NOT_FOUND' };
  const winner = state.players[1 - idx];
  const nextClockMs: [number, number] | null = state.clockMs
    ? [idx === 0 ? 0 : state.clockMs[0], idx === 1 ? 0 : state.clockMs[1]]
    : null;
  return {
    ok: true,
    state: {
      ...state,
      clockMs: nextClockMs,
      clockUpdatedAt: null,
      drawOfferBy: null,
      status: 'finished',
      endReason: 'timeout',
      winnerIds: [winner.id],
    },
  };
}

export function undoChessMove(
  state: ChessState,
  steps: number = 1,
  nowMs: number = Date.now(),
): ChessMoveResult {
  const fens = state.fenHistory ?? [state.fen];
  if (fens.length <= 1) return { ok: false, error: 'NOTHING_TO_UNDO' };
  const actualSteps = Math.min(Math.max(1, steps), fens.length - 1);
  const nextLen = fens.length - actualSteps;
  const targetFen = fens[nextLen - 1];
  const game = new Chess(targetFen);

  const nextLastMoveHistory = (state.lastMoveHistory ?? [null]).slice(0, nextLen);
  const nextHistory = state.history.slice(0, Math.max(0, nextLen - 1));

  // Recompute captured pieces accurately from remaining move history
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  for (let i = 1; i < nextLastMoveHistory.length; i++) {
    const lm = nextLastMoveHistory[i];
    if (lm?.captured) {
      if (lm.playerId === state.players[0].id) capturedByWhite.push(lm.captured);
      else capturedByBlack.push(lm.captured);
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      fen: targetFen,
      currentPlayerIndex: game.turn() === 'w' ? 0 : 1,
      moveCount: nextHistory.length,
      history: nextHistory,
      fenHistory: fens.slice(0, nextLen),
      lastMoveHistory: nextLastMoveHistory,
      lastMove: nextLastMoveHistory[nextLastMoveHistory.length - 1] ?? null,
      capturedByWhite,
      capturedByBlack,
      inCheck: game.inCheck(),
      drawOfferBy: null,
      status: 'playing',
      endReason: null,
      winnerIds: [],
      clockUpdatedAt: state.clockMs ? nowMs : null,
    },
  };
}

/** Evaluates any FEN from White's perspective (+centipawns favors White, - favors Black) */
export function evaluateChessFen(fen: string): { centipawns: number; isMate: boolean; mateFor?: 'w' | 'b' } {
  const game = new Chess(fen);
  if (game.isCheckmate()) {
    const winner = game.turn() === 'w' ? 'b' : 'w';
    return { centipawns: winner === 'w' ? 10000 : -10000, isMate: true, mateFor: winner };
  }
  if (game.isDraw() || game.isStalemate() || game.isInsufficientMaterial()) {
    return { centipawns: 0, isMate: false };
  }
  return { centipawns: evaluatePosition(game), isMate: false };
}

export function resignChessGame(state: ChessState, resigningPlayerId: string): ChessMoveResult {
  if (state.status !== 'playing') {
    return { ok: false, error: 'GAME_FINISHED' };
  }
  const winner = state.players.find((p) => p.id !== resigningPlayerId);
  if (!winner) return { ok: false, error: 'PLAYER_NOT_FOUND' };

  return {
    ok: true,
    state: {
      ...state,
      status: 'finished',
      endReason: 'resign',
      winnerIds: [winner.id],
    },
  };
}

// === CHESS MATERIAL & PIECE-SQUARE TABLES (Michniewski Simplified Evaluation) ===

export const CHESS_PIECE_POINTS: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_CENTIPAWNS: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PST: Record<PieceSymbol, number[][]> = {
  p: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 25, 25, 10, 5, 5],
    [0, 0, 0, 20, 20, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  n: [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 10, 15, 15, 10, 0, -30],
    [-30, 5, 15, 20, 20, 15, 5, -30],
    [-30, 0, 15, 20, 20, 15, 0, -30],
    [-30, 5, 10, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50],
  ],
  b: [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 10, 10, 5, 0, -10],
    [-10, 5, 5, 10, 10, 5, 5, -10],
    [-10, 0, 10, 10, 10, 10, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 5, 0, 0, 0, 0, 5, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20],
  ],
  r: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [5, 10, 10, 10, 10, 10, 10, 5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [0, 0, 0, 5, 5, 0, 0, 0],
  ],
  q: [
    [-20, -10, -10, -5, -5, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-5, 0, 5, 5, 5, 5, 0, -5],
    [0, 0, 5, 5, 5, 5, 0, -5],
    [-10, 5, 5, 5, 5, 5, 0, -10],
    [-10, 0, 5, 0, 0, 0, 0, -10],
    [-20, -10, -10, -5, -5, -10, -10, -20],
  ],
  k: [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [20, 30, 10, 0, 0, 10, 30, 20],
  ],
};

function evaluatePosition(game: Chess): number {
  if (game.isCheckmate()) {
    return game.turn() === 'w' ? -99999 : 99999;
  }
  if (game.isDraw() || game.isStalemate() || game.isInsufficientMaterial()) {
    return 0;
  }

  let total = 0;
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const pstRow = piece.color === 'w' ? r : 7 - r;
      const val = PIECE_CENTIPAWNS[piece.type] + PST[piece.type][pstRow][c];
      total += piece.color === 'w' ? val : -val;
    }
  }
  return total;
}

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5', 'c4', 'f4', 'c5', 'f5', 'c3', 'f3', 'c6', 'f6']);

function scoreMoveOrder(m: ChessJsMove): number {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_CENTIPAWNS[m.captured] - PIECE_CENTIPAWNS[m.piece];
  }
  if (m.promotion) s += 800;
  if (m.san.includes('+')) s += 60;
  if (CENTER_SQUARES.has(m.to)) s += 35;
  if (m.piece === 'n' || m.piece === 'b') s += 15;
  if (m.san === 'O-O' || m.san === 'O-O-O') s += 50;
  return s;
}

interface SearchBudget {
  deadlineMs: number;
  timedOut: boolean;
}

function quiescence(
  game: Chess,
  alpha: number,
  beta: number,
  maximizing: boolean,
  qDepth: number,
  budget: SearchBudget,
): number {
  if (Date.now() > budget.deadlineMs) {
    budget.timedOut = true;
    return 0;
  }
  const standPat = evaluatePosition(game);
  if (qDepth <= 0) return standPat;

  if (maximizing) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
  }

  const captures = game
    .moves({ verbose: true })
    .filter((m) => Boolean(m.captured || m.promotion))
    .sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  for (const m of captures) {
    game.move(m);
    const score = quiescence(game, alpha, beta, !maximizing, qDepth - 1, budget);
    game.undo();
    if (budget.timedOut) return 0;
    if (maximizing) {
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    } else {
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
  }
  return maximizing ? alpha : beta;
}

function chessAlphaBeta(
  game: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  useQuiescence: boolean,
  budget: SearchBudget,
): number {
  if (Date.now() > budget.deadlineMs) {
    budget.timedOut = true;
    return 0;
  }
  if (game.isGameOver()) {
    const score = evaluatePosition(game);
    return score > 50000 ? score + depth * 50 : score < -50000 ? score - depth * 50 : score;
  }
  if (depth === 0) {
    return useQuiescence
      ? quiescence(game, alpha, beta, maximizing, 3, budget)
      : evaluatePosition(game);
  }

  const moves = game
    .moves({ verbose: true })
    .sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      game.move(m);
      const val = chessAlphaBeta(game, depth - 1, alpha, beta, false, useQuiescence, budget);
      game.undo();
      if (budget.timedOut) return 0;
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      game.move(m);
      const val = chessAlphaBeta(game, depth - 1, alpha, beta, true, useQuiescence, budget);
      game.undo();
      if (budget.timedOut) return 0;
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

const OPENING_BOOK: Record<string, ChessMoveInput[]> = {
  // Starting position (White to move)
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': [
    { from: 'e2', to: 'e4' },
    { from: 'd2', to: 'd4' },
    { from: 'g1', to: 'f3' },
    { from: 'c2', to: 'c4' },
  ],
  // After 1. e4 (Black to move): Classical, Sicilian, French, Caro-Kann, Knight dev
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': [
    { from: 'e7', to: 'e5' },
    { from: 'c7', to: 'c5' },
    { from: 'e7', to: 'e6' },
    { from: 'c7', to: 'c6' },
    { from: 'g8', to: 'f6' },
  ],
  // After 1. d4 (Black to move)
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': [
    { from: 'd7', to: 'd5' },
    { from: 'g8', to: 'f6' },
    { from: 'e7', to: 'e6' },
  ],
  // After 1. e4 e5 2. Nf3 (Black to move)
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': [
    { from: 'b8', to: 'c6' },
    { from: 'g8', to: 'f6' },
  ],
};

export function chooseChessAIMove(
  fen: string,
  difficulty: AIDifficulty,
  rng: () => number = Math.random,
): ChessMoveInput | null {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return null;

  // Principled opening variety for Medium & Hard
  if (difficulty !== 'easy') {
    const fenKey = fen.split(' ').slice(0, 4).join(' ');
    const bookMoves = OPENING_BOOK[fenKey];
    if (bookMoves && bookMoves.length > 0) {
      return bookMoves[Math.floor(rng() * bookMoves.length)];
    }
  }

  const isWhite = game.turn() === 'w';

  // EASY: 45% random legal move, 55% 1-ply greedy capture/positional pick
  if (difficulty === 'easy' && rng() < 0.45) {
    const pick = moves[Math.floor(rng() * moves.length)];
    return {
      from: pick.from,
      to: pick.to,
      promotion: (pick.promotion as ChessPromotion) ?? undefined,
    };
  }

  const maxDepth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;
  const useQuiescence = difficulty === 'hard';
  const budgetMs = difficulty === 'hard' ? 650 : 250;
  const budget: SearchBudget = { deadlineMs: Date.now() + budgetMs, timedOut: false };

  const ordered = [...moves].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  let bestMove = ordered[0];

  // Iterative deepening: complete depth 1 unconditionally, then deepen while budget remains.
  // Never adopt a partial/aborted iteration, and NEVER apply jitter to fail-hard cutoffs!
  for (let depth = 1; depth <= maxDepth; depth++) {
    let iterBestMove = ordered[0];
    let iterBestScore = isWhite ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    const iterBudget: SearchBudget =
      depth === 1 ? { deadlineMs: Number.MAX_SAFE_INTEGER, timedOut: false } : budget;

    for (const m of ordered) {
      game.move(m);
      const val = chessAlphaBeta(
        game,
        depth - 1,
        alpha,
        beta,
        !isWhite,
        useQuiescence && depth >= 2,
        iterBudget,
      );
      game.undo();

      if (iterBudget.timedOut) break;

      if (isWhite) {
        if (val > iterBestScore) {
          iterBestScore = val;
          iterBestMove = m;
        }
        if (val > alpha) alpha = val;
      } else {
        if (val < iterBestScore) {
          iterBestScore = val;
          iterBestMove = m;
        }
        if (val < beta) beta = val;
      }
    }

    if (!iterBudget.timedOut) {
      bestMove = iterBestMove;
      // Put PV (best move from this depth) first for faster pruning on next depth
      const idx = ordered.indexOf(bestMove);
      if (idx > 0) {
        ordered.splice(idx, 1);
        ordered.unshift(bestMove);
      }
      // If forced mate found, stop immediately
      if (Math.abs(iterBestScore) > 50000) break;
    } else {
      break;
    }
  }

  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: (bestMove.promotion as ChessPromotion) ?? undefined,
  };
}
