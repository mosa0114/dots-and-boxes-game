import { describe, expect, it } from 'vitest';
import {
  applyXOMove,
  chooseXOAIMove,
  createXOState,
  getNextVanishingCell,
  type PlayerInfo,
} from './index.js';

const xoPlayers: [PlayerInfo, PlayerInfo] = [
  { id: 'px', name: 'موسى', initial: 'X', color: '#1D4ED8' },
  { id: 'po', name: 'علي', initial: 'O', color: '#DC2626' },
];

describe('@dots/engine X-O', () => {
  it('detects 3-in-a-row win in classic 3x3 and returns the winning line cells', () => {
    let state = createXOState({ mode: 'classic-3', blitzSeconds: null, players: xoPlayers });
    const seq = [
      { row: 0, col: 0 }, // X
      { row: 1, col: 0 }, // O
      { row: 0, col: 1 }, // X
      { row: 1, col: 1 }, // O
      { row: 0, col: 2 }, // X wins!
    ];
    for (const m of seq) {
      const res = applyXOMove(state, m);
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.status).toBe('finished');
    expect(state.winnerIds).toEqual(['px']);
    expect(state.winLine?.cells).toHaveLength(3);
  });

  it('vanishes the oldest piece on the 4th placement in infinity-3 mode (no draws)', () => {
    let state = createXOState({ mode: 'infinity-3', blitzSeconds: null, players: xoPlayers });
    // X places 3 non-winning pieces: (0,0), (0,2), (2,1)
    // O places 3 non-winning pieces: (1,1), (2,0), (2,2)
    const seq = [
      { row: 0, col: 0 }, // X #1
      { row: 1, col: 1 }, // O #1
      { row: 0, col: 2 }, // X #2
      { row: 2, col: 0 }, // O #2
      { row: 2, col: 1 }, // X #3
      { row: 2, col: 2 }, // O #3
    ];
    for (const m of seq) {
      const r = applyXOMove(state, m);
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }

    expect(getNextVanishingCell(state)).toEqual({ row: 0, col: 0 });

    // X places #4 at (1,0) -> (0,0) vanishes!
    const r4 = applyXOMove(state, { row: 1, col: 0 }, 'px');
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;
    expect(r4.state.board[0][0]).toBeNull();
    expect(r4.state.board[1][0]).toBe('px');
    expect(r4.state.lastMove?.vanished).toEqual({ row: 0, col: 0 });
  });

  it('Hard Minimax AI never loses a classic 3x3 game against itself (always draws)', () => {
    let state = createXOState({ mode: 'classic-3', blitzSeconds: null, players: xoPlayers });
    for (let i = 0; i < 9 && state.status === 'playing'; i++) {
      const move = chooseXOAIMove(state, 'hard');
      expect(move).not.toBeNull();
      const res = applyXOMove(state, move!);
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.status).toBe('finished');
    expect(state.winnerIds).toHaveLength(2); // Draw between two perfect AIs!
  });

  it('supports Connect-4 win detection on tactical 5x5 grid', () => {
    let state = createXOState({ mode: 'grid-5', blitzSeconds: null, players: xoPlayers });
    const seq = [
      { row: 1, col: 1 }, // X
      { row: 0, col: 0 }, // O
      { row: 2, col: 2 }, // X
      { row: 0, col: 1 }, // O
      { row: 3, col: 3 }, // X
      { row: 0, col: 2 }, // O
      { row: 4, col: 4 }, // X wins diagonally with 4!
    ];
    for (const m of seq) {
      const res = applyXOMove(state, m);
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.status).toBe('finished');
    expect(state.winnerIds).toEqual(['px']);
    expect(state.winLine?.cells).toHaveLength(4);
  });

  it('enforces Ultimate 9x9 forced sub-board targeting, sub-board capture, and AI moves', () => {
    let state = createXOState({ mode: 'ultimate-9', blitzSeconds: null, players: xoPlayers });
    expect(state.size).toBe(9);
    expect(state.activeSubBoard).toBeNull();

    // X plays (0, 1) -> inside sub-board (0,0) at local (0,1) => forces O into sub-board (0,1)
    const r1 = applyXOMove(state, { row: 0, col: 1 }, 'px');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;
    expect(state.activeSubBoard).toEqual({ row: 0, col: 1 });

    // O tries to play in sub-board (0,0) instead of (0,1) -> rejected!
    expect(applyXOMove(state, { row: 0, col: 0 }, 'po').ok).toBe(false);

    // O plays validly in sub-board (0,1) at (0, 3) -> local (0,0) => sends X back to (0,0)
    const r2 = applyXOMove(state, { row: 0, col: 3 }, 'po');
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.state;
    expect(state.activeSubBoard).toEqual({ row: 0, col: 0 });

    // AI picks a valid move inside the forced sub-board for ALL difficulties (regression: medium must not pick illegal (4,4)!)
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const aiMove = chooseXOAIMove(state, diff, () => 0.1);
      expect(aiMove).not.toBeNull();
      expect(Math.floor(aiMove!.row / 3)).toBe(0);
      expect(Math.floor(aiMove!.col / 3)).toBe(0);
      expect(applyXOMove(state, aiMove!).ok).toBe(true);
    }
  });
});
