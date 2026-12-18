import mqtt, { type MqttClient } from 'mqtt';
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

interface InternalPlayer {
  id: string;
  guestId?: string;
  token: string;
  name: string;
  initial: string;
  color: string;
  connected: boolean;
  isHost: boolean;
  rematchReady: boolean;
  lastSeen: number;
}

interface InternalRoom {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: RoomSettings;
  players: InternalPlayer[];
  gameState: GameState | null;
  turnDeadline: number | null;
  roundNumber: number;
  updatedAt: number;
}

interface RetainedEnvelope {
  room: PublicRoomState;
  updatedAt: number;
}

type GuestCommand =
  | { type: 'join'; reqId: string; player: PlayerInput; token?: string }
  | { type: 'update-profile'; playerId: string; token: string; patch: PlayerInput }
  | { type: 'move'; playerId: string; token: string; move: Move; expectedMoveCount?: number }
  | { type: 'reaction'; playerId: string; token: string; emoji: string }
  | { type: 'rematch'; playerId: string; token: string }
  | { type: 'leave'; playerId: string; token: string }
  | { type: 'heartbeat'; playerId: string; token: string };

type BroadcastEvent =
  | { type: 'room:toast'; toastType: string }
  | { type: 'room:reaction'; event: ReactionEvent }
  | { type: 'room:closed' };

const BROKERS = [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
] as const;

const TOPIC_PREFIX = 'dots-boxes-mosa/v2/r';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 30 * 60 * 1000; // 30 minutes lifetime
const HOST_SNAPSHOT_KEY = 'dots_boxes_cloud_host_snapshot';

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
  const urlMatch = text.match(/[?&]room=([A-Za-z0-9٠-٩۰-۹]+)/i) || text.match(/\/room\/([A-Za-z0-9٠-٩۰-۹]+)/i);
  if (urlMatch) {
    text = urlMatch[1];
  }
  // Convert Arabic-Indic and Persian digits to ASCII
  text = text
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
  return text;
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

function connectToBroker(url: string, timeoutMs = 5500): Promise<MqttClient> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const client = mqtt.connect(url, {
      clientId: `db_${randomHex(6)}`,
      clean: true,
      keepalive: 25,
      connectTimeout: timeoutMs,
      reconnectPeriod: 1500,
    });

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        client.end(true);
        reject(new Error('BROKER_TIMEOUT'));
      }
    }, timeoutMs);

    client.on('connect', () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(client);
      }
    });

    client.on('error', (err) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        client.end(true);
        reject(err);
      }
    });
  });
}

async function connectFirstHealthyBroker(): Promise<{ client: MqttClient; brokerIndex: number }> {
  for (let i = 0; i < BROKERS.length; i++) {
    try {
      const client = await connectToBroker(BROKERS[i]);
      return { client, brokerIndex: i };
    } catch {
      // try next broker
    }
  }
  throw new Error('CONNECTION_FAILED');
}

export interface CloudRoomCallbacks {
  onRoomState: (room: PublicRoomState) => void;
  onToast: (payload: { type: string }) => void;
  onReaction: (event: ReactionEvent) => void;
  onConnectionChange: (connected: boolean) => void;
  onRoomClosed?: () => void;
}

export class CloudRoomController {
  private client: MqttClient | null = null;
  private isHostRole = false;
  private hostRoom: InternalRoom | null = null;
  private activeCode: string | null = null;
  private myPlayerId: string | null = null;
  private myToken: string | null = null;
  private blitzTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private handledJoinReqs = new Set<string>();
  private callbacks: CloudRoomCallbacks;
  private boundVisibilityHandler: () => void;
  private boundOnlineHandler: () => void;

  constructor(callbacks: CloudRoomCallbacks) {
    this.callbacks = callbacks;
    this.boundVisibilityHandler = () => {
      if (document.visibilityState === 'visible') {
        this.ensureAliveOnForeground();
      }
    };
    this.boundOnlineHandler = () => {
      this.ensureAliveOnForeground();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibilityHandler);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.boundOnlineHandler);
    }
  }

  private topics(code: string) {
    const base = `${TOPIC_PREFIX}/${code.toUpperCase()}`;
    return {
      state: `${base}/state`,
      cmd: `${base}/cmd`,
      events: `${base}/events`,
      ack: (reqId: string) => `${base}/ack/${reqId}`,
    };
  }

  private clearTimers() {
    if (this.blitzTimer !== null) {
      window.clearTimeout(this.blitzTimer);
      this.blitzTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private saveHostSnapshot() {
    if (!this.isHostRole || !this.hostRoom || !this.myPlayerId || !this.myToken) return;
    try {
      sessionStorage.setItem(
        HOST_SNAPSHOT_KEY,
        JSON.stringify({
          room: this.hostRoom,
          myPlayerId: this.myPlayerId,
          myToken: this.myToken,
        }),
      );
    } catch {
      // ignore
    }
  }

  private clearHostSnapshot() {
    try {
      sessionStorage.removeItem(HOST_SNAPSHOT_KEY);
    } catch {
      // ignore
    }
  }

  private ensureAliveOnForeground() {
    if (!this.activeCode || !this.client) return;
    if (!this.client.connected) {
      try {
        this.client.reconnect();
      } catch {
        // mqtt handles retry
      }
    } else if (this.isHostRole && this.hostRoom) {
      // Re-publish retained room state immediately upon returning from WhatsApp!
      this.publishHostState();
    } else if (!this.isHostRole && this.myPlayerId && this.myToken) {
      this.sendGuestCmd({
        type: 'heartbeat',
        playerId: this.myPlayerId,
        token: this.myToken,
      });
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

  private publishHostState() {
    if (!this.hostRoom || !this.client) return;
    this.hostRoom.updatedAt = Date.now();
    this.saveHostSnapshot();
    const publicState = this.serializeHostRoom();
    this.callbacks.onRoomState(publicState);

    const envelope: RetainedEnvelope = {
      room: publicState,
      updatedAt: this.hostRoom.updatedAt,
    };
    this.client.publish(this.topics(this.hostRoom.code).state, JSON.stringify(envelope), {
      qos: 1,
      retain: true,
    });
  }

  private publishEvent(event: BroadcastEvent) {
    if (!this.activeCode || !this.client) return;
    if (event.type === 'room:toast') {
      this.callbacks.onToast({ type: event.toastType });
    } else if (event.type === 'room:reaction') {
      this.callbacks.onReaction(event.event);
    }
    this.client.publish(this.topics(this.activeCode).events, JSON.stringify(event), {
      qos: 0,
      retain: false,
    });
  }

  private scheduleHostBlitz() {
    if (this.blitzTimer !== null) {
      window.clearTimeout(this.blitzTimer);
      this.blitzTimer = null;
    }
    const r = this.hostRoom;
    if (!r || r.status !== 'playing' || !r.turnDeadline) return;

    const delay = Math.max(250, r.turnDeadline - Date.now() + 150);
    this.blitzTimer = window.setTimeout(() => {
      if (!this.hostRoom || !this.hostRoom.gameState || this.hostRoom.status !== 'playing') return;
      const avail = getAvailableMoves(this.hostRoom.gameState);
      if (avail.length === 0) return;
      const move = avail[Math.floor(Math.random() * avail.length)];
      const cur = this.hostRoom.gameState.players[this.hostRoom.gameState.currentPlayerIndex];
      this.hostApplyMove(cur.id, move);
      this.publishEvent({ type: 'room:toast', toastType: 'timeout' });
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
    this.publishHostState();
    this.scheduleHostBlitz();
  }

  private hostApplyMove(playerId: string, move: Move, expectedMoveCount?: number) {
    const r = this.hostRoom;
    if (!r || !r.gameState || r.status !== 'playing') return;
    if (
      typeof expectedMoveCount === 'number' &&
      expectedMoveCount !== r.gameState.moveCount
    ) {
      return;
    }
    const res = applyMove(r.gameState, move, playerId);
    if (!res.ok) return;

    r.gameState = res.state;
    if (res.state.status === 'finished') {
      r.status = 'finished';
      r.turnDeadline = null;
      if (this.blitzTimer !== null) {
        window.clearTimeout(this.blitzTimer);
        this.blitzTimer = null;
      }
    } else {
      r.turnDeadline = r.settings.blitzSeconds ? Date.now() + r.settings.blitzSeconds * 1000 : null;
      this.scheduleHostBlitz();
    }
    this.publishHostState();
  }

  private handleHostCommand(cmd: GuestCommand) {
    const r = this.hostRoom;
    if (!r || !this.client) return;
    const tp = this.topics(r.code);

    if (cmd.type === 'join') {
      // Idempotent handling if guest retried the same join reqId
      if (this.handledJoinReqs.has(cmd.reqId) && cmd.token) {
        const already = r.players.find((p) => p.token === cmd.token);
        if (already) {
          this.client.publish(
            tp.ack(cmd.reqId),
            JSON.stringify({
              ok: true,
              code: r.code,
              playerId: already.id,
              token: already.token,
              room: this.serializeHostRoom(),
            } satisfies JoinAck),
            { qos: 1 },
          );
          return;
        }
      }

      // Check reconnect by token OR persistent guestId (prevents duplicate seats from same phone)
      const existing = cmd.token
        ? r.players.find((p) => p.token === cmd.token)
        : cmd.player?.guestId
          ? r.players.find((p) => p.guestId && p.guestId === cmd.player.guestId)
          : undefined;

      if (existing) {
        existing.connected = true;
        existing.lastSeen = Date.now();
        if (r.gameState) {
          const gp = r.gameState.players.find((x) => x.id === existing.id);
          if (gp) gp.connected = true;
        }
        this.handledJoinReqs.add(cmd.reqId);
        this.publishHostState();
        this.client.publish(
          tp.ack(cmd.reqId),
          JSON.stringify({
            ok: true,
            code: r.code,
            playerId: existing.id,
            token: existing.token,
            room: this.serializeHostRoom(),
          } satisfies JoinAck),
          { qos: 1 },
        );
        return;
      }

      if (r.status !== 'lobby') {
        this.client.publish(
          tp.ack(cmd.reqId),
          JSON.stringify({ ok: false, error: 'GAME_ALREADY_STARTED' } satisfies JoinAck),
          { qos: 1 },
        );
        return;
      }

      if (r.players.length >= r.settings.maxPlayers) {
        this.client.publish(
          tp.ack(cmd.reqId),
          JSON.stringify({ ok: false, error: 'ROOM_FULL' } satisfies JoinAck),
          { qos: 1 },
        );
        return;
      }

      const name = sanitizeName(cmd.player?.name, `اللاعب ${r.players.length + 1}`);
      const initial = pickUniqueInitial(
        r.players.map((p) => p.initial),
        sanitizeInitial(cmd.player?.initial, name),
      );
      const color = pickUnusedColor(
        r.players.map((p) => p.color),
        cmd.player?.color,
      );

      const newPlayer: InternalPlayer = {
        id: `p_${randomHex(5)}`,
        guestId: cmd.player?.guestId,
        token: randomHex(12),
        name,
        initial,
        color,
        connected: true,
        isHost: false,
        rematchReady: false,
        lastSeen: Date.now(),
      };
      r.players.push(newPlayer);
      this.handledJoinReqs.add(cmd.reqId);
      this.publishHostState();

      this.client.publish(
        tp.ack(cmd.reqId),
        JSON.stringify({
          ok: true,
          code: r.code,
          playerId: newPlayer.id,
          token: newPlayer.token,
          room: this.serializeHostRoom(),
        } satisfies JoinAck),
        { qos: 1 },
      );
      return;
    }

    // Authenticate subsequent guest commands by (playerId, token)
    const sender = r.players.find((p) => p.id === cmd.playerId && p.token === cmd.token);
    if (!sender) return;
    sender.connected = true;
    sender.lastSeen = Date.now();

    if (cmd.type === 'heartbeat') {
      return;
    }

    if (cmd.type === 'update-profile' && r.status === 'lobby') {
      const others = r.players.filter((p) => p.id !== sender.id);
      if (cmd.patch.name !== undefined) sender.name = sanitizeName(cmd.patch.name, sender.name);
      if (cmd.patch.initial !== undefined) {
        const candidate = sanitizeInitial(cmd.patch.initial, sender.name);
        const dup = others.some((o) => o.initial.trim().toLowerCase() === candidate.trim().toLowerCase());
        if (!dup) sender.initial = candidate;
      }
      if (cmd.patch.color !== undefined) {
        const dupColor = others.some((o) => o.color === cmd.patch.color);
        if (!dupColor) sender.color = cmd.patch.color;
      }
      this.publishHostState();
    } else if (cmd.type === 'move') {
      this.hostApplyMove(sender.id, cmd.move, cmd.expectedMoveCount);
    } else if (cmd.type === 'reaction') {
      const emoji = Array.from(String(cmd.emoji)).slice(0, 2).join('');
      this.publishEvent({
        type: 'room:reaction',
        event: { id: `${Date.now()}-${Math.random()}`, playerId: sender.id, emoji },
      });
    } else if (cmd.type === 'rematch' && r.status === 'finished') {
      sender.rematchReady = true;
      const activePlayers = r.players.filter((p) => p.connected);
      if (activePlayers.length >= 2 && activePlayers.every((p) => p.rematchReady)) {
        this.hostBeginMatch();
      } else {
        this.publishHostState();
      }
    } else if (cmd.type === 'leave') {
      r.players = r.players.filter((p) => p.id !== sender.id);
      if (r.status === 'playing' && r.players.length < 2) {
        r.status = 'lobby';
        r.gameState = null;
        r.turnDeadline = null;
        if (this.blitzTimer !== null) {
          window.clearTimeout(this.blitzTimer);
          this.blitzTimer = null;
        }
      }
      this.publishHostState();
      this.publishEvent({ type: 'room:toast', toastType: 'player-left' });
    }
  }

  private bindHostClient(client: MqttClient, room: InternalRoom) {
    const tp = this.topics(room.code);
    client.subscribe([tp.cmd, tp.events], { qos: 1 });

    client.on('connect', () => {
      this.callbacks.onConnectionChange(true);
      client.subscribe([tp.cmd, tp.events], { qos: 1 });
      if (this.hostRoom) {
        this.publishHostState();
      }
    });

    client.on('offline', () => {
      this.callbacks.onConnectionChange(false);
    });

    client.on('message', (topic, payload) => {
      try {
        const text = payload.toString();
        if (!text) return;
        if (topic === tp.cmd) {
          this.handleHostCommand(JSON.parse(text) as GuestCommand);
        } else if (topic === tp.events) {
          const ev = JSON.parse(text) as BroadcastEvent;
          // Host already dispatches its own published events locally
          void ev;
        }
      } catch {
        // ignore malformed payload
      }
    });

    // Keep retained state fresh every 25s while Host is active
    this.heartbeatTimer = window.setInterval(() => {
      if (this.isHostRole && this.hostRoom && this.client?.connected) {
        this.publishHostState();
      }
    }, 25000);
  }

  /** Restores host room after an accidental browser refresh on the host's phone */
  async restoreHostSession(code: string): Promise<JoinAck | null> {
    try {
      const raw = sessionStorage.getItem(HOST_SNAPSHOT_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw) as {
        room: InternalRoom;
        myPlayerId: string;
        myToken: string;
      };
      if (saved.room.code.toUpperCase() !== code.toUpperCase()) return null;
      if (Date.now() - saved.room.updatedAt > ROOM_TTL_MS) {
        this.clearHostSnapshot();
        return null;
      }

      this.teardown(false);
      const { client } = await connectFirstHealthyBroker();
      this.client = client;
      this.isHostRole = true;
      this.hostRoom = saved.room;
      this.activeCode = saved.room.code;
      this.myPlayerId = saved.myPlayerId;
      this.myToken = saved.myToken;

      this.bindHostClient(client, saved.room);
      this.publishHostState();
      if (saved.room.status === 'playing' && saved.room.turnDeadline) {
        this.scheduleHostBlitz();
      }

      return {
        ok: true,
        code: saved.room.code,
        playerId: saved.myPlayerId,
        token: saved.myToken,
        room: this.serializeHostRoom(),
      };
    } catch {
      return null;
    }
  }

  async createRoom(playerInput: PlayerInput, settingsInput: RoomSettings): Promise<JoinAck> {
    this.teardown(true);

    try {
      const { client } = await connectFirstHealthyBroker();
      const code = generateRoomCode();
      const name = sanitizeName(playerInput.name, 'اللاعب 1');
      const initial = sanitizeInitial(playerInput.initial, name);
      const color = pickUnusedColor([], playerInput.color);

      const hostPlayer: InternalPlayer = {
        id: `p_${randomHex(5)}`,
        guestId: playerInput.guestId,
        token: randomHex(12),
        name,
        initial,
        color,
        connected: true,
        isHost: true,
        rematchReady: false,
        lastSeen: Date.now(),
      };

      const room: InternalRoom = {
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
        updatedAt: Date.now(),
      };

      this.client = client;
      this.isHostRole = true;
      this.hostRoom = room;
      this.activeCode = code;
      this.myPlayerId = hostPlayer.id;
      this.myToken = hostPlayer.token;

      this.bindHostClient(client, room);
      this.publishHostState();

      return {
        ok: true,
        code,
        playerId: hostPlayer.id,
        token: hostPlayer.token,
        room: this.serializeHostRoom(),
      };
    } catch {
      return { ok: false, error: 'CONNECTION_FAILED' };
    }
  }

  async joinRoom(rawCode: string, playerInput: PlayerInput, token?: string): Promise<JoinAck> {
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 4) {
      return { ok: false, error: 'ROOM_NOT_FOUND' };
    }

    // If this tab is actually the host refreshing the page, restore Host directly!
    const restoredHost = await this.restoreHostSession(code);
    if (restoredHost?.ok) {
      return restoredHost;
    }

    this.teardown(false);

    // Try brokers in order (primary first; if no room found on primary, check backup)
    for (let bIdx = 0; bIdx < BROKERS.length; bIdx++) {
      const result = await this.tryJoinOnBroker(BROKERS[bIdx], code, playerInput, token, bIdx === 0 ? 18000 : 12000);
      if (result.ok) return result;
      if (result.error === 'ROOM_FULL' || result.error === 'GAME_ALREADY_STARTED') {
        return result;
      }
      // If room wasn't seen at all on primary broker, try backup broker before giving up
      if (result.error !== 'NO_RETAINED_STATE') {
        return result;
      }
    }

    return { ok: false, error: 'ROOM_NOT_FOUND' };
  }

  private async tryJoinOnBroker(
    brokerUrl: string,
    code: string,
    playerInput: PlayerInput,
    token: string | undefined,
    maxWaitMs: number,
  ): Promise<JoinAck> {
    let client: MqttClient;
    try {
      client = await connectToBroker(brokerUrl, 5500);
    } catch {
      return { ok: false, error: 'NO_RETAINED_STATE' };
    }

    const tp = this.topics(code);
    const reqId = randomHex(6);
    const ackTopic = tp.ack(reqId);

    return new Promise<JoinAck>((resolve) => {
      let settled = false;
      let sawFreshRoom = false;
      let retryTimer: number | null = null;
      let earlyGiveUpTimer: number | null = null;
      let hardTimeout: number | null = null;

      const cleanupJoinTimers = () => {
        if (retryTimer !== null) window.clearInterval(retryTimer);
        if (earlyGiveUpTimer !== null) window.clearTimeout(earlyGiveUpTimer);
        if (hardTimeout !== null) window.clearTimeout(hardTimeout);
      };

      const fail = (error: string) => {
        if (settled) return;
        settled = true;
        cleanupJoinTimers();
        client.end(true);
        resolve({ ok: false, error });
      };

      const sendJoin = () => {
        if (!client.connected || settled) return;
        const cmd: GuestCommand = { type: 'join', reqId, player: playerInput, token };
        client.publish(tp.cmd, JSON.stringify(cmd), { qos: 1 });
      };

      client.subscribe([tp.state, tp.events, ackTopic], { qos: 1 }, (err) => {
        if (err) {
          fail('CONNECTION_FAILED');
          return;
        }
        sendJoin();
        // Retry every 2s so if Host is switching back from WhatsApp, it succeeds automatically!
        retryTimer = window.setInterval(sendJoin, 2000);
      });

      // If NO retained room state arrives within 4.5s, this room code doesn't exist on this broker
      earlyGiveUpTimer = window.setTimeout(() => {
        if (!sawFreshRoom && !settled) {
          fail('NO_RETAINED_STATE');
        }
      }, 4500);

      // If we DID see the room (Host might be in WhatsApp), wait patiently up to maxWaitMs!
      hardTimeout = window.setTimeout(() => {
        fail(sawFreshRoom ? 'HOST_BUSY_TIMEOUT' : 'ROOM_NOT_FOUND');
      }, maxWaitMs);

      client.on('message', (topic, payload) => {
        const text = payload.toString();
        if (!text) return;

        try {
          if (topic === tp.state) {
            const env = JSON.parse(text) as RetainedEnvelope;
            if (env?.room && Date.now() - env.updatedAt <= ROOM_TTL_MS) {
              sawFreshRoom = true;
              if (settled && !this.isHostRole) {
                this.callbacks.onRoomState(env.room);
              }
            }
          } else if (topic === ackTopic && !settled) {
            const ack = JSON.parse(text) as JoinAck;
            settled = true;
            cleanupJoinTimers();
            client.unsubscribe(ackTopic);

            if (!ack.ok || !ack.playerId || !ack.token || !ack.room) {
              client.end(true);
              resolve(ack);
              return;
            }

            this.client = client;
            this.isHostRole = false;
            this.activeCode = code;
            this.myPlayerId = ack.playerId;
            this.myToken = ack.token;

            client.on('connect', () => {
              this.callbacks.onConnectionChange(true);
              client.subscribe([tp.state, tp.events], { qos: 1 });
            });
            client.on('offline', () => {
              this.callbacks.onConnectionChange(false);
            });

            this.heartbeatTimer = window.setInterval(() => {
              if (this.myPlayerId && this.myToken && this.client?.connected) {
                this.sendGuestCmd({
                  type: 'heartbeat',
                  playerId: this.myPlayerId,
                  token: this.myToken,
                });
              }
            }, 20000);

            this.callbacks.onRoomState(ack.room);
            resolve(ack);
          } else if (topic === tp.events && settled) {
            const ev = JSON.parse(text) as BroadcastEvent;
            if (ev.type === 'room:toast') {
              this.callbacks.onToast({ type: ev.toastType });
            } else if (ev.type === 'room:reaction') {
              this.callbacks.onReaction(ev.event);
            } else if (ev.type === 'room:closed' && !this.isHostRole) {
              this.teardown(true);
              this.callbacks.onRoomClosed?.();
            }
          }
        } catch {
          // ignore malformed messages
        }
      });
    });
  }

  private sendGuestCmd(cmd: GuestCommand) {
    if (!this.activeCode || !this.client) return;
    this.client.publish(this.topics(this.activeCode).cmd, JSON.stringify(cmd), { qos: 1 });
  }

  updateProfile(patch: PlayerInput) {
    if (this.isHostRole && this.hostRoom && this.myPlayerId) {
      if (this.hostRoom.status !== 'lobby') return;
      const p = this.hostRoom.players.find((x) => x.id === this.myPlayerId);
      if (!p) return;
      const others = this.hostRoom.players.filter((x) => x.id !== this.myPlayerId);
      if (patch.name !== undefined) p.name = sanitizeName(patch.name, p.name);
      if (patch.initial !== undefined) {
        const candidate = sanitizeInitial(patch.initial, p.name);
        if (!others.some((o) => o.initial.trim().toLowerCase() === candidate.trim().toLowerCase())) {
          p.initial = candidate;
        }
      }
      if (patch.color !== undefined) {
        if (!others.some((o) => o.color === patch.color)) {
          p.color = patch.color;
        }
      }
      this.publishHostState();
    } else if (this.myPlayerId && this.myToken) {
      this.sendGuestCmd({
        type: 'update-profile',
        playerId: this.myPlayerId,
        token: this.myToken,
        patch,
      });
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
    this.publishHostState();
  }

  startGame() {
    if (!this.isHostRole || !this.hostRoom) return;
    if (this.hostRoom.players.length < 2) return;
    this.hostBeginMatch();
  }

  makeMove(move: Move, expectedMoveCount?: number) {
    if (this.isHostRole && this.myPlayerId) {
      this.hostApplyMove(this.myPlayerId, move, expectedMoveCount);
    } else if (this.myPlayerId && this.myToken) {
      this.sendGuestCmd({
        type: 'move',
        playerId: this.myPlayerId,
        token: this.myToken,
        move,
        expectedMoveCount,
      });
    }
  }

  sendReaction(emoji: string) {
    if (this.isHostRole && this.myPlayerId) {
      const clean = Array.from(String(emoji)).slice(0, 2).join('');
      this.publishEvent({
        type: 'room:reaction',
        event: { id: `${Date.now()}-${Math.random()}`, playerId: this.myPlayerId, emoji: clean },
      });
    } else if (this.myPlayerId && this.myToken) {
      this.sendGuestCmd({
        type: 'reaction',
        playerId: this.myPlayerId,
        token: this.myToken,
        emoji,
      });
    }
  }

  requestRematch() {
    if (this.isHostRole && this.hostRoom && this.myPlayerId && this.hostRoom.status === 'finished') {
      const p = this.hostRoom.players.find((x) => x.id === this.myPlayerId);
      if (!p) return;
      p.rematchReady = true;
      const active = this.hostRoom.players.filter((x) => x.connected);
      if (active.length >= 2 && active.every((x) => x.rematchReady)) {
        this.hostBeginMatch();
      } else {
        this.publishHostState();
      }
    } else if (this.myPlayerId && this.myToken) {
      this.sendGuestCmd({
        type: 'rematch',
        playerId: this.myPlayerId,
        token: this.myToken,
      });
    }
  }

  returnToLobby() {
    if (!this.isHostRole || !this.hostRoom) return;
    if (this.blitzTimer !== null) {
      window.clearTimeout(this.blitzTimer);
      this.blitzTimer = null;
    }
    this.hostRoom.status = 'lobby';
    this.hostRoom.gameState = null;
    this.hostRoom.turnDeadline = null;
    for (const p of this.hostRoom.players) p.rematchReady = false;
    this.publishHostState();
  }

  leaveRoom() {
    const clientToFlush = this.client;
    if (clientToFlush && clientToFlush.connected) {
      if (this.isHostRole && this.hostRoom) {
        // Notify connected guests before clearing retained room state
        clientToFlush.publish(
          this.topics(this.hostRoom.code).events,
          JSON.stringify({ type: 'room:closed' } satisfies BroadcastEvent),
          { qos: 1, retain: false },
        );
        clientToFlush.publish(this.topics(this.hostRoom.code).state, '', {
          qos: 1,
          retain: true,
        });
      } else if (!this.isHostRole && this.myPlayerId && this.myToken && this.activeCode) {
        const cmd: GuestCommand = {
          type: 'leave',
          playerId: this.myPlayerId,
          token: this.myToken,
        };
        clientToFlush.publish(this.topics(this.activeCode).cmd, JSON.stringify(cmd), {
          qos: 1,
        });
      }
      // Detach before teardown so graceful end(false) flushes queued QoS-1 packets
      this.client = null;
      clientToFlush.end(false);
      window.setTimeout(() => {
        try {
          clientToFlush.end(true);
        } catch {
          // ignore
        }
      }, 1500);
    }
    this.teardown(true);
  }

  private teardown(clearSnapshot: boolean) {
    this.clearTimers();
    if (clearSnapshot) this.clearHostSnapshot();
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        // ignore
      }
      this.client = null;
    }
    this.hostRoom = null;
    this.isHostRole = false;
    this.activeCode = null;
    this.myPlayerId = null;
    this.myToken = null;
    this.handledJoinReqs.clear();
  }

  destroy() {
    this.teardown(false);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.boundOnlineHandler);
    }
  }
}
