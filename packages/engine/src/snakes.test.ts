import { describe, expect, it } from 'vitest';
import {
  createSnakesState,
  getSnakesSquareCoords,
  rollSnakesDice,
  type PlayerInfo,
} from './index.js';

const players: PlayerInfo[] = [
  { id: 'p1', name: 'موسى', initial: 'م', color: '#1D4ED8' },
  { id: 'p2', name: 'علي', initial: 'ع', color: '#DC2626' },
];

describe('@dots/engine Snakes & Ladders', () => {
  it('computes boustrophedon 10x10 coordinates accurately', () => {
    expect(getSnakesSquareCoords(1)).toEqual({ row: 9, col: 0 });
    expect(getSnakesSquareCoords(10)).toEqual({ row: 9, col: 9 });
    expect(getSnakesSquareCoords(11)).toEqual({ row: 8, col: 9 });
    expect(getSnakesSquareCoords(20)).toEqual({ row: 8, col: 0 });
    expect(getSnakesSquareCoords(100)).toEqual({ row: 0, col: 0 });
  });

  it('climbs ladders, slides down snakes, and records smooth step path', () => {
    let state = createSnakesState({ players });
    // Roll 4 -> lands on 4 -> ladder to 25!
    const r1 = rollSnakesDice(state, 'p1', 4);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.event.jumpType).toBe('ladder');
    expect(r1.event.to).toBe(25);
    expect(r1.event.path).toEqual([1, 2, 3, 4, 25]);
    expect(r1.state.positions['p1']).toBe(25);
    expect(r1.state.laddersClimbedByPlayer['p1']).toBe(1);

    // Next player p2 plays 2 -> moves to 2, then p1 rolls 2 -> 25+2=27 -> snake to 5!
    const r2 = rollSnakesDice(r1.state, 'p2', 2);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    const r3 = rollSnakesDice(r2.state, 'p1', 2);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    expect(r3.event.jumpType).toBe('snake');
    expect(r3.event.to).toBe(5);
    expect(r3.state.snakesHitByPlayer['p1']).toBe(1);
  });

  it('grants bonus turn on 6 and cancels 3rd consecutive 6 when penalty enabled', () => {
    let state = createSnakesState({ players, threeSixesPenalty: true });
    const r1 = rollSnakesDice(state, 'p1', 6);
    expect(r1.ok && r1.event.extraTurn).toBe(true);
    if (!r1.ok) return;
    const r2 = rollSnakesDice(r1.state, 'p1', 6);
    expect(r2.ok && r2.event.extraTurn).toBe(true);
    if (!r2.ok) return;
    const r3 = rollSnakesDice(r2.state, 'p1', 6);
    expect(r3.ok && r3.event.tripleSixCancelled).toBe(true);
    if (!r3.ok) return;
    expect(r3.state.currentPlayerIndex).toBe(1);
  });

  it('bounces off square 100 in exactFinish mode and wins on exact 100', () => {
    const state = createSnakesState({ players, exactFinish: true });
    state.positions['p1'] = 97;
    // Rolling 5 from 97 -> 98, 99, 100, 99, 98 (bounced!)
    const r1 = rollSnakesDice(state, 'p1', 5);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.event.bounced).toBe(true);
    expect(r1.state.positions['p1']).toBe(98);
    expect(r1.state.status).toBe('playing');

    // Exact 2 from 98 -> 100 wins!
    r1.state.currentPlayerIndex = 0;
    const r2 = rollSnakesDice(r1.state, 'p1', 2);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.status).toBe('finished');
    expect(r2.state.winnerIds).toEqual(['p1']);
  });

  it('alternates turns strictly even on 6 when extraTurnOnSix is disabled', () => {
    const state = createSnakesState({ players, extraTurnOnSix: false });
    const r1 = rollSnakesDice(state, 'p1', 6);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.event.extraTurn).toBe(false);
    expect(r1.state.positions['p1']).toBe(6);
    expect(r1.state.currentPlayerIndex).toBe(1);
    // Rejects p1 trying to roll twice out of turn
    const rDup = rollSnakesDice(r1.state, 'p1', 3);
    expect(rDup.ok).toBe(false);
    if (!rDup.ok) {
      expect(rDup.error).toBe('NOT_YOUR_TURN');
    }
  });

  it('reports both jumpType and extraTurn when rolling 6 onto a ladder or snake', () => {
    const state = createSnakesState({ players, extraTurnOnSix: true });
    state.positions['p1'] = 7; // 7 + 6 = 13 -> ladder to 46!
    const r1 = rollSnakesDice(state, 'p1', 6);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.event.jumpType).toBe('ladder');
    expect(r1.event.to).toBe(46);
    expect(r1.event.extraTurn).toBe(true);
    expect(r1.state.currentPlayerIndex).toBe(0);
  });
});
