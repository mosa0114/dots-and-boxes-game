import type { ChessMoveInput, GameType, Move, XOMove } from '@dots/engine';
import {
  clearRoomSession,
  saveRoomSession,
  type PublicRoomState,
  type ReactionEvent,
  type RoomSettings,
  type Rummy51PlayerAction,
  type UnoPlayerAction,
} from './socket';
import type { JoinAck, PlayerInput } from './firebaseRoom';

interface EdgeRoomHandlers {
  onRoomState: (room: PublicRoomState) => void;
  onToast: (payload: { type: string }) => void;
  onReaction: (event: ReactionEvent) => void;
  onConnectionChange: (connected: boolean) => void;
  onRoomClosed?: () => void;
}

function isTrustedEdgeHost(parsed: URL, envOrigin: string | null): boolean {
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'http:') {
    return host === 'localhost' || host === '127.0.0.1';
  }
  if (parsed.protocol !== 'https:') return false;
  if (envOrigin && parsed.origin === envOrigin) return true;
  if (typeof window !== 'undefined' && parsed.origin === window.location.origin) return true;
  return host.endsWith('.workers.dev') && host.length > '.workers.dev'.length;
}

export function resolveEdgeWorkerBaseUrl(searchOverride?: string): string | null {
  const envRaw = (import.meta.env.VITE_EDGE_WORKER_URL as string | undefined)?.trim() ?? '';
  let envOrigin: string | null = null;
  if (envRaw) {
    try {
      envOrigin = new URL(envRaw).origin;
    } catch {
      envOrigin = null;
    }
  }

  let raw = envRaw;
  let fromQuery = false;
  const search =
    searchOverride !== undefined
      ? searchOverride
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (search) {
    const param = new URLSearchParams(search).get('edgeUrl')?.trim();
    if (param) {
      raw = param;
      fromQuery = true;
    }
  }
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const isSecure = parsed.protocol === 'https:';
    const isLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isSecure && !isLocal) return null;
    // Prevent open-endpoint redirect phishing via untrusted ?edgeUrl= links
    if (fromQuery && !isTrustedEdgeHost(parsed, envOrigin)) return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function toWsUrl(httpBase: string, path: string): string {
  const wsBase = httpBase.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
  return `${wsBase}${path}`;
}

export class EdgeRoomController {
  private readonly baseUrl: string;
  private readonly handlers: EdgeRoomHandlers;
  private ws: WebSocket | null = null;
  private code: string | null = null;
  private playerId: string | null = null;
  private token: string | null = null;
  private queue: string[] = [];
  private disposed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;

  constructor(baseUrl: string, handlers: EdgeRoomHandlers) {
    this.baseUrl = baseUrl;
    this.handlers = handlers;
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T | null> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
        signal: controller.signal,
      });
      return (await res.json()) as T;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }

  private openSocket() {
    if (this.disposed || !this.code || !this.playerId || !this.token) return;
    this.closeSocket(false);

    // Zero token exposure in URL: authenticate via first-frame WebSocket message after upgrade
    const url = toWsUrl(this.baseUrl, `/ws/room/${encodeURIComponent(this.code)}`);

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.handlers.onConnectionChange(false);
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      if (this.disposed || this.ws !== socket || !this.playerId || !this.token) return;
      this.reconnectAttempts = 0;
      socket.send(
        JSON.stringify({
          type: 'auth',
          playerId: this.playerId,
          token: this.token,
        }),
      );
      this.handlers.onConnectionChange(true);
      while (this.queue.length > 0 && socket.readyState === WebSocket.OPEN) {
        const msg = this.queue.shift();
        if (msg) socket.send(msg);
      }
    };

    socket.onmessage = (ev) => {
      if (this.disposed || typeof ev.data !== 'string') return;
      let msg: {
        type: string;
        room?: PublicRoomState;
        toastType?: string;
        id?: string;
        playerId?: string;
        emoji?: string;
      };
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === 'room:state' && msg.room) {
        this.handlers.onRoomState(msg.room);
      } else if (msg.type === 'room:toast' && msg.toastType) {
        this.handlers.onToast({ type: msg.toastType });
      } else if (msg.type === 'room:reaction' && msg.id && msg.playerId && msg.emoji) {
        this.handlers.onReaction({ id: msg.id, playerId: msg.playerId, emoji: msg.emoji });
      } else if (msg.type === 'room:closed') {
        clearRoomSession();
        this.code = null;
        this.playerId = null;
        this.token = null;
        this.closeSocket(false);
        this.handlers.onRoomClosed?.();
      }
    };

    socket.onclose = () => {
      if (this.ws === socket) this.ws = null;
      this.handlers.onConnectionChange(false);
      if (!this.disposed && this.code && this.playerId && this.token && this.reconnectAttempts < 5) {
        const delay = Math.min(8000, 1000 * 2 ** this.reconnectAttempts);
        this.reconnectAttempts += 1;
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
      }
    };

    socket.onerror = () => {
      this.handlers.onConnectionChange(false);
    };
  }

  private closeSocket(clearCreds: boolean) {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const s = this.ws;
      this.ws = null;
      s.onopen = null;
      s.onmessage = null;
      s.onclose = null;
      s.onerror = null;
      try {
        s.close();
      } catch {
        // ignore
      }
    }
    this.queue = [];
    if (clearCreds) {
      this.code = null;
      this.playerId = null;
      this.token = null;
    }
  }

  private send(type: string, payload?: Record<string, unknown>) {
    const raw = JSON.stringify(payload === undefined ? { type } : { type, payload });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    } else if (this.code && this.queue.length < 32) {
      this.queue.push(raw);
    }
  }

  private attachSession(res: JoinAck): JoinAck {
    if (!res.ok || !res.code || !res.playerId || !res.token) return res;
    this.code = res.code;
    this.playerId = res.playerId;
    this.token = res.token;
    saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
    if (res.room) this.handlers.onRoomState(res.room);
    this.openSocket();
    return res;
  }

  async peekRoomGameType(code: string): Promise<GameType | null> {
    const clean = code.trim().toUpperCase();
    if (!clean) return null;
    const res = await this.requestJson<{ ok: boolean; gameType: GameType | null }>(
      `/api/rooms/${encodeURIComponent(clean)}/peek`,
      { method: 'GET' },
    );
    return res?.ok ? res.gameType : null;
  }

  async createRoom(player: PlayerInput, settings: RoomSettings): Promise<JoinAck> {
    const res = await this.requestJson<JoinAck>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ player, settings }),
    });
    if (!res) return { ok: false, error: 'CONNECTION_FAILED' };
    return this.attachSession(res);
  }

  async quickMatch(gameType: GameType, player: PlayerInput, settings: RoomSettings): Promise<JoinAck> {
    const res = await this.requestJson<JoinAck>('/api/quick-match', {
      method: 'POST',
      body: JSON.stringify({ gameType, player, settings }),
    });
    if (!res) return { ok: false, error: 'CONNECTION_FAILED' };
    return this.attachSession(res);
  }

  async joinRoom(code: string, player: PlayerInput, token?: string): Promise<JoinAck> {
    const clean = code.trim().toUpperCase();
    if (!clean) return { ok: false, error: 'ROOM_NOT_FOUND' };
    const res = await this.requestJson<JoinAck>(`/api/rooms/${encodeURIComponent(clean)}/join`, {
      method: 'POST',
      body: JSON.stringify({ player, token }),
    });
    if (!res) return { ok: false, error: 'CONNECTION_FAILED' };
    return this.attachSession(res);
  }

  updateProfile(patch: PlayerInput) {
    this.send('room:update-profile', patch as Record<string, unknown>);
  }

  updateSettings(patch: Partial<RoomSettings>) {
    this.send('room:update-settings', patch as Record<string, unknown>);
  }

  startGame() {
    this.send('room:start');
  }

  makeMove(move: Move) {
    this.send('room:action', { kind: 'dots-move', move });
  }

  makeXOMove(move: XOMove) {
    this.send('room:action', { kind: 'xo-move', move });
  }

  makeChessMove(move: ChessMoveInput) {
    this.send('room:action', { kind: 'chess-move', move });
  }

  resignChess() {
    this.send('room:action', { kind: 'chess-resign' });
  }

  offerChessDraw() {
    this.send('room:action', { kind: 'chess-draw-offer' });
  }

  respondChessDraw(accept: boolean) {
    this.send('room:action', { kind: 'chess-draw-respond', accept });
  }

  rollSnakesDice() {
    this.send('room:action', { kind: 'snakes-roll' });
  }

  rollLudoDice() {
    this.send('room:action', { kind: 'ludo-roll' });
  }

  moveLudoToken(tokenIndex: number) {
    this.send('room:action', { kind: 'ludo-move', tokenIndex });
  }

  unoAction(action: UnoPlayerAction) {
    this.send('room:action', { kind: 'uno-action', payload: action });
  }

  rummy51Action(action: Rummy51PlayerAction) {
    this.send('room:action', { kind: 'rummy51-action', payload: action });
  }

  claimClockTimeout() {
    this.send('room:action', { kind: 'clock-timeout' });
  }

  resetSeriesAndStart() {
    this.send('room:reset-series');
  }

  sendReaction(emoji: string) {
    this.send('room:reaction', { emoji });
  }

  sendChat(text: string) {
    this.send('room:chat', { text });
  }

  requestRematch() {
    this.send('room:rematch');
  }

  returnToLobby() {
    this.send('room:back-to-lobby');
  }

  leaveRoom() {
    this.send('room:leave');
    clearRoomSession();
    this.closeSocket(true);
  }

  destroy() {
    this.disposed = true;
    this.closeSocket(true);
  }
}
