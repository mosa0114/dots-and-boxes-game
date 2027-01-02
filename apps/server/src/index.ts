import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import type { ChessMoveInput, Move, XOMove } from '@dots/engine';
import {
  RoomManager,
  type PlayerJoinInput,
  type RoomSettings,
  type Rummy51PlayerAction,
  type UnoPlayerAction,
} from './roomManager.js';
import { buildAllowedOrigins, isAllowedOrigin, timingSafeEqualStr } from './security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGINS = buildAllowedOrigins(process.env.ALLOWED_ORIGINS);
const ADMIN_API_KEY = (process.env.ADMIN_API_KEY ?? '').trim();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(
  cors({
    origin(origin, cb) {
      if (isAllowedOrigin(origin, ALLOWED_ORIGINS)) cb(null, true);
      else cb(new Error('CORS_ORIGIN_BLOCKED'));
    },
    methods: ['GET', 'POST'],
    credentials: false,
  }),
);
app.use(express.json({ limit: '32kb' }));

// OWASP Security Headers middleware (strict headers + HSTS in prod)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=(), payment=()');
  if (IS_PROD) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://*.firebaseio.com https://*.firebasedatabase.app; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' ws: wss: https://*.firebaseio.com https://*.firebasedatabase.app https://*.googleapis.com https://*.workers.dev; frame-src 'self' https://*.firebaseio.com https://*.firebasedatabase.app; worker-src 'self' blob:;",
  );
  next();
});

// Bounded sliding-window Rate Limiter with hard memory cap to prevent IP-spray DoS
const MAX_RATE_KEYS = 20_000;
const rateWindows = new Map<string, number[]>();
function allowRate(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const prev = (rateWindows.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    rateWindows.set(key, prev);
    return false;
  }
  prev.push(now);
  rateWindows.set(key, prev);
  if (rateWindows.size > MAX_RATE_KEYS) {
    const oldestKey = rateWindows.keys().next().value;
    if (oldestKey !== undefined) rateWindows.delete(oldestKey);
  }
  return true;
}

// HTTP /api/* per-IP rate limiting (60 requests/min)
app.use('/api', (req, res, next) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!allowRate(`http:${ip}`, 60, 60_000)) {
    res.status(429).json({ ok: false, error: 'RATE_LIMITED' });
    return;
  }
  next();
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin(origin, cb) {
      if (isAllowedOrigin(origin, ALLOWED_ORIGINS)) cb(null, true);
      else cb(new Error('CORS_ORIGIN_BLOCKED'));
    },
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 32 * 1024, // 32KB max socket frame payload
  pingInterval: 10000,
  pingTimeout: 20000,
});

const roomManager = new RoomManager();
const blitzTimers = new Map<string, NodeJS.Timeout>();

function clearBlitzTimer(code: string) {
  const existing = blitzTimers.get(code);
  if (existing) {
    clearTimeout(existing);
    blitzTimers.delete(code);
  }
}

function scheduleBlitzTimer(code: string) {
  clearBlitzTimer(code);
  const room = roomManager.getRoom(code);
  if (!room || room.status !== 'playing' || !room.turnDeadline) return;

  const delayMs = Math.max(250, room.turnDeadline - Date.now() + 120);
  const timer = setTimeout(() => {
    const res = roomManager.applyBlitzTimeout(code);
    if (res.ok) {
      broadcastRoom(res.room.code);
      io.to(code).emit('room:toast', { type: 'timeout' });
      scheduleBlitzTimer(code);
    }
  }, delayMs);

  blitzTimers.set(code, timer);
}

/**
 * Authoritative Per-Viewer State Projection Broadcast:
 * Each player socket receives ONLY their own secret hand (UNO/51) with opponents' cards & deck masked.
 */
function broadcastRoom(code: string) {
  const room = roomManager.getRoom(code);
  if (!room) return;
  for (const p of room.players) {
    if (p.socketId) {
      io.to(p.socketId).emit('room:state', roomManager.serializeRoom(room, p.id));
    }
  }
  for (const s of room.spectators) {
    if (s.socketId) {
      io.to(s.socketId).emit('room:state', roomManager.serializeRoom(room, null));
    }
  }
}

function getLocalLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        addresses.push(net.address);
      }
    }
  }
  // Prefer home/office Wi-Fi subnets (192.168.x.x, then 10.x.x.x) over virtual adapters (172.x)
  const score = (ip: string) =>
    ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2;
  return addresses.sort((a, b) => score(a) - score(b));
}

app.get('/api/health', (_req, res) => {
  res.json(IS_PROD ? { ok: true } : { ok: true, rooms: roomManager.getRoomCount() });
});

// Admin route protected with constant-time ADMIN_API_KEY verification
app.get('/api/admin/metrics', (req, res) => {
  if (!ADMIN_API_KEY) {
    res.status(403).json({ ok: false, error: 'ADMIN_DISABLED' });
    return;
  }
  const provided = req.header('x-admin-key');
  if (!timingSafeEqualStr(provided, ADMIN_API_KEY)) {
    res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
    return;
  }
  res.json({
    ok: true,
    rooms: roomManager.getRoomCount(),
    uptimeSec: Math.floor(process.uptime()),
  });
});

// LAN QR helper restricted strictly to loopback dev requests (never leaks host IPs in production)
app.get('/api/network-info', (req, res) => {
  const remote = req.socket.remoteAddress ?? '';
  const isLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (IS_PROD || !isLoopback) {
    res.status(403).json({ ok: false, error: 'FORBIDDEN' });
    return;
  }
  res.json({
    lanIps: getLocalLanAddresses(),
    serverPort: PORT,
  });
});

// Serve built web SPA in production if available
const webDistDir = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(webDistDir)) {
  app.use(express.static(webDistDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(webDistDir, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (
      payload: { player?: PlayerJoinInput; settings?: Partial<RoomSettings> },
      ack?: (res: unknown) => void,
    ) => {
      if (!allowRate(`create:${socket.handshake.address}`, 8, 60_000)) {
        ack?.({ ok: false, error: 'RATE_LIMITED' });
        return;
      }
      const { room, player } = roomManager.createRoom(
        socket.id,
        payload?.player ?? {},
        payload?.settings,
      );
      socket.join(room.code);
      const state = roomManager.serializeRoom(room, player.id);
      ack?.({ ok: true, code: room.code, playerId: player.id, token: player.token, room: state });
      broadcastRoom(room.code);
    },
  );

  socket.on(
    'room:join',
    (
      payload: { code: string; player?: PlayerJoinInput; token?: string },
      ack?: (res: unknown) => void,
    ) => {
      if (!allowRate(`join:${socket.handshake.address}`, 20, 60_000)) {
        ack?.({ ok: false, error: 'RATE_LIMITED' });
        return;
      }
      if (!payload?.code) {
        ack?.({ ok: false, error: 'MISSING_CODE' });
        return;
      }
      const res = roomManager.joinRoom(
        payload.code,
        socket.id,
        payload.player ?? {},
        payload.token,
      );
      if (!res.ok) {
        ack?.(res);
        return;
      }
      socket.join(res.room.code);
      const state = roomManager.serializeRoom(res.room, res.player.id);
      ack?.({
        ok: true,
        code: res.room.code,
        playerId: res.player.id,
        token: res.player.token,
        reconnected: res.reconnected,
        room: state,
      });
      broadcastRoom(res.room.code);
    },
  );

  socket.on(
    'room:join-spectator',
    (
      payload: { code: string; player?: PlayerJoinInput; token?: string },
      ack?: (res: unknown) => void,
    ) => {
      if (!allowRate(`join:${socket.handshake.address}`, 20, 60_000)) {
        ack?.({ ok: false, error: 'RATE_LIMITED' });
        return;
      }
      if (!payload?.code) {
        ack?.({ ok: false, error: 'MISSING_CODE' });
        return;
      }
      const res = roomManager.joinAsSpectator(
        payload.code,
        socket.id,
        payload.player ?? {},
        payload.token,
      );
      if (!res.ok) {
        ack?.(res);
        return;
      }
      socket.join(res.room.code);
      const state = roomManager.serializeRoom(res.room, null);
      ack?.({
        ok: true,
        code: res.room.code,
        playerId: res.spectator.id,
        token: res.spectator.token,
        isSpectator: true,
        room: state,
      });
      broadcastRoom(res.room.code);
    },
  );

  socket.on('room:spectator-queue', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.toggleSpectatorQueue(binding.code, binding.playerId);
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:update-profile', (payload: PlayerJoinInput) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.updatePlayerProfile(binding.code, binding.playerId, payload ?? {});
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:update-settings', (payload: Partial<RoomSettings>) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.updateSettings(binding.code, binding.playerId, payload ?? {});
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:start', (ack?: (res: unknown) => void) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) {
      ack?.({ ok: false, error: 'NOT_IN_ROOM' });
      return;
    }
    const res = roomManager.startGame(binding.code, binding.playerId);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    broadcastRoom(binding.code);
    scheduleBlitzTimer(binding.code);
    ack?.({ ok: true });
  });

  socket.on('room:move', (move: Move, ack?: (res: unknown) => void) => {
    if (!allowRate(`act:${socket.id}`, 40, 10_000)) {
      ack?.({ ok: false, error: 'RATE_LIMITED' });
      return;
    }
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) {
      ack?.({ ok: false, error: 'NOT_IN_ROOM' });
      return;
    }
    const res = roomManager.makeMove(binding.code, binding.playerId, move);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    broadcastRoom(binding.code);
    if (res.room.status === 'finished') {
      clearBlitzTimer(binding.code);
    } else {
      scheduleBlitzTimer(binding.code);
    }
    ack?.({ ok: true, closedCount: res.closedCount, extraTurn: res.extraTurn });
  });

  socket.on('room:xo-move', (move: XOMove, ack?: (res: unknown) => void) => {
    if (!allowRate(`act:${socket.id}`, 40, 10_000)) {
      ack?.({ ok: false, error: 'RATE_LIMITED' });
      return;
    }
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) {
      ack?.({ ok: false, error: 'NOT_IN_ROOM' });
      return;
    }
    const res = roomManager.makeXOMove(binding.code, binding.playerId, move);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    broadcastRoom(binding.code);
    if (res.room.status === 'finished') {
      clearBlitzTimer(binding.code);
    } else {
      scheduleBlitzTimer(binding.code);
    }
    ack?.({ ok: true });
  });

  socket.on('room:chess-move', (move: ChessMoveInput, ack?: (res: unknown) => void) => {
    if (!allowRate(`act:${socket.id}`, 40, 10_000)) {
      ack?.({ ok: false, error: 'RATE_LIMITED' });
      return;
    }
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) {
      ack?.({ ok: false, error: 'NOT_IN_ROOM' });
      return;
    }
    const res = roomManager.makeChessMove(binding.code, binding.playerId, move);
    if (!res.ok) {
      ack?.(res);
      return;
    }
    broadcastRoom(binding.code);
    if (res.room.status === 'finished') {
      clearBlitzTimer(binding.code);
    } else {
      scheduleBlitzTimer(binding.code);
    }
    ack?.({ ok: true });
  });

  socket.on('room:chess-resign', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.resignChess(binding.code, binding.playerId);
    if (res.ok) {
      clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:chess-draw-offer', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.offerChessDraw(binding.code, binding.playerId);
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:chess-draw-respond', (payload: { accept: boolean }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.respondChessDraw(binding.code, binding.playerId, Boolean(payload?.accept));
    if (res.ok) {
      if (res.room.status === 'finished') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:snakes-roll', () => {
    if (!allowRate(`act:${socket.id}`, 30, 10_000)) return;
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.rollSnakes(binding.code, binding.playerId);
    if (res.ok) {
      if (res.room.status === 'finished') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:ludo-roll', () => {
    if (!allowRate(`act:${socket.id}`, 30, 10_000)) return;
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.rollLudo(binding.code, binding.playerId);
    if (res.ok) {
      if (res.room.status === 'finished') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:ludo-move', (payload: { tokenIndex: number }) => {
    if (!allowRate(`act:${socket.id}`, 30, 10_000)) return;
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || typeof payload?.tokenIndex !== 'number') return;
    const res = roomManager.moveLudo(binding.code, binding.playerId, payload.tokenIndex);
    if (res.ok) {
      if (res.room.status === 'finished') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:add-bot', () => {
    if (!allowRate(`bot:${socket.id}`, 10, 10_000)) return;
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.addBotPlayer(binding.code, binding.playerId);
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:remove-player', (payload: { targetPlayerId: string }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || !payload?.targetPlayerId) return;
    const res = roomManager.removePlayer(binding.code, binding.playerId, payload.targetPlayerId);
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:replace-with-bot', (payload: { targetPlayerId: string }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || !payload?.targetPlayerId) return;
    const res = roomManager.replacePlayerWithBot(binding.code, binding.playerId, payload.targetPlayerId);
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:skip-turn', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.skipCurrentTurn(binding.code, binding.playerId);
    if (res.ok) {
      if (res.room.status === 'finished') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:uno-action', (action: UnoPlayerAction) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || !action) return;
    const res = roomManager.applyUnoAction(binding.code, binding.playerId, action);
    if (res.ok) {
      if (res.room.status === 'finished') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:rummy51-action', (action: Rummy51PlayerAction) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || !action) return;
    const res = roomManager.applyRummy51Action(binding.code, binding.playerId, action);
    if (res.ok) {
      if (res.room.status === 'finished') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:clock-timeout', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.claimClockTimeout(binding.code);
    if (res.ok) {
      clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:reset-series', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.resetSeriesAndStart(binding.code, binding.playerId);
    if (res.ok) {
      broadcastRoom(binding.code);
      scheduleBlitzTimer(binding.code);
    }
  });

  socket.on('room:reaction', (payload: { emoji: string }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || !payload?.emoji) return;
    if (!allowRate(`react:${socket.id}`, 20, 10_000)) return;
    const emoji = Array.from(String(payload.emoji)).slice(0, 2).join('');
    io.to(binding.code).emit('room:reaction', {
      playerId: binding.playerId,
      emoji,
      id: `${Date.now()}-${Math.random()}`,
    });
  });

  socket.on('room:chat', (payload: { text: string }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || !payload?.text) return;
    if (!allowRate(`chat:${socket.id}`, 15, 10_000)) return;
    const res = roomManager.addChatMessage(binding.code, binding.playerId, payload.text);
    if (res.ok) broadcastRoom(binding.code);
  });

  socket.on('room:voice-signal', (payload: { to: string; signal: unknown }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding || !payload?.to) return;
    if (!allowRate(`voice:${socket.id}`, 60, 10_000)) return;
    const room = roomManager.getRoom(binding.code);
    if (!room) return;
    // Strict unicast to target peer socket (never leak SDP/ICE candidates to spectators or other players)
    const target = room.players.find((p) => p.id === payload.to && p.socketId);
    if (!target?.socketId || target.id === binding.playerId) return;
    io.to(target.socketId).emit('room:voice-signal', {
      from: binding.playerId,
      to: target.id,
      signal: payload.signal,
    });
  });

  socket.on('room:rematch', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.requestRematch(binding.code, binding.playerId);
    if (res.ok) {
      broadcastRoom(binding.code);
      if (res.started) {
        scheduleBlitzTimer(binding.code);
      }
    }
  });

  socket.on('room:back-to-lobby', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const res = roomManager.returnToLobby(binding.code, binding.playerId);
    if (res.ok) {
      clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('room:leave', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    socket.leave(binding.code);
    const { room, deleted } = roomManager.leaveRoom(binding.code, binding.playerId);
    if (deleted) {
      clearBlitzTimer(binding.code);
    } else if (room) {
      if (room.status !== 'playing') clearBlitzTimer(binding.code);
      broadcastRoom(binding.code);
    }
  });

  socket.on('disconnect', () => {
    const room = roomManager.detachSocket(socket.id);
    if (room) {
      broadcastRoom(room.code);
    }
  });
});

// Global error handler — never leaks stack traces in production
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.message === 'CORS_ORIGIN_BLOCKED') {
    res.status(403).json({ ok: false, error: 'CORS_ORIGIN_BLOCKED' });
    return;
  }
  res.status(500).json({ ok: false, error: IS_PROD ? 'INTERNAL_ERROR' : err.message });
});

setInterval(() => {
  roomManager.cleanupStaleRooms();
  const now = Date.now();
  for (const [k, list] of rateWindows.entries()) {
    const fresh = list.filter((ts) => now - ts < 60_000);
    if (fresh.length === 0) rateWindows.delete(k);
    else rateWindows.set(k, fresh);
  }
}, 60_000);

httpServer.listen(PORT, '0.0.0.0', () => {
  if (!IS_PROD) {
    const lanIps = getLocalLanAddresses();
    console.log(`Dots & Boxes Room Server listening on http://0.0.0.0:${PORT}`);
    if (lanIps.length > 0) {
      console.log(`Local LAN IPs: ${lanIps.join(', ')}`);
    }
  } else {
    console.log(`Room Server started on port ${PORT} (production mode)`);
  }
});
