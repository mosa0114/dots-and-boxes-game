import { describe, expect, it } from 'vitest';
import { applyMove, chooseAIMove, createGameState, suggestSafeHintMove } from './index.js';

describe('Dots & Boxes AI and Safe Hint Engine', () => {
  const players = [
    { id: 'p1', name: 'Human', initial: 'H', color: '#2563EB' },
    { id: 'ai', name: 'Bot', initial: 'B', color: '#DC2626', isAI: true },
  ];

  it('immediately closes a 3-sided box on medium/hard and suggests it in hint', () => {
    let state = createGameState({ boxRows: 2, boxCols: 2, variant: 'classic', players });
    // Draw 3 sides of box (0,0)
    state = (applyMove(state, { orientation: 'h', row: 0, col: 0 }) as { ok: true; state: typeof state }).state;
    state = (applyMove(state, { orientation: 'v', row: 0, col: 0 }) as { ok: true; state: typeof state }).state;
    state = (applyMove(state, { orientation: 'h', row: 1, col: 0 }) as { ok: true; state: typeof state }).state;

    const hardMove = chooseAIMove(state, 'hard');
    expect(hardMove).toEqual({ orientation: 'v', row: 0, col: 1 });

    const hintMove = suggestSafeHintMove(state);
    expect(hintMove).toEqual({ orientation: 'v', row: 0, col: 1 });
  });

  it('avoids creating a 3-sided box when safe moves exist', () => {
    let state = createGameState({ boxRows: 2, boxCols: 2, variant: 'classic', players });
    // Draw 2 sides of box (0,0)
    state = (applyMove(state, { orientation: 'h', row: 0, col: 0 }) as { ok: true; state: typeof state }).state;
    state = (applyMove(state, { orientation: 'v', row: 0, col: 0 }) as { ok: true; state: typeof state }).state;

    const hint = suggestSafeHintMove(state);
    expect(hint).not.toBeNull();
    // Should NOT draw the 3rd side of box (0,0): neither h(1,0) nor v(0,1)
    const givesBox00 =
      (hint?.orientation === 'h' && hint.row === 1 && hint.col === 0) ||
      (hint?.orientation === 'v' && hint.row === 0 && hint.col === 1);
    expect(givesBox00).toBe(false);
  });

  it('returns valid moves for easy, medium, and hard on a fresh board', () => {
    const state = createGameState({ boxRows: 3, boxCols: 3, variant: 'classic', players });
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const m = chooseAIMove(state, diff);
      expect(m).not.toBeNull();
      expect(applyMove(state, m!).ok).toBe(true);
    }
  });
});
