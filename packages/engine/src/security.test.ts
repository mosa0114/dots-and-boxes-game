import { describe, expect, it } from 'vitest';
import { createRummy51State } from './rummy51.js';
import {
  sanitizeDisplayText,
  sanitizeRummy51StateForViewer,
  sanitizeUnoStateForViewer,
} from './security.js';
import { createUnoState } from './uno.js';

const PLAYERS = [
  { id: 'p1', name: 'Alice', initial: 'A', color: '#1D4ED8' },
  { id: 'p2', name: 'Bob', initial: 'B', color: '#DC2626' },
];

describe('Anti-Cheat State Projection & Input Sanitization', () => {
  it('hides opponent hands, deck order, and Wild+4 bluff truth in UNO', () => {
    const state = createUnoState({ players: PLAYERS });
    state.pendingWild4Challenge = {
      offenderId: 'p1',
      targetId: 'p2',
      previousColor: 'red',
      offenderHadMatchingColor: true,
    };

    const viewP1 = sanitizeUnoStateForViewer(state, 'p1');
    expect(viewP1.hands.p1).toEqual(state.hands.p1);
    expect(viewP1.hands.p2.length).toBe(state.hands.p2.length);
    expect(viewP1.hands.p2.every((c) => c.id.startsWith('hidden_p2_'))).toBe(true);
    expect(viewP1.drawPile.length).toBe(state.drawPile.length);
    expect(viewP1.drawPile.every((c) => c.id.startsWith('hidden_deck_'))).toBe(true);
    expect(viewP1.pendingWild4Challenge?.offenderHadMatchingColor).toBe(false);

    // Spectators see nobody's hand
    const viewSpec = sanitizeUnoStateForViewer(state, null);
    expect(viewSpec.hands.p1.every((c) => c.id.startsWith('hidden_p1_'))).toBe(true);
    expect(viewSpec.hands.p2.every((c) => c.id.startsWith('hidden_p2_'))).toBe(true);
  });

  it('hides opponent hands and stock pile order in Rummy 51 while preserving counts', () => {
    const state = createRummy51State({ players: PLAYERS });
    const viewP2 = sanitizeRummy51StateForViewer(state, 'p2');
    expect(viewP2.hands.p2).toEqual(state.hands.p2);
    expect(viewP2.hands.p1.length).toBe(15);
    expect(viewP2.hands.p1.every((c) => c.id.startsWith('hidden_p1_'))).toBe(true);
    expect(viewP2.drawPile.length).toBe(state.drawPile.length);
    expect(viewP2.drawPile.every((c) => c.id.startsWith('hidden_stock_'))).toBe(true);
  });

  it('strips HTML tags, control chars, and BiDi spoofing characters', () => {
    const dirty = '  <script>alert(1)</script>\u202EHello\u0007  ';
    expect(sanitizeDisplayText(dirty, 50)).toBe('scriptalert(1)/scriptHello');
  });
});
