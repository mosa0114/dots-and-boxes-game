import { describe, expect, it } from 'vitest';
import {
  callUno,
  catchUnoPlayer,
  challengeUnoWild4,
  chooseUnoAIMove,
  createUnoDeck,
  createUnoState,
  playUnoCard,
  type PlayerInfo,
  type UnoCard,
} from './index.js';

const twoPlayers: PlayerInfo[] = [
  { id: 'u1', name: 'موسى', initial: 'م', color: '#1D4ED8' },
  { id: 'u2', name: 'علي', initial: 'ع', color: '#DC2626' },
];

describe('@dots/engine UNO', () => {
  it('builds exact official 108-card deck and deals 7 cards per player', () => {
    expect(createUnoDeck()).toHaveLength(108);
    const state = createUnoState({ players: twoPlayers });
    expect(state.hands['u1']).toHaveLength(7);
    expect(state.hands['u2']).toHaveLength(7);
    expect(state.discardPile).toHaveLength(1);
    expect(state.drawPile.length + 14 + 1).toBe(108);
  });

  it('treats Reverse as Skip in 2-player games (official Mattel rule)', () => {
    const state = createUnoState({ players: twoPlayers });
    const rev: UnoCard = { id: 'test_rev', color: 'red', value: 'reverse' };
    state.activeColor = 'red';
    state.discardPile = [{ id: 'top_r5', color: 'red', value: '5' }];
    state.hands['u1'] = [rev, { id: 'keep1', color: 'blue', value: '2' }, { id: 'keep2', color: 'green', value: '3' }];

    const res = playUnoCard(state, 'u1', rev.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.currentPlayerIndex).toBe(0); // u1 plays again!
  });

  it('supports UNO! call protection and +2 catch penalty when player forgets', () => {
    const state = createUnoState({ players: twoPlayers });
    state.activeColor = 'blue';
    state.discardPile = [{ id: 'top_b4', color: 'blue', value: '4' }];
    state.hands['u1'] = [
      { id: 'b7', color: 'blue', value: '7' },
      { id: 'g9', color: 'green', value: '9' },
    ];

    // u1 plays b7 without calling UNO -> drops to 1 card & becomes vulnerable
    const p1 = playUnoCard(state, 'u1', 'b7');
    expect(p1.ok).toBe(true);
    if (!p1.ok) return;
    expect(p1.state.vulnerableUnoPlayerId).toBe('u1');

    // u2 catches u1 -> u1 penalized +2 cards (now 3 cards)
    const caught = catchUnoPlayer(p1.state, 'u2');
    expect(caught.ok).toBe(true);
    if (!caught.ok) return;
    expect(caught.state.hands['u1']).toHaveLength(3);
    expect(caught.state.vulnerableUnoPlayerId).toBeNull();

    // If u1 calls UNO before playing -> NOT vulnerable
    const called = callUno(state, 'u1');
    expect(called.ok).toBe(true);
    if (!called.ok) return;
    const safePlay = playUnoCard(called.state, 'u1', 'b7');
    expect(safePlay.ok && safePlay.state.vulnerableUnoPlayerId === null).toBe(true);
  });

  it('resolves Wild +4 Challenge (guilty offender draws 4 vs innocent challenger draws 6) and +2 stacking', () => {
    const state = createUnoState({ players: twoPlayers, allowStacking: true });
    state.activeColor = 'red';
    state.discardPile = [{ id: 'top_r2', color: 'red', value: '2' }];
    // u1 illegally plays wild4 while holding a red card!
    state.hands['u1'] = [
      { id: 'w4', color: 'wild', value: 'wild4' },
      { id: 'r8', color: 'red', value: '8' },
      { id: 'b3', color: 'blue', value: '3' },
    ];

    const played = playUnoCard(state, 'u1', 'w4', 'green');
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    expect(played.state.pendingWild4Challenge?.offenderHadMatchingColor).toBe(true);

    const challenged = challengeUnoWild4(played.state, 'u2', true);
    expect(challenged.ok).toBe(true);
    if (!challenged.ok) return;
    expect(challenged.state.lastAction?.type).toBe('challenge-guilty');
    expect(challenged.state.hands['u1']).toHaveLength(6); // 2 left + 4 penalty!
    expect(challenged.state.currentPlayerIndex).toBe(1); // u2 keeps turn!

    // Stacking +2 on +2
    const stackState = createUnoState({ players: twoPlayers, allowStacking: true });
    stackState.activeColor = 'yellow';
    stackState.discardPile = [{ id: 'top_y1', color: 'yellow', value: '1' }];
    stackState.hands['u1'] = [{ id: 'y_d2', color: 'yellow', value: 'draw2' }, { id: 'x1', color: 'red', value: '1' }];
    stackState.hands['u2'] = [{ id: 'g_d2', color: 'green', value: 'draw2' }, { id: 'x2', color: 'blue', value: '5' }];
    const s1 = playUnoCard(stackState, 'u1', 'y_d2');
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    expect(s1.state.pendingDrawCount).toBe(2);
    const s2 = playUnoCard(s1.state, 'u2', 'g_d2');
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;
    expect(s2.state.pendingDrawCount).toBe(4);

    // AI produces valid decision
    expect(chooseUnoAIMove(s2.state, 'hard')).not.toBeNull();
  });
});
