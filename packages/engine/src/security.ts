import type { Rummy51State, RummyCard } from './rummy51.js';
import type { UnoCard, UnoState } from './uno.js';

/**
 * Server-Authoritative State Projection for UNO:
 * Ensures a client NEVER receives opponents' secret hand cards, draw pile order,
 * or whether a Wild+4 offender secretly held a matching color.
 */
export function sanitizeUnoStateForViewer(
  state: UnoState,
  viewerId: string | null,
): UnoState {
  const sanitizedHands: Record<string, UnoCard[]> = {};
  for (const [pid, cards] of Object.entries(state.hands)) {
    if (viewerId && pid === viewerId) {
      sanitizedHands[pid] = cards;
    } else {
      // Preserve exact card count without leaking card identities
      sanitizedHands[pid] = cards.map((_, idx) => ({
        id: `hidden_${pid}_${idx}`,
        color: 'wild',
        value: '0',
      }));
    }
  }

  const sanitizedDrawPile: UnoCard[] = state.drawPile.map((_, idx) => ({
    id: `hidden_deck_${idx}`,
    color: 'wild',
    value: '0',
  }));

  const sanitizedChallenge = state.pendingWild4Challenge
    ? {
        ...state.pendingWild4Challenge,
        // Never leak the truth of the Wild +4 bluff to any client before challenge resolves
        offenderHadMatchingColor: false,
      }
    : null;

  return {
    ...state,
    hands: sanitizedHands,
    drawPile: sanitizedDrawPile,
    pendingWild4Challenge: sanitizedChallenge,
  };
}

/**
 * Server-Authoritative State Projection for Rummy 51:
 * Ensures a client NEVER receives opponents' secret hands or the remaining stock pile order.
 * Table melds and discard pile remain visible as per official rules.
 */
export function sanitizeRummy51StateForViewer(
  state: Rummy51State,
  viewerId: string | null,
): Rummy51State {
  const sanitizedHands: Record<string, RummyCard[]> = {};
  for (const [pid, cards] of Object.entries(state.hands)) {
    if (viewerId && pid === viewerId) {
      sanitizedHands[pid] = cards;
    } else {
      sanitizedHands[pid] = cards.map((_, idx) => ({
        id: `hidden_${pid}_${idx}`,
        suit: 'spades',
        rank: 1,
        deckIndex: 0,
      }));
    }
  }

  const sanitizedDrawPile: RummyCard[] = state.drawPile.map((_, idx) => ({
    id: `hidden_stock_${idx}`,
    suit: 'spades',
    rank: 1,
    deckIndex: 0,
  }));

  return {
    ...state,
    hands: sanitizedHands,
    drawPile: sanitizedDrawPile,
  };
}

/**
 * Strips HTML brackets, control chars, and Unicode BiDi override exploits from player names / chat text.
 */
export function sanitizeDisplayText(raw: string, maxLen = 220): string {
  return raw
    .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}
