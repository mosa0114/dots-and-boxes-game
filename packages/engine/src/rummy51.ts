import type { AIDifficulty, PlayerInfo } from './types.js';

export type RummySuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
/** 1 = Ace, 2..10 = number, 11 = J, 12 = Q, 13 = K, 0 = Joker */
export type RummyRank = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface RummyCard {
  id: string;
  suit: RummySuit | 'joker';
  rank: RummyRank;
  deckIndex: 0 | 1;
}

export interface RummyTableMeld {
  id: string;
  ownerId: string;
  type: 'run' | 'set';
  cards: RummyCard[];
  suit?: RummySuit;
  rank?: RummyRank;
  /** For runs: resolved rank (1..14, where 14 = Ace high) of each card position */
  resolvedRanks?: number[];
}

export interface Rummy51Config {
  players: PlayerInfo[];
}

export interface Rummy51State {
  players: PlayerInfo[];
  hands: Record<string, RummyCard[]>;
  drawPile: RummyCard[];
  discardPile: RummyCard[];
  tableMelds: RummyTableMeld[];
  hasOpened: Record<string, boolean>;
  currentPlayerIndex: number;
  turnPhase: 'draw' | 'play';
  drawnFromDiscardId: string | null;
  meldedBeforeThisTurn: boolean;
  moveCount: number;
  lastAction: {
    playerId: string;
    type: 'draw-stock' | 'draw-discard' | 'meld' | 'layoff' | 'swap-joker' | 'discard';
    points?: number;
    wasHand?: boolean;
  } | null;
  status: 'playing' | 'finished';
  winnerIds: string[];
  wasHand: boolean;
  /** Round points: winner gets negative bonus (-30 Hand / -10 normal), losers get remaining deadwood penalty */
  roundScores: Record<string, number>;
}

export type Rummy51Result =
  | { ok: true; state: Rummy51State }
  | { ok: false; error: string };

export const RUMMY_SUITS: RummySuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export function getRummyCardDeadwoodPoints(card: RummyCard): number {
  if (card.suit === 'joker') return 25;
  if (card.rank === 1) return 11;
  if (card.rank >= 10) return 10;
  return card.rank;
}

function getRankMeldPoints(rank: number): number {
  if (rank === 1 || rank === 14) return rank === 14 ? 11 : 1;
  if (rank >= 10) return 10;
  return rank;
}

/** Authentic 106-card Rummy 51 deck: 2 standard 52-card decks + 2 Jokers */
export function createRummy51Deck(): RummyCard[] {
  const deck: RummyCard[] = [];
  for (const deckIndex of [0, 1] as const) {
    for (const suit of RUMMY_SUITS) {
      for (let r = 1; r <= 13; r++) {
        deck.push({
          id: `r_${deckIndex}_${suit}_${r}`,
          suit,
          rank: r as RummyRank,
          deckIndex,
        });
      }
    }
    deck.push({
      id: `r_${deckIndex}_joker`,
      suit: 'joker',
      rank: 0,
      deckIndex,
    });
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

export type MeldValidation =
  | {
      valid: true;
      type: 'run' | 'set';
      points: number;
      orderedCards: RummyCard[];
      suit?: RummySuit;
      rank?: RummyRank;
      resolvedRanks?: number[];
    }
  | { valid: false; error: string };

function tryBuildRun(cards: RummyCard[], aceHigh: boolean): MeldValidation | null {
  const jokers = cards.filter((c) => c.suit === 'joker');
  const naturals = cards.filter((c) => c.suit !== 'joker');
  if (naturals.length === 0) return null;

  const suit = naturals[0].suit as RummySuit;
  if (!naturals.every((c) => c.suit === suit)) return null;

  const mapped = naturals.map((c) => ({
    card: c,
    val: c.rank === 1 && aceHigh ? 14 : c.rank,
  }));
  mapped.sort((a, b) => a.val - b.val);

  // Reject duplicate ranks in a run
  for (let i = 1; i < mapped.length; i++) {
    if (mapped[i].val === mapped[i - 1].val) return null;
  }

  // Count internal gaps
  let gapsNeeded = 0;
  for (let i = 1; i < mapped.length; i++) {
    gapsNeeded += mapped[i].val - mapped[i - 1].val - 1;
  }
  if (gapsNeeded > jokers.length) return null;

  let leftoverJokers = jokers.length - gapsNeeded;
  let minVal = mapped[0].val;
  let maxVal = mapped[mapped.length - 1].val;

  // Prefer extending upward (higher points for 51 opening!) up to 14 (Ace high) or 13 (Ace low)
  const upperCap = aceHigh ? 14 : 13;
  const lowerCap = aceHigh ? 2 : 1;

  while (leftoverJokers > 0 && maxVal < upperCap) {
    maxVal++;
    leftoverJokers--;
  }
  while (leftoverJokers > 0 && minVal > lowerCap) {
    minVal--;
    leftoverJokers--;
  }
  if (leftoverJokers > 0) return null;

  const natByVal = new Map<number, RummyCard>(mapped.map((m) => [m.val, m.card]));
  const orderedCards: RummyCard[] = [];
  const resolvedRanks: number[] = [];
  let jokerCursor = 0;
  let points = 0;

  for (let v = minVal; v <= maxVal; v++) {
    const nat = natByVal.get(v);
    if (nat) {
      orderedCards.push(nat);
    } else {
      orderedCards.push(jokers[jokerCursor++]);
    }
    resolvedRanks.push(v);
    points += getRankMeldPoints(v);
  }

  return {
    valid: true,
    type: 'run',
    points,
    orderedCards,
    suit,
    resolvedRanks,
  };
}

/** Validates whether a group of 3+ cards forms a legal Rummy 51 Run or Set and computes exact points */
export function validateRummyMeld(cards: RummyCard[]): MeldValidation {
  if (cards.length < 3) return { valid: false, error: 'MIN_3_CARDS' };
  const jokers = cards.filter((c) => c.suit === 'joker');
  const naturals = cards.filter((c) => c.suit !== 'joker');
  if (naturals.length === 0) return { valid: false, error: 'NEED_NATURAL_CARD' };
  // Standard rule: at most as many jokers as natural cards (no all-joker melds)
  if (jokers.length > naturals.length) return { valid: false, error: 'TOO_MANY_JOKERS' };

  // 1. Check Set (3 or 4 cards of same rank, distinct suits)
  if (cards.length <= 4) {
    const rank = naturals[0].rank;
    const sameRank = naturals.every((c) => c.rank === rank);
    const suits = new Set(naturals.map((c) => c.suit));
    if (sameRank && suits.size === naturals.length) {
      const unitPts = rank === 1 ? 11 : rank >= 10 ? 10 : rank;
      const orderedCards = [...naturals, ...jokers];
      return {
        valid: true,
        type: 'set',
        points: unitPts * cards.length,
        orderedCards,
        rank,
      };
    }
  }

  // 2. Check Run (3+ consecutive same-suit cards, Ace-high OR Ace-low — pick higher points if both valid)
  const highRun = tryBuildRun(cards, true);
  const lowRun = tryBuildRun(cards, false);
  if (highRun?.valid && lowRun?.valid) {
    return highRun.points >= lowRun.points ? highRun : lowRun;
  }
  if (highRun?.valid) return highRun;
  if (lowRun?.valid) return lowRun;

  return { valid: false, error: 'INVALID_MELD' };
}

export function createRummy51State(
  config: Rummy51Config,
  rng: () => number = Math.random,
): Rummy51State {
  if (config.players.length < 2 || config.players.length > 4) {
    throw new Error('Rummy 51 requires 2 to 4 players.');
  }

  const deck = shuffle(createRummy51Deck(), rng);
  const hands: Record<string, RummyCard[]> = {};
  const hasOpened: Record<string, boolean> = {};
  const roundScores: Record<string, number> = {};

  config.players.forEach((p, idx) => {
    // First player gets 15 cards and starts directly in 'play' phase; others get 14 cards!
    hands[p.id] = deck.splice(0, idx === 0 ? 15 : 14);
    hasOpened[p.id] = false;
    roundScores[p.id] = 0;
  });

  return {
    players: config.players.map((p) => ({ ...p })),
    hands,
    drawPile: deck,
    discardPile: [],
    tableMelds: [],
    hasOpened,
    currentPlayerIndex: 0,
    turnPhase: 'play', // Player 0 starts with 15 cards -> meld/discard directly!
    drawnFromDiscardId: null,
    meldedBeforeThisTurn: false,
    moveCount: 0,
    lastAction: null,
    status: 'playing',
    winnerIds: [],
    wasHand: false,
    roundScores,
  };
}

function finalizeRummyRound(
  state: Rummy51State,
  winnerId: string,
  hands: Record<string, RummyCard[]>,
  tableMelds: RummyTableMeld[],
  discardPile: RummyCard[],
  lastAction: Rummy51State['lastAction'],
): Rummy51State {
  const wasHand = !state.meldedBeforeThisTurn;
  const multiplier = wasHand ? 2 : 1;
  const roundScores: Record<string, number> = {};

  for (const p of state.players) {
    if (p.id === winnerId) {
      roundScores[p.id] = wasHand ? -30 : -10;
    } else {
      const deadwood = (hands[p.id] ?? []).reduce(
        (sum, c) => sum + getRummyCardDeadwoodPoints(c),
        0,
      );
      roundScores[p.id] = deadwood * multiplier;
    }
  }

  return {
    ...state,
    hands,
    tableMelds,
    discardPile,
    status: 'finished',
    winnerIds: [winnerId],
    wasHand,
    roundScores,
    moveCount: state.moveCount + 1,
    lastAction: lastAction ? { ...lastAction, wasHand } : null,
  };
}

export function drawRummyCard(
  state: Rummy51State,
  playerId: string,
  source: 'stock' | 'discard',
  rng: () => number = Math.random,
): Rummy51Result {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.turnPhase !== 'draw') return { ok: false, error: 'ALREADY_DRAWN' };

  let nextDraw = [...state.drawPile];
  let nextDiscard = [...state.discardPile];
  let drawn: RummyCard | undefined;

  if (source === 'discard') {
    if (nextDiscard.length === 0) return { ok: false, error: 'DISCARD_EMPTY' };
    drawn = nextDiscard.pop()!;
  } else {
    if (nextDraw.length === 0) {
      if (nextDiscard.length <= 1) return { ok: false, error: 'STOCK_EMPTY' };
      const top = nextDiscard[nextDiscard.length - 1];
      nextDraw = shuffle(nextDiscard.slice(0, -1), rng);
      nextDiscard = [top];
    }
    drawn = nextDraw.pop()!;
  }

  const nextHands = {
    ...state.hands,
    [playerId]: [...(state.hands[playerId] ?? []), drawn],
  };

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      drawPile: nextDraw,
      discardPile: nextDiscard,
      turnPhase: 'play',
      drawnFromDiscardId: source === 'discard' ? drawn.id : null,
      meldedBeforeThisTurn: Boolean(state.hasOpened[playerId]),
      moveCount: state.moveCount + 1,
      lastAction: { playerId, type: source === 'discard' ? 'draw-discard' : 'draw-stock' },
    },
  };
}

export function meldRummyGroups(
  state: Rummy51State,
  playerId: string,
  cardIdGroups: string[][],
): Rummy51Result {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.turnPhase !== 'play') return { ok: false, error: 'MUST_DRAW_FIRST' };
  if (cardIdGroups.length === 0) return { ok: false, error: 'NO_GROUPS' };

  const hand = state.hands[playerId] ?? [];
  const cardById = new Map(hand.map((c) => [c.id, c]));
  const usedIds = new Set<string>();

  let totalPoints = 0;
  const newMelds: RummyTableMeld[] = [];

  for (let gIdx = 0; gIdx < cardIdGroups.length; gIdx++) {
    const ids = cardIdGroups[gIdx];
    const cards: RummyCard[] = [];
    for (const id of ids) {
      if (usedIds.has(id)) return { ok: false, error: 'DUPLICATE_CARD' };
      const c = cardById.get(id);
      if (!c) return { ok: false, error: 'CARD_NOT_IN_HAND' };
      usedIds.add(id);
      cards.push(c);
    }
    const check = validateRummyMeld(cards);
    if (!check.valid) return { ok: false, error: check.error };
    totalPoints += check.points;
    newMelds.push({
      id: `m_${state.moveCount + 1}_${gIdx}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: playerId,
      type: check.type,
      cards: check.orderedCards,
      ...(check.suit ? { suit: check.suit } : {}),
      ...(check.rank ? { rank: check.rank } : {}),
      ...(check.resolvedRanks ? { resolvedRanks: check.resolvedRanks } : {}),
    });
  }

  // Enforce the signature 51-point opening threshold!
  if (!state.hasOpened[playerId] && totalPoints < 51) {
    return { ok: false, error: 'NEED_51_POINTS' };
  }

  const remainingHand = hand.filter((c) => !usedIds.has(c.id));
  const nextHands = { ...state.hands, [playerId]: remainingHand };
  const nextMelds = [...state.tableMelds, ...newMelds];
  const nextOpened = { ...state.hasOpened, [playerId]: true };

  if (remainingHand.length === 0) {
    return {
      ok: true,
      state: finalizeRummyRound(
        { ...state, hasOpened: nextOpened },
        playerId,
        nextHands,
        nextMelds,
        state.discardPile,
        { playerId, type: 'meld', points: totalPoints },
      ),
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      tableMelds: nextMelds,
      hasOpened: nextOpened,
      moveCount: state.moveCount + 1,
      lastAction: { playerId, type: 'meld', points: totalPoints },
    },
  };
}

export function layOffRummyCard(
  state: Rummy51State,
  playerId: string,
  cardId: string,
  targetMeldId: string,
): Rummy51Result {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.turnPhase !== 'play') return { ok: false, error: 'MUST_DRAW_FIRST' };
  if (!state.hasOpened[playerId]) return { ok: false, error: 'MUST_OPEN_51_FIRST' };

  const hand = state.hands[playerId] ?? [];
  const card = hand.find((c) => c.id === cardId);
  if (!card) return { ok: false, error: 'CARD_NOT_IN_HAND' };

  const meldIdx = state.tableMelds.findIndex((m) => m.id === targetMeldId);
  if (meldIdx === -1) return { ok: false, error: 'MELD_NOT_FOUND' };
  const target = state.tableMelds[meldIdx];

  const check = validateRummyMeld([...target.cards, card]);
  if (!check.valid || check.type !== target.type) {
    return { ok: false, error: 'INVALID_LAYOFF' };
  }

  const updatedMeld: RummyTableMeld = {
    ...target,
    cards: check.orderedCards,
    ...(check.suit ? { suit: check.suit } : {}),
    ...(check.rank ? { rank: check.rank } : {}),
    ...(check.resolvedRanks ? { resolvedRanks: check.resolvedRanks } : {}),
  };

  const nextMelds = state.tableMelds.map((m, i) => (i === meldIdx ? updatedMeld : m));
  const remainingHand = hand.filter((c) => c.id !== cardId);
  const nextHands = { ...state.hands, [playerId]: remainingHand };

  if (remainingHand.length === 0) {
    return {
      ok: true,
      state: finalizeRummyRound(state, playerId, nextHands, nextMelds, state.discardPile, {
        playerId,
        type: 'layoff',
      }),
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      tableMelds: nextMelds,
      moveCount: state.moveCount + 1,
      lastAction: { playerId, type: 'layoff' },
    },
  };
}

/** Retrieve a Joker from a table meld by replacing it with the exact natural card it represents */
export function swapRummyJoker(
  state: Rummy51State,
  playerId: string,
  cardId: string,
  targetMeldId: string,
): Rummy51Result {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.turnPhase !== 'play') return { ok: false, error: 'MUST_DRAW_FIRST' };
  if (!state.hasOpened[playerId]) return { ok: false, error: 'MUST_OPEN_51_FIRST' };

  const hand = state.hands[playerId] ?? [];
  const card = hand.find((c) => c.id === cardId);
  if (!card || card.suit === 'joker') return { ok: false, error: 'NEED_NATURAL_CARD' };

  const meldIdx = state.tableMelds.findIndex((m) => m.id === targetMeldId);
  if (meldIdx === -1) return { ok: false, error: 'MELD_NOT_FOUND' };
  const target = state.tableMelds[meldIdx];

  const jokerIdx = target.cards.findIndex((c) => c.suit === 'joker');
  if (jokerIdx === -1) return { ok: false, error: 'NO_JOKER_IN_MELD' };
  const retrievedJoker = target.cards[jokerIdx];

  const candidateCards = target.cards.map((c, i) => (i === jokerIdx ? card : c));
  const check = validateRummyMeld(candidateCards);
  if (!check.valid || check.type !== target.type) {
    return { ok: false, error: 'CARD_DOES_NOT_REPLACE_JOKER' };
  }

  const updatedMeld: RummyTableMeld = {
    ...target,
    cards: check.orderedCards,
    ...(check.suit ? { suit: check.suit } : {}),
    ...(check.rank ? { rank: check.rank } : {}),
    ...(check.resolvedRanks ? { resolvedRanks: check.resolvedRanks } : {}),
  };

  const nextMelds = state.tableMelds.map((m, i) => (i === meldIdx ? updatedMeld : m));
  const nextHand = [...hand.filter((c) => c.id !== cardId), retrievedJoker];
  const nextHands = { ...state.hands, [playerId]: nextHand };

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      tableMelds: nextMelds,
      moveCount: state.moveCount + 1,
      lastAction: { playerId, type: 'swap-joker' },
    },
  };
}

export function discardRummyCard(
  state: Rummy51State,
  playerId: string,
  cardId: string,
): Rummy51Result {
  if (state.status !== 'playing') return { ok: false, error: 'GAME_FINISHED' };
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== playerId) return { ok: false, error: 'NOT_YOUR_TURN' };
  if (state.turnPhase !== 'play') return { ok: false, error: 'MUST_DRAW_FIRST' };

  const hand = state.hands[playerId] ?? [];
  const card = hand.find((c) => c.id === cardId);
  if (!card) return { ok: false, error: 'CARD_NOT_IN_HAND' };

  // Official Arabic 51 / Jawaker rule: you cannot immediately discard the exact same card just picked from Discard Pile (unless it is your last card)
  if (state.drawnFromDiscardId && card.id === state.drawnFromDiscardId && hand.length > 1) {
    return { ok: false, error: 'CANNOT_DISCARD_SAME_DRAWN_CARD' };
  }

  const remainingHand = hand.filter((c) => c.id !== cardId);
  const nextHands = { ...state.hands, [playerId]: remainingHand };
  const nextDiscard = [...state.discardPile, card];

  if (remainingHand.length === 0) {
    return {
      ok: true,
      state: finalizeRummyRound(state, playerId, nextHands, state.tableMelds, nextDiscard, {
        playerId,
        type: 'discard',
      }),
    };
  }

  const nextIdx = (state.currentPlayerIndex + 1) % state.players.length;
  const nextPlayer = state.players[nextIdx];

  return {
    ok: true,
    state: {
      ...state,
      hands: nextHands,
      discardPile: nextDiscard,
      currentPlayerIndex: nextIdx,
      turnPhase: 'draw',
      drawnFromDiscardId: null,
      meldedBeforeThisTurn: Boolean(state.hasOpened[nextPlayer.id]),
      moveCount: state.moveCount + 1,
      lastAction: { playerId, type: 'discard' },
    },
  };
}

// === RUMMY 51 AI MELD SOLVER ===

interface CandidateMeld {
  cards: RummyCard[];
  points: number;
}

/** Finds all valid 3-4 card sets and 3-5 card runs in a hand, then selects disjoint melds maximizing points */
export function findBestDisjointMelds(hand: RummyCard[]): { groups: RummyCard[][]; totalPoints: number } {
  const candidates: CandidateMeld[] = [];
  const jokers = hand.filter((c) => c.suit === 'joker');
  const naturals = hand.filter((c) => c.suit !== 'joker');

  // 1. Candidate Sets by rank
  const byRank = new Map<number, RummyCard[]>();
  for (const c of naturals) {
    const list = byRank.get(c.rank) ?? [];
    if (!list.some((x) => x.suit === c.suit)) list.push(c);
    byRank.set(c.rank, list);
  }
  for (const list of byRank.values()) {
    if (list.length >= 3) {
      const check3 = validateRummyMeld(list.slice(0, 3));
      if (check3.valid) candidates.push({ cards: check3.orderedCards, points: check3.points });
      if (list.length === 4) {
        const check4 = validateRummyMeld(list);
        if (check4.valid) candidates.push({ cards: check4.orderedCards, points: check4.points });
      }
    } else if (list.length === 2 && jokers.length >= 1) {
      const checkJ = validateRummyMeld([...list, jokers[0]]);
      if (checkJ.valid) candidates.push({ cards: checkJ.orderedCards, points: checkJ.points });
    }
  }

  // 2. Candidate Runs by suit
  const bySuit = new Map<RummySuit, RummyCard[]>();
  for (const c of naturals) {
    const s = c.suit as RummySuit;
    const list = bySuit.get(s) ?? [];
    if (!list.some((x) => x.rank === c.rank)) list.push(c);
    bySuit.set(s, list);
  }
  for (const list of bySuit.values()) {
    // Try both Ace-high and Ace-low orderings
    for (const aceHigh of [true, false]) {
      const sorted = [...list].sort(
        (a, b) => (a.rank === 1 && aceHigh ? 14 : a.rank) - (b.rank === 1 && aceHigh ? 14 : b.rank),
      );
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 2; j < sorted.length && j <= i + 5; j++) {
          const slice = sorted.slice(i, j + 1);
          const check = validateRummyMeld(slice);
          if (check.valid) candidates.push({ cards: check.orderedCards, points: check.points });
        }
        // 2 naturals + 1 joker
        if (jokers.length >= 1 && i + 1 < sorted.length) {
          const slice2 = [sorted[i], sorted[i + 1], jokers[0]];
          const checkJ = validateRummyMeld(slice2);
          if (checkJ.valid) candidates.push({ cards: checkJ.orderedCards, points: checkJ.points });
        }
      }
    }
  }

  candidates.sort((a, b) => b.points - a.points);
  const topCandidates = candidates.slice(0, 28);

  let bestGroups: RummyCard[][] = [];
  let bestPoints = 0;

  function backtrack(idx: number, used: Set<string>, picked: RummyCard[][], pts: number) {
    if (pts > bestPoints) {
      bestPoints = pts;
      bestGroups = [...picked];
    }
    if (idx >= topCandidates.length || picked.length >= 5) return;

    for (let i = idx; i < topCandidates.length; i++) {
      const cand = topCandidates[i];
      if (cand.cards.some((c) => used.has(c.id))) continue;
      for (const c of cand.cards) used.add(c.id);
      picked.push(cand.cards);
      backtrack(i + 1, used, picked, pts + cand.points);
      picked.pop();
      for (const c of cand.cards) used.delete(c.id);
    }
  }

  backtrack(0, new Set(), [], 0);
  return { groups: bestGroups, totalPoints: bestPoints };
}

export type Rummy51AIDecision =
  | { kind: 'draw'; source: 'stock' | 'discard' }
  | { kind: 'meld'; groups: string[][] }
  | { kind: 'layoff'; cardId: string; meldId: string }
  | { kind: 'swap-joker'; cardId: string; meldId: string }
  | { kind: 'discard'; cardId: string };

export function chooseRummy51AIMove(
  state: Rummy51State,
  difficulty: AIDifficulty,
): Rummy51AIDecision | null {
  if (state.status !== 'playing') return null;
  const ai = state.players[state.currentPlayerIndex];
  if (!ai) return null;
  const hand = state.hands[ai.id] ?? [];
  const opened = Boolean(state.hasOpened[ai.id]);

  // Phase 1: Draw
  if (state.turnPhase === 'draw') {
    const topDiscard = state.discardPile[state.discardPile.length - 1];
    const stockAvailable = state.drawPile.length > 0 || state.discardPile.length > 1;
    if (topDiscard && (!stockAvailable || difficulty !== 'easy')) {
      if (!stockAvailable) return { kind: 'draw', source: 'discard' };
      const before = findBestDisjointMelds(hand);
      const after = findBestDisjointMelds([...hand, topDiscard]);
      if (after.totalPoints >= before.totalPoints + 12 || topDiscard.suit === 'joker') {
        return { kind: 'draw', source: 'discard' };
      }
      if (opened) {
        const canLayOffDiscard = state.tableMelds.some((m) => {
          const chk = validateRummyMeld([...m.cards, topDiscard]);
          return chk.valid && chk.type === m.type;
        });
        if (canLayOffDiscard) return { kind: 'draw', source: 'discard' };
      }
    }
    return { kind: 'draw', source: 'stock' };
  }

  // Phase 2: Play (Swap Joker -> Meld -> Layoff -> Discard)
  if (opened) {
    // Try swapping a Joker from table first
    for (const m of state.tableMelds) {
      if (!m.cards.some((c) => c.suit === 'joker')) continue;
      for (const c of hand) {
        if (c.suit === 'joker') continue;
        const jIdx = m.cards.findIndex((x) => x.suit === 'joker');
        const cand = m.cards.map((x, i) => (i === jIdx ? c : x));
        const chk = validateRummyMeld(cand);
        if (chk.valid && chk.type === m.type) {
          return { kind: 'swap-joker', cardId: c.id, meldId: m.id };
        }
      }
    }
  }

  // Try melding
  const solved = findBestDisjointMelds(hand);
  if (solved.groups.length > 0 && (opened || solved.totalPoints >= 51)) {
    return { kind: 'meld', groups: solved.groups.map((g) => g.map((c) => c.id)) };
  }

  // Try laying off on table melds if opened
  if (opened) {
    for (const c of hand) {
      for (const m of state.tableMelds) {
        const chk = validateRummyMeld([...m.cards, c]);
        if (chk.valid && chk.type === m.type) {
          return { kind: 'layoff', cardId: c.id, meldId: m.id };
        }
      }
    }
  }

  // Discard highest deadwood card (never illegally re-discarding the exact card just drawn from Discard Pile!)
  const discardCandidates =
    hand.length > 1 && state.drawnFromDiscardId
      ? hand.filter((c) => c.id !== state.drawnFromDiscardId)
      : hand;
  const scoredDiscard = [...discardCandidates].sort((a, b) => {
    const score = (c: RummyCard) => {
      if (c.suit === 'joker') return -500;
      let val = getRummyCardDeadwoodPoints(c) * 3;
      const sameRank = hand.filter((x) => x.id !== c.id && x.rank === c.rank && x.suit !== c.suit).length;
      const adjSuit = hand.filter(
        (x) => x.id !== c.id && x.suit === c.suit && Math.abs(x.rank - c.rank) <= 2,
      ).length;
      val -= sameRank * 18 + adjSuit * 14;
      return val;
    };
    return score(b) - score(a);
  });

  if (scoredDiscard.length === 0) return null;
  return { kind: 'discard', cardId: scoredDiscard[0].id };
}
