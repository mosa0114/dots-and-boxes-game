import {
  chooseAIMove,
  chooseChessAIMove,
  chooseLudoAIMove,
  chooseRummy51AIMove,
  chooseUnoAIMove,
  chooseXOAIMove,
  type AIDifficulty,
  type GameState,
  type LudoState,
  type Rummy51State,
  type UnoState,
  type XOState,
} from '@dots/engine';

type AIWorkerRequest =
  | { kind?: 'dots'; requestId: number; state: GameState; difficulty: AIDifficulty }
  | { kind: 'xo'; requestId: number; state: XOState; difficulty: AIDifficulty }
  | { kind: 'chess'; requestId: number; fen: string; difficulty: AIDifficulty }
  | { kind: 'uno'; requestId: number; state: UnoState; difficulty: AIDifficulty }
  | { kind: 'rummy51'; requestId: number; state: Rummy51State; difficulty: AIDifficulty }
  | { kind: 'ludo'; requestId: number; state: LudoState; difficulty: AIDifficulty };

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  const req = event.data;
  if (req.kind === 'xo') {
    self.postMessage({ requestId: req.requestId, move: chooseXOAIMove(req.state, req.difficulty) });
  } else if (req.kind === 'chess') {
    self.postMessage({ requestId: req.requestId, move: chooseChessAIMove(req.fen, req.difficulty) });
  } else if (req.kind === 'uno') {
    self.postMessage({ requestId: req.requestId, move: chooseUnoAIMove(req.state, req.difficulty) });
  } else if (req.kind === 'rummy51') {
    self.postMessage({
      requestId: req.requestId,
      move: chooseRummy51AIMove(req.state, req.difficulty),
    });
  } else if (req.kind === 'ludo') {
    self.postMessage({
      requestId: req.requestId,
      move: chooseLudoAIMove(req.state, req.difficulty),
    });
  } else {
    self.postMessage({ requestId: req.requestId, move: chooseAIMove(req.state, req.difficulty) });
  }
};
