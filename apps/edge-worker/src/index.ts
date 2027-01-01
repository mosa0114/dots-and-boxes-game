import { DurableObject } from 'cloudflare:workers';
import { sanitizeDisplayText, type GameType } from '@dots/engine';
import {
  applyEdgeGameAction,
  applyEdgeTurnTimeout,
  constantTimeEqual,
  createEdgeRoom,
  generateSixCharRoomCode,
  joinEdgeRoom,
  normalizeGameType,
  projectRoomForViewer,
  randomHex,
  startEdgeMatch,
  type EdgeRoomRecord,
  type EdgeRoomSettings,
} from './roomEngine';

export interface Env {
  GAME_ROOM: DurableObjectNamespace<GameRoomDO>;
  MATCHMAKER: DurableObjectNamespace<MatchmakerDO>;
  LEADERBOARD: DurableObjectNamespace<LeaderboardDO>;
  SOCIAL: DurableObjectNamespace<SocialDO>;
  ALLOWED_ORIGINS?: string;
}

const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const PUBLIC_STALE_MS = 15 * 60 * 1000;

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? 'https://mosa0114.github.io')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const ok = !origin || allowed.includes(origin);
  return {
    ...(ok && origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
}

function jsonResp(data: unknown, request: Request, env: Env, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(request, env) },
  });
}

/* ───────────────────────────────────────────────────────────────────────────
 * 1. GameRoomDO — One isolated SQLite Durable Object per 6-char room code!
 *    Uses WebSocket Hibernation API (0 CPU cost while idle) + Alarms for Anti-AFK.
 * ─────────────────────────────────────────────────────────────────────────── */
export class GameRoomDO extends DurableObject<Env> {
  private room: EdgeRoomRecord | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_kv (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          payload TEXT NOT NULL
        )
      `);
      const row = this.ctx.storage.sql
        .exec<{ payload: string }>('SELECT payload FROM room_kv WHERE id = 1')
        .toArray()[0];
      if (row) {
        try {
          this.room = JSON.parse(row.payload) as EdgeRoomRecord;
        } catch {
          this.room = null;
        }
      }
    });
  }

  private persistAndSchedule() {
    if (!this.room) {
      this.ctx.storage.sql.exec('DELETE FROM room_kv WHERE id = 1');
      this.ctx.storage.deleteAlarm().catch(() => {});
      return;
    }
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO room_kv (id, payload) VALUES (1, ?)',
      JSON.stringify(this.room),
    );
    if (this.room.status === 'playing' && this.room.turnDeadline) {
      this.ctx.storage.setAlarm(Math.max(Date.now() + 250, this.room.turnDeadline)).catch(() => {});
    } else {
      this.ctx.storage.deleteAlarm().catch(() => {});
    }
  }

  private syncPublicListing() {
    if (!this.room) return;
    const mm = this.env.MATCHMAKER.getByName(this.room.settings.gameType);
    const shouldList =
      Boolean(this.room.settings.isPublic) &&
      this.room.status === 'lobby' &&
      this.room.players.length > 0 &&
      this.room.players.length < this.room.settings.maxPlayers;

    if (shouldList) {
      const host = this.room.players.find((p) => p.isHost) ?? this.room.players[0];
      mm.upsertListing({
        code: this.room.code,
        gameType: this.room.settings.gameType,
        hostName: host.name,
        hostInitial: host.initial,
        hostColor: host.color,
        playerCount: this.room.players.length,
        maxPlayers: this.room.settings.maxPlayers,
        antiAfkSeconds: this.room.settings.antiAfkSeconds ?? null,
        updatedAt: Date.now(),
      }).catch(() => {});
    } else {
      mm.removeListing(this.room.code).catch(() => {});
    }
  }

  private broadcastState() {
    if (!this.room) return;
    for (const ws of this.ctx.getWebSockets()) {
      const tags = this.ctx.getTags(ws);
      const viewerId = tags[0] === 'spectator' ? null : (tags[0] ?? null);
      try {
        ws.send(JSON.stringify({ type: 'room:state', room: projectRoomForViewer(this.room, viewerId) }));
      } catch {
        // socket closing
      }
    }
  }

  private broadcastEvent(event: Record<string, unknown>) {
    const raw = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(raw);
      } catch {
        // ignore
      }
    }
  }

  async peekGameType(): Promise<GameType | null> {
    if (!this.room || Date.now() - this.room.updatedAt > ROOM_TTL_MS) return null;
    return this.room.settings.gameType;
  }

  async initRoom(
    code: string,
    hostInput: { guestId?: string; name?: string; initial?: string; color?: string },
    settings?: Partial<EdgeRoomSettings>,
  ) {
    if (this.room && Date.now() - this.room.updatedAt < ROOM_TTL_MS) {
      return { ok: false as const, error: 'CODE_TAKEN' };
    }
    const { room, player } = createEdgeRoom(code, hostInput, settings);
    this.room = room;
    this.persistAndSchedule();
    this.syncPublicListing();
    return {
      ok: true as const,
      code: room.code,
      playerId: player.id,
      token: player.token,
      room: projectRoomForViewer(room, player.id),
    };
  }

  async joinPlayer(
    input: { guestId?: string; name?: string; initial?: string; color?: string },
    token?: string,
  ) {
    if (!this.room || Date.now() - this.room.updatedAt > ROOM_TTL_MS) {
      return { ok: false as const, error: 'ROOM_NOT_FOUND' };
    }
    const res = joinEdgeRoom(this.room, input, token);
    if (!res.ok) return res;
    this.persistAndSchedule();
    this.syncPublicListing();
    this.broadcastState();
    return {
      ok: true as const,
      code: this.room.code,
      playerId: res.player.id,
      token: res.player.token,
      room: projectRoomForViewer(this.room, res.player.id),
    };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }
    if (!this.room) return new Response('Room Not Found', { status: 404 });

    const url = new URL(request.url);
    const playerId = url.searchParams.get('playerId') ?? '';
    const token = url.searchParams.get('token') ?? '';
    const player = this.room.players.find(
      (p) => p.id === playerId && constantTimeEqual(p.token, token),
    );
    if (!player) return new Response('Unauthorized', { status: 401 });

    player.connected = true;
    this.persistAndSchedule();

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [player.id]);
    server.send(JSON.stringify({ type: 'room:state', room: projectRoomForViewer(this.room, player.id) }));
    this.broadcastState();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (!this.room || typeof message !== 'string' || message.length > 32_768) return;
    const playerId = this.ctx.getTags(ws)[0];
    if (!playerId) return;

    let msg: { type: string; payload?: Record<string, unknown> };
    try {
      msg = JSON.parse(message) as { type: string; payload?: Record<string, unknown> };
    } catch {
      return;
    }

    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;

    if (msg.type === 'room:start' && player.isHost && this.room.status === 'lobby') {
      if (startEdgeMatch(this.room).ok) {
        this.persistAndSchedule();
        this.syncPublicListing();
        this.broadcastState();
      }
      return;
    }

    if (msg.type === 'room:update-profile' && msg.payload) {
      const patch = msg.payload as { name?: string; initial?: string; color?: string };
      if (typeof patch.name === 'string') {
        const cleanName = sanitizeDisplayText(patch.name, 18);
        if (cleanName) player.name = cleanName;
      }
      if (typeof patch.initial === 'string') {
        const cleanInitial = sanitizeDisplayText(patch.initial, 2);
        if (cleanInitial) player.initial = cleanInitial;
      }
      if (typeof patch.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(patch.color)) {
        player.color = patch.color;
      }
      this.room.updatedAt = Date.now();
      this.persistAndSchedule();
      this.syncPublicListing();
      this.broadcastState();
      return;
    }

    if (msg.type === 'room:reset-series' && player.isHost) {
      for (const p of this.room.players) {
        this.room.seriesStats[p.id] = { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
      }
      this.room.roundNumber = 0;
      if (this.room.players.length >= 2) {
        startEdgeMatch(this.room);
      }
      this.persistAndSchedule();
      this.syncPublicListing();
      this.broadcastState();
      return;
    }

    if (msg.type === 'room:update-settings' && player.isHost && this.room.status === 'lobby') {
      const patch = (msg.payload ?? {}) as Partial<EdgeRoomSettings>;
      if (patch.gameType) this.room.settings.gameType = normalizeGameType(patch.gameType);
      if (patch.isPublic !== undefined) this.room.settings.isPublic = Boolean(patch.isPublic);
      if (patch.antiAfkSeconds !== undefined) this.room.settings.antiAfkSeconds = patch.antiAfkSeconds;
      if (patch.ludoQuickMode !== undefined) this.room.settings.ludoQuickMode = Boolean(patch.ludoQuickMode);
      if (patch.unoAllowStacking !== undefined) this.room.settings.unoAllowStacking = Boolean(patch.unoAllowStacking);
      if (patch.boxRows !== undefined) this.room.settings.boxRows = Math.max(2, Math.min(8, patch.boxRows));
      if (patch.boxCols !== undefined) this.room.settings.boxCols = Math.max(2, Math.min(8, patch.boxCols));
      if (patch.seriesTargetWins !== undefined) this.room.settings.seriesTargetWins = patch.seriesTargetWins;
      this.room.updatedAt = Date.now();
      this.persistAndSchedule();
      this.syncPublicListing();
      this.broadcastState();
      return;
    }

    if (msg.type === 'room:action' && msg.payload) {
      const res = applyEdgeGameAction(this.room, playerId, msg.payload as never);
      if (res.ok) {
        this.persistAndSchedule();
        this.broadcastState();
      }
      return;
    }

    if (msg.type === 'room:chat' && typeof msg.payload?.text === 'string') {
      const clean = sanitizeDisplayText(msg.payload.text, 240);
      if (!clean) return;
      this.room.messages.push({
        id: `m_${Date.now()}_${randomHex(3)}`,
        playerId: player.id,
        playerName: player.name,
        playerInitial: player.initial,
        playerColor: player.color,
        text: clean,
        ts: Date.now(),
      });
      if (this.room.messages.length > 60) this.room.messages = this.room.messages.slice(-60);
      this.persistAndSchedule();
      this.broadcastState();
      return;
    }

    if (msg.type === 'room:reaction' && typeof msg.payload?.emoji === 'string') {
      this.broadcastEvent({
        type: 'room:reaction',
        id: `rx_${Date.now()}_${randomHex(3)}`,
        playerId: player.id,
        emoji: Array.from(msg.payload.emoji).slice(0, 2).join(''),
      });
      return;
    }

    if (msg.type === 'room:rematch' && this.room.status === 'finished') {
      player.rematchReady = true;
      const connected = this.room.players.filter((p) => p.connected);
      if (connected.length >= 2 && connected.every((p) => p.rematchReady)) {
        startEdgeMatch(this.room);
      }
      this.persistAndSchedule();
      this.broadcastState();
      return;
    }

    if (msg.type === 'room:back-to-lobby' && player.isHost) {
      this.room.status = 'lobby';
      this.room.gameState = null;
      this.room.xoState = null;
      this.room.chessState = null;
      this.room.snakesState = null;
      this.room.ludoState = null;
      this.room.unoState = null;
      this.room.rummy51State = null;
      this.room.turnDeadline = null;
      this.persistAndSchedule();
      this.syncPublicListing();
      this.broadcastState();
      return;
    }

    if (msg.type === 'room:leave') {
      this.room.players = this.room.players.filter((p) => p.id !== playerId);
      if (this.room.players.length === 0 || player.isHost) {
        const oldCode = this.room.code;
        const oldGame = this.room.settings.gameType;
        this.room = null;
        this.persistAndSchedule();
        this.env.MATCHMAKER.getByName(oldGame).removeListing(oldCode).catch(() => {});
        this.broadcastEvent({ type: 'room:closed' });
      } else {
        // Prevent 3-4P ghost-turn deadlock when an active player leaves mid-match
        if (this.room.status === 'playing') {
          this.room.status = 'lobby';
          this.room.gameState = null;
          this.room.xoState = null;
          this.room.chessState = null;
          this.room.snakesState = null;
          this.room.ludoState = null;
          this.room.unoState = null;
          this.room.rummy51State = null;
          this.room.turnDeadline = null;
        }
        this.persistAndSchedule();
        this.syncPublicListing();
        this.broadcastState();
      }
    }
  }

  async webSocketClose(ws: WebSocket) {
    if (!this.room) return;
    const playerId = this.ctx.getTags(ws)[0];
    const p = this.room.players.find((x) => x.id === playerId);
    if (p) {
      p.connected = false;
      this.persistAndSchedule();
      this.broadcastState();
    }
  }

  async alarm(): Promise<void> {
    if (!this.room || this.room.status !== 'playing') return;
    if (this.room.turnDeadline && Date.now() + 50 >= this.room.turnDeadline) {
      if (applyEdgeTurnTimeout(this.room)) {
        this.persistAndSchedule();
        this.broadcastEvent({ type: 'room:toast', toastType: 'timeout' });
        this.broadcastState();
      }
    }
  }
}

/* ───────────────────────────────────────────────────────────────────────────
 * 2. MatchmakerDO — Sharded per GameType (7 independent shards, <4KB reads!)
 * ─────────────────────────────────────────────────────────────────────────── */
export interface PublicLobbyRow {
  code: string;
  gameType: GameType;
  hostName: string;
  hostInitial: string;
  hostColor: string;
  playerCount: number;
  maxPlayers: number;
  antiAfkSeconds: number | null;
  updatedAt: number;
}

export class MatchmakerDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS open_rooms (
          code TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_open_updated ON open_rooms(updated_at DESC);
      `);
    });
  }

  async upsertListing(row: PublicLobbyRow): Promise<void> {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO open_rooms (code, payload, updated_at) VALUES (?, ?, ?)',
      row.code,
      JSON.stringify(row),
      row.updatedAt,
    );
  }

  async removeListing(code: string): Promise<void> {
    this.ctx.storage.sql.exec('DELETE FROM open_rooms WHERE code = ?', code);
  }

  async listOpen(limit = 25): Promise<PublicLobbyRow[]> {
    const cutoff = Date.now() - PUBLIC_STALE_MS;
    this.ctx.storage.sql.exec('DELETE FROM open_rooms WHERE updated_at < ?', cutoff);
    const rows = this.ctx.storage.sql
      .exec<{ payload: string }>(
        'SELECT payload FROM open_rooms ORDER BY updated_at DESC LIMIT ?',
        Math.min(25, Math.max(1, limit)),
      )
      .toArray();
    return rows.map((r) => JSON.parse(r.payload) as PublicLobbyRow);
  }
}

/* ───────────────────────────────────────────────────────────────────────────
 * 3. LeaderboardDO — Sharded per `${scope}:${gameType}` (SQLite Top 25 <3KB!)
 * ─────────────────────────────────────────────────────────────────────────── */
export interface EdgeLeaderboardRow {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  elo: number;
  wins: number;
  played: number;
  updatedAt: number;
}

export class LeaderboardDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS scores (
          guest_id TEXT PRIMARY KEY,
          elo INTEGER NOT NULL,
          wins INTEGER NOT NULL,
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_scores_elo ON scores(elo DESC, wins DESC);
      `);
    });
  }

  async recordScore(entry: EdgeLeaderboardRow): Promise<void> {
    const safeElo = Math.max(400, Math.min(3500, Math.floor(entry.elo)));
    const safeName = sanitizeDisplayText(entry.name, 18) || 'لاعب';
    const clean = { ...entry, name: safeName, elo: safeElo, updatedAt: Date.now() };
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO scores (guest_id, elo, wins, payload, updated_at) VALUES (?, ?, ?, ?, ?)',
      clean.guestId,
      clean.elo,
      clean.wins,
      JSON.stringify(clean),
      clean.updatedAt,
    );
  }

  async top(limit = 25): Promise<EdgeLeaderboardRow[]> {
    const rows = this.ctx.storage.sql
      .exec<{ payload: string }>(
        'SELECT payload FROM scores ORDER BY elo DESC, wins DESC LIMIT ?',
        Math.min(25, Math.max(1, limit)),
      )
      .toArray();
    return rows.map((r) => JSON.parse(r.payload) as EdgeLeaderboardRow);
  }
}

/* ───────────────────────────────────────────────────────────────────────────
 * 4. SocialDO — 1 isolated SQLite Durable Object per Guest ID (G-XXXXXXXX)
 *    Scales linearly to 1,000,000+ concurrent players with zero hotspot!
 * ─────────────────────────────────────────────────────────────────────────── */
export interface EdgeFriendEntry {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  since: number;
}

export interface EdgeSocialProfile {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  online: boolean;
  inRoomCode?: string | null;
  inGameType?: GameType | null;
  updatedAt: number;
}

export interface EdgeFriendRequest {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  ts: number;
}

export interface EdgeRoomInvite {
  id: string;
  fromGuestId: string;
  fromName: string;
  fromInitial: string;
  fromColor: string;
  roomCode: string;
  gameType: GameType;
  ts: number;
}

export class SocialDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS profile_kv (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS friends (
          friend_id TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          since INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS incoming_reqs (
          sender_id TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          ts INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS outgoing_reqs (
          target_id TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          ts INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS room_invites (
          invite_id TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          ts INTEGER NOT NULL
        );
      `);
    });
  }

  async upsertProfile(p: EdgeSocialProfile): Promise<void> {
    const clean: EdgeSocialProfile = {
      ...p,
      name: sanitizeDisplayText(p.name, 18) || p.guestId,
      initial: sanitizeDisplayText(p.initial, 2) || '★',
      updatedAt: Date.now(),
    };
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO profile_kv (id, payload) VALUES (1, ?)',
      JSON.stringify(clean),
    );
  }

  async getProfile(): Promise<EdgeSocialProfile | null> {
    const row = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM profile_kv WHERE id = 1')
      .toArray()[0];
    return row ? (JSON.parse(row.payload) as EdgeSocialProfile) : null;
  }

  async addIncomingRequest(req: EdgeFriendRequest): Promise<void> {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO incoming_reqs (sender_id, payload, ts) VALUES (?, ?, ?)',
      req.guestId,
      JSON.stringify(req),
      req.ts,
    );
  }

  async addOutgoingRequest(req: EdgeFriendRequest): Promise<void> {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO outgoing_reqs (target_id, payload, ts) VALUES (?, ?, ?)',
      req.guestId,
      JSON.stringify(req),
      req.ts,
    );
  }

  async addFriendEdge(entry: EdgeFriendEntry): Promise<void> {
    this.ctx.storage.sql.exec('DELETE FROM incoming_reqs WHERE sender_id = ?', entry.guestId);
    this.ctx.storage.sql.exec('DELETE FROM outgoing_reqs WHERE target_id = ?', entry.guestId);
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO friends (friend_id, payload, since) VALUES (?, ?, ?)',
      entry.guestId,
      JSON.stringify(entry),
      entry.since,
    );
  }

  async clearRelation(otherId: string, includeFriend: boolean): Promise<void> {
    this.ctx.storage.sql.exec('DELETE FROM incoming_reqs WHERE sender_id = ?', otherId);
    this.ctx.storage.sql.exec('DELETE FROM outgoing_reqs WHERE target_id = ?', otherId);
    if (includeFriend) {
      this.ctx.storage.sql.exec('DELETE FROM friends WHERE friend_id = ?', otherId);
    }
  }

  async addInvite(inv: EdgeRoomInvite): Promise<void> {
    const cutoff = Date.now() - 5 * 60 * 1000;
    this.ctx.storage.sql.exec('DELETE FROM room_invites WHERE ts < ?', cutoff);
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO room_invites (invite_id, payload, ts) VALUES (?, ?, ?)',
      inv.id,
      JSON.stringify(inv),
      inv.ts,
    );
  }

  async removeInvite(inviteId: string): Promise<void> {
    this.ctx.storage.sql.exec('DELETE FROM room_invites WHERE invite_id = ?', inviteId);
  }

  async getGraph() {
    const cutoff = Date.now() - 5 * 60 * 1000;
    this.ctx.storage.sql.exec('DELETE FROM room_invites WHERE ts < ?', cutoff);
    const friends = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM friends ORDER BY since DESC LIMIT 60')
      .toArray()
      .map((r) => JSON.parse(r.payload) as EdgeFriendEntry);
    const incoming = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM incoming_reqs ORDER BY ts DESC LIMIT 40')
      .toArray()
      .map((r) => JSON.parse(r.payload) as EdgeFriendRequest);
    const outgoing = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM outgoing_reqs ORDER BY ts DESC LIMIT 40')
      .toArray()
      .map((r) => JSON.parse(r.payload) as EdgeFriendRequest);
    const invites = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM room_invites ORDER BY ts DESC LIMIT 10')
      .toArray()
      .map((r) => JSON.parse(r.payload) as EdgeRoomInvite);
    return { friends, incoming, outgoing, invites };
  }
}

/* ───────────────────────────────────────────────────────────────────────────
 * Edge Worker HTTP + WebSocket Router
 * ─────────────────────────────────────────────────────────────────────────── */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/health') {
      return jsonResp({ ok: true, engine: 'cloudflare-durable-objects' }, request, env);
    }

    // WebSocket room connection -> routes 1-to-1 to isolated GameRoomDO
    const wsMatch = path.match(/^\/ws\/room\/([A-Z0-9]{4,6})$/i);
    if (wsMatch) {
      const code = wsMatch[1].toUpperCase();
      return env.GAME_ROOM.getByName(code).fetch(request);
    }

    // Peek room gameType
    const peekMatch = path.match(/^\/api\/rooms\/([A-Z0-9]{4,6})\/peek$/i);
    if (peekMatch && request.method === 'GET') {
      const code = peekMatch[1].toUpperCase();
      const gameType = await env.GAME_ROOM.getByName(code).peekGameType();
      return jsonResp({ ok: Boolean(gameType), gameType }, request, env);
    }

    // Create 6-char room
    if (path === '/api/rooms' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        player?: { guestId?: string; name?: string; initial?: string; color?: string };
        settings?: Partial<EdgeRoomSettings>;
      };
      for (let i = 0; i < 4; i++) {
        const code = generateSixCharRoomCode();
        const res = await env.GAME_ROOM.getByName(code).initRoom(code, body.player ?? {}, body.settings);
        if (res.ok) return jsonResp(res, request, env);
      }
      return jsonResp({ ok: false, error: 'CREATION_FAILED' }, request, env, 503);
    }

    // Join existing room
    const joinMatch = path.match(/^\/api\/rooms\/([A-Z0-9]{4,6})\/join$/i);
    if (joinMatch && request.method === 'POST') {
      const code = joinMatch[1].toUpperCase();
      const body = (await request.json().catch(() => ({}))) as {
        player?: { guestId?: string; name?: string; initial?: string; color?: string };
        token?: string;
      };
      const res = await env.GAME_ROOM.getByName(code).joinPlayer(body.player ?? {}, body.token);
      return jsonResp(res, request, env, res.ok ? 200 : 400);
    }

    // Quick Match -> checks per-game MatchmakerDO shard (<4KB!), joins or creates 6-char public room
    if (path === '/api/quick-match' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        gameType?: string;
        player?: { guestId?: string; name?: string; initial?: string; color?: string };
        settings?: Partial<EdgeRoomSettings>;
      };
      const gType = normalizeGameType(body.gameType);
      const open = await env.MATCHMAKER.getByName(gType).listOpen(10);
      for (const cand of open) {
        const joined = await env.GAME_ROOM.getByName(cand.code).joinPlayer(body.player ?? {});
        if (joined.ok) return jsonResp(joined, request, env);
      }
      const code = generateSixCharRoomCode();
      const created = await env.GAME_ROOM.getByName(code).initRoom(code, body.player ?? {}, {
        ...body.settings,
        gameType: gType,
        isPublic: true,
        antiAfkSeconds: body.settings?.antiAfkSeconds ?? 20,
      });
      return jsonResp(created, request, env, created.ok ? 200 : 503);
    }

    // Public open rooms list (bounded to 25!)
    if (path === '/api/public-rooms' && request.method === 'GET') {
      const g = url.searchParams.get('game');
      if (g) {
        const rows = await env.MATCHMAKER.getByName(normalizeGameType(g)).listOpen(25);
        return jsonResp({ ok: true, rooms: rows }, request, env);
      }
      const allGames: GameType[] = ['dots', 'ludo', 'xo', 'chess', 'snakes', 'uno', 'rummy51'];
      const lists = await Promise.all(
        allGames.map((gt) => env.MATCHMAKER.getByName(gt).listOpen(5)),
      );
      const merged = lists
        .flat()
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 25);
      return jsonResp({ ok: true, rooms: merged }, request, env);
    }

    // Sharded Top-25 Leaderboard
    if (path === '/api/leaderboard' && request.method === 'GET') {
      const gType = normalizeGameType(url.searchParams.get('game') ?? 'dots');
      const scope = url.searchParams.get('scope') === 'global' ? 'global' : 'weekly';
      const entries = await env.LEADERBOARD.getByName(`${scope}:${gType}`).top(25);
      return jsonResp({ ok: true, entries }, request, env);
    }

    // Sharded 1M-User Social Graph API (1 SQLite SocialDO per Guest ID!)
    const socialProfileMatch = path.match(/^\/api\/social\/profile\/(G-[A-Z0-9]{6,8})$/i);
    if (socialProfileMatch) {
      const gid = socialProfileMatch[1].toUpperCase();
      if (request.method === 'GET') {
        const profile = await env.SOCIAL.getByName(gid).getProfile();
        return jsonResp({ ok: Boolean(profile), profile }, request, env);
      }
      if (request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as Partial<EdgeSocialProfile>;
        await env.SOCIAL.getByName(gid).upsertProfile({
          guestId: gid,
          name: body.name ?? gid,
          initial: body.initial ?? '★',
          color: body.color ?? '#2563EB',
          online: body.online !== false,
          inRoomCode: body.inRoomCode ?? null,
          inGameType: body.inGameType ?? null,
          updatedAt: Date.now(),
        });
        return jsonResp({ ok: true }, request, env);
      }
    }

    const socialGraphMatch = path.match(/^\/api\/social\/graph\/(G-[A-Z0-9]{6,8})$/i);
    if (socialGraphMatch && request.method === 'GET') {
      const gid = socialGraphMatch[1].toUpperCase();
      const graph = await env.SOCIAL.getByName(gid).getGraph();
      return jsonResp({ ok: true, ...graph }, request, env);
    }

    if (path === '/api/social/requests' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        from?: EdgeFriendRequest;
        to?: EdgeFriendRequest;
      };
      const fromId = body.from?.guestId?.toUpperCase() ?? '';
      const toId = body.to?.guestId?.toUpperCase() ?? '';
      if (!/^G-[A-Z0-9]{6,8}$/.test(fromId) || !/^G-[A-Z0-9]{6,8}$/.test(toId) || fromId === toId) {
        return jsonResp({ ok: false, error: 'INVALID_IDS' }, request, env, 400);
      }
      const now = Date.now();
      await Promise.all([
        env.SOCIAL.getByName(toId).addIncomingRequest({ ...body.from!, guestId: fromId, ts: now }),
        env.SOCIAL.getByName(fromId).addOutgoingRequest({ ...body.to!, guestId: toId, ts: now }),
      ]);
      return jsonResp({ ok: true }, request, env);
    }

    if (path === '/api/social/requests/accept' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        me?: EdgeFriendEntry;
        sender?: EdgeFriendEntry;
      };
      const meId = body.me?.guestId?.toUpperCase() ?? '';
      const senderId = body.sender?.guestId?.toUpperCase() ?? '';
      if (!/^G-[A-Z0-9]{6,8}$/.test(meId) || !/^G-[A-Z0-9]{6,8}$/.test(senderId) || meId === senderId) {
        return jsonResp({ ok: false, error: 'INVALID_IDS' }, request, env, 400);
      }
      const since = Date.now();
      await Promise.all([
        env.SOCIAL.getByName(meId).addFriendEdge({ ...body.sender!, guestId: senderId, since }),
        env.SOCIAL.getByName(senderId).addFriendEdge({ ...body.me!, guestId: meId, since }),
      ]);
      return jsonResp({ ok: true }, request, env);
    }

    if (path === '/api/social/relation/remove' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        meId?: string;
        otherId?: string;
        includeFriend?: boolean;
      };
      const meId = body.meId?.toUpperCase() ?? '';
      const otherId = body.otherId?.toUpperCase() ?? '';
      if (!/^G-[A-Z0-9]{6,8}$/.test(meId) || !/^G-[A-Z0-9]{6,8}$/.test(otherId)) {
        return jsonResp({ ok: false, error: 'INVALID_IDS' }, request, env, 400);
      }
      await Promise.all([
        env.SOCIAL.getByName(meId).clearRelation(otherId, Boolean(body.includeFriend)),
        env.SOCIAL.getByName(otherId).clearRelation(meId, Boolean(body.includeFriend)),
      ]);
      return jsonResp({ ok: true }, request, env);
    }

    return jsonResp({ ok: false, error: 'NOT_FOUND' }, request, env, 404);
  },
};
