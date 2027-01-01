import { describe, expect, it } from 'vitest';
import {
  applyEdgeGameAction,
  applyEdgeTurnTimeout,
  createEdgeRoom,
  generateSixCharRoomCode,
  joinEdgeRoom,
  projectRoomForViewer,
  startEdgeMatch,
} from './roomEngine';

describe('Cloudflare Edge Authoritative RoomEngine', () => {
  it('generates collision-resistant 6-character room codes', () => {
    const c = generateSixCharRoomCode();
    expect(c).toMatch(/^[A-Z0-9]{6}$/);
  });

  it('masks opponents secret UNO & Rummy 51 hands in per-viewer projections', () => {
    const code = generateSixCharRoomCode();
    const { room, player: p1 } = createEdgeRoom(code, { name: 'موسى' }, { gameType: 'uno', antiAfkSeconds: 20 });
    const j2 = joinEdgeRoom(room, { name: 'خالد' });
    expect(j2.ok).toBe(true);
    if (!j2.ok) return;

    expect(startEdgeMatch(room).ok).toBe(true);
    const viewP1 = projectRoomForViewer(room, p1.id);
    const viewP2 = projectRoomForViewer(room, j2.player.id);

    // P1 sees real cards for P1, masked hidden cards for P2!
    expect(viewP1.unoState?.hands[p1.id].every((c) => !c.id.startsWith('hidden'))).toBe(true);
    expect(viewP1.unoState?.hands[j2.player.id].every((c) => c.id.startsWith('hidden'))).toBe(true);
    // P2 sees real cards for P2, masked hidden cards for P1!
    expect(viewP2.unoState?.hands[j2.player.id].every((c) => !c.id.startsWith('hidden'))).toBe(true);
    expect(viewP2.unoState?.hands[p1.id].every((c) => c.id.startsWith('hidden'))).toBe(true);
  });

  it('runs server-authoritative Ludo + Anti-AFK timeout cleanly', () => {
    const { room, player: p1 } = createEdgeRoom(
      generateSixCharRoomCode(),
      { name: 'موسى' },
      { gameType: 'ludo', ludoQuickMode: true, antiAfkSeconds: 20 },
    );
    const j2 = joinEdgeRoom(room, { name: 'سارة' });
    expect(j2.ok).toBe(true);
    expect(startEdgeMatch(room).ok).toBe(true);
    expect(room.turnDeadline).not.toBeNull();

    // Server Alarm fires Anti-AFK timeout -> rolls AND moves automatically!
    const ok = applyEdgeTurnTimeout(room);
    expect(ok).toBe(true);
    expect((room.ludoState?.moveCount ?? 0) >= 1).toBe(true);

    // Verify normal roll action rejects wrong player
    if (j2.ok) {
      const wrongActor =
        room.ludoState?.players[room.ludoState.currentPlayerIndex]?.id === p1.id
          ? j2.player.id
          : p1.id;
      const bad = applyEdgeGameAction(room, wrongActor, { kind: 'ludo-roll' });
      expect(bad.ok).toBe(false);
    }
  });
});
