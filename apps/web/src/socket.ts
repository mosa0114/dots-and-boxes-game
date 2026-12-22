import { io, type Socket } from 'socket.io-client';
import type {
  ChessClockConfig,
  ChessState,
  GameState,
  GameType,
  GameVariant,
  Rummy51State,
  SnakesState,
  UnoColor,
  UnoState,
  XOMode,
  XOState,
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

export interface PublicRoomPlayer {
  id: string;
  name: string;
  initial: string;
  color: string;
  connected: boolean;
  isHost: boolean;
  rematchReady: boolean;
}

export interface PublicSpectator {
  id: string;
  name: string;
  color: string;
  connected: boolean;
  wantsToPlayNext: boolean;
}

export interface RoomSettings {
  gameType?: GameType;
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
  unoState: UnoState | null;
  rummy51State: Rummy51State | null;
  turnDeadline: number | null;
  serverNow: number;
  roundNumber: number;
  seriesStats: Record<string, SeriesPlayerStats>;
  tournamentWinnerId: string | null;
  messages: ChatMessage[];
}

export interface ReactionEvent {
  id: string;
  playerId: string;
  emoji: string;
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    const serverUrl = import.meta.env.VITE_SERVER_URL || undefined;
    socketInstance = io(serverUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
    });
  }
  return socketInstance;
}

const SESSION_KEY = 'dots_boxes_room_session';

export interface StoredSession {
  code: string;
  playerId: string;
  token: string;
}

export function saveRoomSession(session: StoredSession) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function loadRoomSession(code?: string): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (code && parsed.code.toUpperCase() !== code.toUpperCase()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearRoomSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
