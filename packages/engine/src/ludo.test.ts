import { describe, expect, it } from 'vitest';
import {
  LUDO_OUTER_TRACK_COORDS,
  LUDO_SAFE_TRACK_INDICES,
  chooseLudoAIMove,
  createLudoState,
  getLegalLudoTokenIndices,
  ludoProgressToTrackIndex,
  moveLudoToken,
  rollLudoDice,
} from './ludo.js';
import type { PlayerInfo } from './types.js';

const P2: PlayerInfo[] = [
  { id: 'p1', name: 'Red', initial: 'R', color: '#DC2626' },
  { id: 'p2', name: 'Yellow', initial: 'Y', color: '#EAB308' },
];

const P4: PlayerInfo[] = [
  { id: 'p1', name: 'Red', initial: 'R', color: '#DC2626' },
  { id: 'p2', name: 'Green', initial: 'G', color: '#16A34A' },
  { id: 'p3', name: 'Yellow', initial: 'Y', color: '#EAB308' },
  { id: 'p4', name: 'Blue', initial: 'B', color: '#2563EB' },
];

describe('Ludo Classic & Quick Engine', () => {
  it('defines 52 unique outer track coordinates', () => {
    expect(LUDO_OUTER_TRACK_COORDS).toHaveLength(52);
    const unique = new Set(LUDO_OUTER_TRACK_COORDS.map(([r, c]) => `${r},${c}`));
    expect(unique.size).toBe(52);
  });

  it('places 2 players on opposite diagonal seats (0 & 2) and supports quick mode', () => {
    const classic = createLudoState({ players: P2 });
    expect(classic.seatByPlayer.p1).toBe(0);
    expect(classic.seatByPlayer.p2).toBe(2);
    expect(classic.tokens.p1).toEqual([-1, -1, -1, -1]);
    expect(classic.targetTokensToWin).toBe(4);

    const quick = createLudoState({ players: P2, quickMode: true });
    expect(quick.tokens.p1).toEqual([0, -1, -1, -1]);
    expect(quick.targetTokensToWin).toBe(2);
  });

  it('auto-passes turn when no token can exit yard on roll 1..5, and exits yard on 6 with bonus turn', () => {
    let s = createLudoState({ players: P2 });
    const r3 = rollLudoDice(s, 'p1', 3);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    expect(r3.event.type).toBe('no-moves');
    expect(r3.state.currentPlayerIndex).toBe(1);

    const r6 = rollLudoDice(r3.state, 'p2', 6);
    expect(r6.ok).toBe(true);
    if (!r6.ok) return;
    expect(r6.state.turnPhase).toBe('move');
    expect(getLegalLudoTokenIndices(r6.state, 'p2', 6)).toEqual([0, 1, 2, 3]);

    const m0 = moveLudoToken(r6.state, 'p2', 0);
    expect(m0.ok).toBe(true);
    if (!m0.ok) return;
    expect(m0.state.tokens.p2[0]).toBe(0);
    expect(m0.event.bonusTurn).toBe(true);
    expect(m0.state.currentPlayerIndex).toBe(1); // Bonus roll for rolling 6!
  });

  it('captures opponent on non-safe square, protects safe squares, and grants bonus roll on capture', () => {
    let s = createLudoState({ players: P2 });
    // Put p1 at progress 28 (global track 28, non-safe) and p2 at progress 2 (global track (26+2)%52 = 28!)
    s.tokens.p1 = [24, -1, -1, -1]; // track 24
    s.tokens.p2 = [2, -1, -1, -1]; // track 28
    expect(LUDO_SAFE_TRACK_INDICES.has(28)).toBe(false);

    const r4 = rollLudoDice(s, 'p1', 4);
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;
    const m = moveLudoToken(r4.state, 'p1', 0);
    expect(m.ok).toBe(true);
    if (!m.ok) return;
    expect(m.state.tokens.p1[0]).toBe(28);
    expect(m.state.tokens.p2[0]).toBe(-1); // Captured back to yard!
    expect(m.event.captured).toEqual([{ playerId: 'p2', tokenIndex: 0 }]);
    expect(m.event.bonusTurn).toBe(true);
    expect(m.state.currentPlayerIndex).toBe(0); // Bonus roll!

    // Safe square protection (track 26 = Yellow's start square is safe)
    const safeState = createLudoState({ players: P2 });
    safeState.tokens.p1 = [22, -1, -1, -1];
    safeState.tokens.p2 = [0, -1, -1, -1]; // track 26 (safe!)
    expect(ludoProgressToTrackIndex(2, 0)).toBe(26);
    const rs = rollLudoDice(safeState, 'p1', 4);
    expect(rs.ok).toBe(true);
    if (!rs.ok) return;
    const ms = moveLudoToken(rs.state, 'p1', 0);
    expect(ms.ok).toBe(true);
    if (!ms.ok) return;
    expect(ms.state.tokens.p2[0]).toBe(0); // Unharmed on safe square!
    expect(ms.event.captured).toBeUndefined();
    expect(ms.state.currentPlayerIndex).toBe(1);
  });

  it('enforces triple-6 penalty by passing turn on 3rd consecutive 6', () => {
    let s = createLudoState({ players: P2, quickMode: true });
    let r = rollLudoDice(s, 'p1', 6);
    if (!r.ok) throw new Error('fail 1');
    let m = moveLudoToken(r.state, 'p1', 0);
    if (!m.ok) throw new Error('fail m1');
    r = rollLudoDice(m.state, 'p1', 6);
    if (!r.ok) throw new Error('fail 2');
    m = moveLudoToken(r.state, 'p1', 0);
    if (!m.ok) throw new Error('fail m2');
    r = rollLudoDice(m.state, 'p1', 6);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.event.type).toBe('triple-six');
    expect(r.state.currentPlayerIndex).toBe(1);
    expect(r.state.consecutiveSixes).toBe(0);
  });

  it('completes full 4-player AI-vs-AI simulations cleanly without deadlocks', () => {
    for (const quickMode of [true, false]) {
      let s = createLudoState({ players: P4, quickMode });
      let steps = 0;
      while (s.status === 'playing' && steps < 4000) {
        steps++;
        const cur = s.players[s.currentPlayerIndex];
        if (s.turnPhase === 'roll') {
          const rr = rollLudoDice(s, cur.id);
          expect(rr.ok).toBe(true);
          if (!rr.ok) break;
          s = rr.state;
        } else {
          const ti = chooseLudoAIMove(s, 'hard');
          expect(ti).not.toBeNull();
          const mm = moveLudoToken(s, cur.id, ti!);
          expect(mm.ok).toBe(true);
          if (!mm.ok) break;
          s = mm.state;
        }
      }
      expect(s.status).toBe('finished');
      expect(s.winnerIds).toHaveLength(1);
      expect(s.scores[s.winnerIds[0]]).toBe(s.targetTokensToWin);
    }
  });
});
