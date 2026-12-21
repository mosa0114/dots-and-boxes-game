import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  get,
  push,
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
  createChessState,
  createGameState,
  createXOState,
  getAvailableMoves,
  getAvailableXOMoves,
  getLegalChessMoves,
  PEN_COLORS,
  resignChessGame,
  type ChessMoveInput,
  type ChessPromotion,
  type ChessState,
  type GameState,
  type GameVariant,
  type Move,
  type PlayerInfo,
  type XOMode,
  type XOMove,
  type XOState,
} from '@dots/engine';
import type {
  ChatMessage,
  PublicRoomState,
  ReactionEvent,
  RoomSettings,
  SeriesPlayerStats,
} from './socket';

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
  room?: PublicRoomState;
  error?: string;
}

interface StoredRoomPlayer {
  id: string;
  guestId?: string;
  token: string;
  name: string;
  initial: string;
  color: string;
  isHost: boolean;
  rematchReady: boolean;
}

interface StoredFirebaseRoom {
  code: string;
  status: 'lobby' | 'playing' | 'finished' | 'closed';
  settings: RoomSettings;
  players: StoredRoomPlayer[];
  presence?: Record<string, boolean>;
  voiceActive?: Record<string, boolean>;
  seriesStats?: Record<string, SeriesPlayerStats> | null;
  chat?: Record<string, ChatMessage>;
  gameStateJson: string | null;
  xoStateJson?: string | null;
  chessStateJson?: string | null;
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
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 4; i++) {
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
  const trimmed = (name ?? '').trim().slice(0, 18);
  return trimmed || fallback;
}

function sanitizeInitial(initial?: string, name?: string): string {
  const trimmed = (initial ?? '').trim();
  if (trimmed) return Array.from(trimmed).slice(0, 2).join('');
  const fromName = (name ?? '').trim();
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

function serializePublicRoom(raw: StoredFirebaseRoom): PublicRoomState {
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

  const messages: ChatMessage[] = raw.chat
    ? Object.values(raw.chat)
        .filter((m): m is ChatMessage => Boolean(m && m.text))
        .sort((a, b) => a.ts - b.ts)
        .slice(-60)
    : [];

  return {
    code: raw.code,
    status: raw.status === 'closed' ? 'lobby' : raw.status,
    settings: { gameType: 'dots', xoMode: 'classic-3', ...raw.settings },
    players: playersArr.map((p) => ({
      id: p.id,
      name: p.name,
      initial: p.initial,
      color: p.color,
      connected: presence[p.id] !== false,
      isHost: p.isHost,
      rematchReady: Boolean(p.rematchReady),
    })),
    gameState,
    xoState,
    chessState,
    turnDeadline: raw.turnDeadline ?? null,
    serverNow: Date.now(),
    roundNumber: raw.roundNumber ?? 0,
    seriesStats: { ...(raw.seriesStats ?? {}) },
    messages,
  };
}

function buildNewMatchState(room: StoredFirebaseRoom): StoredFirebaseRoom {
  const playersArr = toPlayersArray(room.players);
  const presence = room.presence ?? {};
  const nextRound = (room.roundNumber ?? 0) + 1;
  const resetPlayers = playersArr.map((p) => ({ ...p, rematchReady: false }));

  const offset = (nextRound - 1) % resetPlayers.length;
  const ordered: PlayerInfo[] = [];
  for (let i = 0; i < resetPlayers.length; i++) {
    const rp = resetPlayers[(i + offset) % resetPlayers.length];
    ordered.push({
      id: rp.id,
      name: rp.name,
      initial: rp.initial,
      color: rp.color,
      connected: presence[rp.id] !== false,
    });
  }

  const now = Date.now();
  if (room.settings.gameType === 'chess' && ordered.length >= 2) {
    const cs = createChessState({
      blitzSeconds: room.settings.blitzSeconds,
      players: [ordered[0], ordered[1]],
    });
    return {
      ...room,
      players: resetPlayers,
      roundNumber: nextRound,
      status: 'playing',
      gameStateJson: null,
      xoStateJson: null,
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
      players: resetPlayers,
      roundNumber: nextRound,
      status: 'playing',
      gameStateJson: null,
      xoStateJson: JSON.stringify(xs),
      chessStateJson: null,
      turnDeadline: room.settings.blitzSeconds ? now + room.settings.blitzSeconds * 1000 : null,
      updatedAt: now,
    };
  }

  const gs = createGameState({
    boxRows: room.settings.boxRows,
    boxCols: room.settings.boxCols,
    variant: room.settings.variant,
    blitzSeconds: room.settings.blitzSeconds,
    players: ordered,
  });

  return {
    ...room,
    players: resetPlayers,
    roundNumber: nextRound,
    status: 'playing',
    gameStateJson: JSON.stringify(gs),
    xoStateJson: null,
    chessStateJson: null,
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
  private blitzTimer: number | null = null;
  private lastReactionId: string | null = null;
  private lastToastId: string | null = null;
  private callbacks: FirebaseRoomCallbacks;
  private boundVisHandler: () => void;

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

  private scheduleBlitzWatch(room: StoredFirebaseRoom) {
    this.clearBlitzTimer();
    if (room.status !== 'playing' || !room.turnDeadline || !this.activeCode) return;

    const code = this.activeCode;
    const deadline = room.turnDeadline;
    // Host triggers at +350ms; guests act as backup at +1200ms in case host is briefly away
    const grace = this.isHostRole ? 350 : 1200;
    const delay = Math.max(250, deadline - Date.now() + grace);

    this.blitzTimer = window.setTimeout(() => {
      runTransaction(this.roomRef(code), (current: StoredFirebaseRoom | null) => {
        if (!current || current.status !== 'playing') return current;
        if (!current.turnDeadline || Date.now() < current.turnDeadline) return current;

        const now = Date.now();

        if (current.chessStateJson) {
          const cs = JSON.parse(current.chessStateJson) as ChessState;
          const avail = getLegalChessMoves(cs.fen);
          if (avail.length === 0) return current;
          const randMove = avail[Math.floor(Math.random() * avail.length)];
          const curPlayer = cs.players[cs.currentPlayerIndex];
          const res = applyChessMove(
            cs,
            {
              from: randMove.from,
              to: randMove.to,
              promotion: randMove.isPromotion ? ('q' as ChessPromotion) : undefined,
            },
            curPlayer.id,
          );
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
            lastToast: { id: `to_${now}_${randomHex(3)}`, type: 'timeout', ts: now },
            updatedAt: now,
          };
        }

        if (current.xoStateJson) {
          const xs = JSON.parse(current.xoStateJson) as XOState;
          const avail = getAvailableXOMoves(xs);
          if (avail.length === 0) return current;
          const randMove = avail[Math.floor(Math.random() * avail.length)];
          const curPlayer = xs.players[xs.currentPlayerIndex];
          const res = applyXOMove(xs, randMove, curPlayer.id);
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
            lastToast: { id: `to_${now}_${randomHex(3)}`, type: 'timeout', ts: now },
            updatedAt: now,
          };
        }

        if (!current.gameStateJson) return current;
        const gs = JSON.parse(current.gameStateJson) as GameState;
        const avail = getAvailableMoves(gs);
        if (avail.length === 0) return current;

        const randMove = avail[Math.floor(Math.random() * avail.length)];
        const curPlayer = gs.players[gs.currentPlayerIndex];
        const res = applyMove(gs, randMove, curPlayer.id);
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
          lastToast: { id: `to_${now}_${randomHex(3)}`, type: 'timeout', ts: now },
          updatedAt: now,
        };
      }).catch(() => {});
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
      const me = playersArr.find((p) => p.id === this.myPlayerId);
      if (me) {
        this.isHostRole = me.isHost;
        this.myProfileCache = { name: me.name, initial: me.initial, color: me.color };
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
      this.callbacks.onRoomState(serializePublicRoom(val));
    });
  }

  private detachRoomListener() {
    this.clearBlitzTimer();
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

  async peekRoomGameType(rawCode: string): Promise<'dots' | 'xo' | 'chess' | null> {
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 4) return null;
    try {
      const snap = await get(this.roomRef(code));
      const val = snap.val() as StoredFirebaseRoom | null;
      if (!val || val.status === 'closed' || Date.now() - (val.updatedAt || 0) > ROOM_TTL_MS) {
        return null;
      }
      const gt = val.settings?.gameType;
      return gt === 'chess' ? 'chess' : gt === 'xo' ? 'xo' : 'dots';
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

      const gType =
        settingsInput.gameType === 'chess'
          ? 'chess'
          : settingsInput.gameType === 'xo'
            ? 'xo'
            : 'dots';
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
        maxPlayers: twoPlayerOnly ? 2 : Math.max(2, Math.min(4, settingsInput.maxPlayers || 2)),
      };

      const newRoom: StoredFirebaseRoom = {
        code,
        status: 'lobby',
        settings,
        players: [hostPlayer],
        presence: { [hostPlayer.id]: true },
        seriesStats: {},
        gameStateJson: null,
        xoStateJson: null,
        chessStateJson: null,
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
          room: serializePublicRoom(committedRoom),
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
        room: serializePublicRoom(committedRoom),
      };
    } catch {
      return { ok: false, error: 'CONNECTION_FAILED' };
    }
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
        const nextType =
          patch.gameType === 'chess' ? 'chess' : patch.gameType === 'xo' ? 'xo' : 'dots';
        // Never silently strand a 3rd/4th player if switching to a 2-player game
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
            // Switching back to Dots: give each player their first name character if they had chess/XO default icons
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
      if (patch.maxPlayers !== undefined) {
        s.maxPlayers = Math.max(playersArr.length, Math.min(4, Math.floor(patch.maxPlayers)));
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
      return buildNewMatchState({ ...current, players: playersArr });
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

      const now = Date.now();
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

      const now = Date.now();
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

      const now = Date.now();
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

  sendChat(rawText: string) {
    if (!this.activeCode || !this.myPlayerId || !this.myProfileCache) return;
    const text = String(rawText ?? '').trim().slice(0, 240);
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
      const activeConnected = nextPlayers.filter((p) => presence[p.id] !== false);

      if (activeConnected.length >= 2 && activeConnected.every((p) => p.rematchReady)) {
        return buildNewMatchState({ ...current, players: nextPlayers });
      }
      return { ...current, players: nextPlayers, updatedAt: Date.now() };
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
        turnDeadline: null,
        players: playersArr.map((p) => ({ ...p, rematchReady: false })),
        updatedAt: Date.now(),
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
        const remaining = playersArr.filter((p) => !(p.id === pid && p.token === tok));
        const presence = { ...(current.presence ?? {}) };
        delete presence[pid];
        const now = Date.now();
        const backToLobby = current.status === 'playing' && remaining.length < 2;

        return {
          ...current,
          players: remaining,
          presence,
          status: backToLobby ? 'lobby' : current.status,
          gameStateJson: backToLobby ? null : current.gameStateJson,
          xoStateJson: backToLobby ? null : (current.xoStateJson ?? null),
          chessStateJson: backToLobby ? null : (current.chessStateJson ?? null),
          turnDeadline: backToLobby ? null : current.turnDeadline,
          lastToast: { id: `left_${now}_${randomHex(3)}`, type: 'player-left', ts: now },
          updatedAt: now,
        };
      }).catch(() => {});
    }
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
  }
}
