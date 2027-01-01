import React from 'react';
import { validateRummyMeld, type RummyCard, type RummySuit } from '@dots/engine';
import type { CardBackSkinId } from '../guestProfile';

export const SUIT_GLYPH: Record<RummySuit | 'joker', string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '★',
};

export const SUIT_ORDER: Record<RummySuit | 'joker', number> = {
  spades: 0,
  hearts: 1,
  clubs: 2,
  diamonds: 3,
  joker: 4,
};

export function rummyRankLabel(rank: number): string {
  if (rank === 0) return 'JK';
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export interface DetectedHandGroup {
  id: string;
  cards: RummyCard[];
  type: 'run' | 'set';
  points: number;
}

export interface HandPartition {
  groups: DetectedHandGroup[];
  leftovers: RummyCard[];
  totalPoints: number;
}

/**
 * Jawaker-style Smart Auto-Meld Partitioner:
 * Finds high-value disjoint valid Runs (سيريا) and Sets (ترس) inside a 14-15 card hand in < 1ms!
 */
export function findBestHandMelds(hand: RummyCard[]): HandPartition {
  const candidates: Array<{ cards: RummyCard[]; type: 'run' | 'set'; points: number }> = [];
  const jokers = hand.filter((c) => c.suit === 'joker');
  const normals = hand.filter((c) => c.suit !== 'joker');

  // 1. Enumerate valid Runs per suit (lengths 3..6, with 0 or 1 joker)
  const bySuit = new Map<RummySuit, RummyCard[]>();
  for (const c of normals) {
    const s = c.suit as RummySuit;
    const arr = bySuit.get(s) ?? [];
    arr.push(c);
    bySuit.set(s, arr);
  }

  for (const [, suitCards] of bySuit.entries()) {
    // Deduplicate same rank within a suit for run construction (keep first copy)
    const byRank = new Map<number, RummyCard>();
    for (const c of suitCards) {
      if (!byRank.has(c.rank)) byRank.set(c.rank, c);
    }
    const ranks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // 14 = Ace high

    for (let start = 0; start < ranks.length - 2; start++) {
      for (let len = 3; len <= 6 && start + len <= ranks.length; len++) {
        const slice = ranks.slice(start, start + len);
        // Prevent Ace appearing both low and high in the same slice
        if (slice.includes(1) && slice.includes(14)) continue;
        const picked: RummyCard[] = [];
        let missing = 0;
        for (const r of slice) {
          const card = byRank.get(r === 14 ? 1 : r);
          if (card) picked.push(card);
          else missing++;
        }
        if (missing === 0 && picked.length >= 3) {
          const chk = validateRummyMeld(picked);
          if (chk.valid && chk.type === 'run') {
            candidates.push({ cards: picked, type: 'run', points: chk.points });
          }
        } else if (missing === 1 && jokers.length > 0 && picked.length >= 2) {
          const withJoker = [...picked, jokers[0]];
          const chk = validateRummyMeld(withJoker);
          if (chk.valid && chk.type === 'run') {
            candidates.push({ cards: withJoker, type: 'run', points: chk.points });
          }
        }
      }
    }
  }

  // 2. Enumerate valid Sets per rank (3 or 4 distinct suits, with 0 or 1 joker)
  const byRankMap = new Map<number, RummyCard[]>();
  for (const c of normals) {
    const arr = byRankMap.get(c.rank) ?? [];
    if (!arr.some((x) => x.suit === c.suit)) arr.push(c);
    byRankMap.set(c.rank, arr);
  }
  for (const [, rankCards] of byRankMap.entries()) {
    if (rankCards.length >= 3) {
      const chkAll = validateRummyMeld(rankCards.slice(0, 4));
      if (chkAll.valid && chkAll.type === 'set') {
        candidates.push({ cards: rankCards.slice(0, 4), type: 'set', points: chkAll.points });
      }
      if (rankCards.length === 4) {
        for (let skip = 0; skip < 4; skip++) {
          const three = rankCards.filter((_, i) => i !== skip);
          const chk3 = validateRummyMeld(three);
          if (chk3.valid && chk3.type === 'set') {
            candidates.push({ cards: three, type: 'set', points: chk3.points });
          }
        }
      }
    } else if (rankCards.length === 2 && jokers.length > 0) {
      const withJoker = [...rankCards, jokers[0]];
      const chk = validateRummyMeld(withJoker);
      if (chk.valid && chk.type === 'set') {
        candidates.push({ cards: withJoker, type: 'set', points: chk.points });
      }
    }
  }

  // Sort candidates by highest points first, then more cards
  candidates.sort((a, b) => b.points - a.points || b.cards.length - a.cards.length);

  // Fast bounded backtracking (top 24 candidates) to maximize total disjoint meld points
  const topCands = candidates.slice(0, 24);
  let bestPicked: typeof topCands = [];
  let bestScore = 0;

  function dfs(idx: number, used: Set<string>, current: typeof topCands, score: number) {
    if (score > bestScore || (score === bestScore && current.length > bestPicked.length)) {
      bestScore = score;
      bestPicked = [...current];
    }
    if (idx >= topCands.length || current.length >= 4) return;
    // Upper bound prune
    let rem = 0;
    for (let k = idx; k < Math.min(topCands.length, idx + 4 - current.length); k++) {
      rem += topCands[k].points;
    }
    if (score + rem < bestScore) return;

    const cand = topCands[idx];
    if (cand.cards.every((c) => !used.has(c.id))) {
      cand.cards.forEach((c) => used.add(c.id));
      current.push(cand);
      dfs(idx + 1, used, current, score + cand.points);
      current.pop();
      cand.cards.forEach((c) => used.delete(c.id));
    }
    dfs(idx + 1, used, current, score);
  }

  dfs(0, new Set(), [], 0);

  const usedIds = new Set(bestPicked.flatMap((g) => g.cards.map((c) => c.id)));
  const groups: DetectedHandGroup[] = bestPicked.map((g, idx) => ({
    id: `auto_grp_${idx}_${g.cards.map((c) => c.id).join('_')}`,
    cards: g.cards,
    type: g.type,
    points: g.points,
  }));
  const leftovers = hand
    .filter((c) => !usedIds.has(c.id))
    .sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank);

  return { groups, leftovers, totalPoints: bestScore };
}

/** Authentic Jawaker Luxury Playing Card Face SVG */
export const RummyCardSvg = React.memo<{
  card: RummyCard;
  compact?: boolean;
  className?: string;
}>(({ card, compact = false, className = 'w-full h-full' }) => {
  const uid = React.useId().replace(/:/g, '');
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const isJoker = card.suit === 'joker';
  const ink = isJoker ? '#7C3AED' : isRed ? '#DC2626' : '#0F172A';
  const rank = rummyRankLabel(card.rank);
  const glyph = SUIT_GLYPH[card.suit];
  const isCourt = card.rank === 11 || card.rank === 12 || card.rank === 13;
  const isAce = card.rank === 1;

  return (
    <svg viewBox="0 0 100 144" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`rc_paper_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F5F3EC" />
        </linearGradient>
        <linearGradient id={`rc_gold_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>

      {/* Crisp Ivory Card Body */}
      <rect x="1" y="1" width="98" height="142" rx="11" fill={`url(#rc_paper_${uid})`} stroke="#CBD5E1" strokeWidth="2" />

      {/* Top-Left High-Contrast Index (Always readable when fanned!) */}
      <text
        x="15"
        y="26"
        textAnchor="middle"
        fill={ink}
        fontSize={rank.length > 1 ? '18' : '22'}
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {rank}
      </text>
      <text x="15" y="44" textAnchor="middle" fill={ink} fontSize="18" fontWeight="700">
        {glyph}
      </text>

      {/* Bottom-Right Index (Hidden on tiny xs meld cards for cleaner look) */}
      {!compact && (
        <g transform="rotate(180 50 72)">
          <text
            x="15"
            y="26"
            textAnchor="middle"
            fill={ink}
            fontSize={rank.length > 1 ? '17' : '20'}
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {rank}
          </text>
          <text x="15" y="43" textAnchor="middle" fill={ink} fontSize="17" fontWeight="700">
            {glyph}
          </text>
        </g>
      )}

      {/* CENTER ARTWORK */}
      {isJoker ? (
        <g>
          <rect x="24" y="34" width="52" height="76" rx="8" fill="#FAF5FF" stroke="#A855F7" strokeWidth="2" />
          {/* Colorful Jester Crown */}
          <path d="M32 76 L37 52 L50 64 L63 52 L68 76 Z" fill="#E11D48" stroke="#FACC15" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="37" cy="49" r="4" fill="#FACC15" />
          <circle cx="50" cy="45" r="4.5" fill="#38BDF8" />
          <circle cx="63" cy="49" r="4" fill="#22C55E" />
          <text x="50" y="96" textAnchor="middle" fill="#6D28D9" fontSize="14" fontWeight="900">
            JOKER
          </text>
        </g>
      ) : isCourt ? (
        /* Luxury Gold-Framed Royal Court Card (K / Q / J) */
        <g>
          <rect
            x="26"
            y="36"
            width="48"
            height="72"
            rx="7"
            fill={isRed ? '#FFF1F2' : '#F1F5F9'}
            stroke={`url(#rc_gold_${uid})`}
            strokeWidth="2.5"
          />
          <text x="50" y="64" textAnchor="middle" fontSize="22">
            {card.rank === 13 ? '👑' : card.rank === 12 ? '♛' : '⚔️'}
          </text>
          <text x="50" y="96" textAnchor="middle" fill={ink} fontSize="28" fontWeight="900">
            {glyph}
          </text>
        </g>
      ) : isAce ? (
        /* Iconic Ornate Ace Medallion */
        <g>
          <circle
            cx="50"
            cy="72"
            r="24"
            fill={isRed ? '#FFF1F2' : '#F1F5F9'}
            stroke={`url(#rc_gold_${uid})`}
            strokeWidth="2"
          />
          <text x="50" y="88" textAnchor="middle" fill={ink} fontSize="48" fontWeight="900">
            {glyph}
          </text>
        </g>
      ) : (
        /* Clean Bold Center Suit Pip */
        <text x="50" y="90" textAnchor="middle" fill={ink} fontSize="46" fontWeight="700">
          {glyph}
        </text>
      )}
    </svg>
  );
});

/** Ornate Levantine Playing Card Back SVG with Cosmetics Skin support */
export const RummyCardBackSvg = React.memo<{
  className?: string;
  skin?: CardBackSkinId;
}>(({ className = 'w-full h-full', skin = 'classic' }) => {
  const uid = React.useId().replace(/:/g, '');
  const pal =
    skin === 'royal_gold'
      ? { frame: '#FEF3C7', border: '#D97706', bg0: '#292524', bg1: '#1C1917', bg2: '#09090B', accent: '#FBBF24' }
      : skin === 'neon_cyber'
        ? { frame: '#E0F2FE', border: '#22D3EE', bg0: '#312E81', bg1: '#1E1B4B', bg2: '#090D1F', accent: '#E879F9' }
        : skin === 'emerald_arabesque'
          ? { frame: '#FEFCE8', border: '#F59E0B', bg0: '#047857', bg1: '#065F46', bg2: '#022C22', accent: '#FDE047' }
          : { frame: '#FEFCE8', border: '#F59E0B', bg0: '#9F1239', bg1: '#7F1D1D', bg2: '#450A0A', accent: '#FDE047' };
  return (
    <svg viewBox="0 0 100 144" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`rb_bg_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={pal.bg0} />
          <stop offset="55%" stopColor={pal.bg1} />
          <stop offset="100%" stopColor={pal.bg2} />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="98" height="142" rx="11" fill={pal.frame} stroke={pal.border} strokeWidth="2" />
      <rect x="6" y="6" width="88" height="132" rx="7" fill={`url(#rb_bg_${uid})`} />
      <rect x="12" y="12" width="76" height="120" rx="5" fill="none" stroke={pal.accent} strokeWidth="1.5" strokeDasharray="4 3" opacity="0.85" />
      {/* Gold Arabic Star / Diamond Center Medallion */}
      <polygon points="50,36 70,72 50,108 30,72" fill="none" stroke={pal.accent} strokeWidth="2.2" />
      <polygon points="50,48 62,72 50,96 38,72" fill={pal.accent} opacity="0.22" />
      <text x="50" y="79" textAnchor="middle" fill={pal.accent} fontSize="22" fontWeight="900" fontFamily="serif">
        51
      </text>
    </svg>
  );
});

