import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  get,
  push,
  query,
  orderByChild,
  limitToLast,
  onValue,
  onChildAdded,
  onDisconnect,
  runTransaction,
  set,
  remove,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import {
  applyChessMove,
  applyMove,
  applyXOMove,
  callUno,
  catchUnoPlayer,
  challengeUnoWild4,
  chooseAIMove,
  chooseChessAIMove,
  chooseLudoAIMove,
  chooseRummy51AIMove,
  chooseUnoAIMove,
  chooseXOAIMove,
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
  type UnoState,
  type XOMode,
  type XOMove,
  type XOState,
} from '@dots/engine';
import type {
  ChatMessage,
  PublicRoomState,
  ReactionEvent,
  RoomSettings,
  Rummy51PlayerAction,
  SeriesPlayerStats,
  UnoPlayerAction,
} from './socket';
import { getCachedAuthUid } from './firebaseAuth';

export interface VoiceSignalPayload {
  from: string;
  to: string;
  signal: Record<string, unknown>;
}

export interface PlayerInput {
  guestId?: string;
  name?: string;
  initial?: string;
  color?: string;
}

export interface JoinAck {
  ok: boolean;
  code?: string;
  playerId?: string;
  token?: string;
  isSpectator?: boolean;
  room?: PublicRoomState;
  error?: string;
}

interface StoredSpectator {
  id: string;
  guestId?: string;
  token: string;
  name: string;
  color: string;
  wantsToPlayNext: boolean;
}

interface StoredRoomPlayer {
  id: string;
  guestId?: string;
  token: string;
  name: string;
  initial: string;
  color: string;
  isHost: boolean;
  isBot?: boolean;
  rematchReady: boolean;
}

interface StoredFirebaseRoom {
  code: string;
  hostUid?: string | null;
  status: 'lobby' | 'playing' | 'finished' | 'closed';
  settings: RoomSettings;
  players: StoredRoomPlayer[];
  spectators?: StoredSpectator[] | null;
  presence?: Record<string, boolean>;
  voiceActive?: Record<string, boolean>;
  seriesStats?: Record<string, SeriesPlayerStats> | null;
  chat?: Record<string, ChatMessage>;
  gameStateJson: string | null;
  xoStateJson?: string | null;
  chessStateJson?: string | null;
  snakesStateJson?: string | null;
  unoStateJson?: string | null;
  rummy51StateJson?: string | null;
  ludoStateJson?: string | null;
  turnDeadline: number | null;
  roundNumber: number;
  createdAt: number;
  updatedAt: number;
  lastReaction?: { id: string; playerId: string; emoji: string; ts: number } | null;
  lastToast?: { id: string; type: string; ts: number } | null;
}

const DEFAULT_FIREBASE_DB_URL = 'https://dots-and-boxes-2fcf8-default-rtdb.firebaseio.com';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours room lifetime

let cachedDb: Database | null = null;

function getFirebaseDb(): Database {
  if (cachedDb) return cachedDb;
  const databaseURL = import.meta.env.VITE_FIREBASE_DB_URL || DEFAULT_FIREBASE_DB_URL;
  const app: FirebaseApp =
    getApps().length > 0 ? getApps()[0] : initializeApp({ databaseURL });
  cachedDb = getDatabase(app, databaseURL);
  return cachedDb;
}

function randomHex(bytesLen = 8): string {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

/** Normalizes Arabic/Persian digits, trims whitespace, and extracts ?room=CODE if a full URL was pasted */
export function normalizeRoomCode(raw: string): string {
  let text = (raw ?? '').trim();
  const urlMatch =
    text.match(/[?&]room=([A-Za-z0-9٠-٩۰-۹]+)/i) ||
    text.match(/\/room\/([A-Za-z0-9٠-٩۰-۹]+)/i);
  if (urlMatch) {
    text = urlMatch[1];
  }
  return text
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
}

function sanitizeName(name?: string, fallback = 'لاعب'): string {
  const cleaned = sanitizeDisplayText(String(name ?? ''), 18);
  return cleaned || fallback;
}

function sanitizeInitial(initial?: string, name?: string): string {
  const cleaned = sanitizeDisplayText(String(initial ?? ''), 4);
  if (cleaned) return Array.from(cleaned).slice(0, 2).join('');
  const fromName = sanitizeDisplayText(String(name ?? ''), 18);
  if (fromName) return Array.from(fromName)[0] ?? '★';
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

function pickUnusedColor(existing: string[], preferred?: string): string {
  if (preferred && !existing.includes(preferred)) return preferred;
  for (const preset of PEN_COLORS) {
    if (!existing.includes(preset.hex)) return preset.hex;
  }
  return preferred || PEN_COLORS[existing.length % PEN_COLORS.length].hex;
}

function toPlayersArray(raw: StoredRoomPlayer[] | Record<string, StoredRoomPlayer> | undefined): StoredRoomPlayer[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return Object.values(raw).filter(Boolean);
}

function toSpectatorsArray(
  raw: StoredSpectator[] | Record<string, StoredSpectator> | null | undefined,
): StoredSpectator[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return Object.values(raw).filter(Boolean);
}

function computeTournamentWinnerId(
  players: StoredRoomPlayer[],
  seriesStats: Record<string, SeriesPlayerStats> | null | undefined,
  targetWins?: number | null,
): string | null {
  if (!targetWins || targetWins < 1 || !seriesStats) return null;
  for (const p of players) {
    if ((seriesStats[p.id]?.wins ?? 0) >= targetWins) return p.id;
  }
  return null;
}

function accumulateSeriesStats(
  existing: Record<string, SeriesPlayerStats> | null | undefined,
  finishedState: GameState,
): Record<string, SeriesPlayerStats> {
  const next: Record<string, SeriesPlayerStats> = { ...(existing ?? {}) };
  const isDraw = finishedState.winnerIds.length > 1;
  for (const p of finishedState.players) {
    const prev = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
    const won = !isDraw && finishedState.winnerIds.includes(p.id);
    next[p.id] = {
      wins: prev.wins + (won ? 1 : 0),
      draws: prev.draws + (isDraw ? 1 : 0),
      totalBoxes: prev.totalBoxes + (finishedState.scores[p.id] ?? 0),
      gamesPlayed: prev.gamesPlayed + 1,
    };
  }
  return next;
}

function accumulateXOSeriesStats(
  existing: Record<string, SeriesPlayerStats> | null | undefined,
  finishedState: XOState,
): Record<string, SeriesPlayerStats> {
  const next: Record<string, SeriesPlayerStats> = { ...(existing ?? {}) };
  const isDraw = finishedState.winnerIds.length > 1;
  for (const p of finishedState.players) {
    const prev = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
    const won = !isDraw && finishedState.winnerIds.includes(p.id);
    next[p.id] = {
      wins: prev.wins + (won ? 1 : 0),
      draws: prev.draws + (isDraw ? 1 : 0),
      totalBoxes: prev.totalBoxes + (won ? 1 : 0),
      gamesPlayed: prev.gamesPlayed + 1,
    };
  }
  return next;
}

function normalizeRoomGameType(gt?: string): GameType {
  if (
    gt === 'chess' ||
    gt === 'xo' ||
    gt === 'snakes' ||
    gt === 'uno' ||
    gt === 'rummy51' ||
    gt === 'ludo'
  ) {
    return gt;
  }
  return 'dots';
}

function accumulateWinnerSeriesStats(
  existing: Record<string, SeriesPlayerStats> | null | undefined,
  players: PlayerInfo[],
  winnerIds: string[],
): Record<string, SeriesPlayerStats> {
  const next: Record<string, SeriesPlayerStats> = { ...(existing ?? {}) };
  const isDraw = winnerIds.length > 1;
  for (const p of players) {
    const prev = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
    const won = !isDraw && winnerIds.includes(p.id);
    next[p.id] = {
      wins: prev.wins + (won ? 1 : 0),
      draws: prev.draws + (isDraw ? 1 : 0),
      totalBoxes: prev.totalBoxes + (won ? 1 : 0),
      gamesPlayed: prev.gamesPlayed + 1,
    };
  }
  return next;
}

function accumulateChessSeriesStats(
  existing: Record<string, SeriesPlayerStats> | null | undefined,
  finishedState: ChessState,
): Record<string, SeriesPlayerStats> {
  const next: Record<string, SeriesPlayerStats> = { ...(existing ?? {}) };
  const isDraw = finishedState.winnerIds.length > 1;
  for (const p of finishedState.players) {
    const prev = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
    const won = !isDraw && finishedState.winnerIds.includes(p.id);
    next[p.id] = {
      wins: prev.wins + (won ? 1 : 0),
      draws: prev.draws + (isDraw ? 1 : 0),
      totalBoxes: prev.totalBoxes + (won ? 1 : 0),
      gamesPlayed: prev.gamesPlayed + 1,
    };
  }
  return next;
}

function serializePublicRoom(
  raw: StoredFirebaseRoom,
  viewerId: string | null = null,
  serverNowMs: number = Date.now(),
): PublicRoomState {
  const playersArr = toPlayersArray(raw.players);
  const presence = raw.presence ?? {};
  let gameState: GameState | null = null;
  if (raw.gameStateJson) {
    try {
      gameState = JSON.parse(raw.gameStateJson) as GameState;
      for (const gp of gameState.players) {
        gp.connected = presence[gp.id] !== false;
      }
    } catch {
      gameState = null;
    }
  }

  let xoState: XOState | null = null;
  if (raw.xoStateJson) {
    try {
      xoState = JSON.parse(raw.xoStateJson) as XOState;
      for (const gp of xoState.players) {
        gp.connected = presence[gp.id] !== false;
      }
    } catch {
      xoState = null;
    }
  }

  let chessState: ChessState | null = null;
  if (raw.chessStateJson) {
    try {
      chessState = JSON.parse(raw.chessStateJson) as ChessState;
      for (const gp of chessState.players) {
        gp.connected = presence[gp.id] !== false;
      }
    } catch {
      chessState = null;
    }
  }

  let snakesState: SnakesState | null = null;
  if (raw.snakesStateJson) {
    try {
      snakesState = JSON.parse(raw.snakesStateJson) as SnakesState;
      for (const gp of snakesState.players) gp.connected = presence[gp.id] !== false;
    } catch {
      snakesState = null;
    }
  }

  let unoState: UnoState | null = null;
  if (raw.unoStateJson) {
    try {
      const parsedUno = JSON.parse(raw.unoStateJson) as UnoState;
      for (const gp of parsedUno.players) gp.connected = presence[gp.id] !== false;
      unoState = sanitizeUnoStateForViewer(parsedUno, viewerId);
    } catch {
      unoState = null;
    }
  }

  let rummy51State: Rummy51State | null = null;
  if (raw.rummy51StateJson) {
    try {
      const parsedRummy = JSON.parse(raw.rummy51StateJson) as Rummy51State;
      for (const gp of parsedRummy.players) gp.connected = presence[gp.id] !== false;
      rummy51State = sanitizeRummy51StateForViewer(parsedRummy, viewerId);
    } catch {
      rummy51State = null;
    }
  }

  let ludoState: LudoState | null = null;
  if (raw.ludoStateJson) {
    try {
      ludoState = JSON.parse(raw.ludoStateJson) as LudoState;
      for (const gp of ludoState.players) gp.connected = presence[gp.id] !== false;
    } catch {
      ludoState = null;
    }
  }

  const messages: ChatMessage[] = raw.chat
    ? Object.values(raw.chat)
        .filter((m): m is ChatMessage => Boolean(m && m.text))
        .sort((a, b) => a.ts - b.ts)
        .slice(-60)
    : [];

  const spectatorsArr = toSpectatorsArray(raw.spectators);
  const seriesStats = { ...(raw.seriesStats ?? {}) };
  const tournamentWinnerId = computeTournamentWinnerId(
    playersArr,
    seriesStats,
    raw.settings?.seriesTargetWins ?? null,
  );

  return {
    code: raw.code,
    status: raw.status === 'closed' ? 'lobby' : raw.status,
    settings: {
      gameType: 'dots',
      xoMode: 'classic-3',
      totalClockSeconds: null,
      chessClock: null,
      seriesTargetWins: null,
      ...raw.settings,
    },
    players: playersArr.map((p) => ({
      id: p.id,
      guestId: p.guestId || undefined,
      name: p.name,
      initial: p.initial,
      color: p.color,
      connected: p.isBot ? true : presence[p.id] !== false,
      isHost: p.isHost,
      isBot: Boolean(p.isBot),
      rematchReady: Boolean(p.rematchReady || p.isBot),
    })),
    spectators: spectatorsArr.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      connected: presence[s.id] !== false,
      wantsToPlayNext: Boolean(s.wantsToPlayNext),
    })),
    gameState,
    xoState,
    chessState,
    snakesState,
    unoState,
    rummy51State,
    ludoState,
    turnDeadline: raw.turnDeadline ?? null,
    serverNow: serverNowMs,
    roundNumber: raw.roundNumber ?? 0,
    seriesStats,
    tournamentWinnerId,
    messages,
  };
}

function rotateWinnerStaysSpectator(room: StoredFirebaseRoom): {
  players: StoredRoomPlayer[];
  spectators: StoredSpectator[];
} {
  const playersArr = toPlayersArray(room.players);
  const spectatorsArr = toSpectatorsArray(room.spectators);
  const presence = room.presence ?? {};

  const queuedIdx = spectatorsArr.findIndex(
    (s) => s.wantsToPlayNext && presence[s.id] !== false,
  );
  if (queuedIdx === -1 || playersArr.length < 2) {
    return { players: playersArr, spectators: spectatorsArr };
  }

  // Determine winner(s) of last finished match so winner stays!
  let winnerIds: string[] = [];
  try {
    if (room.chessStateJson) {
      winnerIds = (JSON.parse(room.chessStateJson) as ChessState).winnerIds ?? [];
    } else if (room.xoStateJson) {
      winnerIds = (JSON.parse(room.xoStateJson) as XOState).winnerIds ?? [];
    } else if (room.snakesStateJson) {
      winnerIds = (JSON.parse(room.snakesStateJson) as SnakesState).winnerIds ?? [];
    } else if (room.unoStateJson) {
      winnerIds = (JSON.parse(room.unoStateJson) as UnoState).winnerIds ?? [];
    } else if (room.rummy51StateJson) {
      winnerIds = (JSON.parse(room.rummy51StateJson) as Rummy51State).winnerIds ?? [];
    } else if (room.ludoStateJson) {
      winnerIds = (JSON.parse(room.ludoStateJson) as LudoState).winnerIds ?? [];
    } else if (room.gameStateJson) {
      winnerIds = (JSON.parse(room.gameStateJson) as GameState).winnerIds ?? [];
    }
  } catch {
    winnerIds = [];
  }

  // Pick a non-winner to rotate out (prefer non-host loser so host keeps control if tied)
  let outIdx = playersArr.findIndex((p) => !winnerIds.includes(p.id) && !p.isHost);
  if (outIdx === -1) outIdx = playersArr.findIndex((p) => !winnerIds.includes(p.id));
  if (outIdx === -1) outIdx = playersArr.findIndex((p) => !p.isHost);
  if (outIdx === -1) outIdx = playersArr.length - 1;

  const incoming = spectatorsArr[queuedIdx];
  const outgoing = playersArr[outIdx];

  const remainingPlayers = playersArr.filter((_, i) => i !== outIdx);
  const gameType = room.settings.gameType ?? 'dots';
  const incomingInitial =
    gameType === 'chess'
      ? remainingPlayers.some((p) => p.initial === '♔')
        ? '♚'
        : '♔'
      : gameType === 'xo'
        ? remainingPlayers.some((p) => p.initial.toUpperCase() === 'X')
          ? 'O'
          : 'X'
        : pickUniqueInitial(
            remainingPlayers.map((p) => p.initial),
            sanitizeInitial('', incoming.name),
          );
  const incomingColor = pickUnusedColor(
    remainingPlayers.map((p) => p.color),
    incoming.color,
  );

  const promoted: StoredRoomPlayer = {
    id: incoming.id,
    guestId: incoming.guestId ?? '',
    token: incoming.token,
    name: incoming.name,
    initial: incomingInitial,
    color: incomingColor,
    isHost: outgoing.isHost,
    rematchReady: false,
  };

  const demoted: StoredSpectator = {
    id: outgoing.id,
    guestId: outgoing.guestId ?? '',
    token: outgoing.token,
    name: outgoing.name,
    color: outgoing.color,
    wantsToPlayNext: false,
  };

  const nextPlayers = [...playersArr];
  nextPlayers[outIdx] = promoted;

  const nextSpectators = spectatorsArr.filter((_, i) => i !== queuedIdx);
  nextSpectators.push(demoted);

  return { players: nextPlayers, spectators: nextSpectators };
}

function buildNewMatchState(room: StoredFirebaseRoom, serverOffsetMs = 0): StoredFirebaseRoom {
  const playersArr = toPlayersArray(room.players);
  const presence = room.presence ?? {};
  const nextRound = (room.roundNumber ?? 0) + 1;
  const resetPlayers = playersArr.map((p) => ({ ...p, rematchReady: Boolean(p.isBot) }));

  const offset = (nextRound - 1) % resetPlayers.length;
  const ordered: PlayerInfo[] = [];
  for (let i = 0; i < resetPlayers.length; i++) {
    const rp = resetPlayers[(i + offset) % resetPlayers.length];
    ordered.push({
      id: rp.id,
      name: rp.name,
      initial: rp.initial,
      color: rp.color,
      isAI: Boolean(rp.isBot),
      connected: rp.isBot ? true : presence[rp.id] !== false,
    });
  }

  const now = Date.now() + serverOffsetMs;
  const clearStates = {
    gameStateJson: null as string | null,
    xoStateJson: null as string | null,
    chessStateJson: null as string | null,
    snakesStateJson: null as string | null,
    unoStateJson: null as string | null,
    rummy51StateJson: null as string | null,
    ludoStateJson: null as string | null,
  };

  if (room.settings.gameType === 'ludo' && ordered.length >= 2) {
    const ls = createLudoState({
      players: ordered,
      quickMode: Boolean(room.settings.ludoQuickMode),
    });
    const afk = room.settings.antiAfkSeconds ?? null;
    return {
      ...room,
      ...clearStates,
      players: resetPlayers,
      spectators: toSpectatorsArray(room.spectators),
      roundNumber: nextRound,
      status: 'playing',
      ludoStateJson: JSON.stringify(ls),
      turnDeadline: afk ? now + afk * 1000 : null,
      updatedAt: now,
    };
  }

  if (room.settings.gameType === 'snakes' && ordered.length >= 2) {
    const ss = createSnakesState({
      players: ordered,
      exactFinish: room.settings.snakesExactFinish ?? true,
      threeSixesPenalty: room.settings.snakesTripleSixPenalty ?? true,
      extraTurnOnSix: room.settings.snakesExtraTurnOnSix ?? true,
    });
    const afk = room.settings.antiAfkSeconds ?? null;
    return {
      ...room,
      ...clearStates,
      players: resetPlayers,
      spectators: toSpectatorsArray(room.spectators),
      roundNumber: nextRound,
      status: 'playing',
      snakesStateJson: JSON.stringify(ss),
      turnDeadline: afk ? now + afk * 1000 : null,
      updatedAt: now,
    };
  }

  if (room.settings.gameType === 'uno' && ordered.length >= 2) {
    const us = createUnoState({
      players: ordered,
      allowStacking: room.settings.unoAllowStacking ?? true,
    });
    const afk = room.settings.antiAfkSeconds ?? null;
    return {
      ...room,
      ...clearStates,
      players: resetPlayers,
      spectators: toSpectatorsArray(room.spectators),
      roundNumber: nextRound,
      status: 'playing',
      unoStateJson: JSON.stringify(us),
      turnDeadline: afk ? now + afk * 1000 : null,
      updatedAt: now,
    };
  }

  if (room.settings.gameType === 'rummy51' && ordered.length >= 2) {
    const rs = createRummy51State({ players: ordered });
    const afk = room.settings.antiAfkSeconds ?? null;
    return {
      ...room,
      ...clearStates,
      players: resetPlayers,
      spectators: toSpectatorsArray(room.spectators),
      roundNumber: nextRound,
      status: 'playing',
      rummy51StateJson: JSON.stringify(rs),
      turnDeadline: afk ? now + afk * 1000 : null,
      updatedAt: now,
    };
  }

  if (room.settings.gameType === 'chess' && ordered.length >= 2) {
    const cs = createChessState(
      {
        blitzSeconds: room.settings.blitzSeconds,
        clock: room.settings.chessClock ?? null,
        players: [ordered[0], ordered[1]],
      },
      now,
    );
    return {
      ...room,
      ...clearStates,
      players: resetPlayers,
      spectators: toSpectatorsArray(room.spectators),
      roundNumber: nextRound,
      status: 'playing',
      chessStateJson: JSON.stringify(cs),
      turnDeadline: room.settings.blitzSeconds ? now + room.settings.blitzSeconds * 1000 : null,
      updatedAt: now,
    };
  }

  if (room.settings.gameType === 'xo' && ordered.length >= 2) {
    const p0: PlayerInfo = { ...ordered[0], initial: 'X' };
    const p1: PlayerInfo = { ...ordered[1], initial: 'O' };
    const xs = createXOState({
      mode: (room.settings.xoMode ?? 'classic-3') as XOMode,
      blitzSeconds: room.settings.blitzSeconds,
      players: [p0, p1],
    });
    return {
      ...room,
      ...clearStates,
      players: resetPlayers,
      spectators: toSpectatorsArray(room.spectators),
      roundNumber: nextRound,
      status: 'playing',
      xoStateJson: JSON.stringify(xs),
      turnDeadline: room.settings.blitzSeconds ? now + room.settings.blitzSeconds * 1000 : null,
      updatedAt: now,
    };
  }

  const gs = createGameState({
    boxRows: room.settings.boxRows,
    boxCols: room.settings.boxCols,
    variant: room.settings.variant,
    blitzSeconds: room.settings.blitzSeconds,
    totalClockSeconds: room.settings.totalClockSeconds ?? null,
    players: ordered,
  });

  return {
    ...room,
    ...clearStates,
    players: resetPlayers,
    spectators: toSpectatorsArray(room.spectators),
    roundNumber: nextRound,
    status: 'playing',
    gameStateJson: JSON.stringify(gs),
    turnDeadline: room.settings.blitzSeconds ? now + room.settings.blitzSeconds * 1000 : null,
    updatedAt: now,
  };
}

export interface FirebaseRoomCallbacks {
  onRoomState: (room: PublicRoomState) => void;
  onToast: (payload: { type: string }) => void;
  onReaction: (event: ReactionEvent) => void;
  onConnectionChange: (connected: boolean) => void;
  onRoomClosed?: () => void;
  onVoiceSignal?: (payload: VoiceSignalPayload) => void;
  onVoicePeersChange?: (activePeerIds: string[]) => void;
}

export class FirebaseRoomController {
  private db: Database;
  private activeCode: string | null = null;
  private myPlayerId: string | null = null;
  private myToken: string | null = null;
  private myProfileCache: { name: string; initial: string; color: string } | null = null;
  private isHostRole = false;
  private unsubRoom: Unsubscribe | null = null;
  private unsubVoiceSignals: Unsubscribe | null = null;
  private unsubConnected: Unsubscribe | null = null;
  private unsubServerOffset: Unsubscribe | null = null;
  private serverTimeOffsetMs = 0;
  private blitzTimer: number | null = null;
  private botTimer: number | null = null;
  private lastReactionId: string | null = null;
  private lastToastId: string | null = null;
  private callbacks: FirebaseRoomCallbacks;
  private boundVisHandler: () => void;

  private nowServer(): number {
    return Date.now() + this.serverTimeOffsetMs;
  }

  constructor(callbacks: FirebaseRoomCallbacks) {
    this.callbacks = callbacks;
    this.db = getFirebaseDb();

    this.boundVisHandler = () => {
      if (document.visibilityState === 'visible' && this.activeCode && this.myPlayerId) {
        this.registerPresence(this.activeCode, this.myPlayerId);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisHandler);
    }

    // Sync Firebase server clock offset so turn timers match across phones with skewed clocks!
    const offsetRef = ref(this.db, '.info/serverTimeOffset');
    this.unsubServerOffset = onValue(offsetRef, (snap) => {
      const val = snap.val();
      if (typeof val === 'number' && Number.isFinite(val)) {
        this.serverTimeOffsetMs = val;
      }
    });

    // Monitor Firebase WebSocket connection state (.info/connected)
    const connRef = ref(this.db, '.info/connected');
    this.unsubConnected = onValue(connRef, (snap) => {
      const connected = Boolean(snap.val());
      this.callbacks.onConnectionChange(connected);
      if (connected && this.activeCode && this.myPlayerId) {
        this.registerPresence(this.activeCode, this.myPlayerId);
      }
    });
  }

  private roomRef(code: string) {
    return ref(this.db, `rooms/${code.toUpperCase()}`);
  }

  private publicRoomRef(code: string) {
    return ref(this.db, `publicRooms/${code.toUpperCase()}`);
  }

  private syncPublicListing(room: StoredFirebaseRoom) {
    if (!this.isHostRole || !room.code) return;
    const pRef = this.publicRoomRef(room.code);
    const playersArr = toPlayersArray(room.players);
    const shouldList =
      Boolean(room.settings?.isPublic) &&
      room.status === 'lobby' &&
      playersArr.length > 0 &&
      playersArr.length < (room.settings.maxPlayers || 2);

    if (!shouldList) {
      remove(pRef).catch(() => {});
      return;
    }

    const host = playersArr.find((p) => p.isHost) ?? playersArr[0];
    onDisconnect(pRef)
      .remove()
      .catch(() => {});
    set(pRef, {
      code: room.code.toUpperCase(),
      hostUid: room.hostUid ?? getCachedAuthUid(),
      gameType: normalizeRoomGameType(room.settings.gameType),
      hostName: host?.name ?? 'لاعب',
      hostInitial: host?.initial ?? '★',
      hostColor: host?.color ?? '#2563EB',
      playerCount: playersArr.length,
      maxPlayers: room.settings.maxPlayers || 2,
      antiAfkSeconds: room.settings.antiAfkSeconds ?? null,
      status: 'lobby',
      updatedAt: Date.now(),
    }).catch(() => {});
  }

  private presenceRef(code: string, playerId: string) {
    return ref(this.db, `rooms/${code.toUpperCase()}/presence/${playerId}`);
  }

  private registerPresence(code: string, playerId: string) {
    const pRef = this.presenceRef(code, playerId);
    onDisconnect(pRef)
      .set(false)
      .catch(() => {});
    set(pRef, true).catch(() => {});
  }

  private clearBlitzTimer() {
    if (this.blitzTimer !== null) {
      window.clearTimeout(this.blitzTimer);
      this.blitzTimer = null;
    }
  }

  private clearBotTimer() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  private applyAutoMoveInTx(
    current: StoredFirebaseRoom,
    now: number,
    isBotMove: boolean,
  ): StoredFirebaseRoom {
    const afkSec = current.settings.antiAfkSeconds ?? null;
    const toastPatch = isBotMove
      ? {}
      : { lastToast: { id: `to_${now}_${randomHex(3)}`, type: 'timeout', ts: now } };

    if (current.ludoStateJson) {
      let ls = JSON.parse(current.ludoStateJson) as LudoState;
      const curPlayer = ls.players[ls.currentPlayerIndex];
      if (!curPlayer) return current;
      if (ls.turnPhase === 'roll') {
        const rr = rollLudoDice(ls, curPlayer.id);
        if (!rr.ok) return current;
        ls = rr.state;
      }
      if (ls.status === 'playing' && ls.turnPhase === 'move') {
        const mover = ls.players[ls.currentPlayerIndex];
        const ti = chooseLudoAIMove(ls, 'medium');
        if (mover && ti !== null) {
          const mm = moveLudoToken(ls, mover.id, ti);
          if (mm.ok) ls = mm.state;
        }
      }
      const finished = ls.status === 'finished';
      return {
        ...current,
        ludoStateJson: JSON.stringify(ls),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, ls.players, ls.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afkSec ? now + afkSec * 1000 : null,
        ...toastPatch,
        updatedAt: now,
      };
    }

    if (current.snakesStateJson) {
      const ss = JSON.parse(current.snakesStateJson) as SnakesState;
      const curPlayer = ss.players[ss.currentPlayerIndex];
      if (!curPlayer) return current;
      const res = rollSnakesDice(ss, curPlayer.id);
      if (!res.ok) return current;
      const finished = res.state.status === 'finished';
      return {
        ...current,
        snakesStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, res.state.players, res.state.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afkSec ? now + afkSec * 1000 : null,
        ...toastPatch,
        updatedAt: now,
      };
    }

    if (current.unoStateJson) {
      const us = JSON.parse(current.unoStateJson) as UnoState;
      const curPlayer = us.players[us.currentPlayerIndex];
      if (!curPlayer) return current;
      let res;
      if (isBotMove) {
        const dec = chooseUnoAIMove(us, 'medium');
        if (!dec) return current;
        if (dec.kind === 'play') {
          let nextUs = us;
          if (dec.shouldCallUno) {
            const cRes = callUno(nextUs, curPlayer.id);
            if (cRes.ok) nextUs = cRes.state;
          }
          res = playUnoCard(nextUs, curPlayer.id, dec.cardId, dec.chosenColor);
        } else if (dec.kind === 'draw') {
          res = drawUnoCard(us, curPlayer.id);
        } else if (dec.kind === 'pass') {
          res = passAfterUnoDraw(us, curPlayer.id);
        } else if (dec.kind === 'challenge') {
          res = challengeUnoWild4(
            us,
            us.pendingWild4Challenge?.targetId ?? curPlayer.id,
            dec.acceptChallenge,
          );
        } else {
          res = catchUnoPlayer(us, curPlayer.id);
        }
      } else {
        res = us.pendingWild4Challenge
          ? challengeUnoWild4(us, us.pendingWild4Challenge.targetId, false)
          : us.drawnPlayableCardId
            ? passAfterUnoDraw(us, curPlayer.id)
            : drawUnoCard(us, curPlayer.id);
      }
      if (!res.ok) return current;
      const finished = res.state.status === 'finished';
      return {
        ...current,
        unoStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, res.state.players, res.state.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afkSec ? now + afkSec * 1000 : null,
        ...toastPatch,
        updatedAt: now,
      };
    }

    if (current.rummy51StateJson) {
      let rs = JSON.parse(current.rummy51StateJson) as Rummy51State;
      const curPlayer = rs.players[rs.currentPlayerIndex];
      if (!curPlayer) return current;
      if (isBotMove) {
        const dec = chooseRummy51AIMove(rs, 'medium');
        if (!dec) return current;
        const r =
          dec.kind === 'draw'
            ? drawRummyCard(rs, curPlayer.id, dec.source)
            : dec.kind === 'meld'
              ? meldRummyGroups(rs, curPlayer.id, dec.groups)
              : dec.kind === 'layoff'
                ? layOffRummyCard(rs, curPlayer.id, dec.cardId, dec.meldId)
                : dec.kind === 'swap-joker'
                  ? swapRummyJoker(rs, curPlayer.id, dec.cardId, dec.meldId)
                  : discardRummyCard(rs, curPlayer.id, dec.cardId);
        if (!r.ok) return current;
        rs = r.state;
      } else {
        if (rs.turnPhase === 'draw') {
          const drawRes = drawRummyCard(rs, curPlayer.id, 'stock');
          if (!drawRes.ok) return current;
          rs = drawRes.state;
        }
        if (rs.status === 'playing' && rs.turnPhase === 'play') {
          const hand = rs.hands[curPlayer.id] ?? [];
          const nonJokers = hand.filter((c) => c.suit !== 'joker');
          const pool = nonJokers.length > 0 ? nonJokers : hand;
          const victim = [...pool].sort((a, b) => b.rank - a.rank)[0];
          if (victim) {
            const discRes = discardRummyCard(rs, curPlayer.id, victim.id);
            if (discRes.ok) rs = discRes.state;
          }
        }
      }
      const finished = rs.status === 'finished';
      return {
        ...current,
        rummy51StateJson: JSON.stringify(rs),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, rs.players, rs.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afkSec ? now + afkSec * 1000 : null,
        ...toastPatch,
        updatedAt: now,
      };
    }

    if (current.chessStateJson) {
      const cs = JSON.parse(current.chessStateJson) as ChessState;
      const curPlayer = cs.players[cs.currentPlayerIndex];
      const aiMove = isBotMove ? chooseChessAIMove(cs.fen, 'medium') : null;
      let moveInput: ChessMoveInput | null = aiMove;
      if (!moveInput) {
        const avail = getLegalChessMoves(cs.fen);
        if (avail.length === 0) return current;
        const randMove = avail[Math.floor(Math.random() * avail.length)];
        moveInput = {
          from: randMove.from,
          to: randMove.to,
          promotion: randMove.isPromotion ? ('q' as ChessPromotion) : undefined,
        };
      }
      const res = applyChessMove(cs, moveInput, curPlayer.id);
      if (!res.ok) return current;
      const finished = res.state.status === 'finished';
      return {
        ...current,
        chessStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateChessSeriesStats(current.seriesStats, res.state)
          : (current.seriesStats ?? null),
        turnDeadline: finished
          ? null
          : current.settings.blitzSeconds
            ? now + current.settings.blitzSeconds * 1000
            : null,
        ...toastPatch,
        updatedAt: now,
      };
    }

    if (current.xoStateJson) {
      const xs = JSON.parse(current.xoStateJson) as XOState;
      const curPlayer = xs.players[xs.currentPlayerIndex];
      const move = isBotMove ? chooseXOAIMove(xs, 'medium') : null;
      const avail = getAvailableXOMoves(xs);
      const picked = move ?? (avail.length > 0 ? avail[Math.floor(Math.random() * avail.length)] : null);
      if (!picked) return current;
      const res = applyXOMove(xs, picked, curPlayer.id);
      if (!res.ok) return current;
      const finished = res.state.status === 'finished';
      return {
        ...current,
        xoStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateXOSeriesStats(current.seriesStats, res.state)
          : (current.seriesStats ?? null),
        turnDeadline: finished
          ? null
          : current.settings.blitzSeconds
            ? now + current.settings.blitzSeconds * 1000
            : null,
        ...toastPatch,
        updatedAt: now,
      };
    }

    if (!current.gameStateJson) return current;
    const gs = JSON.parse(current.gameStateJson) as GameState;
    const curPlayer = gs.players[gs.currentPlayerIndex];
    const picked = isBotMove ? chooseAIMove(gs, 'medium') : null;
    const avail = getAvailableMoves(gs);
    const move = picked ?? (avail.length > 0 ? avail[Math.floor(Math.random() * avail.length)] : null);
    if (!move) return current;
    const res = applyMove(gs, move, curPlayer.id);
    if (!res.ok) return current;

    const finished = res.state.status === 'finished';
    return {
      ...current,
      gameStateJson: JSON.stringify(res.state),
      status: finished ? 'finished' : 'playing',
      seriesStats: finished
        ? accumulateSeriesStats(current.seriesStats, res.state)
        : (current.seriesStats ?? null),
      turnDeadline: finished
        ? null
        : current.settings.blitzSeconds
          ? now + current.settings.blitzSeconds * 1000
          : null,
      ...toastPatch,
      updatedAt: now,
    };
  }

  private getActiveTurnPlayerId(room: StoredFirebaseRoom): string | null {
    try {
      if (room.ludoStateJson) {
        const s = JSON.parse(room.ludoStateJson) as LudoState;
        return s.players[s.currentPlayerIndex]?.id ?? null;
      }
      if (room.snakesStateJson) {
        const s = JSON.parse(room.snakesStateJson) as SnakesState;
        return s.players[s.currentPlayerIndex]?.id ?? null;
      }
      if (room.unoStateJson) {
        const s = JSON.parse(room.unoStateJson) as UnoState;
        return s.pendingWild4Challenge?.targetId ?? s.players[s.currentPlayerIndex]?.id ?? null;
      }
      if (room.rummy51StateJson) {
        const s = JSON.parse(room.rummy51StateJson) as Rummy51State;
        return s.players[s.currentPlayerIndex]?.id ?? null;
      }
      if (room.chessStateJson) {
        const s = JSON.parse(room.chessStateJson) as ChessState;
        return s.players[s.currentPlayerIndex]?.id ?? null;
      }
      if (room.xoStateJson) {
        const s = JSON.parse(room.xoStateJson) as XOState;
        return s.players[s.currentPlayerIndex]?.id ?? null;
      }
      if (room.gameStateJson) {
        const s = JSON.parse(room.gameStateJson) as GameState;
        return s.players[s.currentPlayerIndex]?.id ?? null;
      }
    } catch {
      return null;
    }
    return null;
  }

  private scheduleBotTurnIfHost(room: StoredFirebaseRoom) {
    this.clearBotTimer();
    if (!this.isHostRole || room.status !== 'playing' || !this.activeCode) return;
    const activeId = this.getActiveTurnPlayerId(room);
    if (!activeId) return;
    const playersArr = toPlayersArray(room.players);
    const activePlayer = playersArr.find((p) => p.id === activeId);
    if (!activePlayer?.isBot) return;

    const code = this.activeCode;
    const expectedTurnId = activeId;
    this.botTimer = window.setTimeout(() => {
      runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
        if (!current || current.status !== 'playing') return current;
        if (this.getActiveTurnPlayerId(current) !== expectedTurnId) return current;
        return this.applyAutoMoveInTx(current, this.nowServer(), true);
      }).catch(() => {});
    }, 620);
  }

  private scheduleBlitzWatch(room: StoredFirebaseRoom) {
    this.clearBlitzTimer();
    if (room.status !== 'playing' || !room.turnDeadline || !this.activeCode) return;

    const code = this.activeCode;
    const deadline = room.turnDeadline;
    // Host triggers at +350ms; guests act as backup at +1200ms in case host is briefly away
    const grace = this.isHostRole ? 350 : 1200;
    const delay = Math.max(250, deadline - this.nowServer() + grace);

    this.blitzTimer = window.setTimeout(() => {
      runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
        if (!current || current.status !== 'playing') return current;
        const now = this.nowServer();
        if (!current.turnDeadline || now + 150 < current.turnDeadline) return current;
        return this.applyAutoMoveInTx(current, now, false);
      })
        .then((res) => {
          // Self-healing: if still stuck past deadline due to contention, retry cleanly in 1.2s
          const latest = res.snapshot.val() as StoredFirebaseRoom | null;
          if (
            latest &&
            latest.status === 'playing' &&
            latest.turnDeadline === deadline &&
            this.activeCode === code
          ) {
            this.blitzTimer = window.setTimeout(() => this.scheduleBlitzWatch(latest), 1200);
          }
        })
        .catch(() => {});
    }, delay);
  }

  private subscribeToRoom(
    code: string,
    playerId: string,
    token: string,
    isHost: boolean,
    initialProfile?: { name: string; initial: string; color: string },
  ) {
    this.detachRoomListener();
    this.activeCode = code;
    this.myPlayerId = playerId;
    this.myToken = token;
    this.isHostRole = isHost;
    this.myProfileCache = initialProfile ?? null;
    this.lastReactionId = null;
    this.lastToastId = null;

    this.registerPresence(code, playerId);

    // Subscribe to targeted WebRTC voice signaling inbox for this player
    const inboxRef = ref(this.db, `rooms/${code.toUpperCase()}/voiceSignals/${playerId}`);
    this.unsubVoiceSignals = onChildAdded(inboxRef, (snap) => {
      const payload = snap.val() as VoiceSignalPayload | null;
      remove(snap.ref).catch(() => {});
      if (payload && payload.from && payload.from !== playerId) {
        this.callbacks.onVoiceSignal?.(payload);
      }
    });

    this.unsubRoom = onValue(this.roomRef(code), (snap) => {
      const val = snap.val() as StoredFirebaseRoom | null;
      if (!val || val.status === 'closed') {
        if (!this.isHostRole && this.activeCode === code) {
          this.detachRoomListener();
          this.callbacks.onRoomClosed?.();
        }
        return;
      }

      const playersArr = toPlayersArray(val.players);
      const spectatorsArr = toSpectatorsArray(val.spectators);
      const me = playersArr.find((p) => p.id === this.myPlayerId);
      const meSpec = spectatorsArr.find((s) => s.id === this.myPlayerId);
      if (me) {
        this.isHostRole = me.isHost;
        this.myProfileCache = { name: me.name, initial: me.initial, color: me.color };
      } else if (meSpec) {
        this.isHostRole = false;
        this.myProfileCache = { name: meSpec.name, initial: '👁', color: meSpec.color };
      }

      // Report active voice chat peers
      const voiceMap = val.voiceActive ?? {};
      const activeVoiceIds = Object.keys(voiceMap).filter((id) => Boolean(voiceMap[id]));
      this.callbacks.onVoicePeersChange?.(activeVoiceIds);

      // Emit new quick reaction if fresh (< 8s)
      if (
        val.lastReaction &&
        val.lastReaction.id !== this.lastReactionId &&
        Date.now() - val.lastReaction.ts < 8000
      ) {
        this.lastReactionId = val.lastReaction.id;
        this.callbacks.onReaction({
          id: val.lastReaction.id,
          playerId: val.lastReaction.playerId,
          emoji: val.lastReaction.emoji,
        });
      }

      // Emit new toast if fresh (< 8s)
      if (
        val.lastToast &&
        val.lastToast.id !== this.lastToastId &&
        Date.now() - val.lastToast.ts < 8000
      ) {
        this.lastToastId = val.lastToast.id;
        this.callbacks.onToast({ type: val.lastToast.type });
      }

      this.scheduleBlitzWatch(val);
      this.scheduleBotTurnIfHost(val);
      this.syncPublicListing(val);
      const effectiveViewer = me ? me.id : null;
      this.callbacks.onRoomState(serializePublicRoom(val, effectiveViewer, this.nowServer()));
    });
  }

  private detachRoomListener() {
    this.clearBlitzTimer();
    this.clearBotTimer();
    if (this.activeCode && this.myPlayerId) {
      remove(ref(this.db, `rooms/${this.activeCode.toUpperCase()}/voiceActive/${this.myPlayerId}`)).catch(() => {});
    }
    if (this.unsubVoiceSignals) {
      this.unsubVoiceSignals();
      this.unsubVoiceSignals = null;
    }
    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    this.activeCode = null;
    this.myPlayerId = null;
    this.myToken = null;
    this.myProfileCache = null;
    this.isHostRole = false;
  }

  async peekRoomGameType(rawCode: string): Promise<GameType | null> {
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 4) return null;
    try {
      const snap = await get(this.roomRef(code));
      const val = snap.val() as StoredFirebaseRoom | null;
      if (!val || val.status === 'closed' || Date.now() - (val.updatedAt || 0) > ROOM_TTL_MS) {
        return null;
      }
      return normalizeRoomGameType(val.settings?.gameType);
    } catch {
      return null;
    }
  }

  async createRoom(playerInput: PlayerInput, settingsInput: RoomSettings): Promise<JoinAck> {
    this.detachRoomListener();

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateRoomCode();
      const now = Date.now();
      const name = sanitizeName(playerInput.name, 'اللاعب 1');
      const initial = sanitizeInitial(playerInput.initial, name);
      const color = pickUnusedColor([], playerInput.color);

      const hostPlayer: StoredRoomPlayer = {
        id: `p_${randomHex(5)}`,
        guestId: playerInput.guestId ?? '',
        token: randomHex(12),
        name,
        initial,
        color,
        isHost: true,
        rematchReady: false,
      };

      const gType = normalizeRoomGameType(settingsInput.gameType);
      const twoPlayerOnly = gType === 'xo' || gType === 'chess';
      const settings: RoomSettings = {
        gameType: gType,
        xoMode: (settingsInput.xoMode ?? 'classic-3') as XOMode,
        boxRows: Math.max(2, Math.min(8, settingsInput.boxRows || 4)),
        boxCols: Math.max(2, Math.min(8, settingsInput.boxCols || 4)),
        variant: (settingsInput.variant === 'random-start'
          ? 'random-start'
          : 'classic') as GameVariant,
        blitzSeconds:
          settingsInput.blitzSeconds && settingsInput.blitzSeconds >= 5
            ? Math.min(60, Math.floor(settingsInput.blitzSeconds))
            : null,
        totalClockSeconds:
          settingsInput.totalClockSeconds && settingsInput.totalClockSeconds >= 30
            ? Math.min(1800, Math.floor(settingsInput.totalClockSeconds))
            : null,
        chessClock: settingsInput.chessClock
          ? {
              initialSec: Math.max(30, Math.floor(settingsInput.chessClock.initialSec)),
              incrementSec: Math.max(0, Math.floor(settingsInput.chessClock.incrementSec)),
            }
          : null,
        snakesExactFinish: settingsInput.snakesExactFinish ?? true,
        snakesTripleSixPenalty: settingsInput.snakesTripleSixPenalty ?? true,
        snakesExtraTurnOnSix: settingsInput.snakesExtraTurnOnSix ?? true,
        ludoQuickMode: Boolean(settingsInput.ludoQuickMode),
        unoAllowStacking: settingsInput.unoAllowStacking ?? true,
        seriesTargetWins:
          settingsInput.seriesTargetWins && settingsInput.seriesTargetWins >= 2
            ? Math.min(5, Math.floor(settingsInput.seriesTargetWins))
            : null,
        maxPlayers: twoPlayerOnly ? 2 : Math.max(2, Math.min(4, settingsInput.maxPlayers || 2)),
        isPublic: Boolean(settingsInput.isPublic),
        antiAfkSeconds:
          settingsInput.antiAfkSeconds && settingsInput.antiAfkSeconds >= 10
            ? Math.min(60, Math.floor(settingsInput.antiAfkSeconds))
            : null,
      };

      const newRoom: StoredFirebaseRoom = {
        code,
        hostUid: getCachedAuthUid(),
        status: 'lobby',
        settings,
        players: [hostPlayer],
        spectators: [],
        presence: { [hostPlayer.id]: true },
        seriesStats: {},
        gameStateJson: null,
        xoStateJson: null,
        chessStateJson: null,
        snakesStateJson: null,
        unoStateJson: null,
        rummy51StateJson: null,
        ludoStateJson: null,
        turnDeadline: null,
        roundNumber: 0,
        createdAt: now,
        updatedAt: now,
        lastReaction: null,
        lastToast: null,
      };

      try {
        const roomNodeRef = this.roomRef(code);
        const existingSnap = await get(roomNodeRef);
        const existingVal = existingSnap.val() as StoredFirebaseRoom | null;
        if (
          existingVal &&
          existingVal.status !== 'closed' &&
          now - (existingVal.updatedAt || 0) < ROOM_TTL_MS
        ) {
          continue; // room code already active, generate another
        }

        const tx = await runTransaction(roomNodeRef, (current: StoredFirebaseRoom | null) => {
          if (current && current.status !== 'closed' && now - (current.updatedAt || 0) < ROOM_TTL_MS) {
            return; // abort: code taken concurrently
          }
          return newRoom;
        });

        if (!tx.committed) continue;

        const committedRoom = tx.snapshot.val() as StoredFirebaseRoom;
        this.subscribeToRoom(code, hostPlayer.id, hostPlayer.token, true, {
          name: hostPlayer.name,
          initial: hostPlayer.initial,
          color: hostPlayer.color,
        });
        return {
          ok: true,
          code,
          playerId: hostPlayer.id,
          token: hostPlayer.token,
          room: serializePublicRoom(committedRoom, hostPlayer.id),
        };
      } catch {
        return { ok: false, error: 'CONNECTION_FAILED' };
      }
    }

    return { ok: false, error: 'CONNECTION_FAILED' };
  }

  async joinRoom(rawCode: string, playerInput: PlayerInput, token?: string): Promise<JoinAck> {
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 4) {
      return { ok: false, error: 'ROOM_NOT_FOUND' };
    }

    this.detachRoomListener();

    let failureReason: string | null = null;
    let assignedPlayer: StoredRoomPlayer | null = null;

    try {
      const roomNodeRef = this.roomRef(code);
      // Pre-fetch from Firebase server so runTransaction never aborts on an empty local cache
      const preSnap = await get(roomNodeRef);
      const preVal = preSnap.val() as StoredFirebaseRoom | null;
      if (!preVal || preVal.status === 'closed' || Date.now() - (preVal.updatedAt || 0) > ROOM_TTL_MS) {
        return { ok: false, error: 'ROOM_NOT_FOUND' };
      }

      const tx = await runTransaction(roomNodeRef, (current: StoredFirebaseRoom | null) => {
        failureReason = null;
        assignedPlayer = null;

        if (current === null) {
          // Firebase RTDB may invoke the updater once with null before reconciling server state
          return current;
        }
        if (current.status === 'closed') {
          failureReason = 'ROOM_NOT_FOUND';
          return;
        }
        const now = Date.now();
        if (now - (current.updatedAt || 0) > ROOM_TTL_MS) {
          failureReason = 'ROOM_NOT_FOUND';
          return;
        }

        const playersArr = toPlayersArray(current.players);
        const presence = { ...(current.presence ?? {}) };

        // Seamless reconnect by saved token OR persistent guestId (works for Host & Guest!)
        const existing = token
          ? playersArr.find((p) => p.token === token)
          : playerInput.guestId
            ? playersArr.find((p) => p.guestId && p.guestId === playerInput.guestId)
            : undefined;

        if (existing) {
          assignedPlayer = existing;
          presence[existing.id] = true;
          return {
            ...current,
            players: playersArr,
            presence,
            updatedAt: now,
          };
        }

        if (current.status !== 'lobby') {
          failureReason = 'GAME_ALREADY_STARTED';
          return;
        }

        if (playersArr.length >= current.settings.maxPlayers) {
          failureReason = 'ROOM_FULL';
          return;
        }

        const name = sanitizeName(playerInput.name, `اللاعب ${playersArr.length + 1}`);
        const roomGameType = current.settings?.gameType;
        const initial =
          roomGameType === 'chess'
            ? playersArr.some((p) => p.initial === '♔')
              ? '♚'
              : '♔'
            : roomGameType === 'xo'
              ? playersArr.some((p) => p.initial.toUpperCase() === 'X')
                ? 'O'
                : 'X'
              : pickUniqueInitial(
                  playersArr.map((p) => p.initial),
                  sanitizeInitial(playerInput.initial, name),
                );
        const color = pickUnusedColor(
          playersArr.map((p) => p.color),
          playerInput.color,
        );

        const newPlayer: StoredRoomPlayer = {
          id: `p_${randomHex(5)}`,
          guestId: playerInput.guestId ?? '',
          token: randomHex(12),
          name,
          initial,
          color,
          isHost: false,
          rematchReady: false,
        };

        assignedPlayer = newPlayer;
        presence[newPlayer.id] = true;

        return {
          ...current,
          players: [...playersArr, newPlayer],
          presence,
          updatedAt: now,
        };
      });

      if (!tx.committed || !assignedPlayer) {
        return { ok: false, error: failureReason || 'ROOM_NOT_FOUND' };
      }

      const finalPlayer = assignedPlayer as StoredRoomPlayer;
      const committedRoom = tx.snapshot.val() as StoredFirebaseRoom;
      this.subscribeToRoom(code, finalPlayer.id, finalPlayer.token, finalPlayer.isHost, {
        name: finalPlayer.name,
        initial: finalPlayer.initial,
        color: finalPlayer.color,
      });

      return {
        ok: true,
        code,
        playerId: finalPlayer.id,
        token: finalPlayer.token,
        isSpectator: false,
        room: serializePublicRoom(committedRoom, finalPlayer.id),
      };
    } catch {
      return { ok: false, error: 'CONNECTION_FAILED' };
    }
  }

  async joinAsSpectator(rawCode: string, playerInput: PlayerInput, token?: string): Promise<JoinAck> {
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 4) return { ok: false, error: 'ROOM_NOT_FOUND' };

    this.detachRoomListener();
    let assignedSpec: StoredSpectator | null = null;
    let failureReason: string | null = null;

    try {
      const roomNodeRef = this.roomRef(code);
      const preSnap = await get(roomNodeRef);
      const preVal = preSnap.val() as StoredFirebaseRoom | null;
      if (!preVal || preVal.status === 'closed' || Date.now() - (preVal.updatedAt || 0) > ROOM_TTL_MS) {
        return { ok: false, error: 'ROOM_NOT_FOUND' };
      }

      const tx = await runTransaction(roomNodeRef, (current: StoredFirebaseRoom | null) => {
        assignedSpec = null;
        failureReason = null;
        if (current === null) return current;
        if (current.status === 'closed') {
          failureReason = 'ROOM_NOT_FOUND';
          return;
        }
        const now = Date.now();
        const spectatorsArr = toSpectatorsArray(current.spectators);
        const presence = { ...(current.presence ?? {}) };

        const existing = token
          ? spectatorsArr.find((s) => s.token === token)
          : playerInput.guestId
            ? spectatorsArr.find((s) => s.guestId && s.guestId === playerInput.guestId)
            : undefined;

        if (existing) {
          assignedSpec = existing;
          presence[existing.id] = true;
          return { ...current, spectators: spectatorsArr, presence, updatedAt: now };
        }

        const name = sanitizeName(playerInput.name, `مشاهد ${spectatorsArr.length + 1}`);
        const newSpec: StoredSpectator = {
          id: `s_${randomHex(5)}`,
          guestId: playerInput.guestId ?? '',
          token: randomHex(12),
          name,
          color: playerInput.color || PEN_COLORS[spectatorsArr.length % PEN_COLORS.length].hex,
          wantsToPlayNext: false,
        };
        assignedSpec = newSpec;
        presence[newSpec.id] = true;
        return {
          ...current,
          spectators: [...spectatorsArr, newSpec],
          presence,
          updatedAt: now,
        };
      });

      if (!tx.committed || !assignedSpec) {
        return { ok: false, error: failureReason || 'ROOM_NOT_FOUND' };
      }

      const finalSpec = assignedSpec as StoredSpectator;
      const committedRoom = tx.snapshot.val() as StoredFirebaseRoom;
      this.subscribeToRoom(code, finalSpec.id, finalSpec.token, false, {
        name: finalSpec.name,
        initial: '👁',
        color: finalSpec.color,
      });

      return {
        ok: true,
        code,
        playerId: finalSpec.id,
        token: finalSpec.token,
        isSpectator: true,
        room: serializePublicRoom(committedRoom, null),
      };
    } catch {
      return { ok: false, error: 'CONNECTION_FAILED' };
    }
  }

  toggleSpectatorQueue() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current) return current;
      const specs = toSpectatorsArray(current.spectators);
      const idx = specs.findIndex((s) => s.id === pid && s.token === tok);
      if (idx === -1) return current;
      const nextSpecs = specs.map((s, i) =>
        i === idx ? { ...s, wantsToPlayNext: !s.wantsToPlayNext } : s,
      );
      return { ...current, spectators: nextSpecs, updatedAt: Date.now() };
    }).catch(() => {});
  }

  updateProfile(patch: PlayerInput) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'lobby') return current;
      const playersArr = toPlayersArray(current.players);
      const idx = playersArr.findIndex((p) => p.id === pid && p.token === tok);
      if (idx === -1) return current;

      const target = { ...playersArr[idx] };
      const others = playersArr.filter((p) => p.id !== pid);

      if (patch.name !== undefined) {
        target.name = sanitizeName(patch.name, target.name);
      }
      if (patch.initial !== undefined) {
        const candidate = sanitizeInitial(patch.initial, target.name);
        if (!others.some((o) => o.initial.trim().toLowerCase() === candidate.trim().toLowerCase())) {
          target.initial = candidate;
        }
      }
      if (patch.color !== undefined) {
        if (!others.some((o) => o.color === patch.color)) {
          target.color = patch.color;
        }
      }

      const nextPlayers = [...playersArr];
      nextPlayers[idx] = target;
      return { ...current, players: nextPlayers, updatedAt: Date.now() };
    }).catch(() => {});
  }

  updateSettings(patch: Partial<RoomSettings>) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'lobby') return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host) return current;

      const s = { ...current.settings };
      let nextPlayers = playersArr;
      let nextSeriesStats = current.seriesStats ?? null;
      let nextRoundNumber = current.roundNumber;

      if (patch.gameType !== undefined) {
        const nextType = normalizeRoomGameType(patch.gameType);
        if ((nextType === 'xo' || nextType === 'chess') && playersArr.length > 2) {
          return current;
        }
        if (nextType !== s.gameType) {
          s.gameType = nextType;
          nextSeriesStats = {};
          nextRoundNumber = 0;
          if (nextType === 'chess') {
            s.maxPlayers = 2;
            nextPlayers = playersArr.map((p, idx) => ({ ...p, initial: idx === 0 ? '♔' : '♚' }));
          } else if (nextType === 'xo') {
            s.maxPlayers = 2;
            nextPlayers = playersArr.map((p, idx) => ({ ...p, initial: idx === 0 ? 'X' : 'O' }));
          } else {
            const used: string[] = [];
            nextPlayers = playersArr.map((p) => {
              const rawInit =
                p.initial === '♔' || p.initial === '♚'
                  ? sanitizeInitial('', p.name)
                  : p.initial;
              const unique = pickUniqueInitial(used, rawInit);
              used.push(unique);
              return { ...p, initial: unique };
            });
          }
        }
      }
      if (patch.snakesExactFinish !== undefined) {
        s.snakesExactFinish = Boolean(patch.snakesExactFinish);
      }
      if (patch.snakesTripleSixPenalty !== undefined) {
        s.snakesTripleSixPenalty = Boolean(patch.snakesTripleSixPenalty);
      }
      if (patch.snakesExtraTurnOnSix !== undefined) {
        s.snakesExtraTurnOnSix = Boolean(patch.snakesExtraTurnOnSix);
      }
      if (patch.unoAllowStacking !== undefined) {
        s.unoAllowStacking = Boolean(patch.unoAllowStacking);
      }
      if (patch.ludoQuickMode !== undefined) {
        s.ludoQuickMode = Boolean(patch.ludoQuickMode);
      }
      if (patch.xoMode !== undefined) {
        s.xoMode = patch.xoMode;
      }
      if (patch.boxRows !== undefined) s.boxRows = Math.max(2, Math.min(8, Math.floor(patch.boxRows)));
      if (patch.boxCols !== undefined) s.boxCols = Math.max(2, Math.min(8, Math.floor(patch.boxCols)));
      if (patch.variant !== undefined) {
        s.variant = patch.variant === 'random-start' ? 'random-start' : 'classic';
      }
      if (patch.blitzSeconds !== undefined) {
        s.blitzSeconds =
          patch.blitzSeconds && patch.blitzSeconds >= 5
            ? Math.min(60, Math.floor(patch.blitzSeconds))
            : null;
      }
      if (patch.totalClockSeconds !== undefined) {
        s.totalClockSeconds =
          patch.totalClockSeconds && patch.totalClockSeconds >= 30
            ? Math.min(1800, Math.floor(patch.totalClockSeconds))
            : null;
      }
      if (patch.chessClock !== undefined) {
        s.chessClock = patch.chessClock
          ? {
              initialSec: Math.max(30, Math.floor(patch.chessClock.initialSec)),
              incrementSec: Math.max(0, Math.floor(patch.chessClock.incrementSec)),
            }
          : null;
      }
      if (patch.seriesTargetWins !== undefined) {
        s.seriesTargetWins =
          patch.seriesTargetWins && patch.seriesTargetWins >= 2
            ? Math.min(5, Math.floor(patch.seriesTargetWins))
            : null;
      }
      if (patch.maxPlayers !== undefined) {
        const isTwoOnly = s.gameType === 'chess' || s.gameType === 'xo';
        s.maxPlayers = isTwoOnly
          ? 2
          : Math.max(Math.max(2, playersArr.length), Math.min(4, Math.floor(patch.maxPlayers)));
      }
      if (patch.isPublic !== undefined) {
        s.isPublic = Boolean(patch.isPublic);
      }
      if (patch.antiAfkSeconds !== undefined) {
        s.antiAfkSeconds =
          patch.antiAfkSeconds && patch.antiAfkSeconds >= 10
            ? Math.min(60, Math.floor(patch.antiAfkSeconds))
            : null;
      }
      return {
        ...current,
        settings: s,
        players: nextPlayers,
        seriesStats: nextSeriesStats,
        roundNumber: nextRoundNumber,
        updatedAt: Date.now(),
      };
    }).catch(() => {});
  }

  startGame() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'lobby') return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host || playersArr.length < 2) return current;
      return buildNewMatchState({ ...current, players: playersArr }, this.serverTimeOffsetMs);
    }).catch(() => {});
  }

  makeMove(move: Move, expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.gameStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      const sender = playersArr.find((p) => p.id === pid && p.token === tok);
      if (!sender) return current;

      const gs = JSON.parse(current.gameStateJson) as GameState;
      if (typeof expectedMoveCount === 'number' && expectedMoveCount !== gs.moveCount) {
        return current;
      }

      const res = applyMove(gs, move, pid);
      if (!res.ok) return current;

      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      return {
        ...current,
        gameStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateSeriesStats(current.seriesStats, res.state)
          : (current.seriesStats ?? null),
        turnDeadline: finished
          ? null
          : current.settings.blitzSeconds
            ? now + current.settings.blitzSeconds * 1000
            : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  makeXOMove(move: XOMove, expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.xoStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      const sender = playersArr.find((p) => p.id === pid && p.token === tok);
      if (!sender) return current;

      const xs = JSON.parse(current.xoStateJson) as XOState;
      if (typeof expectedMoveCount === 'number' && expectedMoveCount !== xs.moveCount) {
        return current;
      }

      const res = applyXOMove(xs, move, pid);
      if (!res.ok) return current;

      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      return {
        ...current,
        xoStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateXOSeriesStats(current.seriesStats, res.state)
          : (current.seriesStats ?? null),
        turnDeadline: finished
          ? null
          : current.settings.blitzSeconds
            ? now + current.settings.blitzSeconds * 1000
            : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  makeChessMove(move: ChessMoveInput, expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.chessStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      const sender = playersArr.find((p) => p.id === pid && p.token === tok);
      if (!sender) return current;

      const cs = JSON.parse(current.chessStateJson) as ChessState;
      if (typeof expectedMoveCount === 'number' && expectedMoveCount !== cs.moveCount) {
        return current;
      }

      const res = applyChessMove(cs, move, pid);
      if (!res.ok) return current;

      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      return {
        ...current,
        chessStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateChessSeriesStats(current.seriesStats, res.state)
          : (current.seriesStats ?? null),
        turnDeadline: finished
          ? null
          : current.settings.blitzSeconds
            ? now + current.settings.blitzSeconds * 1000
            : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  resignChess() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.chessStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      const sender = playersArr.find((p) => p.id === pid && p.token === tok);
      if (!sender) return current;

      const cs = JSON.parse(current.chessStateJson) as ChessState;
      const res = resignChessGame(cs, pid);
      if (!res.ok) return current;

      return {
        ...current,
        chessStateJson: JSON.stringify(res.state),
        status: 'finished',
        seriesStats: accumulateChessSeriesStats(current.seriesStats, res.state),
        turnDeadline: null,
        updatedAt: Date.now(),
      };
    }).catch(() => {});
  }

  offerChessDraw() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.chessStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      if (!playersArr.some((p) => p.id === pid && p.token === tok)) return current;
      const cs = JSON.parse(current.chessStateJson) as ChessState;
      const res = offerChessDraw(cs, pid);
      if (!res.ok) return current;
      return { ...current, chessStateJson: JSON.stringify(res.state), updatedAt: Date.now() };
    }).catch(() => {});
  }

  respondChessDraw(accept: boolean) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.chessStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      if (!playersArr.some((p) => p.id === pid && p.token === tok)) return current;
      const cs = JSON.parse(current.chessStateJson) as ChessState;
      const res = respondChessDraw(cs, pid, accept);
      if (!res.ok) return current;
      const finished = res.state.status === 'finished';
      return {
        ...current,
        chessStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateChessSeriesStats(current.seriesStats, res.state)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : (current.turnDeadline ?? null),
        updatedAt: Date.now(),
      };
    }).catch(() => {});
  }

  rollSnakesDice(expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.snakesStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      if (!playersArr.some((p) => p.id === pid && p.token === tok)) return current;
      const ss = JSON.parse(current.snakesStateJson) as SnakesState;
      if (typeof expectedMoveCount === 'number' && ss.moveCount !== expectedMoveCount) {
        return current;
      }
      const res = rollSnakesDice(ss, pid);
      if (!res.ok) return current;
      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      const afk = current.settings.antiAfkSeconds ?? null;
      return {
        ...current,
        snakesStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, res.state.players, res.state.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afk ? now + afk * 1000 : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  rollLudoDice(expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.ludoStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      if (!playersArr.some((p) => p.id === pid && p.token === tok)) return current;
      const ls = JSON.parse(current.ludoStateJson) as LudoState;
      if (typeof expectedMoveCount === 'number' && ls.moveCount !== expectedMoveCount) {
        return current;
      }
      const res = rollLudoDice(ls, pid);
      if (!res.ok) return current;
      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      const afk = current.settings.antiAfkSeconds ?? null;
      return {
        ...current,
        ludoStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, res.state.players, res.state.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afk ? now + afk * 1000 : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  moveLudoToken(tokenIndex: number, expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.ludoStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      if (!playersArr.some((p) => p.id === pid && p.token === tok)) return current;
      const ls = JSON.parse(current.ludoStateJson) as LudoState;
      if (typeof expectedMoveCount === 'number' && ls.moveCount !== expectedMoveCount) {
        return current;
      }
      const res = moveLudoToken(ls, pid, tokenIndex);
      if (!res.ok) return current;
      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      const afk = current.settings.antiAfkSeconds ?? null;
      return {
        ...current,
        ludoStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, res.state.players, res.state.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afk ? now + afk * 1000 : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  unoAction(action: UnoPlayerAction, expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.unoStateJson) return current;
      const playersArr = toPlayersArray(current.players);
      if (!playersArr.some((p) => p.id === pid && p.token === tok)) return current;
      const us = JSON.parse(current.unoStateJson) as UnoState;
      const isOutOfTurnShout = action.type === 'call-uno' || action.type === 'catch-uno';
      if (
        !isOutOfTurnShout &&
        typeof expectedMoveCount === 'number' &&
        us.moveCount !== expectedMoveCount
      ) {
        return current;
      }
      const res =
        action.type === 'play'
          ? playUnoCard(us, pid, action.cardId, action.chosenColor)
          : action.type === 'draw'
            ? drawUnoCard(us, pid)
            : action.type === 'pass'
              ? passAfterUnoDraw(us, pid)
              : action.type === 'call-uno'
                ? callUno(us, pid)
                : action.type === 'catch-uno'
                  ? catchUnoPlayer(us, pid)
                  : challengeUnoWild4(us, pid, action.doChallenge);
      if (!res.ok) return current;
      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      const afk = current.settings.antiAfkSeconds ?? null;
      return {
        ...current,
        unoStateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, res.state.players, res.state.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished ? null : afk ? now + afk * 1000 : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  rummy51Action(action: Rummy51PlayerAction, expectedMoveCount?: number) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing' || !current.rummy51StateJson) return current;
      const playersArr = toPlayersArray(current.players);
      if (!playersArr.some((p) => p.id === pid && p.token === tok)) return current;
      const rs = JSON.parse(current.rummy51StateJson) as Rummy51State;
      if (typeof expectedMoveCount === 'number' && rs.moveCount !== expectedMoveCount) {
        return current;
      }
      const res =
        action.type === 'draw'
          ? drawRummyCard(rs, pid, action.source)
          : action.type === 'meld'
            ? meldRummyGroups(rs, pid, action.groups)
            : action.type === 'layoff'
              ? layOffRummyCard(rs, pid, action.cardId, action.meldId)
              : action.type === 'swap-joker'
                ? swapRummyJoker(rs, pid, action.cardId, action.meldId)
                : discardRummyCard(rs, pid, action.cardId);
      if (!res.ok) return current;
      const now = this.nowServer();
      const finished = res.state.status === 'finished';
      const afk = current.settings.antiAfkSeconds ?? null;
      const turnChanged = res.state.currentPlayerIndex !== rs.currentPlayerIndex;
      return {
        ...current,
        rummy51StateJson: JSON.stringify(res.state),
        status: finished ? 'finished' : 'playing',
        seriesStats: finished
          ? accumulateWinnerSeriesStats(current.seriesStats, res.state.players, res.state.winnerIds)
          : (current.seriesStats ?? null),
        turnDeadline: finished
          ? null
          : afk
            ? turnChanged || !current.turnDeadline
              ? now + afk * 1000
              : current.turnDeadline
            : null,
        updatedAt: now,
      };
    }).catch(() => {});
  }

  claimClockTimeout() {
    if (!this.activeCode || !this.myPlayerId) return;
    const code = this.activeCode;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing') return current;
      const now = this.nowServer();
      if (current.chessStateJson) {
        const cs = JSON.parse(current.chessStateJson) as ChessState;
        if (!cs.clockMs || !cs.clockUpdatedAt) return current;
        const idx = cs.currentPlayerIndex;
        const remaining = cs.clockMs[idx] - Math.max(0, now - cs.clockUpdatedAt);
        if (remaining > 250) return current;
        const res = timeoutChessGame(cs, cs.players[idx].id);
        if (!res.ok) return current;
        return {
          ...current,
          chessStateJson: JSON.stringify(res.state),
          status: 'finished',
          seriesStats: accumulateChessSeriesStats(current.seriesStats, res.state),
          turnDeadline: null,
          updatedAt: now,
        };
      }
      if (current.gameStateJson) {
        const gs = JSON.parse(current.gameStateJson) as GameState;
        if (!gs.clockMsByPlayer || !gs.clockUpdatedAt) return current;
        const cur = gs.players[gs.currentPlayerIndex];
        const remaining = (gs.clockMsByPlayer[cur.id] ?? 0) - Math.max(0, now - gs.clockUpdatedAt);
        if (remaining > 250) return current;
        const res = timeoutDotsGame(gs, cur.id);
        if (!res.ok) return current;
        return {
          ...current,
          gameStateJson: JSON.stringify(res.state),
          status: 'finished',
          seriesStats: accumulateSeriesStats(current.seriesStats, res.state),
          turnDeadline: null,
          updatedAt: now,
        };
      }
      return current;
    }).catch(() => {});
  }

  resetSeriesAndStart() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current) return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host || playersArr.length < 2) return current;
      return buildNewMatchState(
        {
          ...current,
          players: playersArr,
          seriesStats: {},
          roundNumber: 0,
        },
        this.serverTimeOffsetMs,
      );
    }).catch(() => {});
  }

  sendChat(rawText: string) {
    if (!this.activeCode || !this.myPlayerId || !this.myProfileCache) return;
    const text = sanitizeDisplayText(String(rawText ?? ''), 240);
    if (!text) return;
    const now = Date.now();
    const chatRef = ref(this.db, `rooms/${this.activeCode.toUpperCase()}/chat`);
    const msg: ChatMessage = {
      id: `m_${now}_${randomHex(3)}`,
      playerId: this.myPlayerId,
      playerName: this.myProfileCache.name,
      playerInitial: this.myProfileCache.initial,
      playerColor: this.myProfileCache.color,
      text,
      ts: now,
    };
    push(chatRef, msg).catch(() => {});
  }

  setVoiceActive(active: boolean) {
    if (!this.activeCode || !this.myPlayerId) return;
    const vRef = ref(this.db, `rooms/${this.activeCode.toUpperCase()}/voiceActive/${this.myPlayerId}`);
    if (active) {
      onDisconnect(vRef)
        .remove()
        .catch(() => {});
      set(vRef, true).catch(() => {});
    } else {
      remove(vRef).catch(() => {});
    }
  }

  sendVoiceSignal(to: string, signal: Record<string, unknown>) {
    if (!this.activeCode || !this.myPlayerId || !to) return;
    const targetInbox = ref(this.db, `rooms/${this.activeCode.toUpperCase()}/voiceSignals/${to}`);
    push(targetInbox, {
      from: this.myPlayerId,
      to,
      signal,
    } satisfies VoiceSignalPayload).catch(() => {});
  }

  sendReaction(emoji: string) {
    if (!this.activeCode || !this.myPlayerId) return;
    const clean = Array.from(String(emoji)).slice(0, 2).join('');
    const now = Date.now();
    set(ref(this.db, `rooms/${this.activeCode.toUpperCase()}/lastReaction`), {
      id: `rx_${now}_${randomHex(3)}`,
      playerId: this.myPlayerId,
      emoji: clean,
      ts: now,
    }).catch(() => {});
  }

  requestRematch() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'finished') return current;
      const playersArr = toPlayersArray(current.players);
      const idx = playersArr.findIndex((p) => p.id === pid && p.token === tok);
      if (idx === -1) return current;

      const nextPlayers = playersArr.map((p, i) => (i === idx ? { ...p, rematchReady: true } : p));
      const presence = current.presence ?? {};
      const activeConnected = nextPlayers.filter((p) => p.isBot || presence[p.id] !== false);

      if (activeConnected.length >= 2 && activeConnected.every((p) => p.isBot || p.rematchReady)) {
        const rotated = rotateWinnerStaysSpectator({ ...current, players: nextPlayers });
        return buildNewMatchState(
          {
            ...current,
            players: rotated.players,
            spectators: rotated.spectators,
          },
          this.serverTimeOffsetMs,
        );
      }
      return { ...current, players: nextPlayers, updatedAt: this.nowServer() };
    }).catch(() => {});
  }

  /** Host adds an AI Bot seat to fill an empty seat in a 2-4P lobby */
  addBotPlayer() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'lobby') return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host) return current;
      const maxP = current.settings.maxPlayers || 2;
      if (playersArr.length >= maxP) return current;

      const botCount = playersArr.filter((p) => p.isBot).length + 1;
      const usedColors = playersArr.map((p) => p.color);
      const usedInitials = playersArr.map((p) => p.initial);
      const gType = normalizeRoomGameType(current.settings.gameType);
      const botInit =
        gType === 'chess'
          ? '♚'
          : gType === 'xo'
            ? 'O'
            : pickUniqueInitial(usedInitials, `B${botCount}`);
      const bot: StoredRoomPlayer = {
        id: `bot_${randomHex(4)}`,
        token: randomHex(8),
        name: `بوت ذكي ${botCount}`,
        initial: botInit,
        color: pickUnusedColor(usedColors),
        isHost: false,
        isBot: true,
        rematchReady: true,
      };
      const presence = { ...(current.presence ?? {}), [bot.id]: true };
      const seriesStats = {
        ...(current.seriesStats ?? {}),
        [bot.id]: { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 },
      };
      return {
        ...current,
        players: [...playersArr, bot],
        presence,
        seriesStats,
        updatedAt: this.nowServer(),
      };
    }).catch(() => {});
  }

  /** Host removes a Bot or kicks a missing/offline player from the Lobby */
  removePlayer(targetPlayerId: string) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'lobby') return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host) return current;
      const target = playersArr.find((p) => p.id === targetPlayerId);
      if (!target || target.isHost) return current;
      return {
        ...current,
        players: playersArr.filter((p) => p.id !== targetPlayerId),
        updatedAt: this.nowServer(),
      };
    }).catch(() => {});
  }

  /** Host converts a disconnected player mid-match into an AI Bot so the match never stalls */
  replacePlayerWithBot(targetPlayerId: string) {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current) return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host) return current;
      const idx = playersArr.findIndex((p) => p.id === targetPlayerId);
      if (idx === -1 || playersArr[idx].isHost || playersArr[idx].isBot) return current;

      const updated = playersArr.map((p, i) =>
        i === idx
          ? { ...p, isBot: true, rematchReady: true, name: `${p.name} (بوت)` }
          : p,
      );
      const presence = { ...(current.presence ?? {}), [targetPlayerId]: true };
      return {
        ...current,
        players: updated,
        presence,
        updatedAt: this.nowServer(),
      };
    }).catch(() => {});
  }

  /** Host immediately auto-plays the active turn (useful if a player disconnected mid-match) */
  skipCurrentTurn() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current || current.status !== 'playing') return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host) return current;
      return this.applyAutoMoveInTx(current, this.nowServer(), false);
    }).catch(() => {});
  }

  returnToLobby() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) return;
    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;

    runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
      if (!current) return current;
      const playersArr = toPlayersArray(current.players);
      const host = playersArr.find((p) => p.id === pid && p.token === tok && p.isHost);
      if (!host) return current;

      return {
        ...current,
        status: 'lobby',
        gameStateJson: null,
        xoStateJson: null,
        chessStateJson: null,
        snakesStateJson: null,
        unoStateJson: null,
        rummy51StateJson: null,
        ludoStateJson: null,
        turnDeadline: null,
        players: playersArr.map((p) => ({ ...p, rematchReady: Boolean(p.isBot) })),
        updatedAt: this.nowServer(),
      };
    }).catch(() => {});
  }

  leaveRoom() {
    if (!this.activeCode || !this.myPlayerId || !this.myToken) {
      this.detachRoomListener();
      return;
    }

    const code = this.activeCode;
    const pid = this.myPlayerId;
    const tok = this.myToken;
    const wasHost = this.isHostRole;

    this.detachRoomListener();

    if (wasHost) {
      remove(this.publicRoomRef(code)).catch(() => {});
      // Mark room closed so guests get instant notification, then clean up node
      runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
        if (!current) return current;
        return { ...current, status: 'closed', updatedAt: Date.now() };
      })
        .then(() => {
          window.setTimeout(() => {
            remove(this.roomRef(code)).catch(() => {});
          }, 2500);
        })
        .catch(() => {});
    } else {
      runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
        if (!current) return current;
        const playersArr = toPlayersArray(current.players);
        const spectatorsArr = toSpectatorsArray(current.spectators);
        const isSpec = spectatorsArr.some((s) => s.id === pid && s.token === tok);
        const presence = { ...(current.presence ?? {}) };
        delete presence[pid];
        const now = this.nowServer();

        if (isSpec) {
          return {
            ...current,
            spectators: spectatorsArr.filter((s) => !(s.id === pid && s.token === tok)),
            presence,
            updatedAt: now,
          };
        }

        // In 3-4P active matches, convert the leaving player into an AI Bot seat instead of aborting everyone's match!
        const remainingHumans = playersArr.filter(
          (p) => !(p.id === pid && p.token === tok) && !p.isBot,
        );
        if (current.status === 'playing' && playersArr.length >= 3 && remainingHumans.length >= 1) {
          const converted = playersArr.map((p) =>
            p.id === pid && p.token === tok
              ? { ...p, isBot: true, rematchReady: true, name: `${p.name} (بوت)` }
              : p,
          );
          presence[pid] = true;
          return {
            ...current,
            players: converted,
            spectators: spectatorsArr,
            presence,
            lastToast: { id: `left_${now}_${randomHex(3)}`, type: 'player-left', ts: now },
            updatedAt: now,
          };
        }

        const remaining = playersArr.filter((p) => !(p.id === pid && p.token === tok));
        const backToLobby = current.status === 'playing';

        return {
          ...current,
          players: remaining,
          spectators: spectatorsArr,
          presence,
          status: backToLobby ? 'lobby' : current.status,
          gameStateJson: backToLobby ? null : (current.gameStateJson ?? null),
          xoStateJson: backToLobby ? null : (current.xoStateJson ?? null),
          chessStateJson: backToLobby ? null : (current.chessStateJson ?? null),
          snakesStateJson: backToLobby ? null : (current.snakesStateJson ?? null),
          unoStateJson: backToLobby ? null : (current.unoStateJson ?? null),
          rummy51StateJson: backToLobby ? null : (current.rummy51StateJson ?? null),
          ludoStateJson: backToLobby ? null : (current.ludoStateJson ?? null),
          turnDeadline: backToLobby ? null : (current.turnDeadline ?? null),
          lastToast: { id: `left_${now}_${randomHex(3)}`, type: 'player-left', ts: now },
          updatedAt: now,
        };
      }).catch(() => {});
    }
  }

  /** 1-Tap Quick Match: joins an open public lobby for `gameType`, or creates a fresh public lobby with 20s Anti-AFK */
  async quickMatch(
    gameType: GameType,
    playerInput: PlayerInput,
    baseSettings: RoomSettings,
  ): Promise<JoinAck> {
    try {
      const snap = await get(
        query(ref(this.db, 'publicRooms'), orderByChild('updatedAt'), limitToLast(25)),
      );
      const raw = snap.val() as Record<
        string,
        {
          code: string;
          gameType: GameType;
          playerCount: number;
          maxPlayers: number;
          status: string;
          updatedAt: number;
        }
      > | null;
      const now = Date.now();
      if (raw && typeof raw === 'object') {
        const candidates = Object.values(raw)
          .filter(
            (r) =>
              r &&
              r.code &&
              r.status === 'lobby' &&
              r.gameType === gameType &&
              r.playerCount > 0 &&
              r.playerCount < r.maxPlayers &&
              now - (r.updatedAt || 0) < 15 * 60 * 1000,
          )
          .sort((a, b) => b.updatedAt - a.updatedAt);

        for (const cand of candidates.slice(0, 5)) {
          const joined = await this.joinRoom(cand.code, playerInput);
          if (joined.ok) return joined;
        }
      }
    } catch {
      // Fall back to hosting a new public room
    }

    return this.createRoom(playerInput, {
      ...baseSettings,
      gameType,
      isPublic: true,
      antiAfkSeconds: baseSettings.antiAfkSeconds ?? 20,
      blitzSeconds:
        gameType === 'dots' || gameType === 'xo' || gameType === 'chess'
          ? (baseSettings.blitzSeconds ?? 20)
          : null,
    });
  }

  destroy() {
    this.detachRoomListener();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisHandler);
    }
    if (this.unsubConnected) {
      this.unsubConnected();
      this.unsubConnected = null;
    }
    if (this.unsubServerOffset) {
      this.unsubServerOffset();
      this.unsubServerOffset = null;
    }
  }
}
