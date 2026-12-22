import type { BoxCell, GameConfig, GameState, Move, MoveResult } from './types.js';

export function getAdjacentBoxes(
  boxRows: number,
  boxCols: number,
  move: Move,
): { row: number; col: number }[] {
  const result: { row: number; col: number }[] = [];
  if (move.orientation === 'h') {
    if (move.row > 0) {
      result.push({ row: move.row - 1, col: move.col });
    }
    if (move.row < boxRows) {
      result.push({ row: move.row, col: move.col });
    }
  } else {
    if (move.col > 0) {
      result.push({ row: move.row, col: move.col - 1 });
    }
    if (move.col < boxCols) {
      result.push({ row: move.row, col: move.col });
    }
  }
  return result;
}

export function countBoxSides(
  hLines: (string | null)[][],
  vLines: (string | null)[][],
  row: number,
  col: number,
): number {
  let sides = 0;
  if (hLines[row][col] !== null) sides++;
  if (hLines[row + 1][col] !== null) sides++;
  if (vLines[row][col] !== null) sides++;
  if (vLines[row][col + 1] !== null) sides++;
  return sides;
}

export function isMoveInBounds(boxRows: number, boxCols: number, move: Move): boolean {
  if (!Number.isInteger(move.row) || !Number.isInteger(move.col)) return false;
  if (move.orientation === 'h') {
    return move.row >= 0 && move.row <= boxRows && move.col >= 0 && move.col < boxCols;
  }
  if (move.orientation === 'v') {
    return move.row >= 0 && move.row < boxRows && move.col >= 0 && move.col <= boxCols;
  }
  return false;
}

export function isLineTaken(state: GameState, move: Move): boolean {
  if (!isMoveInBounds(state.boxRows, state.boxCols, move)) return true;
  if (move.orientation === 'h') {
    return state.hLines[move.row][move.col] !== null;
  }
  return state.vLines[move.row][move.col] !== null;
}

export function getAvailableMoves(state: GameState): Move[] {
  const moves: Move[] = [];
  for (let r = 0; r <= state.boxRows; r++) {
    for (let c = 0; c < state.boxCols; c++) {
      if (state.hLines[r][c] === null) {
        moves.push({ orientation: 'h', row: r, col: c });
      }
    }
  }
  for (let r = 0; r < state.boxRows; r++) {
    for (let c = 0; c <= state.boxCols; c++) {
      if (state.vLines[r][c] === null) {
        moves.push({ orientation: 'v', row: r, col: c });
      }
    }
  }
  return moves;
}

export function createGameState(
  config: GameConfig,
  rng: () => number = Math.random,
): GameState {
  const boxRows = Math.max(2, Math.min(9, Math.floor(config.boxRows)));
  const boxCols = Math.max(2, Math.min(9, Math.floor(config.boxCols)));

  if (config.players.length < 2 || config.players.length > 4) {
    throw new Error('Dots and Boxes requires between 2 and 4 players.');
  }

  const hLines: (string | null)[][] = Array.from({ length: boxRows + 1 }, () =>
    Array.from({ length: boxCols }, () => null),
  );
  const vLines: (string | null)[][] = Array.from({ length: boxRows }, () =>
    Array.from({ length: boxCols + 1 }, () => null),
  );
  const boxes: (BoxCell | null)[][] = Array.from({ length: boxRows }, () =>
    Array.from({ length: boxCols }, () => null),
  );

  // For 'random-start' (Swedish/Icelandic style), place ~20% safe neutral lines
  // without creating any 3-sided box so nobody gets immediate free boxes.
  if (config.variant === 'random-start') {
    const allLines: Move[] = [];
    for (let r = 0; r <= boxRows; r++) {
      for (let c = 0; c < boxCols; c++) {
        allLines.push({ orientation: 'h', row: r, col: c });
      }
    }
    for (let r = 0; r < boxRows; r++) {
      for (let c = 0; c <= boxCols; c++) {
        allLines.push({ orientation: 'v', row: r, col: c });
      }
    }
    // Fisher-Yates shuffle
    for (let i = allLines.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [allLines[i], allLines[j]] = [allLines[j], allLines[i]];
    }

    const targetLines = Math.max(2, Math.floor(allLines.length * 0.2));
    let placed = 0;
    for (const m of allLines) {
      if (placed >= targetLines) break;
      const adj = getAdjacentBoxes(boxRows, boxCols, m);
      const createsThreeSided = adj.some(
        (b) => countBoxSides(hLines, vLines, b.row, b.col) >= 2,
      );
      if (!createsThreeSided) {
        if (m.orientation === 'h') {
          hLines[m.row][m.col] = 'neutral';
        } else {
          vLines[m.row][m.col] = 'neutral';
        }
        placed++;
      }
    }
  }

  const scores: Record<string, number> = {};
  const maxStreakByPlayer: Record<string, number> = {};
  const totalClockSec =
    config.totalClockSeconds && config.totalClockSeconds >= 30
      ? Math.floor(config.totalClockSeconds)
      : null;
  const clockMsByPlayer: Record<string, number> | null = totalClockSec ? {} : null;

  for (const p of config.players) {
    scores[p.id] = 0;
    maxStreakByPlayer[p.id] = 0;
    if (clockMsByPlayer && totalClockSec) {
      clockMsByPlayer[p.id] = totalClockSec * 1000;
    }
  }

  return {
    boxRows,
    boxCols,
    variant: config.variant,
    blitzSeconds: config.blitzSeconds,
    totalClockSeconds: totalClockSec,
    clockMsByPlayer,
    clockUpdatedAt: clockMsByPlayer ? Date.now() : null,
    players: config.players.map((p) => ({ ...p })),
    hLines,
    vLines,
    boxes,
    currentPlayerIndex: 0,
    moveCount: 0,
    currentStreak: 0,
    maxStreakByPlayer,
    lastMove: null,
    scores,
    status: 'playing',
    winnerIds: [],
  };
}

export function applyMove(
  state: GameState,
  move: Move,
  expectedPlayerId?: string,
  nowMs: number = Date.now(),
): MoveResult {
  if (state.status !== 'playing') {
    return { ok: false, error: 'GAME_FINISHED' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (expectedPlayerId && currentPlayer.id !== expectedPlayerId) {
    return { ok: false, error: 'NOT_YOUR_TURN' };
  }

  if (!isMoveInBounds(state.boxRows, state.boxCols, move)) {
    return { ok: false, error: 'OUT_OF_BOUNDS' };
  }

  if (isLineTaken(state, move)) {
    return { ok: false, error: 'LINE_ALREADY_DRAWN' };
  }

  const nextHLines = state.hLines.map((row) => [...row]);
  const nextVLines = state.vLines.map((row) => [...row]);
  const nextBoxes = state.boxes.map((row) => [...row]);
  const nextScores = { ...state.scores };

  if (move.orientation === 'h') {
    nextHLines[move.row][move.col] = currentPlayer.id;
  } else {
    nextVLines[move.row][move.col] = currentPlayer.id;
  }

  const nextMoveCount = state.moveCount + 1;
  const adjacent = getAdjacentBoxes(state.boxRows, state.boxCols, move);
  const closedBoxes: { row: number; col: number }[] = [];

  for (const box of adjacent) {
    if (
      nextBoxes[box.row][box.col] === null &&
      countBoxSides(nextHLines, nextVLines, box.row, box.col) === 4
    ) {
      nextBoxes[box.row][box.col] = {
        ownerId: currentPlayer.id,
        closedAtMove: nextMoveCount,
      };
      closedBoxes.push(box);
      nextScores[currentPlayer.id] = (nextScores[currentPlayer.id] ?? 0) + 1;
    }
  }

  const totalBoxes = state.boxRows * state.boxCols;
  const totalClaimed = Object.values(nextScores).reduce((sum, v) => sum + v, 0);
  const finished = totalClaimed >= totalBoxes;

  const extraTurn = !finished && closedBoxes.length > 0;
  const nextPlayerIndex = finished
    ? state.currentPlayerIndex
    : extraTurn
      ? state.currentPlayerIndex
      : (state.currentPlayerIndex + 1) % state.players.length;

  let winnerIds: string[] = [];
  if (finished) {
    let maxScore = -1;
    for (const p of state.players) {
      const s = nextScores[p.id] ?? 0;
      if (s > maxScore) {
        maxScore = s;
        winnerIds = [p.id];
      } else if (s === maxScore) {
        winnerIds.push(p.id);
      }
    }
  }

  const nextStreak =
    closedBoxes.length > 0 ? (state.currentStreak ?? 0) + closedBoxes.length : 0;
  const nextMaxStreakByPlayer = { ...(state.maxStreakByPlayer ?? {}) };
  if (nextStreak > (nextMaxStreakByPlayer[currentPlayer.id] ?? 0)) {
    nextMaxStreakByPlayer[currentPlayer.id] = nextStreak;
  }

  let nextClockMs = state.clockMsByPlayer ? { ...state.clockMsByPlayer } : null;
  if (nextClockMs && state.clockUpdatedAt) {
    const elapsed = Math.max(0, nowMs - state.clockUpdatedAt);
    nextClockMs[currentPlayer.id] = Math.max(0, (nextClockMs[currentPlayer.id] ?? 0) - elapsed);
  }

  const nextState: GameState = {
    ...state,
    hLines: nextHLines,
    vLines: nextVLines,
    boxes: nextBoxes,
    currentPlayerIndex: nextPlayerIndex,
    moveCount: nextMoveCount,
    currentStreak: extraTurn ? nextStreak : 0,
    maxStreakByPlayer: nextMaxStreakByPlayer,
    clockMsByPlayer: nextClockMs,
    clockUpdatedAt: nextClockMs ? (finished ? null : nowMs) : null,
    lastMove: {
      ...move,
      playerId: currentPlayer.id,
      closedBoxes,
      extraTurn,
    },
    scores: nextScores,
    status: finished ? 'finished' : 'playing',
    winnerIds,
  };

  return {
    ok: true,
    state: nextState,
    closedBoxes,
    extraTurn,
  };
}

export function timeoutDotsGame(state: GameState, timedOutPlayerId: string): MoveResult {
  if (state.status !== 'playing') {
    return { ok: false, error: 'GAME_FINISHED' };
  }
  const others = state.players.filter((p) => p.id !== timedOutPlayerId);
  if (others.length === 0) return { ok: false, error: 'PLAYER_NOT_FOUND' };

  let maxScore = -1;
  let winnerIds: string[] = [];
  for (const p of others) {
    const s = state.scores[p.id] ?? 0;
    if (s > maxScore) {
      maxScore = s;
      winnerIds = [p.id];
    } else if (s === maxScore) {
      winnerIds.push(p.id);
    }
  }

  const nextClock = state.clockMsByPlayer ? { ...state.clockMsByPlayer, [timedOutPlayerId]: 0 } : null;
  return {
    ok: true,
    closedBoxes: [],
    extraTurn: false,
    state: {
      ...state,
      clockMsByPlayer: nextClock,
      clockUpdatedAt: null,
      status: 'finished',
      winnerIds,
    },
  };
}
