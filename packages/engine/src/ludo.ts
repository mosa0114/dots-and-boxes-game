import type { AIDifficulty, PlayerInfo } from './types.js';

export type LudoSeatColor = 'red' | 'green' | 'yellow' | 'blue';

export interface LudoConfig {
  players: PlayerInfo[];
  /** Quick mode: 1 token starts on the track and only 2 tokens are needed to win (fast 3-min matches!) */
  quickMode?: boolean;
}

export interface LudoMoveEvent {
  type: 'roll' | 'move' | 'no-moves' | 'triple-six';
  playerId: string;
  dice: number;
  tokenIndex?: number;
  fromProgress?: number;
  toProgress?: number;
  captured?: Array<{ playerId: string; tokenIndex: number }>;
  reachedHome?: boolean;
  bonusTurn?: boolean;
}

export interface LudoState {
  players: PlayerInfo[];
  /** Fixed board seat index (0=Red TL, 1=Green TR, 2=Yellow BR, 3=Blue BL) per playerId */
  seatByPlayer: Record<string, number>;
  /** 4 token progress values per playerId: -1 = yard, 0..50 = outer track, 51..55 = home stretch, 56 = finished home */
  tokens: Record<string, number[]>;
  currentPlayerIndex: number;
  /** 'roll' = waiting for active player to roll dice; 'move' = waiting for active player to pick a legal token */
  turnPhase: 'roll' | 'move';
  diceValue: number | null;
  consecutiveSixes: number;
  quickMode: boolean;
  targetTokensToWin: number;
  scores: Record<string, number>; // finished tokens count per player
  capturesByPlayer: Record<string, number>;
  moveCount: number;
  lastEvent: LudoMoveEvent | null;
  status: 'playing' | 'finished';
  winnerIds: string[];
}

export type LudoActionResult =
  | { ok: true; state: LudoState; event: LudoMoveEvent }
  | { ok: false; error: string };

export const LUDO_SEAT_COLORS: readonly LudoSeatColor[] = ['red', 'green', 'yellow', 'blue'] as const;

export const LUDO_SEAT_HEX: Record<number, string> = {
  0: '#DC2626', // Red (Top-Left)
  1: '#16A34A', // Green (Top-Right)
  2: '#EAB308', // Yellow (Bottom-Right)
  3: '#2563EB', // Blue (Bottom-Left)
};

export const LUDO_START_OFFSET: readonly number[] = [0, 13, 26, 39] as const;

/** 8 Official Safe Squares on the 52-cell outer loop (4 colored starts + 4 star squares) */
export const LUDO_SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_STAR_TRACK_INDICES = new Set<number>([8, 21, 34, 47]);

/** Exact 52-cell clockwise outer track on a 15x15 grid: [row, col] */
export const LUDO_OUTER_TRACK_COORDS: ReadonlyArray<readonly [number, number]> = [
  // 0..4: Red arm right
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // 5..10: Up col 6
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // 11..12: Top turn
  [0, 7], [0, 8],
  // 13..17: Green arm down
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // 18..23: Right row 6
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // 24..25: Right turn
  [7, 14], [8, 14],
  // 26..30: Yellow arm left
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // 31..36: Down col 8
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // 37..38: Bottom turn
  [14, 7], [14, 6],
  // 39..43: Blue arm up
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // 44..49: Left row 8
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // 50..51: Left turn
  [7, 0], [6, 0],
];

/** 5 colored home-stretch cells (progress 51..55) per seat (0..3) */
export const LUDO_HOME_STRETCH_COORDS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // Red -> right
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // Green -> down
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // Yellow -> left
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // Blue -> up
};

/** 4 Yard home-base token pad coordinates (row, col) per seat (0..3) */
export const LUDO_YARD_SLOTS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  0: [[1.7, 1.7], [1.7, 3.3], [3.3, 1.7], [3.3, 3.3]], // Red TL
  1: [[1.7, 10.7], [1.7, 12.3], [3.3, 10.7], [3.3, 12.3]], // Green TR
  2: [[10.7, 10.7], [10.7, 12.3], [12.3, 10.7], [12.3, 12.3]], // Yellow BR
  3: [[10.7, 1.7], [10.7, 3.3], [12.3, 1.7], [12.3, 3.3]], // Blue BL
};

/** Center home triangle resting coordinate per seat (0..3) */
export const LUDO_CENTER_HOME_COORDS: Record<number, readonly [number, number]> = {
  0: [7, 6.15],
  1: [6.15, 7],
  2: [7, 7.85],
  3: [7.85, 7],
};

/** Converts a player's seat + progress (0..50) into global 52-cell track index; returns null if not on outer track */
export function ludoProgressToTrackIndex(seatIndex: number, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  const offset = LUDO_START_OFFSET[seatIndex % 4] ?? 0;
  return (offset + progress) % 52;
}

/** Returns board (row, col) in 15x15 coordinates for any token progress (-1..56) */
export function getLudoTokenBoardCoord(
  seatIndex: number,
  progress: number,
  tokenIndex: number,
): { row: number; col: number } {
  const seat = seatIndex % 4;
  if (progress < 0) {
    const [r, c] = LUDO_YARD_SLOTS[seat][tokenIndex % 4];
    return { row: r, col: c };
  }
  if (progress <= 50) {
    const idx = ludoProgressToTrackIndex(seat, progress)!;
    const [r, c] = LUDO_OUTER_TRACK_COORDS[idx];
    return { row: r, col: c };
  }
  if (progress <= 55) {
    const [r, c] = LUDO_HOME_STRETCH_COORDS[seat][progress - 51];
    return { row: r, col: c };
  }
  const [r, c] = LUDO_CENTER_HOME_COORDS[seat];
  return { row: r, col: c };
}

export function createLudoState(config: LudoConfig): LudoState {
  const rawPlayers = config.players.slice(0, 4);
  const quickMode = Boolean(config.quickMode);
  // 2 players sit diagonally opposite (Red 0 vs Yellow 2), exact Ludo King symmetry!
  const seatAssignments = rawPlayers.length === 2 ? [0, 2] : [0, 1, 2, 3];

  const seatByPlayer: Record<string, number> = {};
  const tokens: Record<string, number[]> = {};
  const scores: Record<string, number> = {};
  const capturesByPlayer: Record<string, number> = {};

  const players: PlayerInfo[] = rawPlayers.map((p, idx) => {
    const seat = seatAssignments[idx] ?? idx;
    seatByPlayer[p.id] = seat;
    // Quick mode starts token #0 already on start square (0) for instant action!
    tokens[p.id] = quickMode ? [0, -1, -1, -1] : [-1, -1, -1, -1];
    scores[p.id] = 0;
    capturesByPlayer[p.id] = 0;
    return {
      ...p,
      color: LUDO_SEAT_HEX[seat] ?? p.color,
    };
  });

  return {
    players,
    seatByPlayer,
    tokens,
    currentPlayerIndex: 0,
    turnPhase: 'roll',
    diceValue: null,
    consecutiveSixes: 0,
    quickMode,
    targetTokensToWin: quickMode ? 2 : 4,
    scores,
    capturesByPlayer,
    moveCount: 0,
    lastEvent: null,
    status: 'playing',
    winnerIds: [],
  };
}

/** Returns token indices (0..3) that can legally move for `playerId` with the given `dice` */
export function getLegalLudoTokenIndices(
  state: LudoState,
  playerId: string,
  dice: number,
): number[] {
  const arr = state.tokens[playerId];
  if (!arr || dice < 1 || dice > 6) return [];
  const legal: number[] = [];
  for (let i = 0; i < arr.length; i++) {
    const prog = arr[i];
    if (prog === 56) continue; // already finished
    if (prog === -1) {
      if (dice === 6) legal.push(i);
    } else if (prog + dice <= 56) {
      legal.push(i);
    }
  }
  return legal;
}

function rollFairDie(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

/** Rolls the Ludo die for the active player. Automatically advances turn on triple-6 or zero legal moves. */
export function rollLudoDice(
  state: LudoState,
  playerId: string,
  forcedRoll?: number,
): LudoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.turnPhase !== 'roll') return { ok: false, error: 'MUST_MOVE_TOKEN' };

  const dice =
    typeof forcedRoll === 'number' && forcedRoll >= 1 && forcedRoll <= 6
      ? Math.floor(forcedRoll)
      : rollFairDie();

  const nextSixes = dice === 6 ? state.consecutiveSixes + 1 : 0;

  // Official Triple-6 rule: 3rd consecutive 6 forfeits turn cleanly
  if (nextSixes >= 3) {
    const nextIdx = (state.currentPlayerIndex + 1) % state.players.length;
    const event: LudoMoveEvent = {
      type: 'triple-six',
      playerId,
      dice,
      bonusTurn: false,
    };
    return {
      ok: true,
      event,
      state: {
        ...state,
        currentPlayerIndex: nextIdx,
        turnPhase: 'roll',
        diceValue: dice,
        consecutiveSixes: 0,
        moveCount: state.moveCount + 1,
        lastEvent: event,
      },
    };
  }

  const legal = getLegalLudoTokenIndices(state, playerId, dice);
  if (legal.length === 0) {
    const nextIdx = (state.currentPlayerIndex + 1) % state.players.length;
    const event: LudoMoveEvent = {
      type: 'no-moves',
      playerId,
      dice,
      bonusTurn: false,
    };
    return {
      ok: true,
      event,
      state: {
        ...state,
        currentPlayerIndex: nextIdx,
        turnPhase: 'roll',
        diceValue: dice,
        consecutiveSixes: 0,
        moveCount: state.moveCount + 1,
        lastEvent: event,
      },
    };
  }

  const event: LudoMoveEvent = {
    type: 'roll',
    playerId,
    dice,
  };
  return {
    ok: true,
    event,
    state: {
      ...state,
      turnPhase: 'move',
      diceValue: dice,
      consecutiveSixes: nextSixes,
      moveCount: state.moveCount + 1,
      lastEvent: event,
    },
  };
}

/** Moves the chosen token for the active player, resolving captures, home finishes, bonus rolls & win condition */
export function moveLudoToken(
  state: LudoState,
  playerId: string,
  tokenIndex: number,
): LudoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.turnPhase !== 'move' || !state.diceValue) return { ok: false, error: 'MUST_ROLL_FIRST' };

  const dice = state.diceValue;
  const legal = getLegalLudoTokenIndices(state, playerId, dice);
  if (!legal.includes(tokenIndex)) return { ok: false, error: 'ILLEGAL_TOKEN_MOVE' };

  const fromProgress = state.tokens[playerId][tokenIndex];
  const toProgress = fromProgress === -1 ? 0 : fromProgress + dice;

  const nextTokens: Record<string, number[]> = {};
  for (const [pid, arr] of Object.entries(state.tokens)) {
    nextTokens[pid] = [...arr];
  }
  nextTokens[playerId][tokenIndex] = toProgress;

  // Check captures on non-safe outer track squares (0..50)
  const captured: Array<{ playerId: string; tokenIndex: number }> = [];
  const mySeat = state.seatByPlayer[playerId] ?? 0;
  const destTrackIdx = ludoProgressToTrackIndex(mySeat, toProgress);

  if (destTrackIdx !== null && !LUDO_SAFE_TRACK_INDICES.has(destTrackIdx)) {
    for (const opp of state.players) {
      if (opp.id === playerId) continue;
      const oppSeat = state.seatByPlayer[opp.id] ?? 0;
      const oppArr = nextTokens[opp.id];
      for (let ti = 0; ti < oppArr.length; ti++) {
        const oppTrack = ludoProgressToTrackIndex(oppSeat, oppArr[ti]);
        if (oppTrack !== null && oppTrack === destTrackIdx) {
          oppArr[ti] = -1; // Sent back to Yard!
          captured.push({ playerId: opp.id, tokenIndex: ti });
        }
      }
    }
  }

  const reachedHome = toProgress === 56;
  const finishedCount = nextTokens[playerId].filter((p) => p === 56).length;
  const nextScores = { ...state.scores, [playerId]: finishedCount };
  const nextCaptures = {
    ...state.capturesByPlayer,
    [playerId]: (state.capturesByPlayer[playerId] ?? 0) + captured.length,
  };

  const won = finishedCount >= state.targetTokensToWin;
  const bonusTurn = !won && (dice === 6 || captured.length > 0 || reachedHome);
  const nextIdx = bonusTurn
    ? state.currentPlayerIndex
    : (state.currentPlayerIndex + 1) % state.players.length;

  const event: LudoMoveEvent = {
    type: 'move',
    playerId,
    dice,
    tokenIndex,
    fromProgress,
    toProgress,
    captured: captured.length > 0 ? captured : undefined,
    reachedHome,
    bonusTurn,
  };

  return {
    ok: true,
    event,
    state: {
      ...state,
      tokens: nextTokens,
      scores: nextScores,
      capturesByPlayer: nextCaptures,
      currentPlayerIndex: won ? state.currentPlayerIndex : nextIdx,
      turnPhase: 'roll',
      diceValue: dice,
      consecutiveSixes: bonusTurn && dice === 6 ? state.consecutiveSixes : 0,
      moveCount: state.moveCount + 1,
      lastEvent: event,
      status: won ? 'finished' : 'playing',
      winnerIds: won ? [playerId] : [],
    },
  };
}

/** Checks if any opponent token is within 1..6 steps behind `trackIdx` */
function countNearbyThreats(state: LudoState, myPlayerId: string, trackIdx: number): number {
  if (LUDO_SAFE_TRACK_INDICES.has(trackIdx)) return 0;
  let threats = 0;
  for (const opp of state.players) {
    if (opp.id === myPlayerId) continue;
    const oppSeat = state.seatByPlayer[opp.id] ?? 0;
    for (const prog of state.tokens[opp.id] ?? []) {
      const oppTrack = ludoProgressToTrackIndex(oppSeat, prog);
      if (oppTrack === null) continue;
      const dist = (trackIdx - oppTrack + 52) % 52;
      if (dist >= 1 && dist <= 6 && prog + dist <= 50) {
        threats += 1;
      }
    }
  }
  return threats;
}

/** Smart Tactical Ludo AI: chooses the optimal legal token index for the active player */
export function chooseLudoAIMove(
  state: LudoState,
  difficulty: AIDifficulty = 'medium',
): number | null {
  const current = state.players[state.currentPlayerIndex];
  if (!current || state.turnPhase !== 'move' || !state.diceValue) return null;
  const dice = state.diceValue;
  const legal = getLegalLudoTokenIndices(state, current.id, dice);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];
  if (difficulty === 'easy') {
    return legal[Math.floor(Math.random() * legal.length)];
  }

  const mySeat = state.seatByPlayer[current.id] ?? 0;
  let bestIdx = legal[0];
  let bestScore = -Infinity;

  for (const ti of legal) {
    const fromProg = state.tokens[current.id][ti];
    const toProg = fromProg === -1 ? 0 : fromProg + dice;
    let score = 0;

    // 1. Exact finish into Center Home
    if (toProg === 56) score += 135;

    // 2. Exiting Yard on a 6
    if (fromProg === -1 && toProg === 0) score += 78;

    // 3. Entering safe colored Home Stretch
    if (fromProg <= 50 && toProg >= 51 && toProg < 56) score += 68;

    const fromTrack = ludoProgressToTrackIndex(mySeat, fromProg);
    const toTrack = ludoProgressToTrackIndex(mySeat, toProg);

    // 4. Capturing an opponent token!
    if (toTrack !== null && !LUDO_SAFE_TRACK_INDICES.has(toTrack)) {
      for (const opp of state.players) {
        if (opp.id === current.id) continue;
        const oppSeat = state.seatByPlayer[opp.id] ?? 0;
        for (const oppProg of state.tokens[opp.id] ?? []) {
          if (ludoProgressToTrackIndex(oppSeat, oppProg) === toTrack) {
            score += 98 + oppProg * 0.9;
          }
        }
      }
    }

    // 5. Landing on Safe Star Square
    if (toTrack !== null && LUDO_SAFE_TRACK_INDICES.has(toTrack)) {
      score += 46;
    }

    // 6. Danger awareness (hard mode weighs threats more accurately)
    const threatWeight = difficulty === 'hard' ? 28 : 16;
    if (fromTrack !== null) {
      const threatsBefore = countNearbyThreats(state, current.id, fromTrack);
      score += threatsBefore * threatWeight;
      if (LUDO_SAFE_TRACK_INDICES.has(fromTrack) && toTrack !== null && !LUDO_SAFE_TRACK_INDICES.has(toTrack)) {
        score -= 18;
      }
    }
    if (toTrack !== null) {
      const threatsAfter = countNearbyThreats(state, current.id, toTrack);
      score -= threatsAfter * (threatWeight + 4);
    }

    // 7. General forward progress bias
    score += Math.max(0, toProg) * 0.55;
    if (difficulty === 'medium') score += Math.random() * 6;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = ti;
    }
  }

  return bestIdx;
}
