import Peer, { type DataConnection } from 'peerjs';
import {
  applyMove,
  createGameState,
  getAvailableMoves,
  PEN_COLORS,
  type GameState,
  type GameVariant,
  type Move,
  type PlayerInfo,
} from '@dots/engine';
import type { PublicRoomState, ReactionEvent, RoomSettings } from './socket';

export interface PlayerInput {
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

interface InternalPlayer {
  id: string;
  token: string;
  peerId: string | null;
  name: string;
  initial: string;
  color: string;
  connected: boolean;
  isHost: boolean;
  rematchReady: boolean;
}

interface InternalRoom {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: RoomSettings;
  players: InternalPlayer[];
  gameState: GameState | null;
  turnDeadline: number | null;
  roundNumber: number;
}

type ClientMsg =
  | { type: 'join'; player: PlayerInput; token?: string }
  | { type: 'update-profile'; patch: PlayerInput }
  | { type: 'move'; move: Move }
  | { type: 'reaction'; emoji: string }
  | { type: 'rematch' }
  | { type: 'leave' };

type HostMsg =
  | { type: 'joined'; ack: JoinAck }
  | { type: 'room:state'; room: PublicRoomState }
  | { type: 'room:toast'; toastType: string }
  | { type: 'room:reaction'; event: ReactionEvent };

const PEER_PREFIX = 'dotsboxes-v1-';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function randomId(len = 10): string {
  const bytes = new Uint8Array(len);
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

function pickUnusedColor(existing: string[], preferred?: string): string {
  if (preferred && !existing.includes(preferred)) return preferred;
  for (const preset of PEN_COLORS) {
    if (!existing.includes(preset.hex)) return preset.hex;
  }
  return preferred || PEN_COLORS[existing.length % PEN_COLORS.length].hex;
}

export interface P2PCallbacks {
  onRoomState: (room: PublicRoomState) => void;
  onToast: (payload: { type: string }) => void;
  onReaction: (event: ReactionEvent) => void;
}

export class P2PRoomController {
  private peer: Peer | null = null;
  private isHostRole = false;
  private hostRoom: InternalRoom | null = null;
  private hostConnections = new Map<string, DataConnection>(); // playerId -> conn
  private guestConn: DataConnection | null = null;
  private myPlayerId: string | null = null;
  private blitzTimer: number | null = null;
  private callbacks: P2PCallbacks;

  constructor(callbacks: P2PCallbacks) {
    this.callbacks = callbacks;
  }

  private clearBlitz() {
    if (this.blitzTimer !== null) {
      window.clearTimeout(this.blitzTimer);
      this.blitzTimer = null;
    }
  }

  private serializeHostRoom(): PublicRoomState {
    const r = this.hostRoom!;
    return {
      code: r.code,
      status: r.status,
      settings: { ...r.settings },
      players: r.players.map((p) => ({
        id: p.id,
        name: p.name,
        initial: p.initial,
        color: p.color,
        connected: p.connected,
        isHost: p.isHost,
        rematchReady: p.rematchReady,
      })),
      gameState: r.gameState,
      turnDeadline: r.turnDeadline,
      serverNow: Date.now(),
      roundNumber: r.roundNumber,
    };
  }

  private broadcastHostState() {
    if (!this.hostRoom) return;
    const state = this.serializeHostRoom();
    this.callbacks.onRoomState(state);
    const msg: HostMsg = { type: 'room:state', room: state };
    for (const conn of this.hostConnections.values()) {
      if (conn.open) conn.send(msg);
    }
  }

  private broadcastHostMessage(msg: HostMsg) {
    if (msg.type === 'room:toast') {
      this.callbacks.onToast({ type: msg.toastType });
    } else if (msg.type === 'room:reaction') {
      this.callbacks.onReaction(msg.event);
    }
    for (const conn of this.hostConnections.values()) {
      if (conn.open) conn.send(msg);
    }
  }

  private scheduleHostBlitz() {
    this.clearBlitz();
    const r = this.hostRoom;
    if (!r || r.status !== 'playing' || !r.turnDeadline) return;

    const delay = Math.max(250, r.turnDeadline - Date.now() + 120);
    this.blitzTimer = window.setTimeout(() => {
      if (!this.hostRoom || !this.hostRoom.gameState || this.hostRoom.status !== 'playing') return;
      const avail = getAvailableMoves(this.hostRoom.gameState);
      if (avail.length === 0) return;
      const move = avail[Math.floor(Math.random() * avail.length)];
      const cur = this.hostRoom.gameState.players[this.hostRoom.gameState.currentPlayerIndex];
      this.hostApplyMove(cur.id, move);
      this.broadcastHostMessage({ type: 'room:toast', toastType: 'timeout' });
    }, delay);
  }

  private hostBeginMatch() {
    const r = this.hostRoom;
    if (!r) return;
    r.roundNumber += 1;
    for (const p of r.players) p.rematchReady = false;

    const offset = (r.roundNumber - 1) % r.players.length;
    const ordered: PlayerInfo[] = [];
    for (let i = 0; i < r.players.length; i++) {
      const rp = r.players[(i + offset) % r.players.length];
      ordered.push({
        id: rp.id,
        name: rp.name,
        initial: rp.initial,
        color: rp.color,
        connected: rp.connected,
      });
    }

    r.gameState = createGameState({
      boxRows: r.settings.boxRows,
      boxCols: r.settings.boxCols,
      variant: r.settings.variant,
      blitzSeconds: r.settings.blitzSeconds,
      players: ordered,
    });
    r.status = 'playing';
    r.turnDeadline = r.settings.blitzSeconds ? Date.now() + r.settings.blitzSeconds * 1000 : null;
    this.broadcastHostState();
    this.scheduleHostBlitz();
  }

  private hostApplyMove(playerId: string, move: Move) {
    const r = this.hostRoom;
    if (!r || !r.gameState || r.status !== 'playing') return;
    const res = applyMove(r.gameState, move, playerId);
    if (!res.ok) return;

    r.gameState = res.state;
    if (res.state.status === 'finished') {
      r.status = 'finished';
      r.turnDeadline = null;
      this.clearBlitz();
    } else {
      r.turnDeadline = r.settings.blitzSeconds ? Date.now() + r.settings.blitzSeconds * 1000 : null;
      this.scheduleHostBlitz();
    }
    this.broadcastHostState();
  }

  private hostHandleGuestConnection(conn: DataConnection) {
    let boundPlayerId: string | null = null;

    conn.on('data', (raw) => {
      const msg = raw as ClientMsg;
      const r = this.hostRoom;
      if (!r) return;

      if (msg.type === 'join') {
        // Check reconnect by token
        if (msg.token) {
          const existing = r.players.find((p) => p.token === msg.token);
          if (existing) {
            existing.peerId = conn.peer;
            existing.connected = true;
            if (r.gameState) {
              const gp = r.gameState.players.find((x) => x.id === existing.id);
              if (gp) gp.connected = true;
            }
            boundPlayerId = existing.id;
            this.hostConnections.set(existing.id, conn);
            const state = this.serializeHostRoom();
            conn.send({
              type: 'joined',
              ack: { ok: true, code: r.code, playerId: existing.id, token: existing.token, room: state },
            } satisfies HostMsg);
            this.broadcastHostState();
            return;
          }
        }

        if (r.status !== 'lobby') {
          conn.send({
            type: 'joined',
            ack: { ok: false, error: 'GAME_ALREADY_STARTED' },
          } satisfies HostMsg);
          return;
        }
        if (r.players.length >= r.settings.maxPlayers) {
          conn.send({
            type: 'joined',
            ack: { ok: false, error: 'ROOM_FULL' },
          } satisfies HostMsg);
          return;
        }

        const name = sanitizeName(msg.player?.name, `اللاعب ${r.players.length + 1}`);
        const initial = sanitizeInitial(msg.player?.initial, name);
        const color = pickUnusedColor(
          r.players.map((p) => p.color),
          msg.player?.color,
        );
        const newPlayer: InternalPlayer = {
          id: `p_${randomId(5)}`,
          token: randomId(12),
          peerId: conn.peer,
          name,
          initial,
          color,
          connected: true,
          isHost: false,
          rematchReady: false,
        };
        r.players.push(newPlayer);
        boundPlayerId = newPlayer.id;
        this.hostConnections.set(newPlayer.id, conn);

        const state = this.serializeHostRoom();
        conn.send({
          type: 'joined',
          ack: { ok: true, code: r.code, playerId: newPlayer.id, token: newPlayer.token, room: state },
        } satisfies HostMsg);
        this.broadcastHostState();
        return;
      }

      if (!boundPlayerId) return;

      if (msg.type === 'update-profile' && r.status === 'lobby') {
        const p = r.players.find((x) => x.id === boundPlayerId);
        if (p) {
          if (msg.patch.name !== undefined) p.name = sanitizeName(msg.patch.name, p.name);
          if (msg.patch.initial !== undefined) p.initial = sanitizeInitial(msg.patch.initial, p.name);
          if (msg.patch.color !== undefined) p.color = msg.patch.color;
          this.broadcastHostState();
        }
      } else if (msg.type === 'move') {
        this.hostApplyMove(boundPlayerId, msg.move);
      } else if (msg.type === 'reaction') {
        const emoji = Array.from(String(msg.emoji)).slice(0, 2).join('');
        this.broadcastHostMessage({
          type: 'room:reaction',
          event: { id: `${Date.now()}-${Math.random()}`, playerId: boundPlayerId, emoji },
        });
      } else if (msg.type === 'rematch' && r.status === 'finished') {
        const p = r.players.find((x) => x.id === boundPlayerId);
        if (p) {
          p.rematchReady = true;
          const connected = r.players.filter((x) => x.connected);
          if (connected.length >= 2 && connected.every((x) => x.rematchReady)) {
            this.hostBeginMatch();
          } else {
            this.broadcastHostState();
          }
        }
      } else if (msg.type === 'leave') {
        this.hostRemovePlayer(boundPlayerId);
      }
    });

    conn.on('close', () => {
      if (!boundPlayerId || !this.hostRoom) return;
      const p = this.hostRoom.players.find((x) => x.id === boundPlayerId);
      if (p) {
        p.connected = false;
        if (this.hostRoom.gameState) {
          const gp = this.hostRoom.gameState.players.find((x) => x.id === boundPlayerId);
          if (gp) gp.connected = false;
        }
        this.hostConnections.delete(boundPlayerId);
        this.broadcastHostState();
      }
    });
  }

  private hostRemovePlayer(playerId: string) {
    const r = this.hostRoom;
    if (!r) return;
    r.players = r.players.filter((p) => p.id !== playerId);
    this.hostConnections.delete(playerId);
    if (r.status === 'playing' && r.players.length < 2) {
      r.status = 'lobby';
      r.gameState = null;
      r.turnDeadline = null;
      this.clearBlitz();
    }
    this.broadcastHostState();
  }

  async createRoom(playerInput: PlayerInput, settingsInput: RoomSettings): Promise<JoinAck> {
    this.destroy();

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateRoomCode();
      const peerId = `${PEER_PREFIX}${code}`;

      try {
        const peer = await new Promise<Peer>((resolve, reject) => {
          const p = new Peer(peerId, { config: RTC_CONFIG });
          const timer = window.setTimeout(() => {
            p.destroy();
            reject(new Error('TIMEOUT'));
          }, 12000);

          p.on('open', () => {
            window.clearTimeout(timer);
            resolve(p);
          });
          p.on('error', (err) => {
            window.clearTimeout(timer);
            p.destroy();
            reject(err);
          });
        });

        this.peer = peer;
        this.isHostRole = true;

        const name = sanitizeName(playerInput.name, 'اللاعب 1');
        const initial = sanitizeInitial(playerInput.initial, name);
        const color = pickUnusedColor([], playerInput.color);

        const hostPlayer: InternalPlayer = {
          id: `p_${randomId(5)}`,
          token: randomId(12),
          peerId: peer.id,
          name,
          initial,
          color,
          connected: true,
          isHost: true,
          rematchReady: false,
        };

        this.myPlayerId = hostPlayer.id;
        this.hostRoom = {
          code,
          status: 'lobby',
          settings: {
            boxRows: Math.max(2, Math.min(8, settingsInput.boxRows || 4)),
            boxCols: Math.max(2, Math.min(8, settingsInput.boxCols || 4)),
            variant: (settingsInput.variant === 'random-start'
              ? 'random-start'
              : 'classic') as GameVariant,
            blitzSeconds:
              settingsInput.blitzSeconds && settingsInput.blitzSeconds >= 5
                ? Math.min(60, Math.floor(settingsInput.blitzSeconds))
                : null,
            maxPlayers: Math.max(2, Math.min(4, settingsInput.maxPlayers || 2)),
          },
          players: [hostPlayer],
          gameState: null,
          turnDeadline: null,
          roundNumber: 0,
        };

        peer.on('connection', (conn) => this.hostHandleGuestConnection(conn));

        const state = this.serializeHostRoom();
        this.callbacks.onRoomState(state);
        return {
          ok: true,
          code,
          playerId: hostPlayer.id,
          token: hostPlayer.token,
          room: state,
        };
      } catch (err) {
        const type = (err as { type?: string })?.type;
        if (type === 'unavailable-id') continue;
        return { ok: false, error: 'CONNECTION_FAILED' };
      }
    }

    return { ok: false, error: 'CONNECTION_FAILED' };
  }

  async joinRoom(rawCode: string, playerInput: PlayerInput, token?: string): Promise<JoinAck> {
    this.destroy();
    const code = rawCode.trim().toUpperCase();
    const hostPeerId = `${PEER_PREFIX}${code}`;

    return new Promise<JoinAck>((resolve) => {
      let settled = false;
      const finish = (ack: JoinAck) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve(ack);
      };

      const peer = new Peer({ config: RTC_CONFIG });
      this.peer = peer;
      this.isHostRole = false;

      const timeout = window.setTimeout(() => {
        this.destroy();
        finish({ ok: false, error: 'ROOM_NOT_FOUND' });
      }, 12000);

      peer.on('error', (err) => {
        const type = (err as { type?: string })?.type;
        if (!settled) {
          this.destroy();
          finish({ ok: false, error: type === 'peer-unavailable' ? 'ROOM_NOT_FOUND' : 'CONNECTION_FAILED' });
        }
      });

      peer.on('open', () => {
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.guestConn = conn;

        conn.on('open', () => {
          conn.send({ type: 'join', player: playerInput, token } satisfies ClientMsg);
        });

        conn.on('data', (raw) => {
          const msg = raw as HostMsg;
          if (msg.type === 'joined') {
            if (msg.ack.ok && msg.ack.playerId) {
              this.myPlayerId = msg.ack.playerId;
            } else {
              this.destroy();
            }
            finish(msg.ack);
          } else if (msg.type === 'room:state') {
            this.callbacks.onRoomState(msg.room);
          } else if (msg.type === 'room:toast') {
            this.callbacks.onToast({ type: msg.toastType });
          } else if (msg.type === 'room:reaction') {
            this.callbacks.onReaction(msg.event);
          }
        });

        conn.on('error', () => {
          if (!settled) {
            this.destroy();
            finish({ ok: false, error: 'ROOM_NOT_FOUND' });
          }
        });
      });
    });
  }

  updateProfile(patch: PlayerInput) {
    if (this.isHostRole && this.hostRoom && this.myPlayerId) {
      if (this.hostRoom.status !== 'lobby') return;
      const p = this.hostRoom.players.find((x) => x.id === this.myPlayerId);
      if (!p) return;
      if (patch.name !== undefined) p.name = sanitizeName(patch.name, p.name);
      if (patch.initial !== undefined) p.initial = sanitizeInitial(patch.initial, p.name);
      if (patch.color !== undefined) p.color = patch.color;
      this.broadcastHostState();
    } else if (this.guestConn?.open) {
      this.guestConn.send({ type: 'update-profile', patch } satisfies ClientMsg);
    }
  }

  updateSettings(patch: Partial<RoomSettings>) {
    if (!this.isHostRole || !this.hostRoom || this.hostRoom.status !== 'lobby') return;
    const s = this.hostRoom.settings;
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
      s.maxPlayers = Math.max(this.hostRoom.players.length, Math.min(4, Math.floor(patch.maxPlayers)));
    }
    this.broadcastHostState();
  }

  startGame() {
    if (!this.isHostRole || !this.hostRoom) return;
    if (this.hostRoom.players.length < 2) return;
    this.hostBeginMatch();
  }

  makeMove(move: Move) {
    if (this.isHostRole && this.myPlayerId) {
      this.hostApplyMove(this.myPlayerId, move);
    } else if (this.guestConn?.open) {
      this.guestConn.send({ type: 'move', move } satisfies ClientMsg);
    }
  }

  sendReaction(emoji: string) {
    if (this.isHostRole && this.myPlayerId) {
      const clean = Array.from(String(emoji)).slice(0, 2).join('');
      this.broadcastHostMessage({
        type: 'room:reaction',
        event: { id: `${Date.now()}-${Math.random()}`, playerId: this.myPlayerId, emoji: clean },
      });
    } else if (this.guestConn?.open) {
      this.guestConn.send({ type: 'reaction', emoji } satisfies ClientMsg);
    }
  }

  requestRematch() {
    if (this.isHostRole && this.hostRoom && this.myPlayerId && this.hostRoom.status === 'finished') {
      const p = this.hostRoom.players.find((x) => x.id === this.myPlayerId);
      if (!p) return;
      p.rematchReady = true;
      const connected = this.hostRoom.players.filter((x) => x.connected);
      if (connected.length >= 2 && connected.every((x) => x.rematchReady)) {
        this.hostBeginMatch();
      } else {
        this.broadcastHostState();
      }
    } else if (this.guestConn?.open) {
      this.guestConn.send({ type: 'rematch' } satisfies ClientMsg);
    }
  }

  returnToLobby() {
    if (!this.isHostRole || !this.hostRoom) return;
    this.clearBlitz();
    this.hostRoom.status = 'lobby';
    this.hostRoom.gameState = null;
    this.hostRoom.turnDeadline = null;
    for (const p of this.hostRoom.players) p.rematchReady = false;
    this.broadcastHostState();
  }

  leaveRoom() {
    if (!this.isHostRole && this.guestConn?.open) {
      try {
        this.guestConn.send({ type: 'leave' } satisfies ClientMsg);
      } catch {
        // ignore
      }
    }
    this.destroy();
  }

  destroy() {
    this.clearBlitz();
    for (const conn of this.hostConnections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.hostConnections.clear();
    if (this.guestConn) {
      try {
        this.guestConn.close();
      } catch {
        // ignore
      }
      this.guestConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.hostRoom = null;
    this.isHostRole = false;
    this.myPlayerId = null;
  }
}
