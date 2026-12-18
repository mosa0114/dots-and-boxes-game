import { chooseAIMove, type AIDifficulty, type GameState } from '@dots/engine';

interface AIWorkerRequest {
  requestId: number;
  state: GameState;
  difficulty: AIDifficulty;
}

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  const { requestId, state, difficulty } = event.data;
  const move = chooseAIMove(state, difficulty);
  self.postMessage({ requestId, move });
};
