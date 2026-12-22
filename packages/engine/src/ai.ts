import { applyMove, countBoxSides, getAdjacentBoxes, getAvailableMoves } from './game.js';
import type { AIDifficulty, GameState, Move } from './types.js';

/**
 * Simulates how many consecutive boxes the opponent would immediately capture
 * if we make a non-closing "sacrifice" move that creates a 3-sided box.
 */
function estimateChainGivenAway(state: GameState, sacrificeMove: Move): number {
  const res = applyMove(state, sacrificeMove);
  if (!res.ok) return 999;

  // Simulate greedy chain capture from the resulting board
  const h = res.state.hLines.map((r) => [...r]);
  const v = res.state.vLines.map((r) => [...r]);
  const { boxRows, boxCols } = state;

  let captured = 0;
  let found = true;
  while (found) {
    found = false;
    for (let r = 0; r < boxRows; r++) {
      for (let c = 0; c < boxCols; c++) {
        if (countBoxSides(h, v, r, c) === 3) {
          // Close the 4th side
          if (h[r][c] === null) h[r][c] = 'sim';
          else if (h[r + 1][c] === null) h[r + 1][c] = 'sim';
          else if (v[r][c] === null) v[r][c] = 'sim';
          else if (v[r][c + 1] === null) v[r][c + 1] = 'sim';
          captured++;
          found = true;
        }
      }
    }
  }
  return captured;
}

function moveClosesCount(state: GameState, move: Move): number {
  const adj = getAdjacentBoxes(state.boxRows, state.boxCols, move);
  let count = 0;
  for (const b of adj) {
    if (countBoxSides(state.hLines, state.vLines, b.row, b.col) === 3) {
      count++;
    }
  }
  return count;
}

function isSafeMove(state: GameState, move: Move): boolean {
  const adj = getAdjacentBoxes(state.boxRows, state.boxCols, move);
  for (const b of adj) {
    const sides = countBoxSides(state.hLines, state.vLines, b.row, b.col);
    if (sides >= 2) return false;
  }
  return true;
}

function pickRandom<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * Counts how many boxes are currently capturable in one continuous greedy chain.
 */
function countImmediateChainLength(state: GameState): number {
  const h = state.hLines.map((r) => [...r]);
  const v = state.vLines.map((r) => [...r]);
  const { boxRows, boxCols } = state;
  let captured = 0;
  let found = true;
  while (found) {
    found = false;
    for (let r = 0; r < boxRows; r++) {
      for (let c = 0; c < boxCols; c++) {
        if (countBoxSides(h, v, r, c) === 3) {
          if (h[r][c] === null) h[r][c] = 'sim';
          else if (h[r + 1][c] === null) h[r + 1][c] = 'sim';
          else if (v[r][c] === null) v[r][c] = 'sim';
          else if (v[r][c + 1] === null) v[r][c + 1] = 'sim';
          captured++;
          found = true;
        }
      }
    }
  }
  return captured;
}

function evaluateBoard(state: GameState, aiPlayerId: string): number {
  const aiScore = state.scores[aiPlayerId] ?? 0;
  let maxOpponentScore = 0;
  for (const p of state.players) {
    if (p.id !== aiPlayerId) {
      maxOpponentScore = Math.max(maxOpponentScore, state.scores[p.id] ?? 0);
    }
  }

  let score = (aiScore - maxOpponentScore) * 100;

  if (state.status === 'finished') {
    return score * 10;
  }

  // Factor in boxes ready to be taken by whoever has the current turn
  const currentIsAI = state.players[state.currentPlayerIndex].id === aiPlayerId;
  let threeSided = 0;
  for (let r = 0; r < state.boxRows; r++) {
    for (let c = 0; c < state.boxCols; c++) {
      if (countBoxSides(state.hLines, state.vLines, r, c) === 3) {
        threeSided++;
      }
    }
  }
  score += (currentIsAI ? 1 : -1) * threeSided * 35;

  return score;
}

function orderMoves(state: GameState, moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const ca = moveClosesCount(state, a);
    const cb = moveClosesCount(state, b);
    if (ca !== cb) return cb - ca;
    const sa = isSafeMove(state, a) ? 1 : 0;
    const sb = isSafeMove(state, b) ? 1 : 0;
    return sb - sa;
  });
}

function alphaBeta(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  aiPlayerId: string,
  deadlineMs: number,
): { score: number; move: Move | null } {
  if (depth === 0 || state.status === 'finished' || Date.now() > deadlineMs) {
    return { score: evaluateBoard(state, aiPlayerId), move: null };
  }

  const moves = orderMoves(state, getAvailableMoves(state));
  if (moves.length === 0) {
    return { score: evaluateBoard(state, aiPlayerId), move: null };
  }

  const isMaximizing = state.players[state.currentPlayerIndex].id === aiPlayerId;
  // Cap branching factor on larger grids so search stays fast
  const candidateMoves = moves.length > 14 ? moves.slice(0, 14) : moves;

  let bestMove: Move = candidateMoves[0];
  let bestScore = isMaximizing ? -Infinity : Infinity;

  for (const move of candidateMoves) {
    const res = applyMove(state, move);
    if (!res.ok) continue;

    // Extra turn does not reduce depth as harshly when capturing a chain
    const nextDepth = res.extraTurn && depth > 1 ? depth : depth - 1;
    const child = alphaBeta(res.state, nextDepth, alpha, beta, aiPlayerId, deadlineMs);

    if (isMaximizing) {
      if (child.score > bestScore) {
        bestScore = child.score;
        bestMove = move;
      }
      alpha = Math.max(alpha, bestScore);
      if (beta <= alpha) break;
    } else {
      if (child.score < bestScore) {
        bestScore = child.score;
        bestMove = move;
      }
      beta = Math.min(beta, bestScore);
      if (beta <= alpha) break;
    }
  }

  return { score: bestScore, move: bestMove };
}

export function chooseAIMove(
  state: GameState,
  difficulty: AIDifficulty,
  rng: () => number = Math.random,
): Move | null {
  if (state.status !== 'playing') return null;

  const moves = getAvailableMoves(state);
  if (moves.length === 0) return null;

  const closingMoves = moves.filter((m) => moveClosesCount(state, m) > 0);
  const safeMoves = moves.filter((m) => moveClosesCount(state, m) === 0 && isSafeMove(state, m));

  // EASY: Takes closing moves 75% of the time, otherwise random
  if (difficulty === 'easy') {
    if (closingMoves.length > 0 && rng() < 0.75) {
      return pickRandom(closingMoves, rng);
    }
    return pickRandom(moves, rng);
  }

  // MEDIUM: Always takes boxes (preferring double-boxes), plays safe moves,
  // and if forced to sacrifice, chooses the shortest chain to give away.
  if (difficulty === 'medium') {
    if (closingMoves.length > 0) {
      const doubleClosures = closingMoves.filter((m) => moveClosesCount(state, m) === 2);
      return pickRandom(doubleClosures.length > 0 ? doubleClosures : closingMoves, rng);
    }
    if (safeMoves.length > 0) {
      return pickRandom(safeMoves, rng);
    }
    // Forced sacrifice: minimize chain given away
    let bestSacrifice = moves[0];
    let minChain = Infinity;
    for (const m of moves) {
      const len = estimateChainGivenAway(state, m);
      if (len < minChain) {
        minChain = len;
        bestSacrifice = m;
      }
    }
    return bestSacrifice;
  }

  // HARD: Strategic Chains + Double-Deal awareness + Alpha-Beta search
  const aiPlayerId = state.players[state.currentPlayerIndex].id;

  // 1. If we can take boxes:
  //    Check for Double-Deal tactic when exactly 2 boxes remain in the current chain
  //    and NO safe moves exist on the board (endgame chain-battle phase).
  if (closingMoves.length > 0) {
    const doubleClosures = closingMoves.filter((m) => moveClosesCount(state, m) === 2);
    if (doubleClosures.length > 0) {
      return doubleClosures[0];
    }

    const immediateChain = countImmediateChainLength(state);
    if (immediateChain === 2 && safeMoves.length === 0) {
      // Check if sacrificing these 2 boxes via a double-cross forces opponent to open a bigger chain
      const nonClosingMoves = moves.filter((m) => moveClosesCount(state, m) === 0);
      if (nonClosingMoves.length > 0) {
        // Find a move that gives away ONLY these 2 boxes instead of taking them and opening a 3+ chain
        const afterTakingChain = applyMove(state, closingMoves[0]);
        if (afterTakingChain.ok) {
          const secondClose = getAvailableMoves(afterTakingChain.state).find(
            (m) => moveClosesCount(afterTakingChain.state, m) > 0,
          );
          if (secondClose) {
            const afterBoth = applyMove(afterTakingChain.state, secondClose);
            if (afterBoth.ok && afterBoth.state.status === 'playing') {
              const remainingMoves = getAvailableMoves(afterBoth.state);
              const nextSafe = remainingMoves.filter((m) => isSafeMove(afterBoth.state, m));
              if (nextSafe.length === 0 && remainingMoves.length > 0) {
                let minNextChain = Infinity;
                for (const rm of remainingMoves) {
                  minNextChain = Math.min(minNextChain, estimateChainGivenAway(afterBoth.state, rm));
                }
                // If taking these 2 forces us to hand over 4+ boxes, do the Double-Deal!
                if (minNextChain >= 4) {
                  const doubleDealMove = nonClosingMoves.find(
                    (m) => estimateChainGivenAway(state, m) === 2,
                  );
                  if (doubleDealMove) {
                    return doubleDealMove;
                  }
                }
              }
            }
          }
        }
      }
    }

    return closingMoves[0];
  }

  // 2. If safe moves exist and board is still large, play a smart safe move
  //    (for compact endgames <= 18 moves left, let Alpha-Beta search deeply).
  if (moves.length <= 18) {
    const depth = moves.length <= 10 ? 6 : 4;
    const result = alphaBeta(state, depth, -Infinity, Infinity, aiPlayerId, Date.now() + 180);
    if (result.move) {
      return result.move;
    }
  }

  if (safeMoves.length > 0) {
    // Prefer safe moves that keep opponent's future safe moves low or stay central
    return pickRandom(safeMoves, rng);
  }

  // 3. No safe moves left: pick the sacrifice that gives away the fewest boxes
  let bestMoves: Move[] = [];
  let minChain = Infinity;
  for (const m of moves) {
    const len = estimateChainGivenAway(state, m);
    if (len < minChain) {
      minChain = len;
      bestMoves = [m];
    } else if (len === minChain) {
      bestMoves.push(m);
    }
  }
  return pickRandom(bestMoves, rng);
}

/**
 * Beginner-friendly hint helper:
 * 1. Closes a box (prefers double-box) if one is immediately available.
 * 2. Otherwise suggests a safe move that does NOT give away a 3-sided box.
 * 3. If forced to sacrifice, picks the edge that gives away the shortest chain.
 */
export function suggestSafeHintMove(state: GameState): Move | null {
  if (state.status !== 'playing') return null;
  const moves = getAvailableMoves(state);
  if (moves.length === 0) return null;

  const closingMoves = moves.filter((m) => moveClosesCount(state, m) > 0);
  if (closingMoves.length > 0) {
    const dbl = closingMoves.find((m) => moveClosesCount(state, m) === 2);
    return dbl ?? closingMoves[0];
  }

  const safeMoves = moves.filter((m) => isSafeMove(state, m));
  if (safeMoves.length > 0) {
    return safeMoves[0];
  }

  let bestSacrifice = moves[0];
  let minChain = Infinity;
  for (const m of moves) {
    const len = estimateChainGivenAway(state, m);
    if (len < minChain) {
      minChain = len;
      bestSacrifice = m;
    }
  }
  return bestSacrifice;
}
