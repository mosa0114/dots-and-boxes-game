import { Chess, type Color, type Move as ChessJsMove, type PieceSymbol, type Square } from 'chess.js';
import type { AIDifficulty, PlayerInfo } from './types.js';

export type ChessPromotion = 'q' | 'r' | 'b' | 'n';

export interface ChessMoveInput {
  from: string;
  to: string;
  promotion?: ChessPromotion;
}

export interface ChessConfig {
  blitzSeconds: number | null;
  players: [PlayerInfo, PlayerInfo]; // [White, Black]
  initialFen?: string;
}

export type ChessEndReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'insufficient'
  | 'draw'
  | 'resign'
  | 'timeout';

export interface ChessState {
  fen: string;
  blitzSeconds: number | null;
  players: [PlayerInfo, PlayerInfo];
  currentPlayerIndex: 0 | 1;
  moveCount: number;
  history: string[];
  lastMove: {
    from: string;
    to: string;
    san: string;
    captured?: PieceSymbol;
    playerId: string;
  } | null;
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  inCheck: boolean;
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

export function createChessState(config: ChessConfig): ChessState {
  const game = config.initialFen ? new Chess(config.initialFen) : new Chess();
  const turnIndex: 0 | 1 = game.turn() === 'w' ? 0 : 1;

  return {
    fen: game.fen(),
    blitzSeconds: config.blitzSeconds,
    players: [
      { ...config.players[0], initial: '♔' },
      { ...config.players[1], initial: '♚' },
    ],
    currentPlayerIndex: turnIndex,
    moveCount: 0,
    history: [],
    lastMove: null,
    capturedByWhite: [],
    capturedByBlack: [],
    inCheck: game.inCheck(),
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

  return {
    ok: true,
    state: {
      ...state,
      fen: game.fen(),
      currentPlayerIndex: nextIndex,
      moveCount: state.moveCount + 1,
      history: [...state.history, played.san],
      lastMove: {
        from: played.from,
        to: played.to,
        san: played.san,
        ...(played.captured ? { captured: played.captured } : {}),
        playerId: currentPlayer.id,
      },
      capturedByWhite,
      capturedByBlack,
      inCheck: game.inCheck(),
      status,
      endReason,
      winnerIds,
    },
  };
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

function quiescence(
  game: Chess,
  alpha: number,
  beta: number,
  maximizing: boolean,
  qDepth: number,
  deadlineMs: number,
): number {
  const standPat = evaluatePosition(game);
  if (qDepth <= 0 || Date.now() > deadlineMs) return standPat;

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
    const score = quiescence(game, alpha, beta, !maximizing, qDepth - 1, deadlineMs);
    game.undo();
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
  deadlineMs: number,
): number {
  if (game.isGameOver()) {
    const score = evaluatePosition(game);
    return score > 50000 ? score + depth * 50 : score < -50000 ? score - depth * 50 : score;
  }
  if (depth === 0 || Date.now() > deadlineMs) {
    return useQuiescence
      ? quiescence(game, alpha, beta, maximizing, 3, deadlineMs)
      : evaluatePosition(game);
  }

  const moves = game
    .moves({ verbose: true })
    .sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      game.move(m);
      const val = chessAlphaBeta(game, depth - 1, alpha, beta, false, useQuiescence, deadlineMs);
      game.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      game.move(m);
      const val = chessAlphaBeta(game, depth - 1, alpha, beta, true, useQuiescence, deadlineMs);
      game.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseChessAIMove(
  fen: string,
  difficulty: AIDifficulty,
  rng: () => number = Math.random,
): ChessMoveInput | null {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return null;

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
  const deadlineMs = Date.now() + budgetMs;

  const ordered = [...moves].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  let bestMove = ordered[0];

  // Iterative deepening: always complete depth 1 first, then deepen while budget remains.
  // Never adopt a partial/aborted deeper iteration so timeout never degrades move quality.
  for (let depth = 1; depth <= maxDepth; depth++) {
    let iterBestMove = ordered[0];
    let iterBestScore = isWhite ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    let completed = true;

    for (const m of ordered) {
      if (depth > 1 && Date.now() > deadlineMs) {
        completed = false;
        break;
      }
      game.move(m);
      const val = chessAlphaBeta(
        game,
        depth - 1,
        alpha,
        beta,
        !isWhite,
        useQuiescence && depth >= 2,
        deadlineMs,
      );
      game.undo();

      if (depth > 1 && Date.now() > deadlineMs) {
        completed = false;
        break;
      }

      // Small tie-break jitter for natural opening variety
      const jitter = (rng() - 0.5) * 4;
      if (isWhite) {
        if (val + jitter > iterBestScore) {
          iterBestScore = val + jitter;
          iterBestMove = m;
        }
        if (val > alpha) alpha = val;
      } else {
        if (val + jitter < iterBestScore) {
          iterBestScore = val + jitter;
          iterBestMove = m;
        }
        if (val < beta) beta = val;
      }
    }

    if (completed) {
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
