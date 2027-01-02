import crypto from 'node:crypto';
import { timingSafeEqualStr } from './security.js';
import {
  applyChessMove,
  applyMove,
  applyXOMove,
  callUno,
  catchUnoPlayer,
  challengeUnoWild4,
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
  getLegalLudoTokenIndices,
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

export type UnoPlayerAction =
  | { type: 'play'; cardId: string; chosenColor?: UnoColor }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'call-uno' }
  | { type: 'catch-uno' }
  | { type: 'challenge'; doChallenge: boolean };

export type Rummy51PlayerAction =
  | { type: 'draw'; source: 'stock' | 'discard' }
  | { type: 'meld'; groups: string[][] }
  | { type: 'layoff'; cardId: string; meldId: string }
  | { type: 'swap-joker'; cardId: string; meldId: string }
  | { type: 'discard'; cardId: string };

export interface RoomSpectator {
  id: string;
  guestId?: string;
  token: string;
  socketId: string | null;
  name: string;
  color: string;
  connected: boolean;
  wantsToPlayNext: boolean;
}

export interface PublicSpectator {
  id: string;
  name: string;
  color: string;
  connected: boolean;
  wantsToPlayNext: boolean;
}

export interface RoomPlayer {
  id: string;
  guestId?: string;
  token: string;
  socketId: string | null;
  name: string;
  initial: string;
  color: string;
  connected: boolean;
  isHost: boolean;
  isBot?: boolean;
  rematchReady: boolean;
}

export interface RoomSettings {
  gameType?: GameType;
  xoMode?: XOMode;
  ludoQuickMode?: boolean;
  boxRows: number;
  boxCols: number;
  variant: GameVariant;
  blitzSeconds: number | null;
  totalClockSeconds?: number | null;
  chessClock?: ChessClockConfig | null;
  snakesExactFinish?: boolean;
  snakesTripleSixPenalty?: boolean;
  snakesExtraTurnOnSix?: boolean;
  unoAllowStacking?: boolean;
  seriesTargetWins?: number | null;
  maxPlayers: number;
}

export interface SeriesPlayerStats {
  wins: number;
  draws: number;
  totalBoxes: number;
  gamesPlayed: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  playerInitial: string;
  playerColor: string;
  text: string;
  ts: number;
}

export interface Room {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: RoomSettings;
  players: RoomPlayer[];
  spectators: RoomSpectator[];
  gameState: GameState | null;
  xoState: XOState | null;
  chessState: ChessState | null;
  snakesState: SnakesState | null;
  ludoState: LudoState | null;
  unoState: UnoState | null;
  rummy51State: Rummy51State | null;
  turnDeadline: number | null;
  roundNumber: number;
  seriesStats: Record<string, SeriesPlayerStats>;
  messages: ChatMessage[];
  createdAt: number;
  lastActivity: number;
}

export interface PublicRoomPlayer {
  id: string;
  name: string;
  initial: string;
  color: string;
  connected: boolean;
  isHost: boolean;
  isBot?: boolean;
  rematchReady: boolean;
}

export interface PublicRoomState {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: RoomSettings;
  players: PublicRoomPlayer[];
  spectators: PublicSpectator[];
  gameState: GameState | null;
  xoState: XOState | null;
  chessState: ChessState | null;
  snakesState: SnakesState | null;
  ludoState: LudoState | null;
  unoState: UnoState | null;
  rummy51State: Rummy51State | null;
  turnDeadline: number | null;
  serverNow: number;
  roundNumber: number;
  seriesStats: Record<string, SeriesPlayerStats>;
  tournamentWinnerId: string | null;
  messages: ChatMessage[];
}

export interface PlayerJoinInput {
  guestId?: string;
  name?: string;
  initial?: string;
  color?: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function sanitizeName(name?: string, fallback = 'لاعب'): string {
  const trimmed = (name ?? '').trim().slice(0, 18);
  return trimmed || fallback;
}

function sanitizeInitial(initial?: string, name?: string): string {
  const trimmed = (initial ?? '').trim();
  if (trimmed) {
    return Array.from(trimmed).slice(0, 2).join('');
  }
  const fromName = (name ?? '').trim();
  if (fromName) {
    return Array.from(fromName)[0] ?? '★';
  }
  return '★';
}

function pickUniqueInitial(existingInitials: string[], desired: string): string {
  const taken = new Set(existingInitials.map((i) => i.trim().toLowerCase()));
  if (!taken.has(desired.trim().toLowerCase())) return desired;
  const base = Array.from(desired.trim())[0] ?? '★';
  for (let n = 2; n <= 9; n++) {
    const candidate = `${base}${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return desired;
}

function pickUnusedColor(existingColors: string[], preferred?: string): string {
  if (preferred && !existingColors.includes(preferred)) {
    return preferred;
  }
  for (const preset of PEN_COLORS) {
    if (!existingColors.includes(preset.hex)) {
      return preset.hex;
    }
  }
  return preferred || PEN_COLORS[existingColors.length % PEN_COLORS.length].hex;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private socketToRoom = new Map<string, { code: string; playerId: string }>();

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  getSocketBinding(socketId: string): { code: string; playerId: string } | undefined {
    return this.socketToRoom.get(socketId);
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  createRoom(
    socketId: string,
    playerInput: PlayerJoinInput,
    settingsInput?: Partial<RoomSettings>,
  ): { room: Room; player: RoomPlayer } {
    this.detachSocket(socketId);

    const code = this.generateUniqueCode();
    const now = Date.now();
    const name = sanitizeName(playerInput.name, 'اللاعب 1');
    const initial = sanitizeInitial(playerInput.initial, name);
    const color = pickUnusedColor([], playerInput.color);

    const host: RoomPlayer = {
      id: `p_${crypto.randomBytes(5).toString('hex')}`,
      guestId: playerInput.guestId,
      token: crypto.randomBytes(16).toString('hex'),
      socketId,
      name,
      initial,
      color,
      connected: true,
      isHost: true,
      rematchReady: false,
    };

    const gType: GameType =
      settingsInput?.gameType === 'chess' ||
      settingsInput?.gameType === 'xo' ||
      settingsInput?.gameType === 'snakes' ||
      settingsInput?.gameType === 'ludo' ||
      settingsInput?.gameType === 'uno' ||
      settingsInput?.gameType === 'rummy51'
        ? settingsInput.gameType
        : 'dots';
    const twoPlayerOnly = gType === 'xo' || gType === 'chess';
    const settings: RoomSettings = {
      gameType: gType,
      xoMode: settingsInput?.xoMode ?? 'classic-3',
      ludoQuickMode: settingsInput?.ludoQuickMode ?? true,
      boxRows: Math.max(2, Math.min(8, settingsInput?.boxRows ?? 4)),
      boxCols: Math.max(2, Math.min(8, settingsInput?.boxCols ?? 4)),
      variant: settingsInput?.variant === 'random-start' ? 'random-start' : 'classic',
      blitzSeconds:
        settingsInput?.blitzSeconds && settingsInput.blitzSeconds >= 5
          ? Math.min(60, Math.floor(settingsInput.blitzSeconds))
          : null,
      totalClockSeconds:
        settingsInput?.totalClockSeconds && settingsInput.totalClockSeconds >= 30
          ? Math.min(1800, Math.floor(settingsInput.totalClockSeconds))
          : null,
      chessClock: settingsInput?.chessClock ?? null,
      snakesExactFinish: settingsInput?.snakesExactFinish ?? true,
      snakesTripleSixPenalty: settingsInput?.snakesTripleSixPenalty ?? true,
      unoAllowStacking: settingsInput?.unoAllowStacking ?? true,
      seriesTargetWins:
        settingsInput?.seriesTargetWins && settingsInput.seriesTargetWins >= 2
          ? Math.min(5, Math.floor(settingsInput.seriesTargetWins))
          : null,
      maxPlayers: twoPlayerOnly ? 2 : Math.max(2, Math.min(4, settingsInput?.maxPlayers ?? 2)),
    };

    const room: Room = {
      code,
      status: 'lobby',
      settings,
      players: [host],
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
      seriesStats: {
        [host.id]: { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 },
      },
      messages: [],
      createdAt: now,
      lastActivity: now,
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, { code, playerId: host.id });
    return { room, player: host };
  }

  joinRoom(
    rawCode: string,
    socketId: string,
    playerInput: PlayerJoinInput,
    existingToken?: string,
  ):
    | { ok: true; room: Room; player: RoomPlayer; reconnected: boolean }
    | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'ROOM_NOT_FOUND' };
    }

    // Attempt reconnect if token OR persistent guestId matches an existing player
    const existing = existingToken
      ? room.players.find((p) => timingSafeEqualStr(p.token, existingToken))
      : playerInput.guestId
        ? room.players.find((p) => p.guestId && p.guestId === playerInput.guestId)
        : undefined;

    if (existing) {
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToRoom.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.connected = true;
      room.lastActivity = Date.now();
      this.syncPlayerConnectionInGameState(room);
      this.socketToRoom.set(socketId, { code, playerId: existing.id });
      return { ok: true, room, player: existing, reconnected: true };
    }

    if (room.status !== 'lobby') {
      return { ok: false, error: 'GAME_ALREADY_STARTED' };
    }

    if (room.players.length >= room.settings.maxPlayers) {
      return { ok: false, error: 'ROOM_FULL' };
    }

    this.detachSocket(socketId);

    const name = sanitizeName(playerInput.name, `اللاعب ${room.players.length + 1}`);
    const initial =
      room.settings.gameType === 'chess'
        ? room.players.some((p) => p.initial === '♔')
          ? '♚'
          : '♔'
        : room.settings.gameType === 'xo'
          ? room.players.some((p) => p.initial.toUpperCase() === 'X')
            ? 'O'
            : 'X'
          : pickUniqueInitial(
              room.players.map((p) => p.initial),
              sanitizeInitial(playerInput.initial, name),
            );
    const color = pickUnusedColor(
      room.players.map((p) => p.color),
      playerInput.color,
    );

    const player: RoomPlayer = {
      id: `p_${crypto.randomBytes(5).toString('hex')}`,
      guestId: playerInput.guestId,
      token: crypto.randomBytes(16).toString('hex'),
      socketId,
      name,
      initial,
      color,
      connected: true,
      isHost: false,
      rematchReady: false,
    };

    room.players.push(player);
    if (!room.seriesStats[player.id]) {
      room.seriesStats[player.id] = { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
    }
    room.lastActivity = Date.now();
    this.socketToRoom.set(socketId, { code, playerId: player.id });
    return { ok: true, room, player, reconnected: false };
  }

  joinAsSpectator(
    rawCode: string,
    socketId: string,
    playerInput: PlayerJoinInput,
    existingToken?: string,
  ): { ok: true; room: Room; spectator: RoomSpectator } | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const existing = existingToken
      ? room.spectators.find((s) => timingSafeEqualStr(s.token, existingToken))
      : playerInput.guestId
        ? room.spectators.find((s) => s.guestId && s.guestId === playerInput.guestId)
        : undefined;

    if (existing) {
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToRoom.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.connected = true;
      room.lastActivity = Date.now();
      this.socketToRoom.set(socketId, { code, playerId: existing.id });
      return { ok: true, room, spectator: existing };
    }

    this.detachSocket(socketId);
    const spectator: RoomSpectator = {
      id: `s_${crypto.randomBytes(5).toString('hex')}`,
      guestId: playerInput.guestId,
      token: crypto.randomBytes(16).toString('hex'),
      socketId,
      name: sanitizeName(playerInput.name, `مشاهد ${room.spectators.length + 1}`),
      color: playerInput.color || PEN_COLORS[room.spectators.length % PEN_COLORS.length].hex,
      connected: true,
      wantsToPlayNext: false,
    };
    room.spectators.push(spectator);
    room.lastActivity = Date.now();
    this.socketToRoom.set(socketId, { code, playerId: spectator.id });
    return { ok: true, room, spectator };
  }

  toggleSpectatorQueue(code: string, spectatorId: string): { ok: true; room: Room } | { ok: false } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false };
    const spec = room.spectators.find((s) => s.id === spectatorId);
    if (!spec) return { ok: false };
    spec.wantsToPlayNext = !spec.wantsToPlayNext;
    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  updatePlayerProfile(
    code: string,
    playerId: string,
    patch: PlayerJoinInput,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.status !== 'lobby') return { ok: false, error: 'GAME_ALREADY_STARTED' };

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const others = room.players.filter((p) => p.id !== playerId);

    if (patch.name !== undefined) {
      player.name = sanitizeName(patch.name, player.name);
    }
    if (patch.initial !== undefined) {
      const candidate = sanitizeInitial(patch.initial, player.name);
      const duplicateInitial = others.some(
        (o) => o.initial.trim().toLowerCase() === candidate.trim().toLowerCase(),
      );
      if (duplicateInitial) {
        return { ok: false, error: 'INITIAL_TAKEN' };
      }
      player.initial = candidate;
    }
    if (patch.color !== undefined) {
      const duplicateColor = others.some((o) => o.color === patch.color);
      if (duplicateColor) {
        return { ok: false, error: 'COLOR_TAKEN' };
      }
      player.color = patch.color;
    }

    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  updateSettings(
    code: string,
    hostId: string,
    patch: Partial<RoomSettings>,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.status !== 'lobby') return { ok: false, error: 'GAME_ALREADY_STARTED' };

    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };

    if (patch.gameType !== undefined) {
      const nextType: GameType =
        patch.gameType === 'chess' ||
        patch.gameType === 'xo' ||
        patch.gameType === 'snakes' ||
        patch.gameType === 'ludo' ||
        patch.gameType === 'uno' ||
        patch.gameType === 'rummy51'
          ? patch.gameType
          : 'dots';
      if ((nextType === 'xo' || nextType === 'chess') && room.players.length > 2) {
        return { ok: false, error: 'TOO_MANY_PLAYERS_FOR_GAME' };
      }
      if (nextType !== room.settings.gameType) {
        room.settings.gameType = nextType;
        room.roundNumber = 0;
        room.seriesStats = {};
        for (const p of room.players) {
          room.seriesStats[p.id] = { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
        }
        if (nextType === 'chess') {
          room.settings.maxPlayers = 2;
          room.players.forEach((p, idx) => {
            p.initial = idx === 0 ? '♔' : '♚';
          });
        } else if (nextType === 'xo') {
          room.settings.maxPlayers = 2;
          room.players.forEach((p, idx) => {
            p.initial = idx === 0 ? 'X' : 'O';
          });
        } else {
          const used: string[] = [];
          room.players.forEach((p) => {
            const rawInit =
              p.initial === '♔' || p.initial === '♚' ? sanitizeInitial('', p.name) : p.initial;
            const unique = pickUniqueInitial(used, rawInit);
            used.push(unique);
            p.initial = unique;
          });
        }
      }
    }
    if (patch.xoMode !== undefined) {
      room.settings.xoMode = patch.xoMode;
    }
    if (patch.ludoQuickMode !== undefined) {
      room.settings.ludoQuickMode = Boolean(patch.ludoQuickMode);
    }
    if (patch.boxRows !== undefined) {
      room.settings.boxRows = Math.max(2, Math.min(8, Math.floor(patch.boxRows)));
    }
    if (patch.boxCols !== undefined) {
      room.settings.boxCols = Math.max(2, Math.min(8, Math.floor(patch.boxCols)));
    }
    if (patch.variant !== undefined) {
      room.settings.variant = patch.variant === 'random-start' ? 'random-start' : 'classic';
    }
    if (patch.blitzSeconds !== undefined) {
      room.settings.blitzSeconds =
        patch.blitzSeconds && patch.blitzSeconds >= 5
          ? Math.min(60, Math.floor(patch.blitzSeconds))
          : null;
    }
    if (patch.totalClockSeconds !== undefined) {
      room.settings.totalClockSeconds =
        patch.totalClockSeconds && patch.totalClockSeconds >= 30
          ? Math.min(1800, Math.floor(patch.totalClockSeconds))
          : null;
    }
    if (patch.chessClock !== undefined) {
      room.settings.chessClock = patch.chessClock ?? null;
    }
    if (patch.snakesExactFinish !== undefined) {
      room.settings.snakesExactFinish = Boolean(patch.snakesExactFinish);
    }
    if (patch.snakesTripleSixPenalty !== undefined) {
      room.settings.snakesTripleSixPenalty = Boolean(patch.snakesTripleSixPenalty);
    }
    if (patch.snakesExtraTurnOnSix !== undefined) {
      room.settings.snakesExtraTurnOnSix = Boolean(patch.snakesExtraTurnOnSix);
    }
    if (patch.unoAllowStacking !== undefined) {
      room.settings.unoAllowStacking = Boolean(patch.unoAllowStacking);
    }
    if (patch.seriesTargetWins !== undefined) {
      room.settings.seriesTargetWins =
        patch.seriesTargetWins && patch.seriesTargetWins >= 2
          ? Math.min(5, Math.floor(patch.seriesTargetWins))
          : null;
    }
    if (patch.maxPlayers !== undefined) {
      const clamped = Math.max(room.players.length, Math.min(4, Math.floor(patch.maxPlayers)));
      room.settings.maxPlayers = Math.max(2, clamped);
    }

    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  startGame(
    code: string,
    hostId: string,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };
    if (room.players.length < 2) return { ok: false, error: 'NEED_TWO_PLAYERS' };

    return this.beginMatch(room);
  }

  private beginMatch(room: Room): { ok: true; room: Room } {
    room.roundNumber += 1;
    for (const p of room.players) {
      p.rematchReady = false;
    }

    // Rotate starting order each round for fairness
    const offset = (room.roundNumber - 1) % room.players.length;
    const orderedPlayers: PlayerInfo[] = [];
    for (let i = 0; i < room.players.length; i++) {
      const rp = room.players[(i + offset) % room.players.length];
      orderedPlayers.push({
        id: rp.id,
        name: rp.name,
        initial: rp.initial,
        color: rp.color,
        connected: rp.connected,
      });
    }

    room.gameState = null;
    room.xoState = null;
    room.chessState = null;
    room.snakesState = null;
    room.ludoState = null;
    room.unoState = null;
    room.rummy51State = null;

    if (room.settings.gameType === 'snakes' && orderedPlayers.length >= 2) {
      room.snakesState = createSnakesState({
        players: orderedPlayers,
        exactFinish: room.settings.snakesExactFinish ?? true,
        threeSixesPenalty: room.settings.snakesTripleSixPenalty ?? true,
        extraTurnOnSix: room.settings.snakesExtraTurnOnSix ?? true,
      });
    } else if (room.settings.gameType === 'ludo' && orderedPlayers.length >= 2) {
      room.ludoState = createLudoState({
        players: orderedPlayers,
        quickMode: room.settings.ludoQuickMode ?? true,
      });
    } else if (room.settings.gameType === 'uno' && orderedPlayers.length >= 2) {
      room.unoState = createUnoState({
        players: orderedPlayers,
        allowStacking: room.settings.unoAllowStacking ?? true,
      });
    } else if (room.settings.gameType === 'rummy51' && orderedPlayers.length >= 2) {
      room.rummy51State = createRummy51State({ players: orderedPlayers });
    } else if (room.settings.gameType === 'chess' && orderedPlayers.length >= 2) {
      room.chessState = createChessState({
        blitzSeconds: room.settings.blitzSeconds,
        clock: room.settings.chessClock ?? null,
        players: [orderedPlayers[0], orderedPlayers[1]],
      });
    } else if (room.settings.gameType === 'xo' && orderedPlayers.length >= 2) {
      room.xoState = createXOState({
        mode: room.settings.xoMode ?? 'classic-3',
        blitzSeconds: room.settings.blitzSeconds,
        players: [
          { ...orderedPlayers[0], initial: 'X' },
          { ...orderedPlayers[1], initial: 'O' },
        ],
      });
    } else {
      room.gameState = createGameState({
        boxRows: room.settings.boxRows,
        boxCols: room.settings.boxCols,
        variant: room.settings.variant,
        blitzSeconds: room.settings.blitzSeconds,
        totalClockSeconds: room.settings.totalClockSeconds ?? null,
        players: orderedPlayers,
      });
    }
    room.status = 'playing';
    room.turnDeadline = room.settings.blitzSeconds
      ? Date.now() + room.settings.blitzSeconds * 1000
      : null;
    room.lastActivity = Date.now();

    return { ok: true, room };
  }

  makeMove(
    code: string,
    playerId: string,
    move: Move,
  ):
    | { ok: true; room: Room; closedCount: number; extraTurn: boolean }
    | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.gameState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }

    const res = applyMove(room.gameState, move, playerId);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    room.gameState = res.state;
    room.lastActivity = Date.now();

    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordRoundIntoSeries(room, res.state);
    } else {
      room.turnDeadline = room.settings.blitzSeconds
        ? Date.now() + room.settings.blitzSeconds * 1000
        : null;
    }

    return {
      ok: true,
      room,
      closedCount: res.closedBoxes.length,
      extraTurn: res.extraTurn,
    };
  }

  makeXOMove(
    code: string,
    playerId: string,
    move: XOMove,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.xoState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const res = applyXOMove(room.xoState, move, playerId);
    if (!res.ok) return { ok: false, error: res.error };

    room.xoState = res.state;
    room.lastActivity = Date.now();
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      const isDraw = res.state.winnerIds.length > 1;
      for (const p of res.state.players) {
        const prev = room.seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
        const won = !isDraw && res.state.winnerIds.includes(p.id);
        room.seriesStats[p.id] = {
          wins: prev.wins + (won ? 1 : 0),
          draws: prev.draws + (isDraw ? 1 : 0),
          totalBoxes: prev.totalBoxes + (won ? 1 : 0),
          gamesPlayed: prev.gamesPlayed + 1,
        };
      }
    } else {
      room.turnDeadline = room.settings.blitzSeconds
        ? Date.now() + room.settings.blitzSeconds * 1000
        : null;
    }
    return { ok: true, room };
  }

  makeChessMove(
    code: string,
    playerId: string,
    move: ChessMoveInput,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.chessState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const res = applyChessMove(room.chessState, move, playerId);
    if (!res.ok) return { ok: false, error: res.error };

    room.chessState = res.state;
    room.lastActivity = Date.now();
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordChessSeries(room, res.state);
    } else {
      room.turnDeadline = room.settings.blitzSeconds
        ? Date.now() + room.settings.blitzSeconds * 1000
        : null;
    }
    return { ok: true, room };
  }

  resignChess(code: string, playerId: string): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.chessState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const res = resignChessGame(room.chessState, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.chessState = res.state;
    room.status = 'finished';
    room.turnDeadline = null;
    room.lastActivity = Date.now();
    this.recordChessSeries(room, res.state);
    return { ok: true, room };
  }

  offerChessDraw(code: string, playerId: string): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.chessState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const res = offerChessDraw(room.chessState, playerId);
    if (!res.ok) return { ok: false, error: res.error };
    room.chessState = res.state;
    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  respondChessDraw(
    code: string,
    playerId: string,
    accept: boolean,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.chessState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const res = respondChessDraw(room.chessState, playerId, accept);
    if (!res.ok) return { ok: false, error: res.error };
    room.chessState = res.state;
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordChessSeries(room, res.state);
    }
    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  claimClockTimeout(code: string): { ok: true; room: Room } | { ok: false } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || room.status !== 'playing') return { ok: false };
    const now = Date.now();
    if (room.chessState?.clockMs && room.chessState.clockUpdatedAt) {
      const idx = room.chessState.currentPlayerIndex;
      const rem = room.chessState.clockMs[idx] - Math.max(0, now - room.chessState.clockUpdatedAt);
      if (rem > 250) return { ok: false };
      const res = timeoutChessGame(room.chessState, room.chessState.players[idx].id);
      if (!res.ok) return { ok: false };
      room.chessState = res.state;
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordChessSeries(room, res.state);
      return { ok: true, room };
    }
    if (room.gameState?.clockMsByPlayer && room.gameState.clockUpdatedAt) {
      const cur = room.gameState.players[room.gameState.currentPlayerIndex];
      const rem =
        (room.gameState.clockMsByPlayer[cur.id] ?? 0) -
        Math.max(0, now - room.gameState.clockUpdatedAt);
      if (rem > 250) return { ok: false };
      const res = timeoutDotsGame(room.gameState, cur.id);
      if (!res.ok) return { ok: false };
      room.gameState = res.state;
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordRoundIntoSeries(room, res.state);
      return { ok: true, room };
    }
    return { ok: false };
  }

  resetSeriesAndStart(
    code: string,
    hostId: string,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };
    if (room.players.length < 2) return { ok: false, error: 'NEED_TWO_PLAYERS' };
    room.seriesStats = {};
    room.roundNumber = 0;
    return this.beginMatch(room);
  }

  private recordWinnerSeries(room: Room, players: PlayerInfo[], winnerIds: string[]): void {
    const isDraw = winnerIds.length > 1;
    for (const p of players) {
      const prev = room.seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
      const won = !isDraw && winnerIds.includes(p.id);
      room.seriesStats[p.id] = {
        wins: prev.wins + (won ? 1 : 0),
        draws: prev.draws + (isDraw ? 1 : 0),
        totalBoxes: prev.totalBoxes + (won ? 1 : 0),
        gamesPlayed: prev.gamesPlayed + 1,
      };
    }
  }

  rollSnakes(code: string, playerId: string): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.snakesState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const csprng = () => crypto.randomInt(0, 1_000_000) / 1_000_000;
    const res = rollSnakesDice(room.snakesState, playerId, undefined, csprng);
    if (!res.ok) return { ok: false, error: res.error };
    room.snakesState = res.state;
    room.lastActivity = Date.now();
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordWinnerSeries(room, res.state.players, res.state.winnerIds);
    }
    return { ok: true, room };
  }

  rollLudo(code: string, playerId: string): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.ludoState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const dice = crypto.randomInt(1, 7);
    const res = rollLudoDice(room.ludoState, playerId, dice);
    if (!res.ok) return { ok: false, error: res.error };
    room.ludoState = res.state;
    room.lastActivity = Date.now();
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordWinnerSeries(room, res.state.players, res.state.winnerIds);
    }
    return { ok: true, room };
  }

  moveLudo(
    code: string,
    playerId: string,
    tokenIndex: number,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.ludoState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const res = moveLudoToken(room.ludoState, playerId, tokenIndex);
    if (!res.ok) return { ok: false, error: res.error };
    room.ludoState = res.state;
    room.lastActivity = Date.now();
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordWinnerSeries(room, res.state.players, res.state.winnerIds);
    }
    return { ok: true, room };
  }

  addBotPlayer(
    code: string,
    hostId: string,
  ): { ok: true; room: Room; bot: RoomPlayer } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.status !== 'lobby') return { ok: false, error: 'GAME_ALREADY_STARTED' };
    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };
    if (room.players.length >= room.settings.maxPlayers) return { ok: false, error: 'ROOM_FULL' };

    const botIndex = room.players.filter((p) => p.isBot).length + 1;
    const gt = room.settings.gameType ?? 'dots';
    const existingInitials = room.players.map((p) => p.initial);
    const desiredInitial =
      gt === 'chess'
        ? existingInitials.includes('♔')
          ? '♚'
          : '♔'
        : gt === 'xo'
          ? existingInitials.some((i) => i.toUpperCase() === 'X')
            ? 'O'
            : 'X'
          : pickUniqueInitial(existingInitials, `B${botIndex}`);

    const bot: RoomPlayer = {
      id: `bot_${crypto.randomBytes(4).toString('hex')}`,
      token: crypto.randomBytes(8).toString('hex'),
      socketId: null,
      name: `🤖 بوت ${botIndex}`,
      initial: desiredInitial,
      color: pickUnusedColor(room.players.map((p) => p.color)),
      connected: true,
      isHost: false,
      isBot: true,
      rematchReady: true,
    };
    room.players.push(bot);
    room.seriesStats[bot.id] = { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
    room.lastActivity = Date.now();
    return { ok: true, room, bot };
  }

  removePlayer(
    code: string,
    hostId: string,
    targetPlayerId: string,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.status !== 'lobby') return { ok: false, error: 'GAME_ALREADY_STARTED' };
    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };
    if (targetPlayerId === hostId) return { ok: false, error: 'CANNOT_REMOVE_HOST' };

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) return { ok: false, error: 'PLAYER_NOT_FOUND' };
    const [removed] = room.players.splice(idx, 1);
    if (removed.socketId) this.socketToRoom.delete(removed.socketId);
    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  replacePlayerWithBot(
    code: string,
    hostId: string,
    targetPlayerId: string,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };
    const target = room.players.find((p) => p.id === targetPlayerId);
    if (!target || target.isHost) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    if (target.socketId) this.socketToRoom.delete(target.socketId);
    target.socketId = null;
    target.isBot = true;
    target.connected = true;
    target.rematchReady = true;
    if (!target.name.startsWith('🤖')) {
      target.name = `🤖 ${target.name.slice(0, 14)}`;
    }
    this.syncPlayerConnectionInGameState(room);
    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  skipCurrentTurn(
    code: string,
    hostId: string,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || room.status !== 'playing') return { ok: false, error: 'GAME_NOT_ACTIVE' };
    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };
    const res = this.applyBlitzTimeout(code);
    return res.ok ? { ok: true, room: res.room } : { ok: false, error: 'CANNOT_SKIP' };
  }

  applyUnoAction(
    code: string,
    playerId: string,
    action: UnoPlayerAction,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.unoState || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const us = room.unoState;
    const csprng = () => crypto.randomInt(0, 1_000_000) / 1_000_000;
    const res =
      action.type === 'play'
        ? playUnoCard(us, playerId, action.cardId, action.chosenColor)
        : action.type === 'draw'
          ? drawUnoCard(us, playerId, csprng)
          : action.type === 'pass'
            ? passAfterUnoDraw(us, playerId)
            : action.type === 'call-uno'
              ? callUno(us, playerId)
              : action.type === 'catch-uno'
                ? catchUnoPlayer(us, playerId, csprng)
                : challengeUnoWild4(us, playerId, action.doChallenge, csprng);
    if (!res.ok) return { ok: false, error: res.error };
    room.unoState = res.state;
    room.lastActivity = Date.now();
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordWinnerSeries(room, res.state.players, res.state.winnerIds);
    }
    return { ok: true, room };
  }

  applyRummy51Action(
    code: string,
    playerId: string,
    action: Rummy51PlayerAction,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || !room.rummy51State || room.status !== 'playing') {
      return { ok: false, error: 'GAME_NOT_ACTIVE' };
    }
    const rs = room.rummy51State;
    const csprng = () => crypto.randomInt(0, 1_000_000) / 1_000_000;
    const res =
      action.type === 'draw'
        ? drawRummyCard(rs, playerId, action.source, csprng)
        : action.type === 'meld'
          ? meldRummyGroups(rs, playerId, action.groups)
          : action.type === 'layoff'
            ? layOffRummyCard(rs, playerId, action.cardId, action.meldId)
            : action.type === 'swap-joker'
              ? swapRummyJoker(rs, playerId, action.cardId, action.meldId)
              : discardRummyCard(rs, playerId, action.cardId);
    if (!res.ok) return { ok: false, error: res.error };
    room.rummy51State = res.state;
    room.lastActivity = Date.now();
    if (res.state.status === 'finished') {
      room.status = 'finished';
      room.turnDeadline = null;
      this.recordWinnerSeries(room, res.state.players, res.state.winnerIds);
    }
    return { ok: true, room };
  }

  private recordChessSeries(room: Room, finishedState: ChessState): void {
    const isDraw = finishedState.winnerIds.length > 1;
    for (const p of finishedState.players) {
      const prev = room.seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
      const won = !isDraw && finishedState.winnerIds.includes(p.id);
      room.seriesStats[p.id] = {
        wins: prev.wins + (won ? 1 : 0),
        draws: prev.draws + (isDraw ? 1 : 0),
        totalBoxes: prev.totalBoxes + (won ? 1 : 0),
        gamesPlayed: prev.gamesPlayed + 1,
      };
    }
  }

  applyBlitzTimeout(code: string): { ok: true; room: Room } | { ok: false } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room || room.status !== 'playing') {
      return { ok: false };
    }
    if (room.ludoState) {
      const cur = room.ludoState.players[room.ludoState.currentPlayerIndex];
      if (room.ludoState.turnPhase === 'roll') {
        const res = this.rollLudo(code, cur.id);
        return res.ok ? { ok: true, room: res.room } : { ok: false };
      }
      const legal = getLegalLudoTokenIndices(room.ludoState, cur.id, room.ludoState.diceValue ?? 1);
      if (legal.length === 0) return { ok: false };
      const res = this.moveLudo(code, cur.id, legal[0]);
      return res.ok ? { ok: true, room: res.room } : { ok: false };
    }
    if (room.snakesState) {
      const cur = room.snakesState.players[room.snakesState.currentPlayerIndex];
      const res = this.rollSnakes(code, cur.id);
      return res.ok ? { ok: true, room: res.room } : { ok: false };
    }
    if (room.unoState) {
      const cur = room.unoState.players[room.unoState.currentPlayerIndex];
      const res = this.applyUnoAction(
        code,
        cur.id,
        room.unoState.drawnPlayableCardId ? { type: 'pass' } : { type: 'draw' },
      );
      return res.ok ? { ok: true, room: res.room } : { ok: false };
    }
    if (room.rummy51State) {
      const cur = room.rummy51State.players[room.rummy51State.currentPlayerIndex];
      if (room.rummy51State.turnPhase === 'draw') {
        const res = this.applyRummy51Action(code, cur.id, { type: 'draw', source: 'stock' });
        return res.ok ? { ok: true, room: res.room } : { ok: false };
      }
      const hand = room.rummy51State.hands[cur.id] ?? [];
      if (hand.length === 0) return { ok: false };
      const res = this.applyRummy51Action(code, cur.id, { type: 'discard', cardId: hand[hand.length - 1].id });
      return res.ok ? { ok: true, room: res.room } : { ok: false };
    }
    if (room.chessState) {
      const avail = getLegalChessMoves(room.chessState.fen);
      if (avail.length === 0) return { ok: false };
      const rand = avail[crypto.randomInt(0, avail.length)];
      const cur = room.chessState.players[room.chessState.currentPlayerIndex];
      const res = this.makeChessMove(code, cur.id, {
        from: rand.from,
        to: rand.to,
        promotion: rand.isPromotion ? ('q' as ChessPromotion) : undefined,
      });
      return res.ok ? { ok: true, room: res.room } : { ok: false };
    }
    if (room.xoState) {
      const avail = getAvailableXOMoves(room.xoState);
      if (avail.length === 0) return { ok: false };
      const rand = avail[crypto.randomInt(0, avail.length)];
      const cur = room.xoState.players[room.xoState.currentPlayerIndex];
      const res = this.makeXOMove(code, cur.id, rand);
      return res.ok ? { ok: true, room: res.room } : { ok: false };
    }
    if (!room.gameState) return { ok: false };
    const available = getAvailableMoves(room.gameState);
    if (available.length === 0) return { ok: false };

    const randomMove = available[crypto.randomInt(0, available.length)];
    const currentPlayer = room.gameState.players[room.gameState.currentPlayerIndex];
    const res = this.makeMove(code, currentPlayer.id, randomMove);
    return res.ok ? { ok: true, room: res.room } : { ok: false };
  }

  requestRematch(
    code: string,
    playerId: string,
  ): { ok: true; room: Room; started: boolean } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };
    if (room.status !== 'finished') return { ok: false, error: 'GAME_NOT_FINISHED' };

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    player.rematchReady = true;
    room.lastActivity = Date.now();

    const connectedPlayers = room.players.filter((p) => p.connected);
    const allReady =
      connectedPlayers.length >= 2 && connectedPlayers.every((p) => p.isBot || p.rematchReady);

    if (allReady) {
      // Winner-stays spectator rotation if a connected spectator queued for next round
      const qIdx = room.spectators.findIndex((s) => s.wantsToPlayNext && s.connected);
      if (qIdx !== -1 && room.players.length >= 2) {
        const winnerIds =
          room.chessState?.winnerIds ??
          room.xoState?.winnerIds ??
          room.snakesState?.winnerIds ??
          room.ludoState?.winnerIds ??
          room.unoState?.winnerIds ??
          room.rummy51State?.winnerIds ??
          room.gameState?.winnerIds ??
          [];
        let outIdx = room.players.findIndex((p) => !winnerIds.includes(p.id) && !p.isHost);
        if (outIdx === -1) outIdx = room.players.findIndex((p) => !winnerIds.includes(p.id));
        if (outIdx === -1) outIdx = room.players.findIndex((p) => !p.isHost);
        if (outIdx === -1) outIdx = room.players.length - 1;

        const [incoming] = room.spectators.splice(qIdx, 1);
        const outgoing = room.players[outIdx];
        const others = room.players.filter((_, i) => i !== outIdx);
        const gt = room.settings.gameType ?? 'dots';
        const incInit =
          gt === 'chess'
            ? others.some((p) => p.initial === '♔')
              ? '♚'
              : '♔'
            : gt === 'xo'
              ? others.some((p) => p.initial.toUpperCase() === 'X')
                ? 'O'
                : 'X'
              : pickUniqueInitial(
                  others.map((p) => p.initial),
                  sanitizeInitial('', incoming.name),
                );
        room.players[outIdx] = {
          id: incoming.id,
          guestId: incoming.guestId,
          token: incoming.token,
          socketId: incoming.socketId,
          name: incoming.name,
          initial: incInit,
          color: pickUnusedColor(others.map((p) => p.color), incoming.color),
          connected: incoming.connected,
          isHost: outgoing.isHost,
          rematchReady: false,
        };
        room.spectators.push({
          id: outgoing.id,
          guestId: outgoing.guestId,
          token: outgoing.token,
          socketId: outgoing.socketId,
          name: outgoing.name,
          color: outgoing.color,
          connected: outgoing.connected,
          wantsToPlayNext: false,
        });
      }
      this.beginMatch(room);
      return { ok: true, room, started: true };
    }

    return { ok: true, room, started: false };
  }

  returnToLobby(
    code: string,
    hostId: string,
  ): { ok: true; room: Room } | { ok: false; error: string } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const host = room.players.find((p) => p.id === hostId && p.isHost);
    if (!host) return { ok: false, error: 'HOST_ONLY' };

    room.status = 'lobby';
    room.gameState = null;
    room.xoState = null;
    room.chessState = null;
    room.snakesState = null;
    room.ludoState = null;
    room.unoState = null;
    room.rummy51State = null;
    room.turnDeadline = null;
    for (const p of room.players) {
      p.rematchReady = false;
    }
    room.lastActivity = Date.now();
    return { ok: true, room };
  }

  detachSocket(socketId: string): Room | null {
    const binding = this.socketToRoom.get(socketId);
    if (!binding) return null;
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(binding.code);
    if (!room) return null;

    const player = room.players.find((p) => p.id === binding.playerId);
    if (player && player.socketId === socketId) {
      player.socketId = null;
      player.connected = false;
      this.syncPlayerConnectionInGameState(room);
      room.lastActivity = Date.now();
      return room;
    }
    const spec = room.spectators.find((s) => s.id === binding.playerId);
    if (spec && spec.socketId === socketId) {
      spec.socketId = null;
      spec.connected = false;
      room.lastActivity = Date.now();
    }
    return room;
  }

  leaveRoom(code: string, playerId: string): { room: Room | null; deleted: boolean } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { room: null, deleted: false };

    const specIdx = room.spectators.findIndex((s) => s.id === playerId);
    if (specIdx !== -1) {
      const [remSpec] = room.spectators.splice(specIdx, 1);
      if (remSpec.socketId) this.socketToRoom.delete(remSpec.socketId);
      room.lastActivity = Date.now();
      return { room, deleted: false };
    }

    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { room, deleted: false };

    const target = room.players[idx];
    const remainingHumans = room.players.filter((p) => p.id !== playerId && !p.isBot && p.connected);

    // In active 3–4P matches where at least 1 human remains, convert voluntarily leaving player to AI Bot so the match continues!
    if (room.status === 'playing' && room.players.length >= 3 && remainingHumans.length >= 1) {
      if (target.socketId) {
        this.socketToRoom.delete(target.socketId);
      }
      target.socketId = null;
      target.isBot = true;
      target.connected = true;
      target.rematchReady = true;
      if (!target.name.startsWith('🤖')) {
        target.name = `🤖 ${target.name.slice(0, 14)}`;
      }
      if (target.isHost) {
        target.isHost = false;
        remainingHumans[0].isHost = true;
      }
      this.syncPlayerConnectionInGameState(room);
      room.lastActivity = Date.now();
      return { room, deleted: false };
    }

    const [removed] = room.players.splice(idx, 1);
    if (removed.socketId) {
      this.socketToRoom.delete(removed.socketId);
    }

    if (room.players.length === 0 || room.players.every((p) => p.isBot)) {
      this.rooms.delete(room.code);
      return { room: null, deleted: true };
    }

    if (removed.isHost) {
      const nextHost =
        room.players.find((p) => !p.isBot && p.connected) ??
        room.players.find((p) => !p.isBot) ??
        room.players[0];
      if (nextHost) nextHost.isHost = true;
    }

    if (room.status === 'playing') {
      room.status = 'lobby';
      room.gameState = null;
      room.xoState = null;
      room.chessState = null;
      room.snakesState = null;
      room.ludoState = null;
      room.unoState = null;
      room.rummy51State = null;
      room.turnDeadline = null;
    }

    room.lastActivity = Date.now();
    return { room, deleted: false };
  }

  cleanupStaleRooms(maxIdleMs = 30 * 60 * 1000): number {
    const now = Date.now();
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = room.players.some((p) => p.connected);
      const limit = anyConnected ? maxIdleMs : 5 * 60 * 1000;
      if (now - room.lastActivity > limit) {
        for (const p of room.players) {
          if (p.socketId) this.socketToRoom.delete(p.socketId);
        }
        this.rooms.delete(code);
        removed++;
      }
    }
    return removed;
  }

  private recordRoundIntoSeries(room: Room, finishedState: GameState): void {
    const isDraw = finishedState.winnerIds.length > 1;
    for (const p of finishedState.players) {
      const prev = room.seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
      const won = !isDraw && finishedState.winnerIds.includes(p.id);
      room.seriesStats[p.id] = {
        wins: prev.wins + (won ? 1 : 0),
        draws: prev.draws + (isDraw ? 1 : 0),
        totalBoxes: prev.totalBoxes + (finishedState.scores[p.id] ?? 0),
        gamesPlayed: prev.gamesPlayed + 1,
      };
    }
  }

  addChatMessage(
    code: string,
    playerId: string,
    rawText: string,
  ): { ok: true; room: Room; message: ChatMessage } | { ok: false } {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return { ok: false };
    const sender = room.players.find((p) => p.id === playerId);
    const specSender = sender ? null : room.spectators.find((s) => s.id === playerId);
    if (!sender && !specSender) return { ok: false };
    const text = sanitizeDisplayText(String(rawText ?? ''), 240);
    if (!text) return { ok: false };

    const message: ChatMessage = {
      id: `m_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      playerId: sender ? sender.id : specSender!.id,
      playerName: sender ? sender.name : specSender!.name,
      playerInitial: sender ? sender.initial : '👁',
      playerColor: sender ? sender.color : specSender!.color,
      text,
      ts: Date.now(),
    };
    room.messages = [...room.messages.slice(-59), message];
    room.lastActivity = Date.now();
    return { ok: true, room, message };
  }

  private syncPlayerConnectionInGameState(room: Room): void {
    if (!room.gameState) return;
    for (const gp of room.gameState.players) {
      const rp = room.players.find((p) => p.id === gp.id);
      if (rp) {
        gp.connected = rp.connected;
      }
    }
  }

  serializeRoom(room: Room, viewerPlayerId?: string | null): PublicRoomState {
    const target = room.settings.seriesTargetWins ?? null;
    let tournamentWinnerId: string | null = null;
    if (target && target >= 2) {
      const winner = room.players.find((p) => (room.seriesStats[p.id]?.wins ?? 0) >= target);
      tournamentWinnerId = winner?.id ?? null;
    }
    const shouldProject = viewerPlayerId !== undefined;
    return {
      code: room.code,
      status: room.status,
      settings: { ...room.settings },
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        initial: p.initial,
        color: p.color,
        connected: p.connected,
        isHost: p.isHost,
        isBot: Boolean(p.isBot),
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
      unoState:
        room.unoState && shouldProject
          ? sanitizeUnoStateForViewer(room.unoState, viewerPlayerId)
          : room.unoState,
      rummy51State:
        room.rummy51State && shouldProject
          ? sanitizeRummy51StateForViewer(room.rummy51State, viewerPlayerId)
          : room.rummy51State,
      turnDeadline: room.turnDeadline,
      serverNow: Date.now(),
      roundNumber: room.roundNumber,
      seriesStats: { ...room.seriesStats },
      tournamentWinnerId,
      messages: [...room.messages],
    };
  }
}
