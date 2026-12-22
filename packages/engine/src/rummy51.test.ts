import { describe, expect, it } from 'vitest';
import {
  chooseRummy51AIMove,
  createRummy51Deck,
  createRummy51State,
  discardRummyCard,
  drawRummyCard,
  layOffRummyCard,
  meldRummyGroups,
  swapRummyJoker,
  validateRummyMeld,
  type PlayerInfo,
  type RummyCard,
} from './index.js';

const players: PlayerInfo[] = [
  { id: 'r1', name: 'موسى', initial: 'م', color: '#1D4ED8' },
  { id: 'r2', name: 'علي', initial: 'ع', color: '#DC2626' },
];

const c = (suit: RummyCard['suit'], rank: RummyCard['rank'], id: string): RummyCard => ({
  id,
  suit,
  rank,
  deckIndex: 0,
});

describe('@dots/engine Rummy 51', () => {
  it('builds 106-card deck and deals 15 cards to player 1 and 14 cards to others', () => {
    expect(createRummy51Deck()).toHaveLength(106);
    const state = createRummy51State({ players });
    expect(state.hands['r1']).toHaveLength(15);
    expect(state.hands['r2']).toHaveLength(14);
    expect(state.turnPhase).toBe('play');
  });

  it('validates Sets, Ace-high/Ace-low Runs, and Joker substitutions with accurate 51-point math', () => {
    // Q-K-A hearts = 10 + 10 + 11 = 31 pts
    const highRun = validateRummyMeld([
      c('hearts', 12, 'hq'),
      c('hearts', 13, 'hk'),
      c('hearts', 1, 'ha'),
    ]);
    expect(highRun.valid).toBe(true);
    if (highRun.valid) {
      expect(highRun.type).toBe('run');
      expect(highRun.points).toBe(31);
    }

    // A-2-3 spades = 1 + 2 + 3 = 6 pts
    const lowRun = validateRummyMeld([
      c('spades', 1, 'sa'),
      c('spades', 2, 's2'),
      c('spades', 3, 's3'),
    ]);
    expect(lowRun.valid).toBe(true);
    if (lowRun.valid) {
      expect(lowRun.type).toBe('run');
      expect(lowRun.points).toBe(6);
    }

    // 9-Joker-J clubs = 9 + 10 + 10 = 29 pts
    const jokerRun = validateRummyMeld([
      c('clubs', 9, 'c9'),
      c('joker', 0, 'jk'),
      c('clubs', 11, 'cj'),
    ]);
    expect(jokerRun.valid).toBe(true);
    if (jokerRun.valid) {
      expect(jokerRun.points).toBe(29);
    }

    // Duplicate suit in Set -> invalid!
    const badSet = validateRummyMeld([
      c('hearts', 8, 'h8a'),
      c('hearts', 8, 'h8b'),
      c('spades', 8, 's8'),
    ]);
    expect(badSet.valid).toBe(false);
  });

  it('enforces 51-point opening meld, allows Lay-off & Joker swap after opening, and awards Hand bonus', () => {
    const state = createRummy51State({ players });
    // Hand for r1:
    // Group 1: Q-K-A hearts (31 pts)
    // Group 2: 7♠ 7♦ Joker (21 pts -> total 52 >= 51!)
    // Extra: 7♣ (to swap Joker!), J♥ (to lay off on Q-K-A!), 2♦ (final discard!)
    state.hands['r1'] = [
      c('hearts', 12, 'hq'),
      c('hearts', 13, 'hk'),
      c('hearts', 1, 'ha'),
      c('spades', 7, 's7'),
      c('diamonds', 7, 'd7'),
      c('joker', 0, 'jk1'),
      c('clubs', 7, 'c7'),
      c('hearts', 11, 'hj'),
      c('diamonds', 2, 'd2'),
    ];

    // Trying to open with only 31 points -> rejected!
    const tooLow = meldRummyGroups(state, 'r1', [['hq', 'hk', 'ha']]);
    expect(tooLow.ok).toBe(false);
    if (!tooLow.ok) expect(tooLow.error).toBe('NEED_51_POINTS');

    // Open with 31 + 21 = 52 points -> accepted!
    const opened = meldRummyGroups(state, 'r1', [
      ['hq', 'hk', 'ha'],
      ['s7', 'd7', 'jk1'],
    ]);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.state.hasOpened['r1']).toBe(true);
    expect(opened.state.tableMelds).toHaveLength(2);

    // Lay off J♥ onto Q-K-A♥
    const runMeldId = opened.state.tableMelds[0].id;
    const laid = layOffRummyCard(opened.state, 'r1', 'hj', runMeldId);
    expect(laid.ok).toBe(true);
    if (!laid.ok) return;
    expect(laid.state.tableMelds[0].cards).toHaveLength(4);

    // Swap Joker out of Set (7♠ 7♦ Joker) using 7♣!
    const setMeldId = laid.state.tableMelds[1].id;
    const swapped = swapRummyJoker(laid.state, 'r1', 'c7', setMeldId);
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) return;
    expect(swapped.state.hands['r1'].some((card) => card.suit === 'joker')).toBe(true);

    // Lay off retrieved Joker onto run, then discard last card -> wins with Hand (-30)!
    const laidJoker = layOffRummyCard(swapped.state, 'r1', 'jk1', runMeldId);
    expect(laidJoker.ok).toBe(true);
    if (!laidJoker.ok) return;
    const finished = discardRummyCard(laidJoker.state, 'r1', 'd2');
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;
    expect(finished.state.status).toBe('finished');
    expect(finished.state.wasHand).toBe(true);
    expect(finished.state.roundScores['r1']).toBe(-30);
    expect(finished.state.roundScores['r2']).toBeGreaterThan(0);
  });

  it('AI solver produces valid decisions during play and engine blocks discarding the exact card just drawn from discard pile', () => {
    const state = createRummy51State({ players });
    const move = chooseRummy51AIMove(state, 'hard');
    expect(move).not.toBeNull();

    // Player 1 discards first card -> Player 2 draws it from discard -> cannot immediately throw it back!
    const p1Card = state.hands['r1'][0].id;
    const afterP1 = discardRummyCard(state, 'r1', p1Card);
    expect(afterP1.ok).toBe(true);
    if (!afterP1.ok) return;

    const p2Draw = drawRummyCard(afterP1.state, 'r2', 'discard');
    expect(p2Draw.ok).toBe(true);
    if (!p2Draw.ok) return;

    const illegalReturn = discardRummyCard(p2Draw.state, 'r2', p1Card);
    expect(illegalReturn.ok).toBe(false);
    if (!illegalReturn.ok) expect(illegalReturn.error).toBe('CANNOT_DISCARD_SAME_DRAWN_CARD');

    // Regression: Rummy 51 AI must NEVER choose to discard the exact drawnFromDiscardId (even if it's an Ace/King!)
    const aiTrapState = createRummy51State({ players });
    aiTrapState.hands['r1'] = [
      c('spades', 1, 'ace_just_drawn'), // highest deadwood (11 pts)
      c('hearts', 2, 'low_card'),
    ];
    aiTrapState.drawnFromDiscardId = 'ace_just_drawn';
    const aiDecision = chooseRummy51AIMove(aiTrapState, 'hard');
    expect(aiDecision).toEqual({ kind: 'discard', cardId: 'low_card' });
    expect(discardRummyCard(aiTrapState, 'r1', 'low_card').ok).toBe(true);
  });
});
