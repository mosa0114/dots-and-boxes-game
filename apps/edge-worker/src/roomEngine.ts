import {
  applyChessMove,
  applyMove,
  applyXOMove,
  callUno,
  catchUnoPlayer,
  challengeUnoWild4,
  chooseLudoAIMove,
  createChessState,
  createGameState,
  createLudoState,
  createRummy51State,
  createSnakesState,
  createUnoState,
  createXOState,
  discardRummyCard,
  drawRummyCard,
  drawUnoCard,
  getAvailableMoves,
  getAvailableXOMoves,
  getLegalChessMoves,
  layOffRummyCard,
  meldRummyGroups,
  moveLudoToken,
  offerChessDraw,
  passAfterUnoDraw,
  PEN_COLORS,
  playUnoCard,
  resignChessGame,
  respondChessDraw,
  rollLudoDice,
  rollSnakesDice,
  sanitizeDisplayText,
  sanitizeRummy51StateForViewer,
  sanitizeUnoStateForViewer,
  swapRummyJoker,
  timeoutChessGame,
  timeoutDotsGame,
  type ChessClockConfig,
  type ChessMoveInput,
  type ChessPromotion,
  type ChessState,
  type GameState,
  type GameType,
  type GameVariant,
  type LudoState,
  type Move,
  type PlayerInfo,
  type Rummy51State,
  type SnakesState,
  type UnoColor,
  type UnoState,
  type XOMode,
  type XOMove,
  type XOState,
} from '@dots/engine';

export type UnoAction =
  | { type: 'play'; cardId: string; chosenColor?: UnoColor }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'call-uno' }
  | { type: 'catch-uno' }
  | { type: 'challenge'; doChallenge: boolean };

export type Rummy51Action =
  | { type: 'draw'; source: 'stock' | 'discard' }
  | { type: 'meld'; groups: string[][] }
  | { type: 'layoff'; cardId: string; meldId: string }
  | { type: 'swap-joker'; cardId: string; meldId: string }
  | { type: 'discard'; cardId: string };

export interface EdgeRoomSettings {
  gameType: GameType;
  xoMode?: XOMode;
  boxRows: number;
  boxCols: number;
  variant: GameVariant;
  blitzSeconds: number | null;
  totalClockSeconds?: number | null;
  chessClock?: ChessClockConfig | null;
  snakesExactFinish?: boolean;
  snakesTripleSixPenalty?: boolean;
  snakesExtraTurnOnSix?: boolean;
  ludoQuickMode?: boolean;
  unoAllowStacking?: boolean;
  seriesTargetWins?: number | null;
  maxPlayers: number;
  isPublic?: boolean;
  antiAfkSeconds?: number | null;
}

export interface EdgeRoomPlayer {
  id: string;
  guestId?: string;
  token: string;
  name: string;
  initial: string;
  color: string;
  connected: boolean;
  isHost: boolean;
  rematchReady: boolean;
}

export interface EdgeSpectator {
  id: string;
  guestId?: string;
  token: string;
  name: string;
  color: string;
  connected: boolean;
  wantsToPlayNext: boolean;
}

export interface EdgeSeriesStats {
  wins: number;
  draws: number;
  totalBoxes: number;
  gamesPlayed: number;
}

export interface EdgeChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  playerInitial: string;
  playerColor: string;
  text: string;
  ts: number;
}

export interface EdgeRoomRecord {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: EdgeRoomSettings;
  players: EdgeRoomPlayer[];
  spectators: EdgeSpectator[];
  gameState: GameState | null;
  xoState: XOState | null;
  chessState: ChessState | null;
  snakesState: SnakesState | null;
  ludoState: LudoState | null;
  unoState: UnoState | null;
  rummy51State: Rummy51State | null;
  turnDeadline: number | null;
  roundNumber: number;
  seriesStats: Record<string, EdgeSeriesStats>;
  messages: EdgeChatMessage[];
  updatedAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function randomHex(bytesLen = 8): string {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSixCharRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

/** Constant-time token comparison safe for Cloudflare Workers / browser Web Crypto */
export function constantTimeEqual(a?: string, b?: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeGameType(gt?: string): GameType {
  if (
    gt === 'xo' ||
    gt === 'chess' ||
    gt === 'snakes' ||
    gt === 'ludo' ||
    gt === 'uno' ||
    gt === 'rummy51'
  ) {
    return gt;
  }
  return 'dots';
}

function cleanColor(hex?: string, used: string[] = []): string {
  if (hex && /^#[0-9A-Fa-f]{6}$/.test(hex) && !used.includes(hex)) return hex;
  for (const c of PEN_COLORS) {
    if (!used.includes(c.hex)) return c.hex;
  }
  return PEN_COLORS[used.length % PEN_COLORS.length].hex;
}

export function createEdgeRoom(
  code: string,
  hostInput: { guestId?: string; name?: string; initial?: string; color?: string },
  settingsInput?: Partial<EdgeRoomSettings>,
): { room: EdgeRoomRecord; player: EdgeRoomPlayer } {
  const gType = normalizeGameType(settingsInput?.gameType);
  const twoOnly = gType === 'xo' || gType === 'chess';
  const name = sanitizeDisplayText(hostInput.name ?? '', 18) || 'اللاعب 1';
  const initial =
    sanitizeDisplayText(hostInput.initial ?? '', 2) || Array.from(name)[0] || '★';
  const color = cleanColor(hostInput.color);

  const player: EdgeRoomPlayer = {
    id: `p_${randomHex(5)}`,
    guestId: hostInput.guestId,
    token: randomHex(16),
    name,
    initial,
    color,
    connected: true,
    isHost: true,
    rematchReady: false,
  };

  const room: EdgeRoomRecord = {
    code: code.toUpperCase(),
    status: 'lobby',
    settings: {
      gameType: gType,
      xoMode: settingsInput?.xoMode ?? 'classic-3',
      boxRows: Math.max(2, Math.min(8, settingsInput?.boxRows ?? 4)),
      boxCols: Math.max(2, Math.min(8, settingsInput?.boxCols ?? 4)),
      variant: settingsInput?.variant === 'random-start' ? 'random-start' : 'classic',
      blitzSeconds: settingsInput?.blitzSeconds ?? null,
      totalClockSeconds: settingsInput?.totalClockSeconds ?? null,
      chessClock: settingsInput?.chessClock ?? null,
      snakesExactFinish: settingsInput?.snakesExactFinish ?? true,
      snakesTripleSixPenalty: settingsInput?.snakesTripleSixPenalty ?? true,
      snakesExtraTurnOnSix: settingsInput?.snakesExtraTurnOnSix ?? true,
      ludoQuickMode: Boolean(settingsInput?.ludoQuickMode),
      unoAllowStacking: settingsInput?.unoAllowStacking ?? true,
      seriesTargetWins: settingsInput?.seriesTargetWins ?? null,
      maxPlayers: twoOnly ? 2 : Math.max(2, Math.min(4, settingsInput?.maxPlayers ?? 4)),
      isPublic: Boolean(settingsInput?.isPublic),
      antiAfkSeconds: settingsInput?.antiAfkSeconds ?? null,
    },
    players: [player],
    spectators: [],
    gameState: null,
    xoState: null,
    chessState: null,
    snakesState: null,
    ludoState: null,
    unoState: null,
    rummy51State: null,
    turnDeadline: null,
    roundNumber: 0,
    seriesStats: { [player.id]: { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 } },
    messages: [],
    updatedAt: Date.now(),
  };

  return { room, player };
}

export function joinEdgeRoom(
  room: EdgeRoomRecord,
  input: { guestId?: string; name?: string; initial?: string; color?: string },
  existingToken?: string,
): { ok: true; player: EdgeRoomPlayer; reconnected: boolean } | { ok: false; error: string } {
  const existing = existingToken
    ? room.players.find((p) => constantTimeEqual(p.token, existingToken))
    : input.guestId
      ? room.players.find((p) => p.guestId && p.guestId === input.guestId)
      : undefined;

  if (existing) {
    existing.connected = true;
    room.updatedAt = Date.now();
    return { ok: true, player: existing, reconnected: true };
  }

  if (room.status !== 'lobby') return { ok: false, error: 'GAME_ALREADY_STARTED' };
  if (room.players.length >= room.settings.maxPlayers) return { ok: false, error: 'ROOM_FULL' };

  const name = sanitizeDisplayText(input.name ?? '', 18) || `اللاعب ${room.players.length + 1}`;
  const initial =
    sanitizeDisplayText(input.initial ?? '', 2) || Array.from(name)[0] || '★';
  const color = cleanColor(
    input.color,
    room.players.map((p) => p.color),
  );

  const player: EdgeRoomPlayer = {
    id: `p_${randomHex(5)}`,
    guestId: input.guestId,
    token: randomHex(16),
    name,
    initial,
    color,
    connected: true,
    isHost: false,
    rematchReady: false,
  };
  room.players.push(player);
  room.seriesStats[player.id] = { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
  room.updatedAt = Date.now();
  return { ok: true, player, reconnected: false };
}

function accumulateSeries(
  room: EdgeRoomRecord,
  players: PlayerInfo[],
  winnerIds: string[],
  scores?: Record<string, number>,
) {
  const isDraw = winnerIds.length > 1;
  for (const p of players) {
    const cur = room.seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
    const won = !isDraw && winnerIds.includes(p.id);
    room.seriesStats[p.id] = {
      wins: cur.wins + (won ? 1 : 0),
      draws: cur.draws + (isDraw ? 1 : 0),
      totalBoxes: cur.totalBoxes + (scores ? (scores[p.id] ?? 0) : won ? 1 : 0),
      gamesPlayed: cur.gamesPlayed + 1,
    };
  }
}

export function startEdgeMatch(room: EdgeRoomRecord): { ok: boolean; error?: string } {
  if (room.players.length < 2) return { ok: false, error: 'NEED_TWO_PLAYERS' };
  const nextRound = room.roundNumber + 1;
  const offset = (nextRound - 1) % room.players.length;
  const ordered: PlayerInfo[] = room.players.map((_, idx) => {
    const rp = room.players[(idx + offset) % room.players.length];
    rp.rematchReady = false;
    return {
      id: rp.id,
      name: rp.name,
      initial: rp.initial,
      color: rp.color,
      connected: rp.connected,
    };
  });

  room.gameState = null;
  room.xoState = null;
  room.chessState = null;
  room.snakesState = null;
  room.ludoState = null;
  room.unoState = null;
  room.rummy51State = null;
  room.roundNumber = nextRound;
  room.status = 'playing';

  const now = Date.now();
  const gType = room.settings.gameType;
  const afk = room.settings.antiAfkSeconds ?? null;
  const blitz = room.settings.blitzSeconds ?? null;

  if (gType === 'xo') {
    room.xoState = createXOState({
      mode: room.settings.xoMode ?? 'classic-3',
      blitzSeconds: blitz,
      players: [{ ...ordered[0], initial: 'X' }, { ...ordered[1], initial: 'O' }],
    });
    room.turnDeadline = blitz ? now + blitz * 1000 : null;
  } else if (gType === 'chess') {
    room.chessState = createChessState(
      { blitzSeconds: blitz, clock: room.settings.chessClock ?? null, players: [ordered[0], ordered[1]] },
      now,
    );
    room.turnDeadline = blitz ? now + blitz * 1000 : null;
  } else if (gType === 'snakes') {
    room.snakesState = createSnakesState({
      players: ordered,
      exactFinish: room.settings.snakesExactFinish ?? true,
      threeSixesPenalty: room.settings.snakesTripleSixPenalty ?? true,
      extraTurnOnSix: room.settings.snakesExtraTurnOnSix ?? true,
    });
    room.turnDeadline = afk ? now + afk * 1000 : null;
  } else if (gType === 'ludo') {
    room.ludoState = createLudoState({
      players: ordered,
      quickMode: Boolean(room.settings.ludoQuickMode),
    });
    room.turnDeadline = afk ? now + afk * 1000 : null;
  } else if (gType === 'uno') {
    room.unoState = createUnoState({
      players: ordered,
      allowStacking: room.settings.unoAllowStacking ?? true,
    });
    room.turnDeadline = afk ? now + afk * 1000 : null;
  } else if (gType === 'rummy51') {
    room.rummy51State = createRummy51State({ players: ordered });
    room.turnDeadline = afk ? now + afk * 1000 : null;
  } else {
    room.gameState = createGameState({
      boxRows: room.settings.boxRows,
      boxCols: room.settings.boxCols,
      variant: room.settings.variant,
      blitzSeconds: blitz,
      totalClockSeconds: room.settings.totalClockSeconds ?? null,
      players: ordered,
    });
    room.turnDeadline = blitz ? now + blitz * 1000 : null;
  }

  room.updatedAt = now;
  return { ok: true };
}

/** Handles any authoritative game action across all 7 games */
export function applyEdgeGameAction(
  room: EdgeRoomRecord,
  playerId: string,
  action:
    | { kind: 'dots-move'; move: Move }
    | { kind: 'xo-move'; move: XOMove }
    | { kind: 'chess-move'; move: ChessMoveInput }
    | { kind: 'chess-resign' }
    | { kind: 'chess-draw-offer' }
    | { kind: 'chess-draw-respond'; accept: boolean }
    | { kind: 'snakes-roll' }
    | { kind: 'ludo-roll' }
    | { kind: 'ludo-move'; tokenIndex: number }
    | { kind: 'uno-action'; payload: UnoAction }
    | { kind: 'rummy51-action'; payload: Rummy51Action }
    | { kind: 'clock-timeout' },
): { ok: boolean; finished?: boolean; error?: string } {
  if (room.status !== 'playing') return { ok: false, error: 'NOT_PLAYING' };
  const now = Date.now();
  const blitz = room.settings.blitzSeconds ?? null;
  const afk = room.settings.antiAfkSeconds ?? null;

  if (action.kind === 'dots-move' && room.gameState) {
    const res = applyMove(room.gameState, action.move, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.gameState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds, res.state.scores);
    } else {
      room.turnDeadline = blitz ? now + blitz * 1000 : null;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'xo-move' && room.xoState) {
    const res = applyXOMove(room.xoState, action.move, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.xoState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    } else {
      room.turnDeadline = blitz ? now + blitz * 1000 : null;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'chess-move' && room.chessState) {
    const res = applyChessMove(room.chessState, action.move, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.chessState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    } else {
      room.turnDeadline = blitz ? now + blitz * 1000 : null;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'chess-resign' && room.chessState) {
    const res = resignChessGame(room.chessState, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.chessState = res.state;
    room.status = 'finished';
    room.turnDeadline = null;
    accumulateSeries(room, res.state.players, res.state.winnerIds);
    room.updatedAt = now;
    return { ok: true, finished: true };
  }

  if (action.kind === 'chess-draw-offer' && room.chessState) {
    const res = offerChessDraw(room.chessState, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.chessState = res.state;
    room.updatedAt = now;
    return { ok: true };
  }

  if (action.kind === 'chess-draw-respond' && room.chessState) {
    const res = respondChessDraw(room.chessState, playerId, action.accept);
    if (!res.ok) return { ok: false, error: res.error };
    room.chessState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'snakes-roll' && room.snakesState) {
    const res = rollSnakesDice(room.snakesState, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.snakesState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    } else {
      room.turnDeadline = afk ? now + afk * 1000 : null;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'ludo-roll' && room.ludoState) {
    const res = rollLudoDice(room.ludoState, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.ludoState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    } else {
      room.turnDeadline = afk ? now + afk * 1000 : null;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'ludo-move' && room.ludoState) {
    const res = moveLudoToken(room.ludoState, playerId, action.tokenIndex);
    if (!res.ok) return { ok: false, error: res.error };
    room.ludoState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    } else {
      room.turnDeadline = afk ? now + afk * 1000 : null;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'uno-action' && room.unoState) {
    const a = action.payload;
    const res =
      a.type === 'play'
        ? playUnoCard(room.unoState, playerId, a.cardId, a.chosenColor)
        : a.type === 'draw'
          ? drawUnoCard(room.unoState, playerId)
          : a.type === 'pass'
            ? passAfterUnoDraw(room.unoState, playerId)
            : a.type === 'call-uno'
              ? callUno(room.unoState, playerId)
              : a.type === 'catch-uno'
                ? catchUnoPlayer(room.unoState, playerId)
                : challengeUnoWild4(room.unoState, playerId, a.doChallenge);
    if (!res.ok) return { ok: false, error: res.error };
    room.unoState = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    } else {
      room.turnDeadline = afk ? now + afk * 1000 : null;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'rummy51-action' && room.rummy51State) {
    const a = action.payload;
    const prevIdx = room.rummy51State.currentPlayerIndex;
    const res =
      a.type === 'draw'
        ? drawRummyCard(room.rummy51State, playerId, a.source)
        : a.type === 'meld'
          ? meldRummyGroups(room.rummy51State, playerId, a.groups)
          : a.type === 'layoff'
            ? layOffRummyCard(room.rummy51State, playerId, a.cardId, a.meldId)
            : a.type === 'swap-joker'
              ? swapRummyJoker(room.rummy51State, playerId, a.cardId, a.meldId)
              : discardRummyCard(room.rummy51State, playerId, a.cardId);
    if (!res.ok) return { ok: false, error: res.error };
    room.rummy51State = res.state;
    const finished = res.state.status === 'finished';
    if (finished) {
      room.status = 'finished';
      room.turnDeadline = null;
      accumulateSeries(room, res.state.players, res.state.winnerIds);
    } else if (afk && (res.state.currentPlayerIndex !== prevIdx || !room.turnDeadline)) {
      room.turnDeadline = now + afk * 1000;
    }
    room.updatedAt = now;
    return { ok: true, finished };
  }

  if (action.kind === 'clock-timeout') {
    if (room.chessState?.clockMs && room.chessState.clockUpdatedAt) {
      const idx = room.chessState.currentPlayerIndex;
      const rem = room.chessState.clockMs[idx] - Math.max(0, now - room.chessState.clockUpdatedAt);
      if (rem <= 250) {
        const res = timeoutChessGame(room.chessState, room.chessState.players[idx].id);
        if (res.ok) {
          room.chessState = res.state;
          room.status = 'finished';
          room.turnDeadline = null;
          accumulateSeries(room, res.state.players, res.state.winnerIds);
          room.updatedAt = now;
          return { ok: true, finished: true };
        }
      }
    }
    if (room.gameState?.clockMsByPlayer && room.gameState.clockUpdatedAt) {
      const cur = room.gameState.players[room.gameState.currentPlayerIndex];
      const rem = (room.gameState.clockMsByPlayer[cur.id] ?? 0) - Math.max(0, now - room.gameState.clockUpdatedAt);
      if (rem <= 250) {
        const res = timeoutDotsGame(room.gameState, cur.id);
        if (res.ok) {
          room.gameState = res.state;
          room.status = 'finished';
          room.turnDeadline = null;
          accumulateSeries(room, res.state.players, res.state.winnerIds, res.state.scores);
          room.updatedAt = now;
          return { ok: true, finished: true };
        }
      }
    }
  }

  return { ok: false, error: 'UNSUPPORTED_ACTION' };
}

/** Server-authoritative Anti-AFK timeout executed directly by Durable Object Alarm! */
export function applyEdgeTurnTimeout(room: EdgeRoomRecord): boolean {
  if (room.status !== 'playing') return false;
  if (room.ludoState) {
    const cur = room.ludoState.players[room.ludoState.currentPlayerIndex];
    if (!cur) return false;
    if (room.ludoState.turnPhase === 'roll') {
      applyEdgeGameAction(room, cur.id, { kind: 'ludo-roll' });
    }
    if (room.status === 'playing' && room.ludoState?.turnPhase === 'move') {
      const mover = room.ludoState.players[room.ludoState.currentPlayerIndex];
      const ti = chooseLudoAIMove(room.ludoState, 'medium');
      if (mover && ti !== null) {
        applyEdgeGameAction(room, mover.id, { kind: 'ludo-move', tokenIndex: ti });
      }
    }
    return true;
  }
  if (room.snakesState) {
    const cur = room.snakesState.players[room.snakesState.currentPlayerIndex];
    return cur ? applyEdgeGameAction(room, cur.id, { kind: 'snakes-roll' }).ok : false;
  }
  if (room.unoState) {
    const cur = room.unoState.players[room.unoState.currentPlayerIndex];
    if (!cur) return false;
    const payload: UnoAction = room.unoState.pendingWild4Challenge
      ? { type: 'challenge', doChallenge: false }
      : room.unoState.drawnPlayableCardId
        ? { type: 'pass' }
        : { type: 'draw' };
    const actor = room.unoState.pendingWild4Challenge?.targetId ?? cur.id;
    return applyEdgeGameAction(room, actor, { kind: 'uno-action', payload }).ok;
  }
  if (room.rummy51State) {
    const cur = room.rummy51State.players[room.rummy51State.currentPlayerIndex];
    if (!cur) return false;
    if (room.rummy51State.turnPhase === 'draw') {
      applyEdgeGameAction(room, cur.id, { kind: 'rummy51-action', payload: { type: 'draw', source: 'stock' } });
    }
    if (room.status === 'playing' && room.rummy51State?.turnPhase === 'play') {
      const hand = room.rummy51State.hands[cur.id] ?? [];
      const nonJokers = hand.filter((c) => c.suit !== 'joker');
      const victim = [...(nonJokers.length ? nonJokers : hand)].sort((a, b) => b.rank - a.rank)[0];
      if (victim) {
        applyEdgeGameAction(room, cur.id, {
          kind: 'rummy51-action',
          payload: { type: 'discard', cardId: victim.id },
        });
      }
    }
    return true;
  }
  if (room.chessState) {
    const avail = getLegalChessMoves(room.chessState.fen);
    if (!avail.length) return false;
    const m = avail[Math.floor(Math.random() * avail.length)];
    const cur = room.chessState.players[room.chessState.currentPlayerIndex];
    return applyEdgeGameAction(room, cur.id, {
      kind: 'chess-move',
      move: { from: m.from, to: m.to, promotion: m.isPromotion ? ('q' as ChessPromotion) : undefined },
    }).ok;
  }
  if (room.xoState) {
    const avail = getAvailableXOMoves(room.xoState);
    if (!avail.length) return false;
    const cur = room.xoState.players[room.xoState.currentPlayerIndex];
    return applyEdgeGameAction(room, cur.id, { kind: 'xo-move', move: avail[0] }).ok;
  }
  if (room.gameState) {
    const avail = getAvailableMoves(room.gameState);
    if (!avail.length) return false;
    const cur = room.gameState.players[room.gameState.currentPlayerIndex];
    return applyEdgeGameAction(room, cur.id, { kind: 'dots-move', move: avail[0] }).ok;
  }
  return false;
}

/** Strict Per-Viewer Projection: Opponent secret cards & draw piles NEVER leave the Edge DO! */
export function projectRoomForViewer(room: EdgeRoomRecord, viewerId: string | null) {
  const targetWins = room.settings.seriesTargetWins ?? null;
  let tournamentWinnerId: string | null = null;
  if (targetWins && targetWins >= 2) {
    for (const p of room.players) {
      if ((room.seriesStats[p.id]?.wins ?? 0) >= targetWins) {
        tournamentWinnerId = p.id;
        break;
      }
    }
  }

  return {
    code: room.code,
    status: room.status,
    settings: room.settings,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      initial: p.initial,
      color: p.color,
      connected: p.connected,
      isHost: p.isHost,
      rematchReady: p.rematchReady,
    })),
    spectators: room.spectators.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      connected: s.connected,
      wantsToPlayNext: s.wantsToPlayNext,
    })),
    gameState: room.gameState,
    xoState: room.xoState,
    chessState: room.chessState,
    snakesState: room.snakesState,
    ludoState: room.ludoState,
    unoState: room.unoState ? sanitizeUnoStateForViewer(room.unoState, viewerId) : null,
    rummy51State: room.rummy51State ? sanitizeRummy51StateForViewer(room.rummy51State, viewerId) : null,
    turnDeadline: room.turnDeadline,
    serverNow: Date.now(),
    roundNumber: room.roundNumber,
    seriesStats: room.seriesStats,
    tournamentWinnerId,
    messages: room.messages.slice(-60),
  };
}
