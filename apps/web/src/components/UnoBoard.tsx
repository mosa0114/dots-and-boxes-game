import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  canPlayUnoCard,
  type PlayerInfo,
  type UnoCard,
  type UnoColor,
  type UnoState,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import type { UnoPlayerAction } from '../socket';
import { playCardFlip, playUnoShout } from '../sound';

interface UnoBoardProps {
  state: UnoState;
  /** The player whose hand is shown face-up (null if spectator) */
  viewerPlayerId: string | null;
  /** True in local Pass & Play when multiple humans share one device */
  isLocalPassAndPlay?: boolean;
  onAction: (action: UnoPlayerAction) => void;
  theme: BoardTheme;
  lang: Lang;
  aiThinking?: boolean;
  spectatorMode?: boolean;
}

const COLOR_STYLES: Record<
  UnoColor | 'wild',
  { bg: string; border: string; labelAr: string; labelEn: string; dot: string; glow: string }
> = {
  red: {
    bg: 'from-rose-500 to-red-600',
    border: 'border-red-700',
    labelAr: 'أحمر',
    labelEn: 'Red',
    dot: '#ef4444',
    glow: 'rgba(239, 68, 68, 0.36)',
  },
  blue: {
    bg: 'from-sky-500 to-blue-600',
    border: 'border-blue-700',
    labelAr: 'أزرق',
    labelEn: 'Blue',
    dot: '#3b82f6',
    glow: 'rgba(59, 130, 246, 0.36)',
  },
  green: {
    bg: 'from-emerald-500 to-green-600',
    border: 'border-green-700',
    labelAr: 'أخضر',
    labelEn: 'Green',
    dot: '#22c55e',
    glow: 'rgba(34, 197, 94, 0.36)',
  },
  yellow: {
    bg: 'from-amber-400 to-yellow-500',
    border: 'border-amber-600',
    labelAr: 'أصفر',
    labelEn: 'Yellow',
    dot: '#eab308',
    glow: 'rgba(234, 179, 8, 0.36)',
  },
  wild: {
    bg: 'from-slate-800 via-slate-900 to-black',
    border: 'border-slate-700',
    labelAr: 'متعدد',
    labelEn: 'Wild',
    dot: '#1e293b',
    glow: 'rgba(148, 163, 184, 0.28)',
  },
};

const COLOR_SORT_ORDER: Record<UnoColor | 'wild', number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
};

function cardSymbol(val: UnoCard['value']): string {
  if (val === 'skip') return '⊘';
  if (val === 'reverse') return '⇄';
  if (val === 'draw2') return '+2';
  if (val === 'wild') return '✦';
  if (val === 'wild4') return '+4';
  return val;
}

const UnoCardVisual: React.FC<{
  card: UnoCard;
  size?: 'sm' | 'md' | 'lg';
  playable?: boolean;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
}> = ({ card, size = 'md', playable = false, selected = false, onClick, disabled, testId }) => {
  const st = COLOR_STYLES[card.color];
  const sym = cardSymbol(card.value);
  const dims =
    size === 'lg'
      ? 'w-22 h-32 sm:w-26 sm:h-38 rounded-2xl'
      : size === 'sm'
        ? 'w-12 h-18 rounded-lg'
        : 'w-15 h-22 sm:w-18 sm:h-27 rounded-xl';
  const textSz =
    size === 'lg' ? 'text-3xl sm:text-4xl' : size === 'sm' ? 'text-base' : 'text-xl sm:text-2xl';

  return (
    <button
      type="button"
      data-testid={testId}
      data-playable={playable ? 'true' : 'false'}
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`relative shrink-0 ${dims} bg-gradient-to-br ${st.bg} border-2 border-white shadow-md select-none flex items-center justify-center overflow-hidden transition-all duration-150 ${
        playable
          ? 'ring-2 ring-amber-300 -translate-y-2 hover:-translate-y-4 hover:shadow-xl cursor-pointer'
          : onClick
            ? 'opacity-50 saturate-75 cursor-not-allowed'
            : ''
      } ${selected ? 'ring-4 ring-white -translate-y-4 scale-105' : ''}`}
    >
      {/* Classic UNO slanted white oval */}
      <span className="absolute inset-1.5 rounded-[50%] border-2 border-white/80 bg-white/15 -rotate-18 pointer-events-none" />
      {/* Wild 4-color quadrants */}
      {card.color === 'wild' && (
        <span className="absolute inset-2.5 rounded-full opacity-40 bg-[conic-gradient(#ef4444_0deg_90deg,#3b82f6_90deg_180deg,#eab308_180deg_270deg,#22c55e_270deg_360deg)] pointer-events-none" />
      )}
      <span dir="ltr" className="absolute top-1 left-1.5 text-[10px] font-black text-white drop-shadow">
        {sym}
      </span>
      <span
        dir="ltr"
        className={`relative z-10 ${textSz} font-black text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]`}
      >
        {sym}
      </span>
      <span dir="ltr" className="absolute bottom-1 right-1.5 text-[10px] font-black text-white drop-shadow">
        {sym}
      </span>
    </button>
  );
};

/** Authentic Mattel/Plato-style fanned mini UNO card backs with visual card-count badge (always visible on Mobile & Desktop!) */
const OpponentUnoSeat: React.FC<{
  opp: PlayerInfo;
  count: number;
  isTurn: boolean;
  isUnoSafe: boolean;
  isVulnerable: boolean;
  compact?: boolean;
  lang: Lang;
}> = ({ opp, count, isTurn, isUnoSafe, isVulnerable, compact = false, lang }) => {
  const visibleCards = Math.max(0, Math.min(count, compact ? 5 : 7));
  const mid = (visibleCards - 1) / 2;

  return (
    <div
      data-testid={`uno-opponent-${opp.id}`}
      data-card-count={count}
      className={`relative flex flex-col items-center gap-1 rounded-2xl px-2.5 py-2 border transition-all duration-200 ${
        isTurn
          ? 'bg-slate-900/90 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.38)] scale-[1.03]'
          : 'bg-slate-900/55 border-white/12'
      }`}
    >
      {/* Avatar + Name row */}
      <div className="flex items-center gap-1.5 max-w-[120px]">
        <span
          className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-black shrink-0 border-2 ${
            isTurn ? 'border-amber-300' : 'border-white/50'
          }`}
          style={{ backgroundColor: opp.color }}
        >
          {opp.isAI ? '🤖' : opp.initial || opp.name.slice(0, 1)}
        </span>
        <span className="text-[11px] font-extrabold text-white truncate">{opp.name}</span>
      </div>

      {/* Visual Fanned Mini UNO Card Backs (the opponent's actual hand silhouette!) */}
      <div
        dir="ltr"
        className="relative flex items-end justify-center pt-1 pb-0.5 px-2 min-h-[36px]"
        aria-label={`${opp.name}: ${count}`}
      >
        {Array.from({ length: visibleCards }).map((_, idx) => {
          const offset = idx - mid;
          const rot = visibleCards === 1 ? 0 : offset * (compact ? 8 : 7);
          const liftY = Math.abs(offset) * 1.4;
          return (
            <span
              key={idx}
              style={{
                transform: `rotate(${rot}deg) translateY(${liftY}px)`,
                marginLeft: idx === 0 ? 0 : compact ? -10 : -9,
              }}
              className={`relative inline-flex items-center justify-center ${
                compact ? 'w-5 h-7' : 'w-5.5 h-8'
              } rounded-[5px] bg-gradient-to-br from-slate-800 via-slate-950 to-black border border-white/85 shadow-sm overflow-hidden ${
                count === 1 ? 'ring-2 ring-rose-500' : ''
              }`}
            >
              <span className="w-3.5 h-2 rounded-[50%] bg-rose-600/95 -rotate-25 border border-amber-300/70" />
            </span>
          );
        })}

        {/* Crisp Card-Shaped Count Badge overlaid neatly on the fan corner */}
        <span
          data-testid={`uno-opponent-count-${opp.id}`}
          className={`absolute -top-0.5 -right-1 min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center text-[10px] font-black tabular-nums border-2 border-slate-950 shadow ${
            count <= 1
              ? 'bg-rose-600 text-white animate-pulse'
              : count <= 2
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white text-slate-900'
          }`}
        >
          {count}
        </span>
      </div>

      {/* UNO Safe / Forgot UNO mini tag */}
      {isUnoSafe && (
        <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black tracking-wide">
          UNO!
        </span>
      )}
      {isVulnerable && (
        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black animate-pulse">
          {lang === 'ar' ? 'نسي أونو!' : 'Forgot UNO!'}
        </span>
      )}
    </div>
  );
};

export const UnoBoard: React.FC<UnoBoardProps> = ({
  state,
  viewerPlayerId,
  isLocalPassAndPlay = false,
  onAction,
  lang,
  aiThinking = false,
  spectatorMode = false,
}) => {
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [revealedForPlayerId, setRevealedForPlayerId] = useState<string | null>(viewerPlayerId);
  const [sortByColor, setSortByColor] = useState(true);
  const [actionPending, setActionPending] = useState(false);

  const actionPendingRef = useRef(false);
  const pendingTimerRef = useRef<number | null>(null);

  // Release synchronous & visual pending lock cleanly whenever state advances
  useEffect(() => {
    actionPendingRef.current = false;
    setActionPending(false);
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
  }, [state.moveCount, state.status, state.currentPlayerIndex]);

  useEffect(() => {
    return () => {
      if (pendingTimerRef.current !== null) window.clearTimeout(pendingTimerRef.current);
    };
  }, []);

  const dispatchTurnAction = (act: UnoPlayerAction) => {
    if (actionPendingRef.current) return;
    actionPendingRef.current = true;
    setActionPending(true);
    if (pendingTimerRef.current !== null) window.clearTimeout(pendingTimerRef.current);
    pendingTimerRef.current = window.setTimeout(() => {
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

  // In Local Pass & Play, re-engage privacy curtain when turn switches to another human
  useEffect(() => {
    if (!isLocalPassAndPlay) {
      setRevealedForPlayerId(viewerPlayerId);
      return;
    }
    if (currentPlayer && currentPlayer.id !== revealedForPlayerId) {
      setPendingWildCard(null);
    }
  }, [currentPlayer?.id, isLocalPassAndPlay, viewerPlayerId, revealedForPlayerId]);

  const needsPrivacyReveal = Boolean(
    isLocalPassAndPlay &&
      state.status === 'playing' &&
      currentPlayer &&
      revealedForPlayerId !== currentPlayer.id,
  );

  const topDiscard = state.discardPile[state.discardPile.length - 1];
  const rawMyHand = effectiveViewerId ? state.hands[effectiveViewerId] ?? [] : [];

  const myHand = useMemo(() => {
    if (!sortByColor) return rawMyHand;
    return [...rawMyHand].sort(
      (a, b) =>
        COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color] ||
        a.value.localeCompare(b.value),
    );
  }, [rawMyHand, sortByColor]);

  // Arrange opponents in true clockwise seating order starting to the left of the viewer!
  const seatedOpponents = useMemo(() => {
    if (!effectiveViewerId) return state.players;
    const myIdx = state.players.findIndex((p) => p.id === effectiveViewerId);
    if (myIdx === -1) return state.players.filter((p) => p.id !== effectiveViewerId);
    const ordered: PlayerInfo[] = [];
    for (let step = 1; step < state.players.length; step++) {
      ordered.push(state.players[(myIdx + step) % state.players.length]);
    }
    return ordered;
  }, [state.players, effectiveViewerId]);

  const playableCards = useMemo(() => {
    if (!isMyTurn || !effectiveViewerId || needsPrivacyReveal) return [];
    return myHand.filter((c) => canPlayUnoCard(state, effectiveViewerId, c));
  }, [isMyTurn, effectiveViewerId, needsPrivacyReveal, myHand, state]);

  const stackableHandCards = useMemo(() => {
    if (state.pendingDrawCount <= 0 || !state.allowStacking) return [];
    return playableCards;
  }, [state.pendingDrawCount, state.allowStacking, playableCards]);

  const canCatchUno =
    !spectatorMode &&
    state.status === 'playing' &&
    Boolean(state.vulnerableUnoPlayerId && state.vulnerableUnoPlayerId !== effectiveViewerId);

  const canCallUno =
    !spectatorMode &&
    !needsPrivacyReveal &&
    state.status === 'playing' &&
    Boolean(
      effectiveViewerId &&
        rawMyHand.length <= 2 &&
        rawMyHand.length >= 1 &&
        !state.unoCalledBy[effectiveViewerId],
    );

  const myWild4Challenge =
    isMyTurn &&
    !needsPrivacyReveal &&
    state.pendingWild4Challenge &&
    state.pendingWild4Challenge.targetId === effectiveViewerId
      ? state.pendingWild4Challenge
      : null;

  const canPassDrawn = isMyTurn && !needsPrivacyReveal && Boolean(state.drawnPlayableCardId);

  // Strict single-draw guard: blocks accidental double-draw, Pass&Play curtain leaks, and Wild+4 conflict!
  const drawDisabled =
    !isMyTurn ||
    aiThinking ||
    actionPending ||
    needsPrivacyReveal ||
    Boolean(state.drawnPlayableCardId) ||
    Boolean(myWild4Challenge);

  // Highlight Draw Deck ONLY when the player actually needs to draw (0 playable cards or facing penalty)
  const shouldHighlightDraw = !drawDisabled && (playableCards.length === 0 || state.pendingDrawCount > 0);

  const activeColorMeta = COLOR_STYLES[state.activeColor];

  const statusLine = useMemo(() => {
    // Prioritize clear interactive guidance when it's your turn with an active penalty or drawn card
    if (isMyTurn && !needsPrivacyReveal && state.pendingDrawCount > 0 && !myWild4Challenge) {
      if (stackableHandCards.length > 0) {
        return state.pendingDrawType === 'wild4'
          ? lang === 'ar'
            ? `🔥 ردّ بـ (+4) المضيئة لتصبح العقوبة +${state.pendingDrawCount + 4}، أو اسحب +${state.pendingDrawCount}`
            : `🔥 Counter with (+4) to stack +${state.pendingDrawCount + 4}, or draw +${state.pendingDrawCount}`
          : lang === 'ar'
            ? `🔥 ردّ بـ (+2) أو (+4) المضيئة لتكديس العقوبة، أو اسحب +${state.pendingDrawCount}`
            : `🔥 Counter with (+2) or (+4) to stack, or draw +${state.pendingDrawCount}`;
      }
      return lang === 'ar'
        ? `⚡ عقوبة سحب +${state.pendingDrawCount} — اضغط على كومة السحب`
        : `⚡ Draw +${state.pendingDrawCount} penalty — tap Draw deck`;
    }

    const la = state.lastAction;
    if (!la) {
      return lang === 'ar'
        ? 'طابق اللون أو الرقم • تكديس +2/+4 جاهز'
        : 'Match color or number • +2/+4 stacking ready';
    }
    const actor = state.players.find((p) => p.id === la.playerId)?.name ?? '';
    const target = la.targetPlayerId
      ? state.players.find((p) => p.id === la.targetPlayerId)?.name ?? ''
      : '';
    if (la.type === 'uno-call') {
      return lang === 'ar' ? `📣 ${actor} صاح: UNO!` : `📣 ${actor} called UNO!`;
    }
    if (la.type === 'uno-catch') {
      return lang === 'ar'
        ? `🚨 ${actor} كشف ${target} (عقوبة +2 أوراق!)`
        : `🚨 ${actor} caught ${target} (+2 penalty!)`;
    }
    if (la.type === 'challenge-guilty') {
      return lang === 'ar'
        ? `⚖️ التحدي نجح! ${target} سحب 4 أوراق`
        : `⚖️ Challenge won! ${target} drew 4`;
    }
    if (la.type === 'challenge-innocent') {
      return lang === 'ar'
        ? `⚖️ التحدي فشل! ${actor} سحب 6 أوراق`
        : `⚖️ Challenge failed! ${actor} drew 6`;
    }
    if (la.type === 'accept-draw') {
      return lang === 'ar'
        ? `🃏 ${actor} سحب ${la.drawAmount ?? 2} أوراق عقوبة`
        : `🃏 ${actor} drew ${la.drawAmount ?? 2} penalty cards`;
    }
    if (la.type === 'draw') {
      return lang === 'ar' ? `🃏 ${actor} سحب ورقة واحدة` : `🃏 ${actor} drew 1 card`;
    }
    if (la.type === 'pass') {
      return lang === 'ar' ? `⏭️ ${actor} مرّر الدور` : `⏭️ ${actor} passed`;
    }
    if (la.type === 'play' && la.card) {
      const sym = cardSymbol(la.card.value);
      const colLabel = la.chosenColor
        ? lang === 'ar'
          ? COLOR_STYLES[la.chosenColor].labelAr
          : COLOR_STYLES[la.chosenColor].labelEn
        : '';
      if (la.stackedTotal) {
        return lang === 'ar'
          ? `🔥 ${actor} كدّس [${sym}]${colLabel ? ` (${colLabel})` : ''} ← العقوبة +${la.stackedTotal}!`
          : `🔥 ${actor} stacked [${sym}]${colLabel ? ` (${colLabel})` : ''} → +${la.stackedTotal}!`;
      }
      return lang === 'ar'
        ? `${actor} لعب [${sym}]${colLabel ? ` ← ${colLabel}` : ''}`
        : `${actor} played [${sym}]${colLabel ? ` → ${colLabel}` : ''}`;
    }
    return '';
  }, [
    isMyTurn,
    needsPrivacyReveal,
    state.pendingDrawCount,
    state.pendingDrawType,
    state.lastAction,
    state.players,
    myWild4Challenge,
    stackableHandCards.length,
    lang,
  ]);

  const handleCardClick = (card: UnoCard) => {
    if (
      !isMyTurn ||
      needsPrivacyReveal ||
      !effectiveViewerId ||
      actionPendingRef.current ||
      !canPlayUnoCard(state, effectiveViewerId, card)
    ) {
      return;
    }
    if (card.color === 'wild') {
      setPendingWildCard(card);
      return;
    }
    playCardFlip();
    dispatchTurnAction({ type: 'play', cardId: card.id });
  };

  const handleWildColorSelect = (color: UnoColor) => {
    if (!pendingWildCard || actionPendingRef.current) return;
    playCardFlip();
    dispatchTurnAction({ type: 'play', cardId: pendingWildCard.id, chosenColor: color });
    setPendingWildCard(null);
  };

  const renderSeat = (opp: PlayerInfo, compact = false) => {
    const count = (state.hands[opp.id] ?? []).length;
    const isTurn = currentPlayer?.id === opp.id && state.status === 'playing';
    const isUnoSafe = count === 1 && Boolean(state.unoCalledBy[opp.id]);
    const isVulnerable = state.vulnerableUnoPlayerId === opp.id;
    return (
      <OpponentUnoSeat
        key={opp.id}
        opp={opp}
        count={count}
        isTurn={isTurn}
        isUnoSafe={isUnoSafe}
        isVulnerable={isVulnerable}
        compact={compact}
        lang={lang}
      />
    );
  };

  // Compass seating distribution:
  // 1 opp -> top center | 2 opps -> top-left & top-right | 3 opps -> left, top-center, right!
  const leftOpp = seatedOpponents.length === 3 ? seatedOpponents[0] : null;
  const topOpps =
    seatedOpponents.length === 3 ? [seatedOpponents[1]] : seatedOpponents;
  const rightOpp = seatedOpponents.length === 3 ? seatedOpponents[2] : null;

  return (
    <div
      className="w-full max-w-3xl mx-auto flex flex-col gap-3"
      data-testid="uno-arena"
      data-move-count={state.moveCount}
      data-pending-draw={state.pendingDrawCount}
    >
      {/* UNIFIED COMPETITOR TABLETOP (Mattel UNO / Plato UNO Compass Layout) */}
      <div
        className="arena-uno-felt relative rounded-3xl px-3 py-4 sm:p-5 border-2 flex flex-col items-center gap-3.5 overflow-hidden transition-all duration-300"
        style={{
          borderColor: activeColorMeta.dot,
          boxShadow: `inset 0 0 70px ${activeColorMeta.glow}, 0 14px 32px rgba(15, 23, 42, 0.3)`,
        }}
      >
        {/* TOP COMPACT META BAR: Active Color Dot + Direction + Optional Stacking Chip */}
        <div className="w-full flex items-center justify-between gap-2 px-1">
          <span
            data-testid="uno-active-color"
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black text-white shadow"
            style={{ backgroundColor: activeColorMeta.dot }}
          >
            <span className="w-2 h-2 rounded-full bg-white" />
            {lang === 'ar' ? activeColorMeta.labelAr : activeColorMeta.labelEn}
          </span>

          <div className="flex items-center gap-1.5">
            {state.allowStacking && (
              <span
                data-testid="uno-stacking-badge"
                className="inline-flex items-center gap-1 rounded-full bg-black/35 border border-amber-300/35 px-2.5 py-1 text-[10px] font-black text-amber-200"
              >
                🔥 {lang === 'ar' ? 'تكديس +2/+4' : '+2/+4 Stack'}
              </span>
            )}
            <span
              title={state.direction === 1 ? 'Clockwise' : 'Counter-clockwise'}
              className="inline-flex items-center justify-center rounded-full bg-black/35 border border-white/15 px-2.5 py-1 text-[11px] font-black text-white/90"
            >
              {state.direction === 1
                ? lang === 'ar'
                  ? '↻ يمين'
                  : '↻ CW'
                : lang === 'ar'
                  ? '↺ يسار'
                  : '↺ CCW'}
            </span>
          </div>
        </div>

        {/* TOP SEAT(S): On mobile (<sm) all 1–3 opponents sit cleanly in a top arc (zero edge clipping!); on sm+ 4-player spreads Left/Top/Right compass! */}
        {seatedOpponents.length === 3 ? (
          <>
            {/* Mobile 3-Opponent Arc */}
            <div className="w-full grid grid-cols-3 gap-1.5 items-end sm:hidden">
              {renderSeat(seatedOpponents[0], true)}
              <div className="-translate-y-1.5">{renderSeat(seatedOpponents[1], true)}</div>
              {renderSeat(seatedOpponents[2], true)}
            </div>
            {/* Desktop/Tablet Top Center Seat (Left & Right flank the center table below) */}
            <div className="hidden sm:flex w-full items-center justify-center">
              {renderSeat(seatedOpponents[1], false)}
            </div>
          </>
        ) : (
          <div className="w-full flex items-center justify-center gap-3 sm:gap-6">
            {topOpps.map((opp) => renderSeat(opp, topOpps.length > 1))}
          </div>
        )}

        {/* Catch UNO Alert (only appears if someone forgot UNO!) */}
        {canCatchUno && (
          <button
            type="button"
            data-testid="uno-catch-btn"
            onClick={() => {
              playUnoShout();
              onAction({ type: 'catch-uno' });
            }}
            className="px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shadow-lg animate-bounce cursor-pointer"
          >
            🚨 {lang === 'ar' ? 'اكشفه! نسي يقول UNO (+2)' : 'CATCH! Forgot UNO (+2)'}
          </button>
        )}

        {/* MIDDLE ROW: Optional Left Seat (sm+) + Center Draw & Discard Stage + Optional Right Seat (sm+) */}
        <div className="w-full flex items-center justify-center gap-2 sm:gap-5 py-1">
          {leftOpp && <div className="hidden sm:block shrink-0">{renderSeat(leftOpp, true)}</div>}

          {/* CENTER PLAY STAGE with subtle Active-Color Ring */}
          <div
            className="relative flex items-center justify-center gap-4 sm:gap-8 rounded-3xl px-4 py-3 sm:px-7 sm:py-4 bg-black/25 border transition-colors duration-300"
            style={{
              borderColor: `${activeColorMeta.dot}88`,
              boxShadow: `0 0 28px ${activeColorMeta.glow}`,
            }}
          >
            {/* 3D Stacked Draw Pile */}
            <button
              type="button"
              data-testid="uno-draw-btn"
              disabled={drawDisabled}
              onClick={() => {
                if (drawDisabled || actionPendingRef.current) return;
                playCardFlip();
                dispatchTurnAction({ type: 'draw' });
              }}
              className={`relative w-22 h-32 sm:w-26 sm:h-38 rounded-2xl bg-gradient-to-br from-slate-800 via-slate-950 to-black border-2 border-white shadow-[3px_4px_0_#1e293b,6px_8px_0_rgba(0,0,0,0.45)] flex flex-col items-center justify-center gap-1 transition-all ${
                shouldHighlightDraw
                  ? 'ring-3 ring-amber-400 hover:-translate-y-1 cursor-pointer'
                  : !drawDisabled
                    ? 'hover:-translate-y-0.5 cursor-pointer opacity-90'
                    : 'opacity-60 cursor-not-allowed'
              }`}
            >
              <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-amber-300 font-black text-sm sm:text-base tracking-wider -rotate-12 shadow">
                UNO
              </span>
              <span className="text-[11px] font-black text-white mt-0.5">
                {state.pendingDrawCount > 0
                  ? lang === 'ar'
                    ? `اسحب +${state.pendingDrawCount}`
                    : `Draw +${state.pendingDrawCount}`
                  : lang === 'ar'
                    ? 'سحب'
                    : 'Draw'}
              </span>
              <span className="absolute bottom-1.5 text-[10px] font-bold text-slate-400 tabular-nums">
                {state.drawPile.length}
              </span>
            </button>

            {/* Active Discard Card + Penalty Badge */}
            <div className="relative flex flex-col items-center">
              {state.pendingDrawCount > 0 && (
                <span
                  data-testid="uno-pending-draw-pill"
                  className="absolute -top-3 -end-2 z-20 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black shadow-lg border-2 border-white animate-pulse"
                >
                  +{state.pendingDrawCount}
                </span>
              )}
              {topDiscard && (
                <div key={topDiscard.id} className="animate-card-land">
                  <UnoCardVisual card={topDiscard} size="lg" />
                </div>
              )}
            </div>
          </div>

          {rightOpp && <div className="hidden sm:block shrink-0">{renderSeat(rightOpp, true)}</div>}
        </div>

        {/* Wild +4 Official Challenge Prompt (clean compact action card) */}
        {myWild4Challenge && (
          <div
            data-testid="uno-challenge-banner"
            className="w-full max-w-md rounded-2xl p-3 border-2 border-rose-400 bg-rose-950/90 text-rose-50 flex flex-col items-center gap-2 text-center shadow-lg"
          >
            <div className="text-xs font-extrabold">
              {lang === 'ar'
                ? '⚡ تم لعب (+4) ضدك! تحدّاه إذا تعتقد أنه يملك اللون السابق:'
                : '⚡ Wild +4 played! Challenge if they held the previous color:'}
            </div>
            {stackableHandCards.length > 0 && (
              <div className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">
                {lang === 'ar'
                  ? `🔥 أو اضغط على (+4) في يدك لتكديسها إلى +${state.pendingDrawCount + 4}!`
                  : `🔥 Or tap your (+4) to stack it to +${state.pendingDrawCount + 4}!`}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="uno-challenge-yes"
                disabled={actionPending}
                onClick={() => dispatchTurnAction({ type: 'challenge', doChallenge: true })}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                ⚖️ {lang === 'ar' ? 'تحدّي +4!' : 'Challenge!'}
              </button>
              <button
                type="button"
                data-testid="uno-challenge-no"
                disabled={actionPending}
                onClick={() => dispatchTurnAction({ type: 'challenge', doChallenge: false })}
                className="px-3.5 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {lang === 'ar' ? 'اسحب 4 أوراق' : 'Draw 4 Cards'}
              </button>
            </div>
          </div>
        )}

        {/* Drawn Playable Card Prompt (Play or Pass) */}
        {canPassDrawn && (
          <div className="rounded-xl px-3.5 py-2 border border-amber-400/70 bg-amber-950/80 text-amber-100 flex items-center gap-3">
            <span className="text-xs font-bold">
              {lang === 'ar'
                ? 'الورقة المسحوبة صالحة! العبها أو مرّر:'
                : 'Drawn card is playable! Play or pass:'}
            </span>
            <button
              type="button"
              data-testid="uno-pass-btn"
              disabled={actionPending}
              onClick={() => dispatchTurnAction({ type: 'pass' })}
              className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              {lang === 'ar' ? 'تمرير ⏭️' : 'Pass ⏭️'}
            </button>
          </div>
        )}

        {/* SINGLE UNIFIED CALM STATUS BAR (replaces cluttered stacked banners!) */}
        {statusLine && (
          <div
            data-testid="uno-status-bar"
            className={`w-full max-w-md text-center text-xs font-bold px-3 py-1.5 rounded-xl border ${
              state.pendingDrawCount > 0 && isMyTurn
                ? stackableHandCards.length > 0
                  ? 'bg-emerald-950/80 border-emerald-400/70 text-emerald-100'
                  : 'bg-rose-950/80 border-rose-400/70 text-rose-100'
                : 'bg-black/35 border-white/10 text-slate-100'
            }`}
          >
            {statusLine}
          </div>
        )}

        {/* FLOATING OVERLAY: Circular 4-Slice Wild Color Wheel Picker (never shifts layout!) */}
        {pendingWildCard && (
          <div
            data-testid="uno-color-picker"
            className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          >
            <div className="rounded-3xl p-5 border-2 border-amber-400 bg-slate-900 text-white shadow-2xl flex flex-col items-center gap-3.5">
              <div className="text-sm font-black text-amber-200">
                {lang === 'ar' ? '🎨 اختر اللون الجديد' : '🎨 Choose New Color'}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(['red', 'blue', 'green', 'yellow'] as UnoColor[]).map((col, idx) => (
                  <button
                    key={col}
                    type="button"
                    data-testid={`uno-pick-${col}`}
                    onClick={() => handleWildColorSelect(col)}
                    className={`w-26 py-3.5 bg-gradient-to-br ${COLOR_STYLES[col].bg} text-white text-sm font-black shadow-lg hover:scale-105 transition-transform cursor-pointer ${
                      idx === 0
                        ? 'rounded-tl-3xl rounded-br-md'
                        : idx === 1
                          ? 'rounded-tr-3xl rounded-bl-md'
                          : idx === 2
                            ? 'rounded-bl-3xl rounded-tr-md'
                            : 'rounded-br-3xl rounded-tl-md'
                    }`}
                  >
                    {lang === 'ar' ? COLOR_STYLES[col].labelAr : COLOR_STYLES[col].labelEn}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingWildCard(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {/* INTEGRATED BOTTOM HAND DOCK (Seamless inside the single UNO tabletop!) */}
        {!spectatorMode && effectiveViewerId && (
          <div
            className={`w-full rounded-2xl p-3 border transition-all ${
              isMyTurn
                ? 'bg-slate-950/65 border-amber-400/80 shadow-[0_0_20px_rgba(251,191,36,0.18)]'
                : 'bg-black/30 border-white/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-white">
                  {lang === 'ar' ? `أوراقك (${myHand.length})` : `Your Hand (${myHand.length})`}
                </span>
                {isMyTurn ? (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                    {lang === 'ar' ? 'دورك الآن' : 'Your Turn'}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-slate-300">
                    {aiThinking
                      ? lang === 'ar'
                        ? 'الكمبيوتر يلعب...'
                        : 'Bot playing...'
                      : lang === 'ar'
                        ? `دور ${currentPlayer?.name}`
                        : `${currentPlayer?.name}'s turn`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSortByColor((s) => !s)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                    sortByColor
                      ? 'bg-white/15 border-white/30 text-white'
                      : 'bg-transparent border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {lang === 'ar' ? '🎨 مرتّبة' : '🎨 Sorted'}
                </button>
                {canCallUno && (
                  <button
                    type="button"
                    data-testid="uno-call-btn"
                    onClick={() => {
                      playUnoShout();
                      onAction({ type: 'call-uno' });
                    }}
                    className="px-4 py-1 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-xs font-black shadow-lg hover:scale-105 transition-transform cursor-pointer animate-pulse"
                  >
                    📣 UNO!
                  </button>
                )}
              </div>
            </div>

            {needsPrivacyReveal ? (
              <div className="py-5 flex flex-col items-center justify-center gap-2.5 text-center">
                <div className="text-xs sm:text-sm font-bold text-slate-200">
                  🔒{' '}
                  {lang === 'ar'
                    ? `مرّر الجهاز إلى ${currentPlayer?.name} — الأوراق مخفية لحماية اللعب`
                    : `Pass device to ${currentPlayer?.name} — cards hidden`}
                </div>
                <button
                  type="button"
                  data-testid="privacy-reveal-btn"
                  onClick={() => setRevealedForPlayerId(currentPlayer?.id ?? null)}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-black shadow cursor-pointer"
                >
                  {lang === 'ar'
                    ? `اكشف أوراق ${currentPlayer?.name}`
                    : `Reveal ${currentPlayer?.name}'s Cards`}
                </button>
              </div>
            ) : (
              <div
                data-testid="uno-hand"
                dir="ltr"
                className="flex flex-wrap items-end justify-center gap-y-3 pb-1.5 pt-3 px-1"
              >
                {myHand.map((card, idx) => {
                  const playable =
                    isMyTurn &&
                    !aiThinking &&
                    !actionPending &&
                    canPlayUnoCard(state, effectiveViewerId, card);
                  const overlapCls =
                    idx === 0
                      ? ''
                      : myHand.length >= 10
                        ? '-ms-5 sm:-ms-4.5'
                        : myHand.length >= 6
                          ? '-ms-3.5 sm:-ms-2.5'
                          : 'ms-1 sm:ms-1.5';
                  const mid = (myHand.length - 1) / 2;
                  const offset = idx - mid;
                  const angle = myHand.length <= 8 ? Math.max(-6, Math.min(6, offset * 1.25)) : 0;
                  return (
                    <div
                      key={card.id}
                      className={`${overlapCls} relative transition-transform duration-150 hover:z-30 ${
                        playable ? 'z-10' : 'z-0'
                      }`}
                      style={{ transform: `rotate(${angle}deg)` }}
                    >
                      <UnoCardVisual
                        card={card}
                        playable={playable}
                        selected={pendingWildCard?.id === card.id}
                        disabled={!playable}
                        testId={`uno-card-${card.id}`}
                        onClick={() => handleCardClick(card)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
