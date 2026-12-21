import {
  chooseAIMove,
  chooseChessAIMove,
  chooseXOAIMove,
  type AIDifficulty,
  type GameState,
  type XOState,
} from '@dots/engine';

type AIWorkerRequest =
  | {
      kind?: 'dots';
      requestId: number;
      state: GameState;
      difficulty: AIDifficulty;
    }
  | {
      kind: 'xo';
      requestId: number;
      state: XOState;
      difficulty: AIDifficulty;
    }
  | {
      kind: 'chess';
      requestId: number;
      fen: string;
      difficulty: AIDifficulty;
    };

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  const req = event.data;
  if (req.kind === 'xo') {
    const move = chooseXOAIMove(req.state, req.difficulty);
    self.postMessage({ requestId: req.requestId, move });
  } else if (req.kind === 'chess') {
    const move = chooseChessAIMove(req.fen, req.difficulty);
    self.postMessage({ requestId: req.requestId, move });
  } else {
    const move = chooseAIMove(req.state, req.difficulty);
    self.postMessage({ requestId: req.requestId, move });
  }
};
