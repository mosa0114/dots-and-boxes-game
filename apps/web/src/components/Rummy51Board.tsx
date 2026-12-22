import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  validateRummyMeld,
  type Rummy51State,
  type RummyCard,
  type RummySuit,
  type RummyTableMeld,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import type { Rummy51PlayerAction } from '../socket';
import { playCardFlip, playUnoShout } from '../sound';

interface Rummy51BoardProps {
  state: Rummy51State;
  viewerPlayerId: string | null;
  isLocalPassAndPlay?: boolean;
  onAction: (action: Rummy51PlayerAction) => void;
  theme: BoardTheme;
  lang: Lang;
  aiThinking?: boolean;
  spectatorMode?: boolean;
}

const SUIT_ICON: Record<RummySuit | 'joker', string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '🃏',
};

const SUIT_ORDER: Record<RummySuit | 'joker', number> = {
  spades: 0,
  hearts: 1,
  clubs: 2,
  diamonds: 3,
  joker: 4,
};

function rankLabel(rank: number): string {
  if (rank === 0) return 'JK';
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

const PlayingCard: React.FC<{
  card: RummyCard;
  size?: 'xs' | 'sm' | 'md';
  selected?: boolean;
  staged?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
}> = ({ card, size = 'md', selected = false, staged = false, onClick, disabled, testId }) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const isJoker = card.suit === 'joker';
  const dims =
    size === 'xs'
      ? 'w-9 h-13 rounded-md text-xs'
      : size === 'sm'
        ? 'w-14 h-20 rounded-xl text-sm'
        : 'w-14 h-22 sm:w-16 sm:h-24 rounded-xl text-sm';

  const colorCls = isJoker
    ? 'text-purple-700'
    : isRed
      ? 'text-rose-600'
      : 'text-slate-900';

  return (
    <button
      type="button"
      data-testid={testId}
      data-selected={selected ? 'true' : 'false'}
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`relative shrink-0 ${dims} bg-white border-2 select-none flex flex-col items-center justify-between p-1 shadow-sm transition-all duration-150 ${
        selected
          ? 'border-amber-500 ring-3 ring-amber-300 -translate-y-3 shadow-lg z-10'
          : staged
            ? 'border-emerald-500 bg-emerald-50 -translate-y-1.5 opacity-85'
            : 'border-slate-300 hover:border-slate-400'
      } ${onClick && !disabled ? 'cursor-pointer hover:-translate-y-1.5' : ''}`}
    >
      <div dir="ltr" className={`w-full flex items-center justify-between leading-none font-black ${colorCls}`}>
        <span className={size === 'xs' ? 'text-[10px]' : 'text-xs'}>{rankLabel(card.rank)}</span>
        <span className={size === 'xs' ? 'text-[10px]' : 'text-xs'}>{SUIT_ICON[card.suit]}</span>
      </div>
      <div className={`${size === 'xs' ? 'text-base' : 'text-2xl'} leading-none ${colorCls}`}>
        {SUIT_ICON[card.suit]}
      </div>
      {size !== 'xs' && (
        <div className={`w-full text-end leading-none font-black text-[10px] ${colorCls}`}>
          {rankLabel(card.rank)}
        </div>
      )}
    </button>
  );
};

export const Rummy51Board: React.FC<Rummy51BoardProps> = ({
  state,
  viewerPlayerId,
  isLocalPassAndPlay = false,
  onAction,
  theme,
  lang,
  aiThinking = false,
  spectatorMode = false,
}) => {
  const isChalk = theme === 'chalkboard';
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stagedGroups, setStagedGroups] = useState<string[][]>([]);
  const [sortMode, setSortMode] = useState<'suit' | 'rank'>('suit');
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [revealedForPlayerId, setRevealedForPlayerId] = useState<string | null>(viewerPlayerId);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const actionPendingRef = useRef(false);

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

  const currentPlayer = state.players[state.currentPlayerIndex];
  const effectiveViewerId = isLocalPassAndPlay ? currentPlayer?.id ?? null : viewerPlayerId;
  const isMyTurn =
    !spectatorMode &&
    state.status === 'playing' &&
    Boolean(effectiveViewerId && currentPlayer?.id === effectiveViewerId);
  const myOpened = Boolean(effectiveViewerId && state.hasOpened[effectiveViewerId]);

  const rawHand = effectiveViewerId ? state.hands[effectiveViewerId] ?? [] : [];

  // Prune selected/staged ids if hand changes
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

  const sortedHand = useMemo(() => {
    const autoSorted = [...rawHand];
    if (sortMode === 'suit') {
      autoSorted.sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank);
    } else {
      autoSorted.sort((a, b) => a.rank - b.rank || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]);
    }
    if (!customOrder) return autoSorted;
    const rankPos = new Map(customOrder.map((id, idx) => [id, idx]));
    return autoSorted.sort((a, b) => {
      const pa = rankPos.get(a.id) ?? 999;
      const pb = rankPos.get(b.id) ?? 999;
      return pa - pb;
    });
  }, [rawHand, sortMode, customOrder]);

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

  const combinedMeldPoints =
    stagedPoints + (selectedValidation?.valid ? selectedValidation.points : 0);

  const canStageCurrent = Boolean(isMyTurn && state.turnPhase === 'play' && selectedValidation?.valid);

  const combinedGroups: string[][] = useMemo(() => {
    const groups = [...stagedGroups];
    if (selectedValidation?.valid) groups.push(selectedIds);
    return groups;
  }, [stagedGroups, selectedValidation, selectedIds]);

  const canSubmitMelds =
    isMyTurn &&
    state.turnPhase === 'play' &&
    combinedGroups.length > 0 &&
    (myOpened || combinedMeldPoints >= 51);

  const isSameDrawnDiscard =
    selectedIds.length === 1 &&
    Boolean(state.drawnFromDiscardId && selectedIds[0] === state.drawnFromDiscardId && rawHand.length > 1);

  const canDiscard =
    isMyTurn &&
    state.turnPhase === 'play' &&
    selectedIds.length === 1 &&
    stagedGroups.length === 0 &&
    !isSameDrawnDiscard;

  const topDiscard = state.discardPile[state.discardPile.length - 1] ?? null;
  const opponents = state.players.filter((p) => p.id !== effectiveViewerId);

  const toggleSelect = (cardId: string) => {
    if (!isMyTurn || stagedIdSet.has(cardId)) return;
    setFeedbackMsg(null);
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((x) => x !== cardId) : [...prev, cardId],
    );
  };

  const handleStageGroup = () => {
    if (!canStageCurrent) return;
    setStagedGroups((prev) => [...prev, selectedIds]);
    setSelectedIds([]);
  };

  const handleSubmitMelds = () => {
    if (!canSubmitMelds || actionPendingRef.current) return;
    playUnoShout();
    dispatchTurnAction({ type: 'meld', groups: combinedGroups });
    setSelectedIds([]);
    setStagedGroups([]);
    setFeedbackMsg(null);
  };

  const handleDiscard = () => {
    if (!canDiscard || actionPendingRef.current) return;
    playCardFlip();
    dispatchTurnAction({ type: 'discard', cardId: selectedIds[0] });
    setSelectedIds([]);
    setFeedbackMsg(null);
  };

  const handleMeldClick = (meld: RummyTableMeld) => {
    if (!isMyTurn || actionPendingRef.current || state.turnPhase !== 'play' || selectedIds.length !== 1) return;
    if (!myOpened) {
      setFeedbackMsg(
        lang === 'ar'
          ? 'يجب أن تنزل 51 نقطة أولاً قبل التركيب أو استرجاع الجوكر!'
          : 'You must open with 51+ points before laying off or swapping Jokers!',
      );
      return;
    }
    const card = cardById.get(selectedIds[0]);
    if (!card) return;

    // Check if this card can swap a Joker in the meld first
    const jokerIdx = meld.cards.findIndex((c) => c.suit === 'joker');
    if (jokerIdx !== -1 && card.suit !== 'joker') {
      const swapCand = meld.cards.map((c, i) => (i === jokerIdx ? card : c));
      const swapCheck = validateRummyMeld(swapCand);
      if (swapCheck.valid && swapCheck.type === meld.type) {
        playUnoShout();
        dispatchTurnAction({ type: 'swap-joker', cardId: card.id, meldId: meld.id });
        setSelectedIds([]);
        setFeedbackMsg(null);
        return;
      }
    }

    // Otherwise try Lay-off
    const layCheck = validateRummyMeld([...meld.cards, card]);
    if (layCheck.valid && layCheck.type === meld.type) {
      playCardFlip();
      dispatchTurnAction({ type: 'layoff', cardId: card.id, meldId: meld.id });
      setSelectedIds([]);
      setFeedbackMsg(null);
      return;
    }

    setFeedbackMsg(
      lang === 'ar'
        ? 'هذه الورقة لا تناسب هذه المجموعة للتركيب.'
        : 'Selected card cannot be laid off on that meld.',
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-3">
      {/* Opponents Bar with Visual Fanned Card Backs */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {opponents.map((opp) => {
          const count = (state.hands[opp.id] ?? []).length;
          const opened = Boolean(state.hasOpened[opp.id]);
          const isTurn = currentPlayer?.id === opp.id && state.status === 'playing';
          const vis = Math.max(0, Math.min(count, 6));
          const mid = (vis - 1) / 2;
          return (
            <div
              key={opp.id}
              data-testid={`rummy-opponent-${opp.id}`}
              className={`rounded-2xl px-3 py-2 border-2 flex items-center gap-3 transition-all ${
                isTurn
                  ? isChalk
                    ? 'bg-slate-800 border-amber-400 shadow-md'
                    : 'bg-white border-amber-500 shadow-md'
                  : isChalk
                    ? 'bg-slate-800/75 border-slate-700'
                    : 'bg-white/90 border-slate-200'
              }`}
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-black shrink-0"
                style={{ backgroundColor: opp.color }}
              >
                {opp.isAI ? '🤖' : opp.initial || opp.name.slice(0, 1)}
              </span>
              <div>
                <div className={`text-xs font-bold ${isChalk ? 'text-slate-100' : 'text-slate-800'}`}>
                  {opp.name}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      opened
                        ? 'bg-emerald-500 text-white'
                        : isChalk
                          ? 'bg-slate-700 text-slate-400'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {opened
                      ? lang === 'ar'
                        ? 'نزل 51 ✓'
                        : 'Opened 51 ✓'
                      : lang === 'ar'
                        ? 'لم ينزل'
                        : 'Not opened'}
                  </span>
                </div>
              </div>
              {/* Visual Fanned Card Backs + Crisp Count Badge */}
              <div dir="ltr" className="relative flex items-end pt-1 pe-1.5">
                {Array.from({ length: vis }).map((_, idx) => {
                  const rot = vis === 1 ? 0 : (idx - mid) * 7;
                  return (
                    <span
                      key={idx}
                      style={{
                        transform: `rotate(${rot}deg)`,
                        marginLeft: idx === 0 ? 0 : -10,
                      }}
                      className="inline-flex w-4.5 h-6.5 rounded-[4px] bg-gradient-to-br from-amber-700 via-rose-900 to-slate-950 border border-amber-100/90 shadow-xs"
                    />
                  );
                })}
                <span
                  className={`absolute -top-0.5 -right-0.5 min-w-[19px] h-[19px] px-1 rounded-full flex items-center justify-center text-[10px] font-black tabular-nums border-2 border-white shadow ${
                    count <= 3 ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
                  }`}
                >
                  {count}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Luxury Green Baize Arabic Card Table: Stock + Discard + Melded Sets/Runs */}
      <div className="arena-baize rounded-3xl p-4 sm:p-5 flex flex-col gap-4 text-white">
        {/* Phase indicator + Stock & Discard */}
        <div className="flex flex-wrap items-center justify-center gap-5">
          {/* Stock */}
          <button
            type="button"
            data-testid="rummy-draw-stock"
            disabled={!isMyTurn || aiThinking || actionPending || needsPrivacyReveal || state.turnPhase !== 'draw'}
            onClick={() => {
              if (actionPendingRef.current || needsPrivacyReveal) return;
              playCardFlip();
              dispatchTurnAction({ type: 'draw', source: 'stock' });
            }}
            className={`relative w-20 h-28 rounded-xl bg-gradient-to-br from-amber-700 via-rose-900 to-slate-950 border-2 border-amber-200/90 shadow-lg flex flex-col items-center justify-center gap-1 transition-all ${
              isMyTurn && !aiThinking && state.turnPhase === 'draw'
                ? 'ring-3 ring-amber-300 hover:-translate-y-1 cursor-pointer'
                : 'opacity-75 cursor-not-allowed'
            }`}
          >
            <span className="text-lg">🂠</span>
            <span className="text-[11px] font-black text-amber-100">
              {lang === 'ar' ? 'الكومة' : 'Stock'}
            </span>
            <span className="text-[10px] font-bold text-amber-200/90">{state.drawPile.length}</span>
          </button>

          {/* Discard */}
          <div className="flex flex-col items-center gap-1">
            {topDiscard ? (
              <div
                key={topDiscard.id}
                className={`animate-card-land ${
                  isMyTurn && !aiThinking && state.turnPhase === 'draw'
                    ? 'ring-3 ring-amber-300 rounded-xl'
                    : ''
                }`}
              >
                <PlayingCard
                  card={topDiscard}
                  size="md"
                  testId="rummy-draw-discard"
                  disabled={!isMyTurn || aiThinking || actionPending || needsPrivacyReveal || state.turnPhase !== 'draw'}
                  onClick={() => {
                    if (actionPendingRef.current || needsPrivacyReveal) return;
                    playCardFlip();
                    dispatchTurnAction({ type: 'draw', source: 'discard' });
                  }}
                />
              </div>
            ) : (
              <div
                data-testid="rummy-draw-discard"
                className="w-16 h-24 rounded-xl border-2 border-dashed border-emerald-300/60 text-emerald-100/80 flex items-center justify-center text-[11px] font-bold"
              >
                {lang === 'ar' ? 'الأرض' : 'Discard'}
              </div>
            )}
            <span className="text-[10px] font-bold text-emerald-100/85">
              {lang === 'ar' ? 'ورقة الأرض' : 'Discard Pile'}
            </span>
          </div>

          {/* Turn Phase Instruction + Circular 51-Pt Gauge */}
          <div className="max-w-xs rounded-2xl px-3.5 py-2.5 border border-amber-300/35 bg-black/30 backdrop-blur-xs flex items-center gap-3 text-xs font-bold leading-relaxed text-emerald-50">
            {!myOpened && (
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90">
                  <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="4" />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    fill="none"
                    stroke={combinedMeldPoints >= 51 ? '#4ade80' : '#fbbf24'}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={113}
                    strokeDashoffset={113 - (Math.min(51, combinedMeldPoints) / 51) * 113}
                  />
                </svg>
                <span className="absolute text-[10px] font-black tabular-nums text-amber-200">
                  {combinedMeldPoints}/51
                </span>
              </div>
            )}
            <div>
              {isMyTurn ? (
                state.turnPhase === 'draw' ? (
                  <span>
                    👆{' '}
                    {lang === 'ar'
                      ? 'الخطوة 1: اسحب ورقة من الكومة أو من الأرض'
                      : 'Step 1: Draw a card from Stock or Discard'}
                  </span>
                ) : (
                  <span>
                    🎴{' '}
                    {lang === 'ar'
                      ? myOpened
                        ? 'الخطوة 2: أنزل مجموعات أو ركّب على الطاولة، ثم ارمِ ورقة واحدة'
                        : 'الخطوة 2: حدّد أوراقك للنزول بـ 51+ نقطة، أو اختر ورقة واحدة للرمي'
                      : myOpened
                        ? 'Step 2: Meld/Lay-off on table, then discard 1 card'
                        : 'Step 2: Select 51+ pts of melds to open, or select 1 card to discard'}
                  </span>
                )
              ) : (
                <span>
                  ⏳{' '}
                  {aiThinking
                    ? lang === 'ar'
                      ? 'الكمبيوتر يرتّب أوراقه...'
                      : 'Bot is playing...'
                    : lang === 'ar'
                      ? `دور ${currentPlayer?.name}`
                      : `${currentPlayer?.name}'s turn`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Table Melds Area inside Baize Felt */}
        <div className="rounded-2xl p-3 border border-amber-200/25 bg-black/22 min-h-[88px]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-extrabold text-amber-100">
              {lang === 'ar'
                ? `المجموعات النازلة على الطاولة (${state.tableMelds.length})`
                : `Table Melds (${state.tableMelds.length})`}
            </span>
            {isMyTurn && myOpened && selectedIds.length === 1 && state.tableMelds.length > 0 && (
              <span className="text-[11px] font-bold text-amber-300">
                {lang === 'ar'
                  ? 'اضغط على المجموعة المضيئة للتركيب أو استرجاع الجوكر 🃏'
                  : 'Click a glowing meld to lay-off or swap Joker 🃏'}
              </span>
            )}
          </div>

          {state.tableMelds.length === 0 ? (
            <div className="text-xs text-center py-4 font-semibold text-emerald-100/70">
              {lang === 'ar'
                ? 'لا توجد مجموعات نازلة بعد — اجمع 51 نقطة للنزول الأول!'
                : 'No melds on the table yet — reach 51 pts for opening meld!'}
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {state.tableMelds.map((meld) => {
                const owner = state.players.find((p) => p.id === meld.ownerId);
                const singleCard =
                  isMyTurn && myOpened && state.turnPhase === 'play' && selectedIds.length === 1
                    ? cardById.get(selectedIds[0]) ?? null
                    : null;
                let canSwapThis = false;
                let canLayOffThis = false;
                if (singleCard) {
                  const jIdx = meld.cards.findIndex((c) => c.suit === 'joker');
                  if (jIdx !== -1 && singleCard.suit !== 'joker') {
                    const chk = validateRummyMeld(
                      meld.cards.map((c, i) => (i === jIdx ? singleCard : c)),
                    );
                    canSwapThis = Boolean(chk.valid && chk.type === meld.type);
                  }
                  if (!canSwapThis) {
                    const chk = validateRummyMeld([...meld.cards, singleCard]);
                    canLayOffThis = Boolean(chk.valid && chk.type === meld.type);
                  }
                }
                const clickable = isMyTurn && state.turnPhase === 'play' && selectedIds.length === 1;
                const actionHint = canSwapThis
                  ? lang === 'ar'
                    ? '🃏 استرجاع الجوكر!'
                    : '🃏 Swap Joker!'
                  : canLayOffThis
                    ? lang === 'ar'
                      ? '➕ تركيب هنا'
                      : '➕ Lay-off here'
                    : null;

                return (
                  <div
                    key={meld.id}
                    onClick={() => clickable && handleMeldClick(meld)}
                    className={`rounded-xl p-1.5 border flex flex-col gap-1 transition-all ${
                      actionHint
                        ? 'border-amber-300 bg-amber-400/25 ring-2 ring-amber-300 cursor-pointer hover:scale-105 shadow-lg'
                        : clickable
                          ? 'border-emerald-300/50 bg-black/25 cursor-pointer hover:border-amber-300/70'
                          : 'border-white/15 bg-black/25'
                    }`}
                  >
                    <div dir="ltr" className="flex items-center gap-0.5">
                      {meld.cards.map((c) => (
                        <PlayingCard key={c.id} card={c} size="xs" />
                      ))}
                    </div>
                    <div className="text-[9px] font-bold text-emerald-100/85 px-1 flex items-center justify-between gap-2">
                      <span>
                        {actionHint ??
                          (meld.type === 'run'
                            ? lang === 'ar'
                              ? 'سيريا'
                              : 'Run'
                            : lang === 'ar'
                              ? 'ترس'
                              : 'Set')}
                      </span>
                      <span className="opacity-75">{owner?.name}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Player Hand & 51-Point Staging Controls */}
      {!spectatorMode && effectiveViewerId && (
        <div
          className={`rounded-2xl p-3 sm:p-4 border-2 flex flex-col gap-3 ${
            isMyTurn
              ? isChalk
                ? 'bg-slate-800/95 border-amber-400'
                : 'bg-white border-amber-400 shadow-md'
              : isChalk
                ? 'bg-slate-800/70 border-slate-700'
                : 'bg-white/85 border-slate-200'
          }`}
        >
          {/* Header + Sort buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`text-xs sm:text-sm font-extrabold ${isChalk ? 'text-slate-100' : 'text-slate-800'}`}>
                {lang === 'ar' ? `أوراقك (${rawHand.length})` : `Your Hand (${rawHand.length})`}
              </span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  myOpened
                    ? 'bg-emerald-500 text-white'
                    : isChalk
                      ? 'bg-slate-700 text-amber-300'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {myOpened
                  ? lang === 'ar'
                    ? 'نازل 51 ✓'
                    : 'Opened ✓'
                  : lang === 'ar'
                    ? `تجهيز النزول: ${combinedMeldPoints} / 51`
                    : `Opening: ${combinedMeldPoints} / 51`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {selectedIds.length === 1 && (
                <div dir="ltr" className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="rummy-move-left"
                    title={lang === 'ar' ? 'حرّك الورقة يساراً' : 'Move card left'}
                    onClick={() => moveSelectedCard(-1)}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-black cursor-pointer ${
                      isChalk ? 'bg-slate-700 text-amber-200 hover:bg-slate-600' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                    }`}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    data-testid="rummy-move-right"
                    title={lang === 'ar' ? 'حرّك الورقة يميناً' : 'Move card right'}
                    onClick={() => moveSelectedCard(1)}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-black cursor-pointer ${
                      isChalk ? 'bg-slate-700 text-amber-200 hover:bg-slate-600' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                    }`}
                  >
                    ▶
                  </button>
                </div>
              )}
              <button
                type="button"
                data-testid="rummy-sort-suit"
                onClick={() => {
                  setCustomOrder(null);
                  setSortMode('suit');
                }}
                className={`min-h-8 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  sortMode === 'suit' && !customOrder
                    ? 'bg-indigo-600 text-white'
                    : isChalk
                      ? 'bg-slate-700 text-slate-300'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {lang === 'ar' ? 'رتّب ♠♥' : 'Sort Suit'}
              </button>
              <button
                type="button"
                data-testid="rummy-sort-rank"
                onClick={() => {
                  setCustomOrder(null);
                  setSortMode('rank');
                }}
                className={`min-h-8 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  sortMode === 'rank' && !customOrder
                    ? 'bg-indigo-600 text-white'
                    : isChalk
                      ? 'bg-slate-700 text-slate-300'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {lang === 'ar' ? 'رتّب A-K' : 'Sort Rank'}
              </button>
            </div>
          </div>

          {/* Live Selection / Meld Action Bar */}
          {!needsPrivacyReveal && isMyTurn && state.turnPhase === 'play' && (
            <div className="flex flex-wrap items-center gap-2">
              {canStageCurrent && (
                <button
                  type="button"
                  onClick={handleStageGroup}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                >
                  ➕{' '}
                  {lang === 'ar'
                    ? `أضف مجموعة (+${selectedValidation?.valid ? selectedValidation.points : 0} نقطة)`
                    : `Stage Group (+${selectedValidation?.valid ? selectedValidation.points : 0} pts)`}
                </button>
              )}

              <button
                type="button"
                data-testid="rummy-meld-btn"
                disabled={!canSubmitMelds}
                onClick={handleSubmitMelds}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                  canSubmitMelds
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow cursor-pointer'
                    : isChalk
                      ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                ⬇️{' '}
                {myOpened
                  ? lang === 'ar'
                    ? `أنزل المجموعة (${combinedMeldPoints})`
                    : `Meld (${combinedMeldPoints} pts)`
                  : lang === 'ar'
                    ? `أنزل الآن (${combinedMeldPoints} / 51)`
                    : `Open Meld (${combinedMeldPoints} / 51)`}
              </button>

              <button
                type="button"
                data-testid="rummy-discard-btn"
                disabled={!canDiscard}
                onClick={handleDiscard}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                  canDiscard
                    ? 'bg-rose-600 hover:bg-rose-500 text-white shadow cursor-pointer'
                    : isChalk
                      ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                🗑️ {lang === 'ar' ? 'ارمِ الورقة المحددة' : 'Discard Selected'}
              </button>

              {(selectedIds.length > 0 || stagedGroups.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setStagedGroups([]);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    isChalk ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {lang === 'ar' ? 'إلغاء التحديد' : 'Clear'}
                </button>
              )}

              {isSameDrawnDiscard && (
                <span className="text-xs font-bold text-amber-500">
                  ⚠️{' '}
                  {lang === 'ar'
                    ? 'قانون 51: لا يمكنك رمي نفس الورقة التي سحبتها للتو من الأرض!'
                    : 'Rule: You cannot immediately discard the exact card just drawn from Discard!'}
                </span>
              )}

              {selectedCards.length >= 3 && selectedValidation && !selectedValidation.valid && (
                <span className="text-xs font-bold text-rose-500">
                  {lang === 'ar'
                    ? 'التحديد الحالي لا يشكّل سيريا أو ترساً صالحاً'
                    : 'Selection is not a valid Run or Set'}
                </span>
              )}
            </div>
          )}

          {feedbackMsg && (
            <div className="text-xs font-bold text-amber-500 bg-amber-500/10 rounded-lg px-3 py-1.5">
              ⚠️ {feedbackMsg}
            </div>
          )}

          {needsPrivacyReveal ? (
            <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
              <div className={`text-sm font-bold ${isChalk ? 'text-slate-200' : 'text-slate-700'}`}>
                🔒{' '}
                {lang === 'ar'
                  ? `مرّر الجهاز إلى ${currentPlayer?.name} — الأوراق مخفية لحماية اللعب`
                  : `Pass device to ${currentPlayer?.name} — cards hidden`}
              </div>
              <button
                type="button"
                data-testid="privacy-reveal-btn"
                onClick={() => setRevealedForPlayerId(currentPlayer?.id ?? null)}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-sm font-black shadow cursor-pointer"
              >
                {lang === 'ar' ? `اكشف أوراق ${currentPlayer?.name}` : `Reveal ${currentPlayer?.name}'s Cards`}
              </button>
            </div>
          ) : (
            <div
              data-testid="rummy-hand"
              dir="ltr"
              className="flex flex-wrap items-end justify-center gap-y-2.5 pb-2 pt-4 px-2"
            >
              {sortedHand.map((card, idx) => {
                const isSel = selectedIds.includes(card.id);
                const overlapCls =
                  idx === 0
                    ? ''
                    : sortedHand.length >= 12
                      ? '-ms-5 sm:-ms-4.5'
                      : sortedHand.length >= 8
                        ? '-ms-3.5 sm:-ms-3'
                        : 'ms-1';
                return (
                  <div
                    key={card.id}
                    className={`${overlapCls} relative transition-transform hover:z-30 ${
                      isSel ? 'z-20' : 'z-0'
                    }`}
                  >
                    <PlayingCard
                      card={card}
                      selected={isSel}
                      staged={stagedIdSet.has(card.id)}
                      disabled={!isMyTurn || aiThinking}
                      testId={`rummy-card-${card.id}`}
                      onClick={() => toggleSelect(card.id)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
