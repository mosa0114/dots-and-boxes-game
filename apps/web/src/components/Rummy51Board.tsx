import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  validateRummyMeld,
  type PlayerInfo,
  type Rummy51State,
  type RummyCard,
  type RummyTableMeld,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import type { CardBackSkinId } from '../guestProfile';
import type { Rummy51PlayerAction, SeriesPlayerStats } from '../socket';
import { TurnCountdownPill } from './TurnCountdownPill';
import { FirstMoveHint } from './FirstMoveHint';
import { playCardFlip, playUnoCardSlap, playUnoShout } from '../sound';
import {
  RummyCardBackSvg,
  RummyCardSvg,
  SUIT_GLYPH,
  SUIT_ORDER,
  findBestHandMelds,
  rummyRankLabel,
} from './RummyCardArtwork';

interface Rummy51BoardProps {
  state: Rummy51State;
  viewerPlayerId: string | null;
  isLocalPassAndPlay?: boolean;
  onAction: (action: Rummy51PlayerAction) => void;
  theme: BoardTheme;
  lang: Lang;
  aiThinking?: boolean;
  spectatorMode?: boolean;
  roundNumber?: number;
  seriesStats?: Record<string, SeriesPlayerStats>;
  seriesTargetWins?: number | null;
  turnDeadline?: number | null;
  serverClockOffsetMs?: number;
  cardBackSkin?: CardBackSkinId;
}

const GROUP_BADGE_COLORS = [
  'bg-emerald-500 text-slate-950 border-emerald-200',
  'bg-amber-400 text-slate-950 border-amber-100',
  'bg-sky-400 text-slate-950 border-sky-100',
  'bg-pink-400 text-slate-950 border-pink-100',
];

const GROUP_RING_COLORS = [
  'ring-2 ring-emerald-400/90',
  'ring-2 ring-amber-300/90',
  'ring-2 ring-sky-300/90',
  'ring-2 ring-pink-300/90',
];

const InteractiveRummyCard = React.memo<{
  card: RummyCard;
  size?: 'xs' | 'sm' | 'md';
  selected?: boolean;
  staged?: boolean;
  groupRing?: string;
  layoffHint?: boolean;
  disabled?: boolean;
  testId?: string;
  onClick?: () => void;
  onDoubleClick?: () => void;
}>(({
  card,
  size = 'md',
  selected = false,
  staged = false,
  groupRing = '',
  layoffHint = false,
  disabled,
  testId,
  onClick,
  onDoubleClick,
}) => {
  const dims =
    size === 'xs'
      ? 'w-[38px] h-[54px] rounded-[6px]'
      : size === 'sm'
        ? 'w-[54px] h-[78px] rounded-[9px]'
        : 'w-[62px] h-[90px] sm:w-[72px] sm:h-[104px] rounded-[10px]';
  const label = `${rummyRankLabel(card.rank)} ${SUIT_GLYPH[card.suit]}`;

  return (
    <button
      type="button"
      data-testid={testId}
      data-selected={selected ? 'true' : 'false'}
      aria-label={label}
      disabled={disabled || !onClick}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      className={`relative shrink-0 ${dims} select-none transition-transform duration-150 focus:outline-none shadow-[0_6px_14px_rgba(0,0,0,0.42)] ${
        selected
          ? 'ring-3 ring-amber-300 -translate-y-4.5 z-30 shadow-[0_12px_22px_rgba(251,191,36,0.45)]'
          : staged
            ? 'ring-3 ring-emerald-400 -translate-y-2.5 brightness-95'
            : layoffHint
              ? 'ring-3 ring-sky-300 -translate-y-2'
              : groupRing
      } ${onClick && !disabled ? 'cursor-pointer hover:-translate-y-3 active:scale-95' : ''}`}
    >
      <RummyCardSvg card={card} compact={size === 'xs'} />
    </button>
  );
});

/** Jawaker-Style Floating Circular Opponent Portrait + Fanned Ornate Cards */
const RummyOpponentSeat = React.memo<{
  opp: PlayerInfo;
  count: number;
  opened: boolean;
  wins: number;
  isTurn: boolean;
  seatEventText?: string | null;
  lang: Lang;
  cardBackSkin?: CardBackSkinId;
}>(({ opp, count, opened, wins, isTurn, seatEventText, lang, cardBackSkin = 'classic' }) => {
  const vis = Math.max(0, Math.min(count, 5));
  const mid = (vis - 1) / 2;
  return (
    <div
      data-testid={`rummy-opponent-${opp.id}`}
      className={`relative flex flex-col items-center gap-1 px-1.5 py-0.5 transition-transform duration-200 ${
        isTurn ? 'scale-105' : ''
      }`}
    >
      {seatEventText && (
        <span className="pointer-events-none absolute -top-3 z-30 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow-lg border-2 border-white whitespace-nowrap animate-uno-callout">
          {seatEventText}
        </span>
      )}

      <div className="relative flex items-center gap-1.5">
        <div className="relative shrink-0">
          <div
            className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-white text-sm sm:text-base font-black border-3 shadow-lg ${
              isTurn
                ? 'border-amber-300 ring-4 ring-amber-400/50 shadow-[0_0_20px_rgba(251,191,36,0.7)]'
                : 'border-amber-100/70'
            }`}
            style={{ backgroundColor: opp.color }}
          >
            {opp.isAI ? '🤖' : opp.initial || opp.name.slice(0, 1)}
          </div>
          <span
            className={`absolute -bottom-1 -end-1 min-w-[21px] h-[21px] px-1 rounded-full flex items-center justify-center text-[10px] font-black tabular-nums border-2 border-white shadow ${
              count <= 3 ? 'bg-rose-600 text-white animate-pulse' : 'bg-slate-950 text-white'
            }`}
          >
            {count}
          </span>
        </div>

        <div dir="ltr" className="relative flex items-end pt-1">
          {Array.from({ length: vis }).map((_, idx) => {
            const rot = vis === 1 ? 0 : (idx - mid) * 8;
            return (
              <span
                key={idx}
                style={{
                  transform: `rotate(${rot}deg)`,
                  marginLeft: idx === 0 ? 0 : -11,
                }}
                className="inline-block w-[18px] h-[26px] rounded-[3px] shadow-md overflow-hidden"
              >
                <RummyCardBackSvg skin={cardBackSkin} />
              </span>
            );
          })}
        </div>
      </div>

      <div
        className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow border ${
          isTurn
            ? 'bg-amber-400 text-slate-950 border-white'
            : 'bg-black/55 text-emerald-50 border-white/15'
        }`}
      >
        <span className="truncate max-w-[74px] sm:max-w-[96px]">{opp.name}</span>
        {opened && (
          <span className="rounded-full bg-emerald-500 text-white px-1 text-[8px] font-black">
            51✓
          </span>
        )}
        {wins > 0 && <span className="text-[9px]">🏆{wins}</span>}
      </div>
    </div>
  );
});

export const Rummy51Board: React.FC<Rummy51BoardProps> = ({
  state,
  viewerPlayerId,
  isLocalPassAndPlay = false,
  onAction,
  lang,
  aiThinking = false,
  spectatorMode = false,
  roundNumber = 1,
  seriesStats,
  seriesTargetWins = null,
  turnDeadline = null,
  serverClockOffsetMs = 0,
  cardBackSkin = 'classic',
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stagedGroups, setStagedGroups] = useState<string[][]>([]);
  // DEFAULT = 'smart' (Jawaker auto-grouping of Runs & Sets!)
  const [sortMode, setSortMode] = useState<'smart' | 'suit' | 'rank'>('smart');
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [revealedForPlayerId, setRevealedForPlayerId] = useState<string | null>(viewerPlayerId);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [burstText, setBurstText] = useState<{ id: number; text: string } | null>(null);
  const [seatEvent, setSeatEvent] = useState<{ playerId: string; text: string; key: number } | null>(
    null,
  );

  const actionPendingRef = useRef(false);
  const lastMoveRef = useRef<number>(state.moveCount);

  useEffect(() => {
    actionPendingRef.current = false;
    setActionPending(false);
  }, [state.moveCount, state.turnPhase, state.status]);

  const dispatchTurnAction = (act: Rummy51PlayerAction) => {
    if (actionPendingRef.current) return;
    actionPendingRef.current = true;
    setActionPending(true);
    window.setTimeout(() => {
      actionPendingRef.current = false;
      setActionPending(false);
    }, 2500);
    onAction(act);
  };

  // Live animated event callouts on every move so table feels alive!
  useEffect(() => {
    if (state.moveCount <= lastMoveRef.current) {
      lastMoveRef.current = state.moveCount;
      return;
    }
    lastMoveRef.current = state.moveCount;
    const la = state.lastAction;
    if (!la) return;
    const actor = state.players.find((p) => p.id === la.playerId)?.name ?? '';

    let nextBurst: string | null = null;
    let nextSeat: { playerId: string; text: string; key: number } | null = null;

    if (la.type === 'meld') {
      playUnoShout();
      nextBurst = lang === 'ar' ? `🔥 ${actor} نزل مجموعات!` : `🔥 ${actor} melded!`;
      nextSeat = { playerId: la.playerId, text: lang === 'ar' ? 'نزل! 🔥' : 'Melded! 🔥', key: state.moveCount };
    } else if (la.type === 'swap-joker') {
      playUnoShout();
      nextBurst = lang === 'ar' ? `🃏 ${actor} استرجع الجوكر!` : `🃏 ${actor} stole Joker!`;
      nextSeat = { playerId: la.playerId, text: '🃏 الجوكر!', key: state.moveCount };
    } else if (la.type === 'layoff') {
      playUnoCardSlap();
      nextSeat = { playerId: la.playerId, text: lang === 'ar' ? 'ركّب ➕' : 'Laid off ➕', key: state.moveCount };
    } else if (la.type === 'draw-discard') {
      playCardFlip();
      nextSeat = { playerId: la.playerId, text: lang === 'ar' ? 'سحب الأرض 🎴' : 'Took Discard', key: state.moveCount };
    } else if (la.type === 'draw-stock') {
      playCardFlip();
      nextSeat = { playerId: la.playerId, text: '+1 🃏', key: state.moveCount };
    } else if (la.type === 'discard') {
      playUnoCardSlap();
    }

    if (nextBurst) setBurstText({ id: state.moveCount, text: nextBurst });
    if (nextSeat) setSeatEvent(nextSeat);
    const t = window.setTimeout(() => {
      setBurstText((c) => (c?.id === state.moveCount ? null : c));
      setSeatEvent((c) => (c?.key === state.moveCount ? null : c));
    }, 950);
    return () => window.clearTimeout(t);
  }, [state.moveCount, state.lastAction, state.players, lang]);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const effectiveViewerId = isLocalPassAndPlay ? currentPlayer?.id ?? null : viewerPlayerId;
  const isMyTurn =
    !spectatorMode &&
    state.status === 'playing' &&
    Boolean(effectiveViewerId && currentPlayer?.id === effectiveViewerId);
  const myOpened = Boolean(effectiveViewerId && state.hasOpened[effectiveViewerId]);

  const rawHand = effectiveViewerId ? state.hands[effectiveViewerId] ?? [] : [];

  useEffect(() => {
    const validSet = new Set(rawHand.map((c) => c.id));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
    setStagedGroups((prev) =>
      prev.map((g) => g.filter((id) => validSet.has(id))).filter((g) => g.length >= 3),
    );
  }, [rawHand]);

  useEffect(() => {
    if (!isLocalPassAndPlay) {
      setRevealedForPlayerId(viewerPlayerId);
      return;
    }
    setSelectedIds([]);
    setStagedGroups([]);
  }, [currentPlayer?.id, isLocalPassAndPlay, viewerPlayerId]);

  const needsPrivacyReveal =
    isLocalPassAndPlay &&
    state.status === 'playing' &&
    currentPlayer &&
    revealedForPlayerId !== currentPlayer.id;

  // Smart Auto-Group Engine: detects ready Runs & Sets inside player's hand automatically!
  const smartPartition = useMemo(() => findBestHandMelds(rawHand), [rawHand]);

  const sortedHand = useMemo(() => {
    if (sortMode === 'smart' && !customOrder) {
      return [...smartPartition.groups.flatMap((g) => g.cards), ...smartPartition.leftovers];
    }
    const autoSorted = [...rawHand];
    if (sortMode === 'suit') {
      autoSorted.sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank);
    } else {
      autoSorted.sort((a, b) => a.rank - b.rank || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]);
    }
    if (!customOrder) return autoSorted;
    const rankPos = new Map(customOrder.map((id, idx) => [id, idx]));
    return autoSorted.sort((a, b) => (rankPos.get(a.id) ?? 999) - (rankPos.get(b.id) ?? 999));
  }, [rawHand, sortMode, customOrder, smartPartition]);

  // Map cardId -> group index when in Smart mode for visual colored highlights
  const cardGroupIndex = useMemo(() => {
    const map = new Map<string, number>();
    if (sortMode !== 'smart' || customOrder) return map;
    smartPartition.groups.forEach((g, gIdx) => {
      g.cards.forEach((c) => map.set(c.id, gIdx));
    });
    return map;
  }, [sortMode, customOrder, smartPartition]);

  // Detect any instant 1-tap Lay-off or Joker Swap opportunity when already opened!
  const quickTableAction = useMemo(() => {
    if (!isMyTurn || !myOpened || state.turnPhase !== 'play' || state.tableMelds.length === 0) {
      return null;
    }
    for (const card of rawHand) {
      for (const meld of state.tableMelds) {
        const jIdx = meld.cards.findIndex((c) => c.suit === 'joker');
        if (jIdx !== -1 && card.suit !== 'joker') {
          const chk = validateRummyMeld(meld.cards.map((c, i) => (i === jIdx ? card : c)));
          if (chk.valid && chk.type === meld.type) {
            return { kind: 'swap-joker' as const, card, meldId: meld.id };
          }
        }
        const layChk = validateRummyMeld([...meld.cards, card]);
        if (layChk.valid && layChk.type === meld.type) {
          return { kind: 'layoff' as const, card, meldId: meld.id };
        }
      }
    }
    return null;
  }, [isMyTurn, myOpened, state.turnPhase, state.tableMelds, rawHand]);

  const moveSelectedCard = (delta: -1 | 1) => {
    if (selectedIds.length !== 1) return;
    const ids = sortedHand.map((c) => c.id);
    const idx = ids.indexOf(selectedIds[0]);
    if (idx === -1) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= ids.length) return;
    [ids[idx], ids[nextIdx]] = [ids[nextIdx], ids[idx]];
    setCustomOrder(ids);
  };

  const cardById = useMemo(() => new Map(rawHand.map((c) => [c.id, c])), [rawHand]);
  const stagedIdSet = useMemo(() => new Set(stagedGroups.flat()), [stagedGroups]);

  const selectedCards = useMemo(
    () => selectedIds.map((id) => cardById.get(id)).filter(Boolean) as RummyCard[],
    [selectedIds, cardById],
  );

  const selectedValidation = useMemo(
    () => (selectedCards.length >= 3 ? validateRummyMeld(selectedCards) : null),
    [selectedCards],
  );

  const stagedPoints = useMemo(() => {
    let total = 0;
    for (const grp of stagedGroups) {
      const cards = grp.map((id) => cardById.get(id)).filter(Boolean) as RummyCard[];
      const chk = validateRummyMeld(cards);
      if (chk.valid) total += chk.points;
    }
    return total;
  }, [stagedGroups, cardById]);

  const manualMeldPoints =
    stagedPoints + (selectedValidation?.valid ? selectedValidation.points : 0);

  // Best display points for the circular 51-point gauge (shows auto-detected OR manual!)
  const gaugePoints = Math.max(manualMeldPoints, smartPartition.totalPoints);

  const canAutoMeld =
    isMyTurn &&
    state.turnPhase === 'play' &&
    smartPartition.groups.length > 0 &&
    (myOpened || smartPartition.totalPoints >= 51) &&
    // Ensure player keeps at least 1 card to discard or finishes cleanly
    smartPartition.groups.reduce((s, g) => s + g.cards.length, 0) <= rawHand.length;

  const canStageCurrent = Boolean(
    isMyTurn && state.turnPhase === 'play' && selectedValidation?.valid,
  );

  const combinedGroups: string[][] = useMemo(() => {
    const groups = [...stagedGroups];
    if (selectedValidation?.valid) groups.push(selectedIds);
    return groups;
  }, [stagedGroups, selectedValidation, selectedIds]);

  const canSubmitManualMelds =
    isMyTurn &&
    state.turnPhase === 'play' &&
    combinedGroups.length > 0 &&
    (myOpened || manualMeldPoints >= 51);

  const isSameDrawnDiscard =
    selectedIds.length === 1 &&
    Boolean(
      state.drawnFromDiscardId &&
        selectedIds[0] === state.drawnFromDiscardId &&
        rawHand.length > 1,
    );

  const canDiscard =
    isMyTurn &&
    state.turnPhase === 'play' &&
    selectedIds.length === 1 &&
    stagedGroups.length === 0 &&
    !isSameDrawnDiscard;

  const topDiscard = state.discardPile[state.discardPile.length - 1] ?? null;
  const opponents = state.players.filter((p) => p.id !== effectiveViewerId);
  const myWins = effectiveViewerId ? seriesStats?.[effectiveViewerId]?.wins ?? 0 : 0;

  const toggleSelect = (cardId: string) => {
    if (!isMyTurn || stagedIdSet.has(cardId)) return;
    setFeedbackMsg(null);
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((x) => x !== cardId) : [...prev, cardId],
    );
  };

  const handleQuickDoubleTapDiscard = (cardId: string) => {
    if (!isMyTurn || state.turnPhase !== 'play' || actionPendingRef.current || stagedGroups.length > 0) {
      return;
    }
    if (state.drawnFromDiscardId && cardId === state.drawnFromDiscardId && rawHand.length > 1) {
      setFeedbackMsg(
        lang === 'ar'
          ? 'لا يمكنك رمي نفس الورقة التي سحبتها للتو من الأرض!'
          : 'Cannot immediately discard the card just drawn from Discard!',
      );
      return;
    }
    dispatchTurnAction({ type: 'discard', cardId });
    setSelectedIds([]);
    setFeedbackMsg(null);
  };

  const handleAutoMeld = () => {
    if (!canAutoMeld || actionPendingRef.current) return;
    const groupIds = smartPartition.groups.map((g) => g.cards.map((c) => c.id));
    dispatchTurnAction({ type: 'meld', groups: groupIds });
    setSelectedIds([]);
    setStagedGroups([]);
    setFeedbackMsg(null);
  };

  const handleSubmitManualMelds = () => {
    if (!canSubmitManualMelds || actionPendingRef.current) return;
    dispatchTurnAction({ type: 'meld', groups: combinedGroups });
    setSelectedIds([]);
    setStagedGroups([]);
    setFeedbackMsg(null);
  };

  const handleDiscard = () => {
    if (!canDiscard || actionPendingRef.current) return;
    dispatchTurnAction({ type: 'discard', cardId: selectedIds[0] });
    setSelectedIds([]);
    setFeedbackMsg(null);
  };

  const handleMeldClick = (meld: RummyTableMeld) => {
    if (!isMyTurn || actionPendingRef.current || state.turnPhase !== 'play' || selectedIds.length !== 1) return;
    if (!myOpened) {
      setFeedbackMsg(
        lang === 'ar'
          ? 'يجب النزول بـ 51 نقطة أولاً قبل التركيب أو سحب الجوكر!'
          : 'Open with 51+ points first before laying off or swapping Jokers!',
      );
      return;
    }
    const card = cardById.get(selectedIds[0]);
    if (!card) return;

    const jokerIdx = meld.cards.findIndex((c) => c.suit === 'joker');
    if (jokerIdx !== -1 && card.suit !== 'joker') {
      const swapCand = meld.cards.map((c, i) => (i === jokerIdx ? card : c));
      const swapCheck = validateRummyMeld(swapCand);
      if (swapCheck.valid && swapCheck.type === meld.type) {
        dispatchTurnAction({ type: 'swap-joker', cardId: card.id, meldId: meld.id });
        setSelectedIds([]);
        setFeedbackMsg(null);
        return;
      }
    }

    const layCheck = validateRummyMeld([...meld.cards, card]);
    if (layCheck.valid && layCheck.type === meld.type) {
      dispatchTurnAction({ type: 'layoff', cardId: card.id, meldId: meld.id });
      setSelectedIds([]);
      setFeedbackMsg(null);
      return;
    }

    setFeedbackMsg(
      lang === 'ar'
        ? 'هذه الورقة لا تناسب هذه المجموعة.'
        : 'Selected card does not fit that meld.',
    );
  };

  const selectedSingleCard = selectedIds.length === 1 ? cardById.get(selectedIds[0]) ?? null : null;

  return (
    <div className="w-full flex-1 flex flex-col justify-between">
      {/* FULL-BLEED JAWAKER MAHOGANY & EMERALD BAIZE CARD TABLE */}
      <div className="arena-baize relative flex-1 rounded-[28px] px-2.5 py-3 sm:p-4 flex flex-col justify-between gap-2.5 text-white overflow-hidden min-h-[76dvh] sm:min-h-[630px]">
        {/* TOP ROW: Compact Round/51 Gauge Pill + Floating Circular Opponents */}
        <div className="relative z-10 w-full flex flex-col items-center gap-2">
          <div className="w-full flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-black/45 border border-amber-300/35 px-2.5 py-0.5 text-[10px] font-black text-amber-200">
                {lang === 'ar' ? `جولة ${roundNumber}` : `R${roundNumber}`}
                {seriesTargetWins ? ` • 🏆${seriesTargetWins}` : ''}
              </span>
              {!myOpened ? (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-black border tabular-nums ${
                    gaugePoints >= 51
                      ? 'bg-emerald-500 text-slate-950 border-white animate-pulse'
                      : 'bg-black/45 text-amber-200 border-amber-300/35'
                  }`}
                >
                  {lang === 'ar' ? `جاهز للنزول: ${gaugePoints}/51` : `Ready: ${gaugePoints}/51`}
                </span>
              ) : (
                <span className="rounded-full bg-emerald-500 text-slate-950 px-2.5 py-0.5 text-[10px] font-black">
                  {lang === 'ar' ? 'نازل 51 ✓' : 'Opened ✓'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <TurnCountdownPill
                deadline={turnDeadline}
                serverClockOffsetMs={serverClockOffsetMs}
                active={state.status === 'playing'}
                lang={lang}
              />
              {myWins > 0 && (
                <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[10px] font-black text-amber-200">
                  🏆 {myWins}
                </span>
              )}
            </div>
          </div>

          <div className="w-full flex flex-wrap items-center justify-center gap-3 sm:gap-8">
            {opponents.map((opp) => (
              <RummyOpponentSeat
                key={opp.id}
                opp={opp}
                count={(state.hands[opp.id] ?? []).length}
                opened={Boolean(state.hasOpened[opp.id])}
                wins={seriesStats?.[opp.id]?.wins ?? 0}
                isTurn={currentPlayer?.id === opp.id && state.status === 'playing'}
                seatEventText={seatEvent?.playerId === opp.id ? seatEvent.text : null}
                lang={lang}
                cardBackSkin={cardBackSkin}
              />
            ))}
          </div>
        </div>

        {/* CENTER FELT STAGE: Stock + Discard + Clear 1-Line Step Guide + Table Melds */}
        <div className="relative z-10 w-full flex-1 flex flex-col items-center justify-center gap-2.5">
          {!spectatorMode && (
            <FirstMoveHint
              gameKey="rummy51"
              moveCount={state.moveCount}
              textAr={
                state.turnPhase === 'play'
                  ? 'معك 15 ورقة — نزّل مجموعات 51 نقطة أو اختر ورقة ثم اضغط «ارمِ الورقة»'
                  : 'اسحب ورقة من الكومة أو الأرض، ثم نزّل 51 نقطة أو ارمِ ورقة لإنهاء دورك'
              }
              textEn={
                state.turnPhase === 'play'
                  ? 'You start with 15 cards — meld 51+ points or pick a card and tap Discard'
                  : 'Draw from stock or discard, then meld 51+ points or discard a card'
              }
              lang={lang}
              darkSurface
            />
          )}
          {/* Center Stock & Discard Piles */}
          <div className="relative flex items-center justify-center gap-6 sm:gap-10 py-1">
            {/* 3D Ornate Stock Deck */}
            <button
              type="button"
              data-testid="rummy-draw-stock"
              disabled={!isMyTurn || aiThinking || actionPending || needsPrivacyReveal || state.turnPhase !== 'draw'}
              aria-label={lang === 'ar' ? 'اسحب من الكومة' : 'Draw from Stock'}
              onClick={() => {
                if (actionPendingRef.current || needsPrivacyReveal) return;
                dispatchTurnAction({ type: 'draw', source: 'stock' });
              }}
              className={`relative w-[74px] h-[106px] sm:w-[84px] sm:h-[120px] rounded-[11px] transition-transform duration-150 select-none ${
                isMyTurn && !aiThinking && state.turnPhase === 'draw'
                  ? 'ring-4 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.75)] hover:-translate-y-1.5 active:scale-95 cursor-pointer'
                  : 'brightness-90 cursor-not-allowed shadow-xl'
              }`}
            >
              <span className="pointer-events-none absolute inset-0 translate-x-[4px] translate-y-[5px] rounded-[11px] bg-rose-950 border border-amber-300/60" />
              <span className="pointer-events-none absolute inset-0 translate-x-[2px] translate-y-[2.5px] rounded-[11px] bg-rose-900 border border-amber-200/80" />
              <span className="relative block w-full h-full">
                <RummyCardBackSvg skin={cardBackSkin} />
              </span>
              <span
                className={`absolute -bottom-2.5 inset-x-1 py-0.5 rounded-full text-[10px] font-black text-center shadow border border-white/40 ${
                  isMyTurn && !aiThinking && state.turnPhase === 'draw'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-950/90 text-amber-100'
                }`}
              >
                {lang === 'ar' ? `سحب (${state.drawPile.length})` : `Stock (${state.drawPile.length})`}
              </span>
            </button>

            {/* Discard Pile (Top Card) */}
            <div className="relative flex flex-col items-center">
              {topDiscard ? (
                <div
                  key={topDiscard.id}
                  className={`animate-card-land ${
                    isMyTurn && !aiThinking && state.turnPhase === 'draw'
                      ? 'ring-4 ring-amber-300 rounded-[11px] shadow-[0_0_22px_rgba(251,191,36,0.65)]'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    data-testid="rummy-draw-discard"
                    aria-label={lang === 'ar' ? 'سحب ورقة الأرض' : 'Take Discard Card'}
                    disabled={
                      !isMyTurn || aiThinking || actionPending || needsPrivacyReveal || state.turnPhase !== 'draw'
                    }
                    onClick={() => {
                      if (actionPendingRef.current || needsPrivacyReveal) return;
                      dispatchTurnAction({ type: 'draw', source: 'discard' });
                    }}
                    className={`w-[74px] h-[106px] sm:w-[84px] sm:h-[120px] rounded-[11px] shadow-2xl block transition-transform ${
                      isMyTurn && !aiThinking && state.turnPhase === 'draw'
                        ? 'cursor-pointer hover:-translate-y-1.5 active:scale-95'
                        : 'cursor-default'
                    }`}
                  >
                    <RummyCardSvg card={topDiscard} />
                  </button>
                </div>
              ) : (
                <div
                  data-testid="rummy-draw-discard"
                  className="w-[74px] h-[106px] sm:w-[84px] sm:h-[120px] rounded-[11px] border-2 border-dashed border-amber-200/45 bg-black/20 text-emerald-100/80 flex items-center justify-center text-xs font-bold"
                >
                  {lang === 'ar' ? 'الأرض' : 'Discard'}
                </div>
              )}
              <span className="mt-1.5 text-[10px] font-bold text-emerald-100/85">
                {lang === 'ar' ? 'الأرض' : 'Discard'}
              </span>
            </div>

            {/* Center Event Burst */}
            {burstText && (
              <div
                key={burstText.id}
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
              >
                <div className="animate-uno-callout px-4 py-1.5 rounded-2xl border-2 border-amber-200 bg-gradient-to-r from-amber-500 to-rose-600 text-white text-xs sm:text-sm font-black shadow-2xl whitespace-nowrap">
                  {burstText.text}
                </div>
              </div>
            )}
          </div>

          {/* Table Melds Felt Zone (Only tall when melds exist!) */}
          <div className="w-full rounded-2xl px-3 py-2 border border-amber-200/20 bg-black/22 min-h-[56px]">
            {state.tableMelds.length === 0 ? (
              <div className="text-[11px] text-center py-2 font-semibold text-emerald-100/75">
                {state.moveCount === 0 && isMyTurn
                  ? lang === 'ar'
                    ? 'منطقة نزول المجموعات (51+ نقطة)'
                    : 'Table meld zone (51+ points to open)'
                  : isMyTurn
                    ? state.turnPhase === 'draw'
                      ? lang === 'ar'
                        ? 'اسحب ورقة من الكومة أو من الأرض لتبدأ دورك'
                        : 'Draw a card from Stock or Discard to start your turn'
                      : lang === 'ar'
                        ? 'المجموعات الجاهزة مُجمّعة بأسفل يدك — أو اضغط مرتين على أي ورقة لرميها'
                        : 'Ready melds are auto-grouped below — or double-tap any card to discard'
                    : lang === 'ar'
                      ? `دور ${currentPlayer?.name}...`
                      : `${currentPlayer?.name}'s turn...`}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {state.tableMelds.map((meld) => {
                  const owner = state.players.find((p) => p.id === meld.ownerId);
                  let actionHint: string | null = null;
                  if (selectedSingleCard && isMyTurn && myOpened && state.turnPhase === 'play') {
                    const jIdx = meld.cards.findIndex((c) => c.suit === 'joker');
                    if (jIdx !== -1 && selectedSingleCard.suit !== 'joker') {
                      const chk = validateRummyMeld(
                        meld.cards.map((c, i) => (i === jIdx ? selectedSingleCard : c)),
                      );
                      if (chk.valid && chk.type === meld.type) {
                        actionHint = lang === 'ar' ? '🃏 اسحب الجوكر!' : '🃏 Swap Joker!';
                      }
                    }
                    if (!actionHint) {
                      const chk = validateRummyMeld([...meld.cards, selectedSingleCard]);
                      if (chk.valid && chk.type === meld.type) {
                        actionHint = lang === 'ar' ? '➕ ركّب هنا' : '➕ Lay-off';
                      }
                    }
                  }
                  const clickable = isMyTurn && state.turnPhase === 'play' && selectedIds.length === 1;
                  return (
                    <div
                      key={meld.id}
                      onClick={() => clickable && handleMeldClick(meld)}
                      className={`rounded-xl p-1 border flex flex-col gap-0.5 transition-transform ${
                        actionHint
                          ? 'border-amber-300 bg-amber-400/25 ring-2 ring-amber-300 cursor-pointer scale-105 shadow-lg'
                          : clickable
                            ? 'border-emerald-300/45 bg-black/25 cursor-pointer'
                            : 'border-white/15 bg-black/25'
                      }`}
                    >
                      <div dir="ltr" className="flex items-center -space-x-1.5">
                        {meld.cards.map((c) => (
                          <InteractiveRummyCard key={c.id} card={c} size="xs" />
                        ))}
                      </div>
                      <div className="text-[9px] font-bold text-emerald-100/90 px-1 flex items-center justify-between gap-2">
                        <span>{actionHint ?? (meld.type === 'run' ? (lang === 'ar' ? 'سيريا' : 'Run') : (lang === 'ar' ? 'ترس' : 'Set'))}</span>
                        <span className="opacity-70">{owner?.name}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM EFFORTLESS JAWAKER HAND CONTROLS + AUTO-GROUPED CARD FAN */}
        {!spectatorMode && effectiveViewerId && (
          <div className="relative z-10 w-full flex flex-col gap-1.5">
            {/* SMART 1-TAP ACTION BAR (Only shows relevant glowing actions — zero clutter!) */}
            {!needsPrivacyReveal && isMyTurn && state.turnPhase === 'play' && (
              <div className="flex flex-wrap items-center justify-center gap-2 px-1">
                {/* 1-TAP AUTO-MELD BUTTON (Jawaker Hero Feature!) */}
                {canAutoMeld && (
                  <button
                    type="button"
                    data-testid="rummy-auto-meld-btn"
                    onClick={handleAutoMeld}
                    className="btn-game-success px-4 py-2 rounded-xl text-xs sm:text-sm font-black cursor-pointer animate-pulse"
                  >
                    ✨{' '}
                    {lang === 'ar'
                      ? `نزول تلقائي (${smartPartition.totalPoints} نقطة)!`
                      : `Auto-Meld (${smartPartition.totalPoints} pts)!`}
                  </button>
                )}

                {/* 1-TAP LAYOFF / JOKER SWAP SUGGESTION */}
                {quickTableAction && (
                  <button
                    type="button"
                    onClick={() => {
                      if (actionPendingRef.current) return;
                      dispatchTurnAction({
                        type: quickTableAction.kind,
                        cardId: quickTableAction.card.id,
                        meldId: quickTableAction.meldId,
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-lg cursor-pointer"
                  >
                    {quickTableAction.kind === 'swap-joker'
                      ? lang === 'ar'
                        ? `🃏 اسحب الجوكر بـ ${rummyRankLabel(quickTableAction.card.rank)}${SUIT_GLYPH[quickTableAction.card.suit]}`
                        : `🃏 Steal Joker (${rummyRankLabel(quickTableAction.card.rank)}${SUIT_GLYPH[quickTableAction.card.suit]})`
                      : lang === 'ar'
                        ? `➕ ركّب ${rummyRankLabel(quickTableAction.card.rank)}${SUIT_GLYPH[quickTableAction.card.suit]}`
                        : `➕ Lay-off ${rummyRankLabel(quickTableAction.card.rank)}${SUIT_GLYPH[quickTableAction.card.suit]}`}
                  </button>
                )}

                {/* Manual Meld Submit (kept with data-testid="rummy-meld-btn" for pro manual control) */}
                {(canSubmitManualMelds || selectedIds.length >= 2) && (
                  <button
                    type="button"
                    data-testid="rummy-meld-btn"
                    disabled={!canSubmitManualMelds}
                    onClick={handleSubmitManualMelds}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${
                      canSubmitManualMelds
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow cursor-pointer'
                        : 'bg-black/40 text-white/40 cursor-not-allowed'
                    }`}
                  >
                    ⬇️ {lang === 'ar' ? `أنزل المحدد (${manualMeldPoints})` : `Meld Selected (${manualMeldPoints})`}
                  </button>
                )}

                {canStageCurrent && !myOpened && manualMeldPoints < 51 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStagedGroups((p) => [...p, selectedIds]);
                      setSelectedIds([]);
                    }}
                    className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black cursor-pointer"
                  >
                    ➕ {lang === 'ar' ? `تجهيز (+${selectedValidation?.valid ? selectedValidation.points : 0})` : `Stage`}
                  </button>
                )}

                {/* PROMINENT 1-TAP DISCARD BUTTON */}
                <button
                  type="button"
                  data-testid="rummy-discard-btn"
                  disabled={!canDiscard}
                  onClick={handleDiscard}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition ${
                    canDiscard
                      ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg border border-rose-200/60 cursor-pointer'
                      : 'bg-black/35 text-white/45 border border-white/10 cursor-not-allowed'
                  }`}
                >
                  🗑️{' '}
                  {selectedSingleCard && canDiscard
                    ? lang === 'ar'
                      ? `ارمِ ${rummyRankLabel(selectedSingleCard.rank)}${SUIT_GLYPH[selectedSingleCard.suit]}`
                      : `Discard ${rummyRankLabel(selectedSingleCard.rank)}${SUIT_GLYPH[selectedSingleCard.suit]}`
                    : lang === 'ar'
                      ? 'حدّد ورقة للرمي'
                      : 'Select 1 to Discard'}
                </button>
              </div>
            )}

            {(feedbackMsg || isSameDrawnDiscard) && (
              <div className="mx-auto rounded-full bg-amber-500/25 border border-amber-300/60 px-3 py-0.5 text-[11px] font-bold text-amber-100 text-center">
                ⚠️{' '}
                {feedbackMsg ??
                  (lang === 'ar'
                    ? 'لا يمكنك رمي نفس الورقة التي سحبتها للتو من الأرض!'
                    : 'Cannot immediately discard the card just taken from Discard!')}
              </div>
            )}

            {/* Compact Sort & Hand Toolbar */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-black/45 border border-white/15 px-2.5 py-0.5 text-[11px] font-extrabold">
                  {lang === 'ar' ? `أوراقك (${rawHand.length})` : `Hand (${rawHand.length})`}
                </span>
                {selectedIds.length === 1 && (
                  <div dir="ltr" className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      data-testid="rummy-move-left"
                      aria-label="Move card left"
                      onClick={() => moveSelectedCard(-1)}
                      className="rounded-full bg-black/45 hover:bg-black/65 border border-white/20 px-2 py-0.5 text-[10px] font-black cursor-pointer"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      data-testid="rummy-move-right"
                      aria-label="Move card right"
                      onClick={() => moveSelectedCard(1)}
                      className="rounded-full bg-black/45 hover:bg-black/65 border border-white/20 px-2 py-0.5 text-[10px] font-black cursor-pointer"
                    >
                      ▶
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="rummy-sort-smart"
                  onClick={() => {
                    setCustomOrder(null);
                    setSortMode('smart');
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border transition cursor-pointer ${
                    sortMode === 'smart' && !customOrder
                      ? 'bg-amber-400 text-slate-950 border-white'
                      : 'bg-black/35 text-emerald-100 border-white/15 hover:bg-white/10'
                  }`}
                >
                  ✨ {lang === 'ar' ? 'ذكي' : 'Smart'}
                </button>
                <button
                  type="button"
                  data-testid="rummy-sort-suit"
                  onClick={() => {
                    setCustomOrder(null);
                    setSortMode('suit');
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                    sortMode === 'suit' && !customOrder
                      ? 'bg-white text-slate-950 border-white'
                      : 'bg-black/35 text-emerald-100 border-white/15 hover:bg-white/10'
                  }`}
                >
                  ♠♥
                </button>
                <button
                  type="button"
                  data-testid="rummy-sort-rank"
                  onClick={() => {
                    setCustomOrder(null);
                    setSortMode('rank');
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                    sortMode === 'rank' && !customOrder
                      ? 'bg-white text-slate-950 border-white'
                      : 'bg-black/35 text-emerald-100 border-white/15 hover:bg-white/10'
                  }`}
                >
                  A-K
                </button>
              </div>
            </div>

            {/* SMART AUTO-GROUPED BADGES (Shows every ready Run/Set inside your hand at a glance!) */}
            {!needsPrivacyReveal && sortMode === 'smart' && !customOrder && smartPartition.groups.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 px-1">
                {smartPartition.groups.map((grp, idx) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setSelectedIds(grp.cards.map((c) => c.id))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black shadow cursor-pointer transition hover:scale-105 ${
                      GROUP_BADGE_COLORS[idx % GROUP_BADGE_COLORS.length]
                    }`}
                  >
                    {grp.type === 'run'
                      ? lang === 'ar'
                        ? `سيريا • ${grp.points}`
                        : `Run • ${grp.points}`
                      : lang === 'ar'
                        ? `ترس • ${grp.points}`
                        : `Set • ${grp.points}`}
                  </button>
                ))}
              </div>
            )}

            {/* PRIVACY CURTAIN OR SINGLE-ROW SMOOTH SCROLLING CARD FAN */}
            {needsPrivacyReveal ? (
              <div className="py-6 flex flex-col items-center justify-center gap-2.5 text-center">
                <div className="text-xs sm:text-sm font-bold text-emerald-50">
                  🔒{' '}
                  {lang === 'ar'
                    ? `مرّر الجهاز إلى ${currentPlayer?.name} — الأوراق مخفية`
                    : `Pass device to ${currentPlayer?.name} — cards hidden`}
                </div>
                <button
                  type="button"
                  data-testid="privacy-reveal-btn"
                  onClick={() => setRevealedForPlayerId(currentPlayer?.id ?? null)}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-black shadow-lg cursor-pointer"
                >
                  {lang === 'ar'
                    ? `اكشف أوراق ${currentPlayer?.name}`
                    : `Reveal ${currentPlayer?.name}'s Cards`}
                </button>
              </div>
            ) : (
              <div className="relative w-full">
                {/* Subtle horizontal scroll fade hints so mobile players know all 15 cards are swipeable */}
                {sortedHand.length >= 10 && (
                  <>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 z-30 w-5 bg-gradient-to-r from-[#0d4a2e]/90 to-transparent sm:hidden"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-0 z-30 w-6 bg-gradient-to-l from-[#0d4a2e]/95 to-transparent sm:hidden"
                    />
                  </>
                )}
                <div dir="ltr" className="w-full overflow-x-auto no-scrollbar pt-5 pb-1.5 px-1">
                  <div
                    data-testid="rummy-hand"
                    dir="ltr"
                    className="flex items-end w-fit mx-auto px-3"
                  >
                  {sortedHand.map((card, idx) => {
                    const isSel = selectedIds.includes(card.id);
                    const gIdx = cardGroupIndex.get(card.id);
                    const prevGIdx = idx > 0 ? cardGroupIndex.get(sortedHand[idx - 1].id) : undefined;
                    // Insert crisp visual gap between distinct auto-detected meld groups!
                    const isGroupBoundary = idx > 0 && gIdx !== prevGIdx;
                    const overlap =
                      idx === 0
                        ? 0
                        : isGroupBoundary
                          ? 6
                          : sortedHand.length >= 12
                            ? -34
                            : sortedHand.length >= 9
                              ? -26
                              : -14;
                    const isQuickLayoffCard = quickTableAction?.card.id === card.id;

                    return (
                      <div
                        key={card.id}
                        style={{ marginLeft: overlap, zIndex: isSel ? 35 : idx }}
                        className="relative transition-transform hover:z-40"
                      >
                        <InteractiveRummyCard
                          card={card}
                          selected={isSel}
                          staged={stagedIdSet.has(card.id)}
                          groupRing={
                            gIdx !== undefined
                              ? GROUP_RING_COLORS[gIdx % GROUP_RING_COLORS.length]
                              : ''
                          }
                          layoffHint={isQuickLayoffCard}
                          disabled={!isMyTurn || aiThinking}
                          testId={`rummy-card-${card.id}`}
                          onClick={() => toggleSelect(card.id)}
                          onDoubleClick={() => handleQuickDoubleTapDiscard(card.id)}
                        />
                      </div>
                    );
                  })}
                  </div>
                </div>
                {sortedHand.length >= 10 && (
                  <div
                    data-testid="rummy-hand-scroll-hint"
                    className="text-center text-[10px] font-semibold text-emerald-100/75 pb-0.5 sm:hidden"
                  >
                    {lang === 'ar'
                      ? 'اسحب الشريط يميناً أو يساراً لعرض كامل الأوراق'
                      : 'Swipe cards horizontally to see your full hand'}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
