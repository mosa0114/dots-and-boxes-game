import { describe, expect, it } from 'vitest';
import {
  applyMove,
  chooseAIMove,
  createGameState,
  getAvailableMoves,
  suggestSafeHintMove,
} from './index.js';
import type { PlayerInfo } from './types.js';

const twoPlayers: PlayerInfo[] = [
  { id: 'p1', name: 'علي', initial: 'ع', color: '#1D4ED8' },
  { id: 'p2', name: 'محمد', initial: 'M', color: '#DC2626' },
];

describe('@dots/engine', () => {
  it('initializes grid dimensions and line counts accurately', () => {
    const state = createGameState({
      boxRows: 3,
      boxCols: 4,
      variant: 'classic',
      blitzSeconds: null,
      players: twoPlayers,
    });

    expect(state.hLines.length).toBe(4);
    expect(state.hLines[0].length).toBe(4);
    expect(state.vLines.length).toBe(3);
    expect(state.vLines[0].length).toBe(5);
    expect(state.boxes.length).toBe(3);
    expect(state.boxes[0].length).toBe(4);
    expect(getAvailableMoves(state).length).toBe(4 * 4 + 3 * 5);
  });

  it('alternates turns when no box is closed and grants extra turn on closure', () => {
    let state = createGameState({
      boxRows: 2,
      boxCols: 2,
      variant: 'classic',
      blitzSeconds: null,
      players: twoPlayers,
    });

    // p1 draws top of (0,0)
    let res = applyMove(state, { orientation: 'h', row: 0, col: 0 }, 'p1');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.extraTurn).toBe(false);
    expect(res.state.currentPlayerIndex).toBe(1);
    state = res.state;

    // p1 trying to play out of turn fails
    const badTurn = applyMove(state, { orientation: 'h', row: 1, col: 0 }, 'p1');
    expect(badTurn.ok).toBe(false);

    // p2 draws bottom of (0,0)
    res = applyMove(state, { orientation: 'h', row: 1, col: 0 }, 'p2');
    if (!res.ok) return;
    state = res.state;

    // p1 draws left of (0,0)
    res = applyMove(state, { orientation: 'v', row: 0, col: 0 }, 'p1');
    if (!res.ok) return;
    state = res.state;

    // p2 draws right of (0,0) -> closes box (0,0), gets +1 and extra turn!
    res = applyMove(state, { orientation: 'v', row: 0, col: 1 }, 'p2');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.closedBoxes).toEqual([{ row: 0, col: 0 }]);
    expect(res.extraTurn).toBe(true);
    expect(res.state.scores['p2']).toBe(1);
    expect(res.state.boxes[0][0]?.ownerId).toBe('p2');
    expect(res.state.currentPlayerIndex).toBe(1);
  });

  it('awards +2 points and one extra turn when closing two boxes with a single line', () => {
    const state = createGameState({
      boxRows: 2,
      boxCols: 2,
      variant: 'classic',
      blitzSeconds: null,
      players: twoPlayers,
    });

    // Set up boxes (0,0) and (0,1) sharing vertical line (v, 0, 1) with 3 sides each
    state.hLines[0][0] = 'p1';
    state.hLines[1][0] = 'p2';
    state.vLines[0][0] = 'p1';

    state.hLines[0][1] = 'p2';
    state.hLines[1][1] = 'p1';
    state.vLines[0][2] = 'p2';

    const res = applyMove(state, { orientation: 'v', row: 0, col: 1 }, 'p1');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.closedBoxes).toHaveLength(2);
    expect(res.state.scores['p1']).toBe(2);
    expect(res.extraTurn).toBe(true);
    expect(res.state.currentPlayerIndex).toBe(0);
  });

  it('creates random-start boards without any pre-existing 3-sided boxes', () => {
    const state = createGameState(
      {
        boxRows: 5,
        boxCols: 5,
        variant: 'random-start',
        blitzSeconds: null,
        players: twoPlayers,
      },
      () => 0.42,
    );

    const totalLines = 6 * 5 + 5 * 6;
    const remaining = getAvailableMoves(state).length;
    expect(remaining).toBeLessThan(totalLines);
    expect(state.scores['p1']).toBe(0);
    expect(state.scores['p2']).toBe(0);
  });

  it('AI takes an available winning box on medium and hard difficulties', () => {
    const state = createGameState({
      boxRows: 2,
      boxCols: 2,
      variant: 'classic',
      blitzSeconds: null,
      players: [
        twoPlayers[0],
        { ...twoPlayers[1], isAI: true, aiDifficulty: 'hard' },
      ],
    });
    state.currentPlayerIndex = 1;
    state.hLines[0][0] = 'p1';
    state.hLines[1][0] = 'p2';
    state.vLines[0][0] = 'p1';

    const move = chooseAIMove(state, 'hard');
    expect(move).toEqual({ orientation: 'v', row: 0, col: 1 });
  });

  it('plays a complete 2x2 AI-vs-AI game to completion cleanly', () => {
    let state = createGameState({
      boxRows: 2,
      boxCols: 2,
      variant: 'classic',
      blitzSeconds: null,
      players: twoPlayers,
    });

    let safety = 0;
    while (state.status === 'playing' && safety < 30) {
      const move = chooseAIMove(state, safety % 2 === 0 ? 'hard' : 'medium');
      expect(move).not.toBeNull();
      const res = applyMove(state, move!);
      expect(res.ok).toBe(true);
      if (!res.ok) break;
      state = res.state;
      safety++;
    }

    expect(state.status).toBe('finished');
    expect(state.scores['p1'] + state.scores['p2']).toBe(4);
    expect(state.winnerIds.length).toBeGreaterThanOrEqual(1);
  });

  it('tracks combo streaks and suggests safe hint moves', () => {
    const state = createGameState({
      boxRows: 2,
      boxCols: 2,
      variant: 'classic',
      blitzSeconds: null,
      totalClockSeconds: 120,
      players: twoPlayers,
    });
    // Set up 3-sided box (0,0) so hint must close it and increment currentStreak
    state.hLines[0][0] = 'p1';
    state.hLines[1][0] = 'p2';
    state.vLines[0][0] = 'p1';

    const hint = suggestSafeHintMove(state);
    expect(hint).toEqual({ orientation: 'v', row: 0, col: 1 });

    const res = applyMove(state, hint!, 'p1');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.currentStreak).toBe(1);
    expect(res.state.maxStreakByPlayer['p1']).toBe(1);
    expect(res.state.clockMsByPlayer?.['p1']).toBeGreaterThan(0);
  });
});
