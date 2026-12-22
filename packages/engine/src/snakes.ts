import type { PlayerInfo } from './types.js';

export interface SnakeOrLadder {
  from: number;
  to: number;
  type: 'ladder' | 'snake';
}

export const SNAKES_AND_LADDERS_MAP: SnakeOrLadder[] = [
  // 8 Ladders (upward)
  { from: 4, to: 25, type: 'ladder' },
  { from: 13, to: 46, type: 'ladder' },
  { from: 33, to: 49, type: 'ladder' },
  { from: 42, to: 63, type: 'ladder' },
  { from: 50, to: 69, type: 'ladder' },
  { from: 62, to: 81, type: 'ladder' },
  { from: 74, to: 92, type: 'ladder' },
  { from: 80, to: 96, type: 'ladder' },
  // 8 Snakes (downward)
  { from: 27, to: 5, type: 'snake' },
  { from: 40, to: 3, type: 'snake' },
  { from: 43, to: 18, type: 'snake' },
  { from: 54, to: 31, type: 'snake' },
  { from: 66, to: 45, type: 'snake' },
  { from: 76, to: 58, type: 'snake' },
  { from: 89, to: 53, type: 'snake' },
  { from: 99, to: 41, type: 'snake' },
];

const JUMP_LOOKUP = new Map<number, SnakeOrLadder>(
  SNAKES_AND_LADDERS_MAP.map((item) => [item.from, item]),
);

export interface SnakesConfig {
  players: PlayerInfo[];
  exactFinish?: boolean;
  threeSixesPenalty?: boolean;
  extraTurnOnSix?: boolean;
}

export interface SnakesMoveEvent {
  playerId: string;
  dice: number;
  from: number;
  landed: number;
  to: number;
  /** Ordered sequence of squares for smooth step-by-step piece animation */
  path: number[];
  jumpType: 'ladder' | 'snake' | null;
  extraTurn: boolean;
  tripleSixCancelled: boolean;
  bounced: boolean;
}

export interface SnakesState {
  players: PlayerInfo[];
  /** Square 0 = start area (off board), 1..100 = board squares */
  positions: Record<string, number>;
  currentPlayerIndex: number;
  consecutiveSixes: number;
  moveCount: number;
  exactFinish: boolean;
  threeSixesPenalty: boolean;
  extraTurnOnSix: boolean;
  lastEvent: SnakesMoveEvent | null;
  snakesHitByPlayer: Record<string, number>;
  laddersClimbedByPlayer: Record<string, number>;
  status: 'playing' | 'finished';
  winnerIds: string[];
}

export type SnakesRollResult =
  | { ok: true; state: SnakesState; event: SnakesMoveEvent }
  | { ok: false; error: string };

/**
 * Converts square 1..100 to 0-indexed (row, col) in a 10x10 boustrophedon board:
 * Square 1 = bottom-left (row 9, col 0); Square 10 = (9, 9); Square 11 = (8, 9); Square 100 = top-left (0, 0).
 */
export function getSnakesSquareCoords(square: number): { row: number; col: number } {
  const s = Math.max(1, Math.min(100, Math.floor(square)));
  const zero = s - 1;
  const rowFromBottom = Math.floor(zero / 10);
  const colInRow = zero % 10;
  const row = 9 - rowFromBottom;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  return { row, col };
}

export function createSnakesState(config: SnakesConfig): SnakesState {
  if (config.players.length < 2 || config.players.length > 4) {
    throw new Error('Snakes & Ladders requires 2 to 4 players.');
  }

  const positions: Record<string, number> = {};
  const snakesHitByPlayer: Record<string, number> = {};
  const laddersClimbedByPlayer: Record<string, number> = {};
  for (const p of config.players) {
    positions[p.id] = 0;
    snakesHitByPlayer[p.id] = 0;
    laddersClimbedByPlayer[p.id] = 0;
  }

  return {
    players: config.players.map((p) => ({ ...p })),
    positions,
    currentPlayerIndex: 0,
    consecutiveSixes: 0,
    moveCount: 0,
    exactFinish: config.exactFinish ?? true,
    threeSixesPenalty: config.threeSixesPenalty ?? true,
    extraTurnOnSix: config.extraTurnOnSix ?? true,
    lastEvent: null,
    snakesHitByPlayer,
    laddersClimbedByPlayer,
    status: 'playing',
    winnerIds: [],
  };
}

export function rollSnakesDice(
  state: SnakesState,
  expectedPlayerId?: string,
  forcedDice?: number,
  rng: () => number = Math.random,
): SnakesRollResult {
  if (state.status !== 'playing') {
    return { ok: false, error: 'GAME_FINISHED' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (expectedPlayerId && currentPlayer.id !== expectedPlayerId) {
    return { ok: false, error: 'NOT_YOUR_TURN' };
  }

  const dice =
    typeof forcedDice === 'number' && forcedDice >= 1 && forcedDice <= 6
      ? Math.floor(forcedDice)
      : Math.floor(rng() * 6) + 1;

  const from = state.positions[currentPlayer.id] ?? 0;

  const allowExtraTurnOnSix = state.extraTurnOnSix !== false;

  // Triple-six rule: rolling a third consecutive 6 forfeits that roll and passes the turn
  if (dice === 6 && allowExtraTurnOnSix && state.threeSixesPenalty && state.consecutiveSixes >= 2) {
    const event: SnakesMoveEvent = {
      playerId: currentPlayer.id,
      dice,
      from,
      landed: from,
      to: from,
      path: from > 0 ? [from] : [],
      jumpType: null,
      extraTurn: false,
      tripleSixCancelled: true,
      bounced: false,
    };
    return {
      ok: true,
      event,
      state: {
        ...state,
        currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
        consecutiveSixes: 0,
        moveCount: state.moveCount + 1,
        lastEvent: event,
      },
    };
  }

  // Compute step-by-step path
  const rawTarget = from + dice;
  const path: number[] = [];
  let landed = rawTarget;
  let bounced = false;

  if (rawTarget <= 100) {
    for (let sq = from + 1; sq <= rawTarget; sq++) {
      path.push(sq);
    }
  } else if (state.exactFinish) {
    bounced = true;
    const overflow = rawTarget - 100;
    landed = 100 - overflow;
    for (let sq = from + 1; sq <= 100; sq++) {
      path.push(sq);
    }
    for (let sq = 99; sq >= landed; sq--) {
      path.push(sq);
    }
  } else {
    landed = 100;
    for (let sq = from + 1; sq <= 100; sq++) {
      path.push(sq);
    }
  }

  // Check ladder or snake at landed square
  const jump = JUMP_LOOKUP.get(landed) ?? null;
  const to = jump ? jump.to : landed;
  if (jump) {
    path.push(to);
  }

  const nextPositions = { ...state.positions, [currentPlayer.id]: to };
  const nextSnakesHit = { ...state.snakesHitByPlayer };
  const nextLaddersClimbed = { ...state.laddersClimbedByPlayer };
  if (jump?.type === 'snake') {
    nextSnakesHit[currentPlayer.id] = (nextSnakesHit[currentPlayer.id] ?? 0) + 1;
  } else if (jump?.type === 'ladder') {
    nextLaddersClimbed[currentPlayer.id] = (nextLaddersClimbed[currentPlayer.id] ?? 0) + 1;
  }

  const finished = to === 100;
  const extraTurn = !finished && dice === 6 && allowExtraTurnOnSix;
  const nextPlayerIndex = finished
    ? state.currentPlayerIndex
    : extraTurn
      ? state.currentPlayerIndex
      : (state.currentPlayerIndex + 1) % state.players.length;

  const event: SnakesMoveEvent = {
    playerId: currentPlayer.id,
    dice,
    from,
    landed,
    to,
    path,
    jumpType: jump ? jump.type : null,
    extraTurn,
    tripleSixCancelled: false,
    bounced,
  };

  return {
    ok: true,
    event,
    state: {
      ...state,
      positions: nextPositions,
      currentPlayerIndex: nextPlayerIndex,
      consecutiveSixes: extraTurn ? state.consecutiveSixes + 1 : 0,
      moveCount: state.moveCount + 1,
      lastEvent: event,
      snakesHitByPlayer: nextSnakesHit,
      laddersClimbedByPlayer: nextLaddersClimbed,
      status: finished ? 'finished' : 'playing',
      winnerIds: finished ? [currentPlayer.id] : [],
    },
  };
}
