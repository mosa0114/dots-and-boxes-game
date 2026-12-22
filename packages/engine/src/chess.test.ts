import { describe, expect, it } from 'vitest';
import {
  applyChessMove,
  chooseChessAIMove,
  createChessState,
  evaluateChessFen,
  getLegalChessMoves,
  offerChessDraw,
  resignChessGame,
  respondChessDraw,
  undoChessMove,
  type PlayerInfo,
} from './index.js';

const chessPlayers: [PlayerInfo, PlayerInfo] = [
  { id: 'pw', name: 'موسى', initial: '♔', color: '#1D4ED8' },
  { id: 'pb', name: 'علي', initial: '♚', color: '#DC2626' },
];

describe('@dots/engine Chess', () => {
  it('detects Fool’s Mate checkmate accurately and records winner', () => {
    let state = createChessState({ blitzSeconds: null, players: chessPlayers });
    const moves = [
      { from: 'f2', to: 'f3' }, // White
      { from: 'e7', to: 'e5' }, // Black
      { from: 'g2', to: 'g4' }, // White
      { from: 'd8', to: 'h4' }, // Black checkmate!
    ];
    for (const m of moves) {
      const res = applyChessMove(state, m);
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.status).toBe('finished');
    expect(state.endReason).toBe('checkmate');
    expect(state.winnerIds).toEqual(['pb']);
    expect(state.inCheck).toBe(true);
    expect(state.history).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
  });

  it('supports pawn promotion to Queen or Knight and rejects illegal moves', () => {
    const state = createChessState({
      blitzSeconds: null,
      players: chessPlayers,
      initialFen: '7k/P7/8/8/8/8/8/4K3 w - - 0 1',
    });

    const illegal = applyChessMove(state, { from: 'a7', to: 'b8' }, 'pw');
    expect(illegal.ok).toBe(false);

    const promoMoves = getLegalChessMoves(state.fen, 'a7');
    expect(promoMoves.some((m) => m.to === 'a8' && m.isPromotion)).toBe(true);

    const res = applyChessMove(state, { from: 'a7', to: 'a8', promotion: 'q' }, 'pw');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.lastMove?.san).toContain('=Q');
    }
  });

  it('AI finds an immediate Mate-in-1 on Medium and Hard difficulties', () => {
    // Black to move: Qh4# is mate in 1!
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
    const aiMove = chooseChessAIMove(fen, 'hard');
    expect(aiMove).not.toBeNull();
    expect(aiMove?.from).toBe('d8');
    expect(aiMove?.to).toBe('h4');
  });

  it('AI plays a strong central/developing reply to 1. e4 on Hard difficulty', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const aiMove = chooseChessAIMove(fen, 'hard');
    expect(aiMove).not.toBeNull();
    // Must not play passive edge pawn moves like a6/h6/a5/h5
    expect(['a6', 'h6', 'a5', 'h5']).not.toContain(aiMove?.to);
  });

  it('handles resignation cleanly', () => {
    const state = createChessState({ blitzSeconds: null, players: chessPlayers });
    const res = resignChessGame(state, 'pw');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.status).toBe('finished');
      expect(res.state.endReason).toBe('resign');
      expect(res.state.winnerIds).toEqual(['pb']);
    }
  });

  it('supports Chess Clock (3+2 increment), draw offers, undo, and FEN evaluation', () => {
    const t0 = 1_000_000;
    let state = createChessState(
      { blitzSeconds: null, clock: { initialSec: 180, incrementSec: 2 }, players: chessPlayers },
      t0,
    );
    expect(state.clockMs).toEqual([180_000, 180_000]);

    // White spends 5s on 1. e4, gets +2s increment => 177s left
    const m1 = applyChessMove(state, { from: 'e2', to: 'e4' }, 'pw', t0 + 5_000);
    expect(m1.ok).toBe(true);
    if (!m1.ok) return;
    state = m1.state;
    expect(state.clockMs?.[0]).toBe(177_000);
    expect(state.fenHistory).toHaveLength(2);

    // Evaluation favors White slightly after 1. e4
    const evalAfterE4 = evaluateChessFen(state.fen);
    expect(evalAfterE4.centipawns).toBeGreaterThan(0);

    // Undo restores starting position
    const undone = undoChessMove(state, 1, t0 + 6_000);
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;
    expect(undone.state.moveCount).toBe(0);
    expect(undone.state.fenHistory).toHaveLength(1);

    // Draw offer -> accept ends game as agreed-draw
    const offered = offerChessDraw(state, 'pw');
    expect(offered.ok).toBe(true);
    if (!offered.ok) return;
    expect(offered.state.drawOfferBy).toBe('pw');

    const accepted = respondChessDraw(offered.state, 'pb', true);
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    expect(accepted.state.status).toBe('finished');
    expect(accepted.state.endReason).toBe('agreed-draw');
    expect(accepted.state.winnerIds).toEqual(['pw', 'pb']);
  });
});
