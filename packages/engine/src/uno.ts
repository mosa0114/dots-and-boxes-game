import type { AIDifficulty, PlayerInfo } from './types.js';

export type UnoColor = 'red' | 'blue' | 'green' | 'yellow';
export type UnoCardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoColor | 'wild';
  value: UnoCardValue;
}

export interface UnoConfig {
  players: PlayerInfo[];
  allowStacking?: boolean;
}

export interface UnoWild4Challenge {
  offenderId: string;
  targetId: string;
  previousColor: UnoColor;
  offenderHadMatchingColor: boolean;
}

export interface UnoLastAction {
  playerId: string;
  type:
    | 'play'
    | 'draw'
    | 'pass'
    | 'uno-call'
    | 'uno-catch'
    | 'challenge-guilty'
    | 'challenge-innocent'
    | 'accept-draw';
  card?: UnoCard;
  chosenColor?: UnoColor;
  targetPlayerId?: string;
  drawAmount?: number;
  /** When stacking +2/+4 on top of an existing penalty, stores the new accumulated draw total */
  stackedTotal?: number;
}

export interface UnoState {
  players: PlayerInfo[];
  hands: Record<string, UnoCard[]>;
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: UnoColor;
  direction: 1 | -1;
  currentPlayerIndex: number;
  pendingDrawCount: number;
  pendingDrawType: 'draw2' | 'wild4' | null;
  pendingWild4Challenge: UnoWild4Challenge | null;
  /** When player draws 1 card and it is immediately playable, they may play it or pass */
  drawnPlayableCardId: string | null;
  unoCalledBy: Record<string, boolean>;
  /** Player who just dropped to 1 card without pressing UNO! and can be caught for +2 */
  vulnerableUnoPlayerId: string | null;
  allowStacking: boolean;
  moveCount: number;
  lastAction: UnoLastAction | null;
  status: 'playing' | 'finished';
  winnerIds: string[];
  /** Official Mattel round points scored by winner from opponents' remaining hands */
  roundPoints: number;
}

export type UnoActionResult =
  | { ok: true; state: UnoState }
  | { ok: false; error: string };

export const UNO_COLORS: UnoColor[] = ['red', 'blue', 'green', 'yellow'];

export function getUnoCardPoints(card: UnoCard): number {
  if (card.value === 'wild' || card.value === 'wild4') return 50;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') return 20;
  return Number(card.value) || 0;
}

/** Standard official 108-card Mattel UNO deck */
export function createUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let seq = 1;
  for (const color of UNO_COLORS) {
    deck.push({ id: `u${seq++}_${color}_0`, color, value: '0' });
    const doubled: UnoCardValue[] = [
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      'skip',
      'reverse',
      'draw2',
    ];
    for (const val of doubled) {
      deck.push({ id: `u${seq++}_${color}_${val}_a`, color, value: val });
      deck.push({ id: `u${seq++}_${color}_${val}_b`, color, value: val });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u${seq++}_wild_${i}`, color: 'wild', value: 'wild' });
    deck.push({ id: `u${seq++}_wild4_${i}`, color: 'wild', value: 'wild4' });
  }
  return deck;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function nextIndex(current: number, direction: 1 | -1, total: number, steps = 1): number {
  return (((current + direction * steps) % total) + total) % total;
}

function drawFromPiles(
  drawPile: UnoCard[],
  discardPile: UnoCard[],
  count: number,
  rng: () => number,
): { drawn: UnoCard[]; drawPile: UnoCard[]; discardPile: UnoCard[] } {
  let dPile = [...drawPile];
  let disc = [...discardPile];
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i++) {
    if (dPile.length === 0) {
      if (disc.length <= 1) break;
      const top = disc[disc.length - 1];
      const recycled = shuffle(disc.slice(0, -1), rng);
      dPile = recycled;
      disc = [top];
    }
    const card = dPile.pop();
    if (card) drawn.push(card);
  }
  return { drawn, drawPile: dPile, discardPile: disc };
}

export function createUnoState(config: UnoConfig, rng: () => number = Math.random): UnoState {
  if (config.players.length < 2 || config.players.length > 4) {
    throw new Error('UNO requires 2 to 4 players.');
  }

  const deck = shuffle(createUnoDeck(), rng);
  const hands: Record<string, UnoCard[]> = {};
  const unoCalledBy: Record<string, boolean> = {};

  for (const p of config.players) {
    hands[p.id] = deck.splice(0, 7);
    unoCalledBy[p.id] = false;
  }

  // Flip first number card as initial discard so Round 1 starts cleanly
  let startIdx = deck.findIndex((c) => c.color !== 'wild' && /^[0-9]$/.test(c.value));
  if (startIdx === -1) startIdx = 0;
  const [firstCard] = deck.splice(startIdx, 1);
  const activeColor: UnoColor =
    firstCard.color === 'wild' ? UNO_COLORS[Math.floor(rng() * 4)] : firstCard.color;

  return {
    players: config.players.map((p) => ({ ...p })),
    hands,
    drawPile: deck,
    discardPile: [firstCard],
    activeColor,
    direction: 1,
    currentPlayerIndex: 0,
    pendingDrawCount: 0,
    pendingDrawType: null,
    pendingWild4Challenge: null,
    drawnPlayableCardId: null,
    unoCalledBy,
    vulnerableUnoPlayerId: null,
    allowStacking: config.allowStacking ?? true,
    moveCount: 0,
    lastAction: null,
    status: 'playing',
    winnerIds: [],
    roundPoints: 0,
  };
}

export function canPlayUnoCard(state: UnoState, playerId: string, card: UnoCard): boolean {
  if (state.status !== 'playing') return false;
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return false;

  // If player just drew a playable card, they must play THAT card or pass
  if (state.drawnPlayableCardId && card.id !== state.drawnPlayableCardId) {
    return false;
  }

  // If a draw penalty is active:
  if (state.pendingDrawCount > 0) {
    if (!state.allowStacking) return false;
    if (state.pendingDrawType === 'draw2') {
      return card.value === 'draw2' || card.value === 'wild4';
    }
    if (state.pendingDrawType === 'wild4') {
      return card.value === 'wild4';
    }
    return false;
  }

  if (card.color === 'wild') return true;
  if (card.color === state.activeColor) return true;
  const top = state.discardPile[state.discardPile.length - 1];
  if (top && card.value === top.value) return true;
  return false;
}

export function playUnoCard(
  state: UnoState,
  playerId: string,
  cardId: string,
  chosenColor?: UnoColor,
): UnoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };

  const hand = state.hands[playerId] ?? [];
  const cardIdx = hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return { ok: false, error: 'CARD_NOT_IN_HAND' };
  const card = hand[cardIdx];

  if (!canPlayUnoCard(state, playerId, card)) {
    return { ok: false, error: 'ILLEGAL_CARD' };
  }

  if (card.color === 'wild' && (!chosenColor || !UNO_COLORS.includes(chosenColor))) {
    return { ok: false, error: 'COLOR_REQUIRED' };
  }

  const prevColor = state.activeColor;
  const hadMatchingColor = hand.some((c) => c.id !== card.id && c.color === prevColor);

  const nextHand = hand.filter((_, i) => i !== cardIdx);
  const nextHands = { ...state.hands, [playerId]: nextHand };
  const nextDiscard = [...state.discardPile, card];
  const nextColor: UnoColor = card.color === 'wild' ? chosenColor! : card.color;

  // Check immediate win!
  if (nextHand.length === 0) {
    let roundPoints = 0;
    for (const p of state.players) {
      if (p.id === playerId) continue;
      for (const c of nextHands[p.id] ?? []) {
        roundPoints += getUnoCardPoints(c);
      }
    }
    return {
      ok: true,
      state: {
        ...state,
        hands: nextHands,
        discardPile: nextDiscard,
        activeColor: nextColor,
        pendingDrawCount: 0,
        pendingDrawType: null,
        pendingWild4Challenge: null,
        drawnPlayableCardId: null,
        vulnerableUnoPlayerId: null,
        moveCount: state.moveCount + 1,
        lastAction: { playerId, type: 'play', card, chosenColor },
        status: 'finished',
        winnerIds: [playerId],
        roundPoints,
      },
    };
  }

  // UNO vulnerability check when dropping to 1 card
  const nextUnoCalled = { ...state.unoCalledBy };
  let vulnerableUnoPlayerId: string | null = null;
  if (nextHand.length === 1) {
    if (!nextUnoCalled[playerId]) {
      vulnerableUnoPlayerId = playerId;
    }
  } else {
    nextUnoCalled[playerId] = false;
  }

  let nextDirection = state.direction;
  let steps = 1;
  let nextPendingCount = state.pendingDrawCount;
  let nextPendingType = state.pendingDrawType;
  let nextChallenge: UnoWild4Challenge | null = null;

  if (card.value === 'reverse') {
    if (state.players.length === 2) {
      // Official Mattel 2-player rule: Reverse acts as Skip!
      steps = 2;
    } else {
      nextDirection = (state.direction * -1) as 1 | -1;
    }
  } else if (card.value === 'skip') {
    steps = 2;
  } else if (card.value === 'draw2') {
    nextPendingCount = state.pendingDrawCount + 2;
    nextPendingType = 'draw2';
    nextChallenge = null;
  } else if (card.value === 'wild4') {
    nextPendingCount = state.pendingDrawCount + 4;
    nextPendingType = 'wild4';
    const targetIdx = nextIndex(state.currentPlayerIndex, nextDirection, state.players.length, 1);
    const targetPlayer = state.players[targetIdx];
    // Challenge is available when not stacking on top of an existing penalty
    if (state.pendingDrawCount === 0) {
      nextChallenge = {
        offenderId: playerId,
        targetId: targetPlayer.id,
        previousColor: prevColor,
        offenderHadMatchingColor: hadMatchingColor,
      };
    }
  }

  const wasStacking =
    state.pendingDrawCount > 0 && (card.value === 'draw2' || card.value === 'wild4');

  const nextIdx = nextIndex(state.currentPlayerIndex, nextDirection, state.players.length, steps);

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      discardPile: nextDiscard,
      activeColor: nextColor,
      direction: nextDirection,
      currentPlayerIndex: nextIdx,
      pendingDrawCount: nextPendingCount,
      pendingDrawType: nextPendingType,
      pendingWild4Challenge: nextChallenge,
      drawnPlayableCardId: null,
      unoCalledBy: nextUnoCalled,
      vulnerableUnoPlayerId,
      moveCount: state.moveCount + 1,
      lastAction: {
        playerId,
        type: 'play',
        card,
        chosenColor,
        stackedTotal: wasStacking ? nextPendingCount : undefined,
      },
    },
  };
}

export function drawUnoCard(
  state: UnoState,
  playerId: string,
  rng: () => number = Math.random,
): UnoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.drawnPlayableCardId) return { ok: false, error: 'MUST_PLAY_OR_PASS' };

  const count = state.pendingDrawCount > 0 ? state.pendingDrawCount : 1;
  const { drawn, drawPile, discardPile } = drawFromPiles(
    state.drawPile,
    state.discardPile,
    count,
    rng,
  );

  const nextHand = [...(state.hands[playerId] ?? []), ...drawn];
  const nextHands = { ...state.hands, [playerId]: nextHand };
  const nextUnoCalled = { ...state.unoCalledBy, [playerId]: false };

  // Accepting a pending draw penalty (+2/+4/stacked) ends the player's turn
  if (state.pendingDrawCount > 0) {
    return {
      ok: true,
      state: {
        ...state,
        hands: nextHands,
        drawPile,
        discardPile,
        currentPlayerIndex: nextIndex(
          state.currentPlayerIndex,
          state.direction,
          state.players.length,
          1,
        ),
        pendingDrawCount: 0,
        pendingDrawType: null,
        pendingWild4Challenge: null,
        drawnPlayableCardId: null,
        unoCalledBy: nextUnoCalled,
        vulnerableUnoPlayerId: null,
        moveCount: state.moveCount + 1,
        lastAction: { playerId, type: 'accept-draw', drawAmount: drawn.length },
      },
    };
  }

  // Normal 1-card draw: if the drawn card is immediately playable, allow Play or Pass!
  const drawnCard = drawn[0];
  const probeState: UnoState = {
    ...state,
    hands: nextHands,
    drawPile,
    discardPile,
    drawnPlayableCardId: null,
  };
  const isPlayable = Boolean(drawnCard && canPlayUnoCard(probeState, playerId, drawnCard));

  if (isPlayable && drawnCard) {
    return {
      ok: true,
      state: {
        ...probeState,
        drawnPlayableCardId: drawnCard.id,
        unoCalledBy: nextUnoCalled,
        vulnerableUnoPlayerId: null,
        moveCount: state.moveCount + 1,
        lastAction: { playerId, type: 'draw', drawAmount: 1 },
      },
    };
  }

  return {
    ok: true,
    state: {
      ...probeState,
      currentPlayerIndex: nextIndex(
        state.currentPlayerIndex,
        state.direction,
        state.players.length,
        1,
      ),
      drawnPlayableCardId: null,
      unoCalledBy: nextUnoCalled,
      vulnerableUnoPlayerId: null,
      moveCount: state.moveCount + 1,
      lastAction: { playerId, type: 'draw', drawAmount: drawn.length },
    },
  };
}

export function passAfterUnoDraw(state: UnoState, playerId: string): UnoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId || !state.drawnPlayableCardId) {
    return { ok: false, error: 'CANNOT_PASS' };
  }
  return {
    ok: true,
    state: {
      ...state,
      currentPlayerIndex: nextIndex(
        state.currentPlayerIndex,
        state.direction,
        state.players.length,
        1,
      ),
      drawnPlayableCardId: null,
      moveCount: state.moveCount + 1,
      lastAction: { playerId, type: 'pass' },
    },
  };
}

export function callUno(state: UnoState, playerId: string): UnoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const hand = state.hands[playerId] ?? [];
  if (hand.length > 2) return { ok: false, error: 'TOO_MANY_CARDS_FOR_UNO' };
  return {
    ok: true,
    state: {
      ...state,
      unoCalledBy: { ...state.unoCalledBy, [playerId]: true },
      vulnerableUnoPlayerId:
        state.vulnerableUnoPlayerId === playerId ? null : state.vulnerableUnoPlayerId,
      lastAction: { playerId, type: 'uno-call' },
    },
  };
}

export function catchUnoPlayer(
  state: UnoState,
  catcherId: string,
  rng: () => number = Math.random,
): UnoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const targetId = state.vulnerableUnoPlayerId;
  if (!targetId || targetId === catcherId) return { ok: false, error: 'NOBODY_TO_CATCH' };

  const { drawn, drawPile, discardPile } = drawFromPiles(state.drawPile, state.discardPile, 2, rng);
  const nextHands = {
    ...state.hands,
    [targetId]: [...(state.hands[targetId] ?? []), ...drawn],
  };

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      drawPile,
      discardPile,
      unoCalledBy: { ...state.unoCalledBy, [targetId]: false },
      vulnerableUnoPlayerId: null,
      moveCount: state.moveCount + 1,
      lastAction: {
        playerId: catcherId,
        type: 'uno-catch',
        targetPlayerId: targetId,
        drawAmount: drawn.length,
      },
    },
  };
}

export function challengeUnoWild4(
  state: UnoState,
  challengerId: string,
  doChallenge: boolean,
  rng: () => number = Math.random,
): UnoActionResult {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const ch = state.pendingWild4Challenge;
  if (!ch || ch.targetId !== challengerId) return { ok: false, error: 'NO_CHALLENGE_PENDING' };

  if (!doChallenge) {
    return drawUnoCard(state, challengerId, rng);
  }

  if (ch.offenderHadMatchingColor) {
    // Offender was GUILTY! Offender draws 4 cards, challenger keeps their turn!
    const { drawn, drawPile, discardPile } = drawFromPiles(
      state.drawPile,
      state.discardPile,
      4,
      rng,
    );
    const nextHands = {
      ...state.hands,
      [ch.offenderId]: [...(state.hands[ch.offenderId] ?? []), ...drawn],
    };
    return {
      ok: true,
      state: {
        ...state,
        hands: nextHands,
        drawPile,
        discardPile,
        pendingDrawCount: 0,
        pendingDrawType: null,
        pendingWild4Challenge: null,
        unoCalledBy: { ...state.unoCalledBy, [ch.offenderId]: false },
        vulnerableUnoPlayerId:
          state.vulnerableUnoPlayerId === ch.offenderId ? null : state.vulnerableUnoPlayerId,
        moveCount: state.moveCount + 1,
        lastAction: {
          playerId: challengerId,
          type: 'challenge-guilty',
          targetPlayerId: ch.offenderId,
          drawAmount: drawn.length,
        },
      },
    };
  }

  // Offender was INNOCENT! Challenger draws 6 cards (4 + 2 penalty) and loses turn!
  const penaltyCount = state.pendingDrawCount + 2;
  const { drawn, drawPile, discardPile } = drawFromPiles(
    state.drawPile,
    state.discardPile,
    penaltyCount,
    rng,
  );
  const nextHands = {
    ...state.hands,
    [challengerId]: [...(state.hands[challengerId] ?? []), ...drawn],
  };
  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      drawPile,
      discardPile,
      currentPlayerIndex: nextIndex(
        state.currentPlayerIndex,
        state.direction,
        state.players.length,
        1,
      ),
      pendingDrawCount: 0,
      pendingDrawType: null,
      pendingWild4Challenge: null,
      unoCalledBy: { ...state.unoCalledBy, [challengerId]: false },
      moveCount: state.moveCount + 1,
      lastAction: {
        playerId: challengerId,
        type: 'challenge-innocent',
        targetPlayerId: challengerId,
        drawAmount: drawn.length,
      },
    },
  };
}

export type UnoAIDecision =
  | { kind: 'play'; cardId: string; chosenColor?: UnoColor; shouldCallUno?: boolean }
  | { kind: 'draw' }
  | { kind: 'pass' }
  | { kind: 'challenge'; acceptChallenge: boolean }
  | { kind: 'catch' };

export function chooseUnoAIMove(
  state: UnoState,
  difficulty: AIDifficulty,
  rng: () => number = Math.random,
): UnoAIDecision | null {
  if (state.status !== 'playing') return null;
  const ai = state.players[state.currentPlayerIndex];
  if (!ai) return null;

  // Catch an opponent who forgot to call UNO!
  if (state.vulnerableUnoPlayerId && state.vulnerableUnoPlayerId !== ai.id) {
    const catchChance = difficulty === 'easy' ? 0.3 : difficulty === 'medium' ? 0.7 : 0.95;
    if (rng() < catchChance) return { kind: 'catch' };
  }

  // Handle pending Wild +4 challenge
  if (state.pendingWild4Challenge && state.pendingWild4Challenge.targetId === ai.id) {
    if (state.allowStacking) {
      const aiHand = state.hands[ai.id] ?? [];
      const stackable = aiHand.find((c) => canPlayUnoCard(state, ai.id, c));
      if (stackable) {
        return {
          kind: 'play',
          cardId: stackable.id,
          chosenColor: pickBestUnoColor(
            aiHand.filter((c) => c.id !== stackable.id),
            rng,
          ),
          shouldCallUno: aiHand.length === 2,
        };
      }
    }
    const offenderCards = (state.hands[state.pendingWild4Challenge.offenderId] ?? []).length;
    const challengeProb = offenderCards >= 5 ? 0.45 : 0.2;
    return { kind: 'challenge', acceptChallenge: rng() < challengeProb };
  }

  // If AI already drew a playable card, play it right away!
  if (state.drawnPlayableCardId) {
    const card = (state.hands[ai.id] ?? []).find((c) => c.id === state.drawnPlayableCardId);
    if (card) {
      return {
        kind: 'play',
        cardId: card.id,
        chosenColor: card.color === 'wild' ? pickBestUnoColor(state.hands[ai.id] ?? [], rng) : undefined,
        shouldCallUno: (state.hands[ai.id] ?? []).length === 2,
      };
    }
    return { kind: 'pass' };
  }

  const hand = state.hands[ai.id] ?? [];
  const playable = hand.filter((c) => canPlayUnoCard(state, ai.id, c));
  if (playable.length === 0) return { kind: 'draw' };

  const shouldCallUno =
    hand.length === 2 && (difficulty === 'hard' ? true : difficulty === 'medium' ? rng() < 0.85 : rng() < 0.55);

  if (difficulty === 'easy') {
    const pick = playable[Math.floor(rng() * playable.length)];
    return {
      kind: 'play',
      cardId: pick.id,
      chosenColor: pick.color === 'wild' ? pickBestUnoColor(hand, rng) : undefined,
      shouldCallUno,
    };
  }

  // Medium / Hard: prefer saving wilds, play high-point or action cards when opponent is low on cards
  const nextP = state.players[nextIndex(state.currentPlayerIndex, state.direction, state.players.length, 1)];
  const nextHandCount = (state.hands[nextP.id] ?? []).length;

  const scored = [...playable].sort((a, b) => {
    const sa = scoreCardForAI(a, nextHandCount);
    const sb = scoreCardForAI(b, nextHandCount);
    return sb - sa;
  });

  const best = scored[0];
  return {
    kind: 'play',
    cardId: best.id,
    chosenColor: best.color === 'wild' ? pickBestUnoColor(hand.filter((c) => c.id !== best.id), rng) : undefined,
    shouldCallUno,
  };
}

function scoreCardForAI(card: UnoCard, nextOppCount: number): number {
  if (card.value === 'wild4') return nextOppCount <= 2 ? 95 : 5;
  if (card.value === 'wild') return nextOppCount <= 2 ? 40 : 10;
  if (card.value === 'draw2') return nextOppCount <= 2 ? 90 : 55;
  if (card.value === 'skip' || card.value === 'reverse') return nextOppCount <= 2 ? 85 : 50;
  return 20 + (Number(card.value) || 0);
}

function pickBestUnoColor(hand: UnoCard[], rng: () => number): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  for (const c of hand) {
    if (c.color !== 'wild') counts[c.color]++;
  }
  let best: UnoColor = UNO_COLORS[Math.floor(rng() * 4)];
  let max = -1;
  for (const col of UNO_COLORS) {
    if (counts[col] > max) {
      max = counts[col];
      best = col;
    }
  }
  return best;
}
