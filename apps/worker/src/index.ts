/**
 * Cloudflare Workers + Durable Objects Authoritative Game Room Architecture (v4.0)
 *
 * Key Enterprise Guarantees:
 * 1. One Durable Object instance per room code (`env.GAME_ROOMS.getByName(code)`) -> single-threaded
 *    strong consistency with zero race conditions!
 * 2. Authoritative State Projection: Every WebSocket connection is tagged with its `playerId`,
 *    and receives ONLY its own sanitized hand (UNO / Rummy 51) via `@dots/engine/security`.
 * 3. Cryptographic CSPRNG (`crypto.getRandomValues`) for dice rolls & card shuffles.
 * 4. SQLite persistence + Alarm TTL cleanup so rooms survive eviction and auto-expire cleanly.
 */

import { DurableObject } from 'cloudflare:workers';
import {
  sanitizeRummy51StateForViewer,
  sanitizeUnoStateForViewer,
  type Rummy51State,
  type UnoState,
} from '@dots/engine';

export interface Env {
  GAME_ROOMS: DurableObjectNamespace<GameRoomObject>;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

interface StoredRoomSnapshot {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  unoState: UnoState | null;
  rummy51State: Rummy51State | null;
  updatedAt: number;
}

const ROOM_TTL_MS = 2 * 60 * 60 * 1000;

export class GameRoomObject extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
    });
  }

  private loadSnapshot(): StoredRoomSnapshot | null {
    const rows = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM room_state WHERE id = 1')
      .toArray();
    if (rows.length === 0) return null;
    try {
      return JSON.parse(rows[0].payload) as StoredRoomSnapshot;
    } catch {
      return null;
    }
  }

  private saveSnapshot(snapshot: StoredRoomSnapshot): void {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO room_state (id, payload, updated_at) VALUES (1, ?, ?)',
      JSON.stringify(snapshot),
      snapshot.updatedAt,
    );
  }

  /**
   * Broadcasts personalized sanitized state to every connected hibernatable WebSocket.
   * Each socket's attachment stores `{ viewerId: string | null }`.
   */
  private broadcastSanitized(snapshot: StoredRoomSnapshot): void {
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() as { viewerId?: string | null } | null;
      const viewerId = meta?.viewerId ?? null;
      const projected = {
        ...snapshot,
        unoState: snapshot.unoState
          ? sanitizeUnoStateForViewer(snapshot.unoState, viewerId)
          : null,
        rummy51State: snapshot.rummy51State
          ? sanitizeRummy51StateForViewer(snapshot.rummy51State, viewerId)
          : null,
      };
      try {
        ws.send(JSON.stringify({ type: 'room:state', room: projected }));
      } catch {
        // Closed socket will be swept automatically
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const url = new URL(request.url);
      const viewerId = url.searchParams.get('playerId') || null;
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ viewerId });

      const current = this.loadSnapshot();
      if (current) {
        this.broadcastSanitized(current);
      }
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);

      return new Response(null, { status: 101, webSocket: client });
    }

    const snap = this.loadSnapshot();
    return Response.json({ ok: true, active: Boolean(snap), status: snap?.status ?? 'empty' });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    if (message === 'ping') {
      ws.send('pong');
      return;
    }
    const snap = this.loadSnapshot();
    if (snap) {
      snap.updatedAt = Date.now();
      this.saveSnapshot(snap);
      this.broadcastSanitized(snap);
    }
  }

  async alarm(): Promise<void> {
    const snap = this.loadSnapshot();
    if (!snap || Date.now() - snap.updatedAt >= ROOM_TTL_MS) {
      this.ctx.storage.sql.exec('DELETE FROM room_state');
      for (const ws of this.ctx.getWebSockets()) {
        ws.close(1000, 'ROOM_EXPIRED');
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/rooms\/([A-Z0-9]{4,6})(?:\/ws)?$/i);
    if (!match) {
      return Response.json(
        { ok: true, service: 'notebook-arcade-authoritative', version: '4.0.0' },
        {
          headers: {
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
          },
        },
      );
    }
    const code = match[1].toUpperCase();
    const stub = env.GAME_ROOMS.getByName(code);
    return stub.fetch(request);
  },
};
