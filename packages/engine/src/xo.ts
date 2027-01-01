import type { AIDifficulty, PlayerInfo } from './types.js';

export type GameType = 'dots' | 'xo' | 'chess' | 'snakes' | 'uno' | 'rummy51' | 'ludo';
export type XOMode = 'classic-3' | 'infinity-3' | 'grid-5' | 'ultimate-9';

export interface XOConfig {
  mode: XOMode;
  blitzSeconds: number | null;
  players: [PlayerInfo, PlayerInfo];
}

export interface XOMove {
  row: number;
  col: number;
}

export interface XOWinLine {
  cells: { row: number; col: number }[];
  winnerId: string;
}

export interface XOState {
  mode: XOMode;
  size: number;
  winLength: number;
  maxPiecesPerPlayer: number | null; // 3 for infinity-3, null otherwise
  blitzSeconds: number | null;
  players: [PlayerInfo, PlayerInfo];
  /** Board cells: playerId or null */
  board: (string | null)[][];
  /** Ultimate 9x9: 3x3 macro board tracking winnerId, 'draw', or null per sub-board */
  macroBoard?: (string | 'draw' | null)[][];
  /** Ultimate 9x9: forced sub-board (0..2, 0..2), or null if player may play in any open sub-board */
  activeSubBoard?: { row: number; col: number } | null;
  /** Per-player FIFO queue of placed pieces (used for infinity-3 vanishing rule) */
  pieceQueues: Record<string, { row: number; col: number }[]>;
  currentPlayerIndex: number;
  moveCount: number;
  lastMove: {
    row: number;
    col: number;
    playerId: string;
    vanished?: { row: number; col: number } | null;
  } | null;
  status: 'playing' | 'finished';
  winnerIds: string[]; // [winnerId] for win, [p1, p2] for draw
  winLine: XOWinLine | null;
}

export type XOMoveResult =
  | { ok: true; state: XOState }
  | { ok: false; error: string };

export const XO_MODE_PRESETS = [
  {
    id: 'classic-3' as const,
    size: 3,
    winLength: 3,
    labelAr: 'كلاسيكي 3×3',
    labelEn: 'Classic 3×3',
    descAr: '3 في صف واحد للفوز',
    descEn: '3 in a row wins',
  },
  {
    id: 'infinity-3' as const,
    size: 3,
    winLength: 3,
    labelAr: 'لانهائية (بلا تعادل)',
    labelEn: 'Infinity (No Draws)',
    descAr: 'حد أقصى 3 رموز — الأقدم يختفي!',
    descEn: 'Max 3 marks — oldest vanishes!',
  },
  {
    id: 'grid-5' as const,
    size: 5,
    winLength: 4,
    labelAr: 'تكتيكي 5×5 (4 متتالية)',
    labelEn: 'Tactical 5×5 (Connect 4)',
    descAr: 'وصل 4 رموز متتالية على لوحة 5×5',
    descEn: 'Connect 4 in a row on 5×5',
  },
  {
    id: 'ultimate-9' as const,
    size: 9,
    winLength: 3,
    labelAr: 'الخارقة 9×9 (Ultimate)',
    labelEn: 'Ultimate 9×9',
    descAr: '9 لوحات مترابطة — خانتك تحدد لوحة خصمك!',
    descEn: '9 linked boards — your cell targets opponent’s board!',
  },
] as const;

export function createXOState(config: XOConfig): XOState {
  const size = config.mode === 'ultimate-9' ? 9 : config.mode === 'grid-5' ? 5 : 3;
  const winLength = config.mode === 'grid-5' ? 4 : 3;
  const maxPiecesPerPlayer = config.mode === 'infinity-3' ? 3 : null;

  const board: (string | null)[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null),
  );

  const pieceQueues: Record<string, { row: number; col: number }[]> = {
    [config.players[0].id]: [],
    [config.players[1].id]: [],
  };

  const isUltimate = config.mode === 'ultimate-9';

  return {
    mode: config.mode,
    size,
    winLength,
    maxPiecesPerPlayer,
    blitzSeconds: config.blitzSeconds,
    players: [{ ...config.players[0] }, { ...config.players[1] }],
    board,
    ...(isUltimate
      ? {
          macroBoard: Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => null)),
          activeSubBoard: null,
        }
      : {}),
    pieceQueues,
    currentPlayerIndex: 0,
    moveCount: 0,
    lastMove: null,
    status: 'playing',
    winnerIds: [],
    winLine: null,
  };
}

function getSubBoardSlice(board: (string | null)[][], br: number, bc: number): (string | null)[][] {
  const r0 = br * 3;
  const c0 = bc * 3;
  return [
    [board[r0][c0], board[r0][c0 + 1], board[r0][c0 + 2]],
    [board[r0 + 1][c0], board[r0 + 1][c0 + 1], board[r0 + 1][c0 + 2]],
    [board[r0 + 2][c0], board[r0 + 2][c0 + 1], board[r0 + 2][c0 + 2]],
  ];
}

function evaluateMacroWinLine(macroBoard: (string | 'draw' | null)[][]): XOWinLine | null {
  const clean = macroBoard.map((row) => row.map((v) => (v === 'draw' ? null : v)));
  return findXOWinLine(clean, 3, 3);
}

export function getAvailableXOMoves(state: XOState): XOMove[] {
  const moves: XOMove[] = [];
  if (state.mode === 'ultimate-9' && state.macroBoard) {
    const target = state.activeSubBoard;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.board[r][c] !== null) continue;
        const br = Math.floor(r / 3);
        const bc = Math.floor(c / 3);
        if (state.macroBoard[br][bc] !== null) continue;
        if (target && (target.row !== br || target.col !== bc)) continue;
        moves.push({ row: r, col: c });
      }
    }
    return moves;
  }

  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      if (state.board[r][c] === null) {
        moves.push({ row: r, col: c });
      }
    }
  }
  return moves;
}

/** Returns the cell that will vanish if the current player places their next mark in infinity-3 mode */
export function getNextVanishingCell(
  state: XOState,
  playerId?: string,
): { row: number; col: number } | null {
  if (!state.maxPiecesPerPlayer || state.status !== 'playing') return null;
  const pid = playerId ?? state.players[state.currentPlayerIndex]?.id;
  if (!pid) return null;
  const q = state.pieceQueues[pid] ?? [];
  return q.length >= state.maxPiecesPerPlayer ? q[0] : null;
}

export function findXOWinLine(
  board: (string | null)[][],
  size: number,
  winLength: number,
): XOWinLine | null {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const owner = board[r][c];
      if (!owner) continue;
      for (const [dr, dc] of dirs) {
        const endR = r + dr * (winLength - 1);
        const endC = c + dc * (winLength - 1);
        if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;

        const cells: { row: number; col: number }[] = [{ row: r, col: c }];
        let matched = true;
        for (let step = 1; step < winLength; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (board[nr][nc] !== owner) {
            matched = false;
            break;
          }
          cells.push({ row: nr, col: nc });
        }
        if (matched) {
          return { cells, winnerId: owner };
        }
      }
    }
  }
  return null;
}

export function applyXOMove(
  state: XOState,
  move: XOMove,
  expectedPlayerId?: string,
): XOMoveResult {
  if (state.status !== 'playing') {
    return { ok: false, error: 'GAME_FINISHED' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (expectedPlayerId && currentPlayer.id !== expectedPlayerId) {
    return { ok: false, error: 'NOT_YOUR_TURN' };
  }

  if (
    !Number.isInteger(move.row) ||
    !Number.isInteger(move.col) ||
    move.row < 0 ||
    move.row >= state.size ||
    move.col < 0 ||
    move.col >= state.size
  ) {
    return { ok: false, error: 'OUT_OF_BOUNDS' };
  }

  if (state.board[move.row][move.col] !== null) {
    return { ok: false, error: 'CELL_TAKEN' };
  }

  // Ultimate 9x9 rules branch
  if (state.mode === 'ultimate-9' && state.macroBoard) {
    const br = Math.floor(move.row / 3);
    const bc = Math.floor(move.col / 3);
    if (state.macroBoard[br][bc] !== null) {
      return { ok: false, error: 'SUBBOARD_CLOSED' };
    }
    if (
      state.activeSubBoard &&
      (state.activeSubBoard.row !== br || state.activeSubBoard.col !== bc)
    ) {
      return { ok: false, error: 'WRONG_SUBBOARD' };
    }

    const nextBoard = state.board.map((row) => [...row]);
    const nextMacro = state.macroBoard.map((row) => [...row]);
    nextBoard[move.row][move.col] = currentPlayer.id;

    // Check if current sub-board was just won or filled
    const subSlice = getSubBoardSlice(nextBoard, br, bc);
    const subWin = findXOWinLine(subSlice, 3, 3);
    if (subWin) {
      nextMacro[br][bc] = subWin.winnerId;
    } else if (subSlice.every((row) => row.every((c) => c !== null))) {
      nextMacro[br][bc] = 'draw';
    }

    // Check macro 3x3 win
    const macroWin = evaluateMacroWinLine(nextMacro);
    let status: 'playing' | 'finished' = 'playing';
    let winnerIds: string[] = [];

    if (macroWin) {
      status = 'finished';
      winnerIds = [macroWin.winnerId];
    } else if (nextMacro.every((row) => row.every((c) => c !== null))) {
      status = 'finished';
      // Tiebreak by most sub-boards captured, else draw
      let p0 = 0;
      let p1 = 0;
      for (const row of nextMacro) {
        for (const c of row) {
          if (c === state.players[0].id) p0++;
          else if (c === state.players[1].id) p1++;
        }
      }
      if (p0 > p1) winnerIds = [state.players[0].id];
      else if (p1 > p0) winnerIds = [state.players[1].id];
      else winnerIds = [state.players[0].id, state.players[1].id];
    }

    // Next forced sub-board is the local (row % 3, col % 3) cell unless that sub-board is closed
    const nextBr = move.row % 3;
    const nextBc = move.col % 3;
    const nextActiveSubBoard =
      status === 'finished'
        ? null
        : nextMacro[nextBr][nextBc] === null
          ? { row: nextBr, col: nextBc }
          : null;

    return {
      ok: true,
      state: {
        ...state,
        board: nextBoard,
        macroBoard: nextMacro,
        activeSubBoard: nextActiveSubBoard,
        currentPlayerIndex:
          status === 'finished' ? state.currentPlayerIndex : 1 - state.currentPlayerIndex,
        moveCount: state.moveCount + 1,
        lastMove: {
          row: move.row,
          col: move.col,
          playerId: currentPlayer.id,
          vanished: null,
        },
        status,
        winnerIds,
        winLine: macroWin,
      },
    };
  }

  const nextBoard = state.board.map((row) => [...row]);
  const nextQueues: Record<string, { row: number; col: number }[]> = {
    [state.players[0].id]: [...(state.pieceQueues[state.players[0].id] ?? [])],
    [state.players[1].id]: [...(state.pieceQueues[state.players[1].id] ?? [])],
  };

  let vanished: { row: number; col: number } | null = null;
  const myQueue = nextQueues[currentPlayer.id];
  if (state.maxPiecesPerPlayer && myQueue.length >= state.maxPiecesPerPlayer) {
    const oldest = myQueue.shift()!;
    nextBoard[oldest.row][oldest.col] = null;
    vanished = oldest;
  }

  nextBoard[move.row][move.col] = currentPlayer.id;
  myQueue.push({ row: move.row, col: move.col });

  const winLine = findXOWinLine(nextBoard, state.size, state.winLength);
  let status: 'playing' | 'finished' = 'playing';
  let winnerIds: string[] = [];

  if (winLine) {
    status = 'finished';
    winnerIds = [winLine.winnerId];
  } else if (!state.maxPiecesPerPlayer) {
    const hasEmpty = nextBoard.some((row) => row.some((cell) => cell === null));
    if (!hasEmpty) {
      status = 'finished';
      winnerIds = [state.players[0].id, state.players[1].id];
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      board: nextBoard,
      pieceQueues: nextQueues,
      currentPlayerIndex: status === 'finished' ? state.currentPlayerIndex : 1 - state.currentPlayerIndex,
      moveCount: state.moveCount + 1,
      lastMove: {
        row: move.row,
        col: move.col,
        playerId: currentPlayer.id,
        vanished,
      },
      status,
      winnerIds,
      winLine,
    },
  };
}

// === X-O AI SOLVER (Easy / Medium / Hard Alpha-Beta Minimax) ===

function scoreXOHeuristic(state: XOState, aiId: string): number {
  const oppId = state.players.find((p) => p.id !== aiId)!.id;
  if (state.status === 'finished') {
    if (state.winnerIds.length > 1) return 0;
    return state.winnerIds[0] === aiId ? 1000 : -1000;
  }

  if (state.mode === 'ultimate-9' && state.macroBoard) {
    let score = 0;
    const mb = state.macroBoard;
    // Macro board wins & center macro value
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const w = mb[r][c];
        const weight = r === 1 && c === 1 ? 140 : (r === 0 || r === 2) && (c === 0 || c === 2) ? 105 : 85;
        if (w === aiId) score += weight;
        else if (w === oppId) score -= weight;
      }
    }
    // Macro 2-in-a-row threats
    const lines = [
      [[0, 0], [0, 1], [0, 2]],
      [[1, 0], [1, 1], [1, 2]],
      [[2, 0], [2, 1], [2, 2]],
      [[0, 0], [1, 0], [2, 0]],
      [[0, 1], [1, 1], [2, 1]],
      [[0, 2], [1, 2], [2, 2]],
      [[0, 0], [1, 1], [2, 2]],
      [[0, 2], [1, 1], [2, 0]],
    ];
    for (const line of lines) {
      let a = 0;
      let o = 0;
      for (const [r, c] of line) {
        if (mb[r][c] === aiId) a++;
        else if (mb[r][c] === oppId) o++;
      }
      if (a === 2 && o === 0) score += 180;
      else if (o === 2 && a === 0) score -= 200;
    }
    // Penalize giving free-choice to opponent
    if (state.activeSubBoard === null) {
      const currentIsAI = state.players[state.currentPlayerIndex].id === aiId;
      score += currentIsAI ? 35 : -35;
    }
    return score;
  }

  // Heuristic for 5x5 / depth-cutoff: count open lines & center control
  let score = 0;
  const { size, winLength, board } = state;
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  const center = Math.floor(size / 2);
  if (board[center][center] === aiId) score += 12;
  else if (board[center][center] === oppId) score -= 12;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      for (const [dr, dc] of dirs) {
        const endR = r + dr * (winLength - 1);
        const endC = c + dc * (winLength - 1);
        if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;

        let aiCount = 0;
        let oppCount = 0;
        for (let k = 0; k < winLength; k++) {
          const val = board[r + dr * k][c + dc * k];
          if (val === aiId) aiCount++;
          else if (val === oppId) oppCount++;
        }
        if (aiCount > 0 && oppCount === 0) {
          score += aiCount === winLength - 1 ? 80 : aiCount * aiCount * 6;
        } else if (oppCount > 0 && aiCount === 0) {
          score -= oppCount === winLength - 1 ? 90 : oppCount * oppCount * 6;
        }
      }
    }
  }
  return score;
}

function xoAlphaBeta(
  state: XOState,
  depth: number,
  alpha: number,
  beta: number,
  aiId: string,
  deadlineMs: number,
): { score: number; move: XOMove | null } {
  if (state.status === 'finished') {
    if (state.winnerIds.length > 1) return { score: 0, move: null };
    return {
      score: state.winnerIds[0] === aiId ? 1000 + depth * 10 : -1000 - depth * 10,
      move: null,
    };
  }
  if (depth === 0 || Date.now() > deadlineMs) {
    return { score: scoreXOHeuristic(state, aiId), move: null };
  }

  const moves = getAvailableXOMoves(state);
  if (moves.length === 0) return { score: 0, move: null };

  const isMax = state.players[state.currentPlayerIndex].id === aiId;
  let bestMove = moves[0];
  let bestScore = isMax ? -Infinity : Infinity;

  // Order center first for sharper pruning
  const center = Math.floor(state.size / 2);
  const ordered = [...moves].sort((a, b) => {
    const da = Math.abs(a.row - center) + Math.abs(a.col - center);
    const db = Math.abs(b.row - center) + Math.abs(b.col - center);
    return da - db;
  });

  for (const m of ordered) {
    const res = applyXOMove(state, m);
    if (!res.ok) continue;
    const child = xoAlphaBeta(res.state, depth - 1, alpha, beta, aiId, deadlineMs);
    if (isMax) {
      if (child.score > bestScore) {
        bestScore = child.score;
        bestMove = m;
      }
      alpha = Math.max(alpha, bestScore);
      if (beta <= alpha) break;
    } else {
      if (child.score < bestScore) {
        bestScore = child.score;
        bestMove = m;
      }
      beta = Math.min(beta, bestScore);
      if (beta <= alpha) break;
    }
  }
  return { score: bestScore, move: bestMove };
}

export function chooseXOAIMove(
  state: XOState,
  difficulty: AIDifficulty,
  rng: () => number = Math.random,
): XOMove | null {
  if (state.status !== 'playing') return null;
  const moves = getAvailableXOMoves(state);
  if (moves.length === 0) return null;

  const aiId = state.players[state.currentPlayerIndex].id;
  const oppId = state.players[1 - state.currentPlayerIndex].id;

  // Check immediate winning move
  const winningMove = moves.find((m) => {
    const r = applyXOMove(state, m);
    return r.ok && r.state.status === 'finished' && r.state.winnerIds.includes(aiId);
  });

  // Check immediate block move
  const blockMove = moves.find((m) => {
    const simulatedOppState: XOState = {
      ...state,
      currentPlayerIndex: 1 - state.currentPlayerIndex,
    };
    const r = applyXOMove(simulatedOppState, m);
    return r.ok && r.state.status === 'finished' && r.state.winnerIds.includes(oppId);
  });

  if (difficulty === 'easy') {
    if (winningMove && rng() < 0.65) return winningMove;
    return moves[Math.floor(rng() * moves.length)];
  }

  if (difficulty === 'medium') {
    if (winningMove) return winningMove;
    if (blockMove) return blockMove;
    const center = Math.floor(state.size / 2);
    const centerMove = moves.find((m) => m.row === center && m.col === center);
    if (centerMove && rng() < 0.7) {
      return centerMove;
    }
    return moves[Math.floor(rng() * moves.length)];
  }

  // HARD: Instant win/block check + Full Minimax Alpha-Beta (unbeatable on 3x3!)
  if (winningMove) return winningMove;
  if (blockMove) return blockMove;

  const maxDepth =
    state.mode === 'classic-3'
      ? 9
      : state.mode === 'infinity-3'
        ? 6
        : state.mode === 'ultimate-9'
          ? 2
          : 3;
  const { move } = xoAlphaBeta(state, maxDepth, -Infinity, Infinity, aiId, Date.now() + 220);
  return move ?? moves[0];
}
