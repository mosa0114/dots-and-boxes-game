import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  canPlayUnoCard,
  type PlayerInfo,
  type UnoCard,
  type UnoColor,
  type UnoState,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import type { SeriesPlayerStats, UnoPlayerAction } from '../socket';
import {
  playCardFlip,
  playUnoCardSlap,
  playUnoPenalty,
  playUnoReverse,
  playUnoShout,
  playUnoSkip,
  playUnoWildColor,
} from '../sound';
import {
  OrbitDirectionRing,
  UNO_COLOR_PALETTE,
  UnoCardBackSvg,
  UnoCardSvg,
  WildColorWheel,
  unoCornerLabel,
} from './UnoCardArtwork';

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
  roundNumber?: number;
  seriesStats?: Record<string, SeriesPlayerStats>;
  seriesTargetWins?: number | null;
}

const COLOR_SORT_ORDER: Record<UnoColor | 'wild', number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
};

/** Deterministic slight tilt (-8deg..+8deg) for realistic messy UNO discard pile */
function cardTiltDeg(cardId: string): number {
  let hash = 0;
  for (let i = 0; i < cardId.length; i++) {
    hash = (hash * 31 + cardId.charCodeAt(i)) | 0;
  }
  const vals = [-7, 5, -4, 7, -2, 4, -6, 3];
  return vals[Math.abs(hash) % vals.length];
}

interface ActionBurst {
  id: number;
  text: string;
  tone: 'red' | 'blue' | 'green' | 'yellow' | 'fire' | 'gold' | 'neutral';
}

const BURST_CLASSES: Record<ActionBurst['tone'], string> = {
  red: 'bg-rose-600 border-rose-200 text-white',
  blue: 'bg-sky-600 border-sky-200 text-white',
  green: 'bg-emerald-600 border-emerald-200 text-white',
  yellow: 'bg-amber-400 border-white text-slate-950',
  fire: 'bg-gradient-to-r from-rose-600 to-amber-500 border-amber-200 text-white',
  gold: 'bg-gradient-to-r from-amber-400 to-yellow-300 border-white text-slate-950',
  neutral: 'bg-slate-900/95 border-white/40 text-white',
};

/** Interactive Playable UNO Card Wrapper (using authentic UnoCardSvg artwork) */
const PlayableUnoCard = React.memo<{
  card: UnoCard;
  playable: boolean;
  highlighted?: boolean;
  selected?: boolean;
  disabled?: boolean;
  testId?: string;
  onClick?: () => void;
}>(({ card, playable, highlighted = false, selected = false, disabled, testId, onClick }) => {
  const label = `${UNO_COLOR_PALETTE[card.color].labelEn} ${unoCornerLabel(card.value)}`;
  return (
    <button
      type="button"
      data-testid={testId}
      data-playable={playable ? 'true' : 'false'}
      aria-label={label}
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`relative shrink-0 w-[64px] h-[96px] sm:w-[76px] sm:h-[114px] rounded-[11px] select-none transition-transform duration-150 focus:outline-none ${
        playable
          ? 'cursor-pointer -translate-y-3 hover:-translate-y-5 active:scale-95 ring-2 ring-amber-300 shadow-[0_8px_18px_rgba(0,0,0,0.45)]'
          : 'opacity-50 translate-y-1 cursor-not-allowed shadow-sm'
      } ${highlighted ? 'ring-3 ring-emerald-400 -translate-y-4 shadow-[0_0_20px_rgba(52,211,153,0.65)]' : ''} ${
        selected ? 'ring-4 ring-white -translate-y-5 scale-105' : ''
      }`}
    >
      <UnoCardSvg card={card} />
    </button>
  );
});

/** Mattel163-style Opponent Seat with Avatar Turn Ring, Authentic Mini UNO Card Fan & Floating Event Badge */
const OpponentUnoSeat = React.memo<{
  opp: PlayerInfo;
  count: number;
  wins: number;
  isTurn: boolean;
  isUnoSafe: boolean;
  isVulnerable: boolean;
  seatEventText?: string | null;
  onCatch?: () => void;
  compact?: boolean;
  lang: Lang;
}>(({
  opp,
  count,
  wins,
  isTurn,
  isUnoSafe,
  isVulnerable,
  seatEventText,
  onCatch,
  compact = false,
  lang,
}) => {
  const visibleCards = Math.max(0, Math.min(count, compact ? 5 : 7));
  const mid = (visibleCards - 1) / 2;

  return (
    <div
      data-testid={`uno-opponent-${opp.id}`}
      data-card-count={count}
      className={`relative flex flex-col items-center gap-1 rounded-2xl px-2 py-1.5 sm:px-3 sm:py-2 border transition-all duration-200 ${
        isTurn
          ? 'bg-slate-950/90 border-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.45)] scale-[1.04]'
          : 'bg-slate-950/55 border-white/15'
      }`}
    >
      {/* Floating Seat Event Badge (e.g. "+4!", "⊘ تخطي!", "+1") */}
      {seatEventText && (
        <span className="pointer-events-none absolute -top-3 z-30 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow-md border border-white whitespace-nowrap animate-uno-callout">
          {seatEventText}
        </span>
      )}

      {/* Avatar + Name + Turn Pulse */}
      <div className="flex items-center gap-1.5 max-w-[112px] sm:max-w-[130px]">
        <div className="relative shrink-0">
          <span
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-white text-xs font-black border-2 shadow ${
              isTurn ? 'border-amber-300 ring-2 ring-amber-400/50' : 'border-white/50'
            }`}
            style={{ backgroundColor: opp.color }}
          >
            {opp.isAI ? '🤖' : opp.initial || opp.name.slice(0, 1)}
          </span>
          {isTurn && (
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-950 animate-ping" />
          )}
        </div>
        <div className="min-w-0 leading-tight">
          <div className="text-[11px] font-extrabold text-white truncate">{opp.name}</div>
          <div className="text-[9px] font-bold text-sky-200/80 truncate">
            {isTurn
              ? lang === 'ar'
                ? 'يفكر...'
                : 'Playing...'
              : wins > 0
                ? `🏆 ${wins}`
                : opp.connected === false
                  ? lang === 'ar'
                    ? 'غير متصل'
                    : 'Offline'
                  : lang === 'ar'
                    ? 'جاهز'
                    : 'Ready'}
          </div>
        </div>
      </div>

      {/* Authentic Fanned Mini UNO Card Backs + Crisp Count Badge */}
      <div
        dir="ltr"
        className="relative flex items-end justify-center pt-0.5 pb-0.5 px-2 min-h-[34px]"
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
              className={`relative inline-block ${
                compact ? 'w-[20px] h-[30px]' : 'w-[24px] h-[36px]'
              } rounded-[4px] shadow-sm overflow-hidden ${
                count === 1 ? 'ring-2 ring-rose-500' : ''
              }`}
            >
              <UnoCardBackSvg />
            </span>
          );
        })}

        <span
          data-testid={`uno-opponent-count-${opp.id}`}
          className={`absolute -top-1 -right-1.5 min-w-[21px] h-[21px] px-1 rounded-full flex items-center justify-center text-[10px] font-black tabular-nums border-2 border-slate-950 shadow ${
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

      {isUnoSafe && (
        <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 text-[9px] font-black tracking-wide shadow">
          UNO!
        </span>
      )}

      {isVulnerable && onCatch && (
        <button
          type="button"
          data-testid="uno-catch-btn"
          onClick={onCatch}
          className="px-2.5 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black shadow-lg animate-bounce cursor-pointer border border-white/60"
        >
          🚨 {lang === 'ar' ? 'اصده! +2' : 'CATCH +2'}
        </button>
      )}
    </div>
  );
});

export const UnoBoard: React.FC<UnoBoardProps> = ({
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
}) => {
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [revealedForPlayerId, setRevealedForPlayerId] = useState<string | null>(viewerPlayerId);
  const [sortByColor, setSortByColor] = useState(true);
  const [actionPending, setActionPending] = useState(false);
  const [burst, setBurst] = useState<ActionBurst | null>(null);
  const [seatEvent, setSeatEvent] = useState<{ playerId: string; text: string; key: number } | null>(
    null,
  );

  const actionPendingRef = useRef(false);
  const pendingTimerRef = useRef<number | null>(null);
  const lastProcessedMoveRef = useRef<number>(state.moveCount);

  // Release click-lock whenever game state advances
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

  // Privacy curtain reset for local Pass & Play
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

  // Trigger Mattel163-style Action Callouts, Seat Badges, and Dedicated Sound FX on every move!
  useEffect(() => {
    if (state.moveCount <= lastProcessedMoveRef.current) {
      lastProcessedMoveRef.current = state.moveCount;
      return;
    }
    lastProcessedMoveRef.current = state.moveCount;
    const la = state.lastAction;
    if (!la) return;

    const actorName = state.players.find((p) => p.id === la.playerId)?.name ?? '';
    let nextBurst: ActionBurst | null = null;
    let nextSeat: { playerId: string; text: string; key: number } | null = null;

    if (la.type === 'play' && la.card) {
      const val = la.card.value;
      if (val === 'skip') {
        playUnoSkip();
        nextBurst = {
          id: state.moveCount,
          text: lang === 'ar' ? '⊘ تم التخطي!' : '⊘ SKIPPED!',
          tone: la.card.color === 'wild' ? 'red' : la.card.color,
        };
        if (la.targetPlayerId) {
          nextSeat = {
            playerId: la.targetPlayerId,
            text: lang === 'ar' ? '⊘ تخطّى!' : '⊘ Skipped!',
            key: state.moveCount,
          };
        }
      } else if (val === 'reverse') {
        playUnoReverse();
        nextBurst = {
          id: state.moveCount,
          text: lang === 'ar' ? '⇄ عكس الاتجاه!' : '⇄ REVERSE!',
          tone: la.card.color === 'wild' ? 'blue' : la.card.color,
        };
      } else if (val === 'draw2' || val === 'wild4') {
        const amt = la.stackedTotal ?? (val === 'wild4' ? 4 : 2);
        playUnoPenalty(amt);
        nextBurst = {
          id: state.moveCount,
          text:
            la.stackedTotal
              ? lang === 'ar'
                ? `🔥 تكديس +${amt}!`
                : `🔥 STACK +${amt}!`
              : `🔥 +${amt}!`,
          tone: 'fire',
        };
      } else if (val === 'wild') {
        playUnoWildColor();
        const colName = la.chosenColor
          ? lang === 'ar'
            ? UNO_COLOR_PALETTE[la.chosenColor].labelAr
            : UNO_COLOR_PALETTE[la.chosenColor].labelEn
          : '';
        nextBurst = {
          id: state.moveCount,
          text: `🎨 ${colName}`,
          tone: la.chosenColor ?? 'neutral',
        };
      } else {
        playUnoCardSlap();
      }
    } else if (la.type === 'draw') {
      playCardFlip();
      nextSeat = { playerId: la.playerId, text: '+1 🃏', key: state.moveCount };
    } else if (la.type === 'accept-draw') {
      const amt = la.drawAmount ?? 2;
      playUnoPenalty(amt);
      nextSeat = { playerId: la.playerId, text: `+${amt} 🃏`, key: state.moveCount };
      nextBurst = {
        id: state.moveCount,
        text: lang === 'ar' ? `🃏 ${actorName} سحب +${amt}` : `🃏 ${actorName} drew +${amt}`,
        tone: 'red',
      };
    } else if (la.type === 'uno-call') {
      playUnoShout();
      nextBurst = {
        id: state.moveCount,
        text: `📣 UNO! — ${actorName}`,
        tone: 'gold',
      };
    } else if (la.type === 'uno-catch') {
      playUnoPenalty(2);
      nextBurst = {
        id: state.moveCount,
        text: lang === 'ar' ? '🚨 نسي أونو! +2' : '🚨 CAUGHT! +2',
        tone: 'fire',
      };
      if (la.targetPlayerId) {
        nextSeat = { playerId: la.targetPlayerId, text: '+2 🚨', key: state.moveCount };
      }
    } else if (la.type === 'challenge-guilty') {
      playUnoPenalty(4);
      nextBurst = {
        id: state.moveCount,
        text: lang === 'ar' ? '⚖️ نجح التحدي! +4' : '⚖️ GUILTY! +4',
        tone: 'green',
      };
    } else if (la.type === 'challenge-innocent') {
      playUnoPenalty(6);
      nextBurst = {
        id: state.moveCount,
        text: lang === 'ar' ? '⚖️ فشل التحدي! +6' : '⚖️ FAILED! +6',
        tone: 'red',
      };
    }

    if (nextBurst) setBurst(nextBurst);
    if (nextSeat) setSeatEvent(nextSeat);

    const t = window.setTimeout(() => {
      setBurst((cur) => (cur?.id === state.moveCount ? null : cur));
      setSeatEvent((cur) => (cur?.key === state.moveCount ? null : cur));
    }, 900);
    return () => window.clearTimeout(t);
  }, [state.moveCount, state.lastAction, state.players, lang]);

  const rawMyHand = effectiveViewerId ? state.hands[effectiveViewerId] ?? [] : [];

  const myHand = useMemo(() => {
    if (!sortByColor) return rawMyHand;
    return [...rawMyHand].sort(
      (a, b) =>
        COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color] ||
        a.value.localeCompare(b.value),
    );
  }, [rawMyHand, sortByColor]);

  // Arrange opponents in true clockwise seating order starting to the left of the viewer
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

  const drawnCard = useMemo(() => {
    if (!isMyTurn || needsPrivacyReveal || !state.drawnPlayableCardId) return null;
    return rawMyHand.find((c) => c.id === state.drawnPlayableCardId) ?? null;
  }, [isMyTurn, needsPrivacyReveal, state.drawnPlayableCardId, rawMyHand]);

  const drawDisabled =
    !isMyTurn ||
    aiThinking ||
    actionPending ||
    needsPrivacyReveal ||
    Boolean(state.drawnPlayableCardId) ||
    Boolean(myWild4Challenge);

  const shouldHighlightDraw =
    !drawDisabled && (playableCards.length === 0 || state.pendingDrawCount > 0);

  const activeColorMeta = UNO_COLOR_PALETTE[state.activeColor];

  // Determine directional flight animation class for the latest discarded card based on WHO played it!
  const flyAnimClass = useMemo(() => {
    const actorId = state.lastAction?.type === 'play' ? state.lastAction.playerId : null;
    if (!actorId) return 'animate-card-land';
    if (actorId === effectiveViewerId) return 'animate-uno-fly-bottom';
    if (seatedOpponents.length === 3) {
      if (seatedOpponents[0]?.id === actorId) return 'animate-uno-fly-left';
      if (seatedOpponents[2]?.id === actorId) return 'animate-uno-fly-right';
    }
    return 'animate-uno-fly-top';
  }, [state.lastAction, effectiveViewerId, seatedOpponents]);

  // Last 4 cards for authentic stacked messy discard pile
  const visibleDiscardStack = useMemo(() => {
    const start = Math.max(0, state.discardPile.length - 4);
    return state.discardPile.slice(start);
  }, [state.discardPile]);

  const statusLine = useMemo(() => {
    if (isMyTurn && !needsPrivacyReveal && state.pendingDrawCount > 0 && !myWild4Challenge) {
      if (stackableHandCards.length > 0) {
        return lang === 'ar'
          ? `🔥 ردّ بـ (${state.pendingDrawType === 'wild4' ? '+4' : '+2 / +4'}) للتكديس أو اسحب +${state.pendingDrawCount}`
          : `🔥 Stack (${state.pendingDrawType === 'wild4' ? '+4' : '+2 / +4'}) or draw +${state.pendingDrawCount}`;
      }
      return lang === 'ar'
        ? `⚡ عقوبة +${state.pendingDrawCount} — اضغط كومة السحب`
        : `⚡ +${state.pendingDrawCount} penalty — tap Draw deck`;
    }
    if (isMyTurn && !needsPrivacyReveal && !drawnCard && !myWild4Challenge) {
      return playableCards.length > 0
        ? lang === 'ar'
          ? '✨ دورك! اختر ورقة مضيئة للعب'
          : '✨ Your turn! Tap a highlighted card'
        : lang === 'ar'
          ? '🃏 لا توجد ورقة مطابقة — اضغط كومة السحب'
          : '🃏 No matching card — tap Draw deck';
    }
    if (aiThinking || (!isMyTurn && currentPlayer)) {
      return lang === 'ar'
        ? `⏳ دور ${currentPlayer?.name ?? ''}...`
        : `⏳ ${currentPlayer?.name ?? ''}'s turn...`;
    }
    return '';
  }, [
    isMyTurn,
    needsPrivacyReveal,
    state.pendingDrawCount,
    state.pendingDrawType,
    myWild4Challenge,
    stackableHandCards.length,
    drawnCard,
    playableCards.length,
    aiThinking,
    currentPlayer,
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
    dispatchTurnAction({ type: 'play', cardId: card.id });
  };

  const handleWildColorSelect = (color: UnoColor) => {
    if (!pendingWildCard || actionPendingRef.current) return;
    dispatchTurnAction({ type: 'play', cardId: pendingWildCard.id, chosenColor: color });
    setPendingWildCard(null);
  };

  const handleCatchUno = () => {
    onAction({ type: 'catch-uno' });
  };

  const renderSeat = (opp: PlayerInfo, compact = false) => {
    const count = (state.hands[opp.id] ?? []).length;
    const isTurn = currentPlayer?.id === opp.id && state.status === 'playing';
    const isUnoSafe = count === 1 && Boolean(state.unoCalledBy[opp.id]);
    const isVulnerable =
      !spectatorMode &&
      state.status === 'playing' &&
      state.vulnerableUnoPlayerId === opp.id &&
      opp.id !== effectiveViewerId;
    const wins = seriesStats?.[opp.id]?.wins ?? 0;

    return (
      <OpponentUnoSeat
        key={opp.id}
        opp={opp}
        count={count}
        wins={wins}
        isTurn={isTurn}
        isUnoSafe={isUnoSafe}
        isVulnerable={isVulnerable}
        seatEventText={seatEvent?.playerId === opp.id ? seatEvent.text : null}
        onCatch={isVulnerable ? handleCatchUno : undefined}
        compact={compact}
        lang={lang}
      />
    );
  };

  const leftOpp = seatedOpponents.length === 3 ? seatedOpponents[0] : null;
  const topOpps = seatedOpponents.length === 3 ? [seatedOpponents[1]] : seatedOpponents;
  const rightOpp = seatedOpponents.length === 3 ? seatedOpponents[2] : null;
  const myWins = effectiveViewerId ? seriesStats?.[effectiveViewerId]?.wins ?? 0 : 0;

  // Dynamic negative margin for the single-row elastic hand fan (fits all 7 cards cleanly inside 320px mobile width!)
  const cardOverlapPx =
    myHand.length <= 4 ? 4 : myHand.length <= 6 ? -16 : myHand.length <= 8 ? -26 : -32;

  return (
    <div
      className="w-full max-w-3xl mx-auto flex flex-col"
      data-testid="uno-arena"
      data-move-count={state.moveCount}
      data-pending-draw={state.pendingDrawCount}
    >
      {/* MATTEL163-INSPIRED UNO! ARCADE TABLETOP */}
      <div
        className="arena-uno-pro relative rounded-3xl px-2.5 py-3 sm:p-5 border-2 flex flex-col items-center gap-3 overflow-hidden transition-colors duration-300"
        style={{
          borderColor: activeColorMeta.primary,
          boxShadow: `inset 0 0 48px ${activeColorMeta.aura}, 0 12px 28px rgba(7, 16, 38, 0.45)`,
        }}
      >
        {/* TOP COMPACT INTEGRATED HUD (Replaces redundant ScoreBar above board!) */}
        <div className="relative z-10 w-full flex items-center justify-between gap-1.5 px-0.5">
          <div className="flex items-center gap-1.5">
            <span
              data-testid="uno-active-color"
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black text-white shadow border border-white/30"
              style={{ backgroundColor: activeColorMeta.primary }}
            >
              <span className="w-2 h-2 rounded-full bg-white" />
              {lang === 'ar' ? activeColorMeta.labelAr : activeColorMeta.labelEn}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-black/40 border border-white/15 px-2 py-1 text-[10px] font-extrabold text-sky-100">
              {lang === 'ar' ? `جولة ${roundNumber}` : `R${roundNumber}`}
              {seriesTargetWins ? ` • 🏆${seriesTargetWins}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {state.allowStacking && (
              <span
                data-testid="uno-stacking-badge"
                className="inline-flex items-center gap-1 rounded-full bg-black/40 border border-amber-300/40 px-2 py-1 text-[10px] font-black text-amber-200"
              >
                <span>🔥</span>
                <span dir="ltr">+2/+4</span>
              </span>
            )}
            <span
              title={state.direction === 1 ? 'Clockwise' : 'Counter-clockwise'}
              className="inline-flex items-center justify-center rounded-full bg-black/40 border border-white/15 px-2 py-1 text-[10px] font-black text-white"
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

        {/* TOP OPPONENT SEATS (Mobile 3-column arc; Desktop compass) */}
        {seatedOpponents.length === 3 ? (
          <>
            <div className="relative z-10 w-full grid grid-cols-3 gap-1.5 items-end sm:hidden">
              {renderSeat(seatedOpponents[0], true)}
              <div className="-translate-y-1">{renderSeat(seatedOpponents[1], true)}</div>
              {renderSeat(seatedOpponents[2], true)}
            </div>
            <div className="relative z-10 hidden sm:flex w-full items-center justify-center">
              {renderSeat(seatedOpponents[1], false)}
            </div>
          </>
        ) : (
          <div className="relative z-10 w-full flex items-center justify-center gap-3 sm:gap-8">
            {topOpps.map((opp) => renderSeat(opp, topOpps.length > 1))}
          </div>
        )}

        {/* CENTER ARENA: Optional Left/Right Seats + Rotating Orbit Ring + 3D Draw Deck + Multi-Card Discard Stack */}
        <div className="relative z-10 w-full flex items-center justify-center gap-2 sm:gap-5 py-3 sm:py-4 min-h-[168px] sm:min-h-[205px]">
          {leftOpp && <div className="hidden sm:block shrink-0 z-10">{renderSeat(leftOpp, true)}</div>}

          {/* Center Interactive Play Zone */}
          <div className="relative flex-1 max-w-[330px] flex items-center justify-center gap-5 sm:gap-9 py-3">
            {/* Giant Animated Rotating Direction Ring */}
            <OrbitDirectionRing direction={state.direction} activeColor={state.activeColor} />

            {/* 3D Stacked Draw Deck */}
            <button
              type="button"
              data-testid="uno-draw-btn"
              disabled={drawDisabled}
              aria-label={lang === 'ar' ? 'كومة السحب' : 'Draw Deck'}
              onClick={() => {
                if (drawDisabled || actionPendingRef.current) return;
                dispatchTurnAction({ type: 'draw' });
              }}
              className={`relative z-10 w-[82px] h-[122px] sm:w-[96px] sm:h-[144px] rounded-[13px] transition-transform duration-150 select-none ${
                state.pendingDrawCount > 0 && !drawDisabled
                  ? 'ring-4 ring-rose-500 shadow-[0_0_24px_rgba(244,63,94,0.75)] hover:-translate-y-1.5 active:scale-95 cursor-pointer'
                  : shouldHighlightDraw
                    ? 'ring-4 ring-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.65)] hover:-translate-y-1.5 active:scale-95 cursor-pointer'
                    : !drawDisabled
                      ? 'hover:-translate-y-1 active:scale-95 cursor-pointer shadow-xl'
                      : 'opacity-70 cursor-not-allowed shadow-lg'
              }`}
            >
              {/* Stacked 3D card depth layers underneath */}
              <span className="pointer-events-none absolute inset-0 translate-x-[4px] translate-y-[5px] rounded-[13px] bg-slate-900 border border-white/60" />
              <span className="pointer-events-none absolute inset-0 translate-x-[2px] translate-y-[2.5px] rounded-[13px] bg-slate-800 border border-white/80" />
              <span className="relative block w-full h-full">
                <UnoCardBackSvg />
              </span>

              {/* Crisp Deck Count & Action Pill */}
              <span
                className={`absolute -bottom-2.5 inset-x-1.5 py-0.5 rounded-full text-[10px] font-black text-center shadow border border-white/40 ${
                  state.pendingDrawCount > 0 && !drawDisabled
                    ? 'bg-rose-600 text-white animate-pulse'
                    : shouldHighlightDraw
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-950/90 text-white'
                }`}
              >
                {state.pendingDrawCount > 0 && !drawDisabled
                  ? lang === 'ar'
                    ? `اسحب +${state.pendingDrawCount}`
                    : `Draw +${state.pendingDrawCount}`
                  : `${lang === 'ar' ? 'سحب' : 'Draw'} (${state.drawPile.length})`}
              </span>
            </button>

            {/* Realistic Multi-Card Messy Discard Stack */}
            <div className="relative z-10 w-[86px] h-[128px] sm:w-[100px] sm:h-[150px] flex items-center justify-center">
              {state.pendingDrawCount > 0 && (
                <span
                  data-testid="uno-pending-draw-pill"
                  className="absolute -top-3.5 -end-2.5 z-30 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black shadow-lg border-2 border-white animate-pulse"
                >
                  +{state.pendingDrawCount}
                </span>
              )}

              {visibleDiscardStack.map((c, idx) => {
                const isTop = idx === visibleDiscardStack.length - 1;
                const deg = cardTiltDeg(c.id);
                return (
                  <div
                    key={c.id}
                    style={{
                      ['--uno-rot' as string]: `${deg}deg`,
                      transform: isTop ? undefined : `rotate(${deg}deg)`,
                      zIndex: idx + 1,
                    }}
                    className={`absolute inset-0 rounded-[13px] shadow-xl ${
                      isTop ? flyAnimClass : 'opacity-85'
                    }`}
                  >
                    <UnoCardSvg card={c} />
                  </div>
                );
              })}
            </div>

            {/* Non-Blocking Center Action Burst Overlay (SKIP! / REVERSE! / +4! / UNO!) */}
            {burst && (
              <div
                key={burst.id}
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
              >
                <div
                  className={`animate-uno-callout px-4 py-2 rounded-2xl border-2 text-sm sm:text-base font-black shadow-2xl tracking-wide ${BURST_CLASSES[burst.tone]}`}
                >
                  {burst.text}
                </div>
              </div>
            )}
          </div>

          {rightOpp && <div className="hidden sm:block shrink-0 z-10">{renderSeat(rightOpp, true)}</div>}

          {/* Floating Iconic Right-Hand Thumb-Zone UNO! Button */}
          {canCallUno && (
            <button
              type="button"
              data-testid="uno-call-btn"
              onClick={() => onAction({ type: 'call-uno' })}
              className="absolute bottom-1 end-2 sm:end-4 z-30 w-15 h-15 sm:w-17 sm:h-17 rounded-full bg-gradient-to-br from-rose-500 via-red-600 to-amber-500 border-3 border-amber-200 text-white font-black italic text-sm sm:text-base shadow-[0_0_24px_rgba(251,191,36,0.85)] hover:scale-110 active:scale-95 transition-transform cursor-pointer animate-bounce flex items-center justify-center"
              aria-label="Call UNO!"
            >
              UNO!
            </button>
          )}
        </div>

        {/* Wild +4 Compact Challenge Bar */}
        {myWild4Challenge && (
          <div
            data-testid="uno-challenge-banner"
            className="relative z-20 w-full max-w-md rounded-2xl px-3 py-2.5 border-2 border-rose-400 bg-rose-950/95 text-rose-50 flex flex-col items-center gap-2 text-center shadow-xl"
          >
            <div className="text-xs font-extrabold">
              {lang === 'ar'
                ? '⚡ تلقّيت (+4)! تحدّاه إذا كان يملك اللون السابق:'
                : '⚡ Hit with (+4)! Challenge if they held the previous color:'}
            </div>
            {stackableHandCards.length > 0 && (
              <div className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">
                {lang === 'ar'
                  ? `🔥 أو اضغط (+4) في يدك للتكديس إلى +${state.pendingDrawCount + 4}!`
                  : `🔥 Or tap your (+4) to stack +${state.pendingDrawCount + 4}!`}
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
                {lang === 'ar' ? 'اسحب 4 أوراق' : 'Draw 4'}
              </button>
            </div>
          </div>
        )}

        {/* Drawn Playable Card Spotlight (Direct Play or Pass!) */}
        {drawnCard && (
          <div className="relative z-20 w-full max-w-md rounded-2xl px-3 py-2 border border-emerald-400/80 bg-emerald-950/90 text-emerald-50 flex items-center justify-between gap-2 shadow-lg">
            <span className="text-xs font-extrabold">
              {lang === 'ar' ? '✨ الورقة المسحوبة صالحة!' : '✨ Drawn card is playable!'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={actionPending}
                onClick={() => handleCardClick(drawnCard)}
                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {lang === 'ar' ? 'العبها ⬆' : 'Play ⬆'}
              </button>
              <button
                type="button"
                data-testid="uno-pass-btn"
                disabled={actionPending}
                onClick={() => dispatchTurnAction({ type: 'pass' })}
                className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {lang === 'ar' ? 'احتفظ بها ⏭' : 'Keep ⏭'}
              </button>
            </div>
          </div>
        )}

        {/* SINGLE CALM GUIDANCE PILL */}
        {statusLine && !drawnCard && !myWild4Challenge && (
          <div
            data-testid="uno-status-bar"
            className={`relative z-10 px-3.5 py-1 rounded-full border text-[11px] font-extrabold text-center ${
              state.pendingDrawCount > 0 && isMyTurn
                ? stackableHandCards.length > 0
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-100'
                  : 'bg-rose-950/90 border-rose-400 text-rose-100'
                : isMyTurn
                  ? 'bg-amber-400/20 border-amber-300/60 text-amber-100'
                  : 'bg-black/35 border-white/15 text-sky-100/90'
            }`}
          >
            {statusLine}
          </div>
        )}

        {/* TRUE CIRCULAR RADIAL WILD COLOR WHEEL OVERLAY */}
        {pendingWildCard && (
          <WildColorWheel
            lang={lang}
            onSelect={handleWildColorSelect}
            onCancel={() => setPendingWildCard(null)}
          />
        )}

        {/* BOTTOM PLAYER HAND: SINGLE-ROW CURVED ELASTIC FAN */}
        {!spectatorMode && effectiveViewerId && (
          <div
            className={`relative z-10 w-full rounded-2xl px-2.5 pt-2 pb-2.5 border transition-colors ${
              isMyTurn
                ? 'bg-slate-950/70 border-amber-400/85 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                : 'bg-black/35 border-white/12'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold text-white truncate">
                  {lang === 'ar' ? `أوراقك (${myHand.length})` : `Your Hand (${myHand.length})`}
                </span>
                {myWins > 0 && (
                  <span className="text-[10px] font-black text-amber-300">🏆 {myWins}</span>
                )}
                {isMyTurn && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                    {lang === 'ar' ? 'دورك' : 'Your Turn'}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSortByColor((s) => !s)}
                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                  sortByColor
                    ? 'bg-white/15 border-white/30 text-white'
                    : 'bg-transparent border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                {lang === 'ar' ? '🎨 مرتّبة' : '🎨 Sorted'}
              </button>
            </div>

            {needsPrivacyReveal ? (
              <div className="py-5 flex flex-col items-center justify-center gap-2.5 text-center">
                <div className="text-xs sm:text-sm font-bold text-slate-200">
                  🔒{' '}
                  {lang === 'ar'
                    ? `مرّر الجهاز إلى ${currentPlayer?.name} — الأوراق مخفية`
                    : `Pass device to ${currentPlayer?.name} — cards hidden`}
                </div>
                <button
                  type="button"
                  data-testid="privacy-reveal-btn"
                  onClick={() => setRevealedForPlayerId(currentPlayer?.id ?? null)}
                  className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-black shadow cursor-pointer"
                >
                  {lang === 'ar'
                    ? `اكشف أوراق ${currentPlayer?.name}`
                    : `Reveal ${currentPlayer?.name}'s Cards`}
                </button>
              </div>
            ) : (
              /* Single-Row Elastic Curved Hand Fan (zero multi-row clutter, zero left-edge clipping!) */
              <div className="w-full overflow-x-auto no-scrollbar pt-5 pb-2 px-1">
                <div
                  data-testid="uno-hand"
                  dir="ltr"
                  className="flex items-end w-fit mx-auto px-3"
                >
                  {myHand.map((card, idx) => {
                    const playable =
                      isMyTurn &&
                      !aiThinking &&
                      !actionPending &&
                      canPlayUnoCard(state, effectiveViewerId, card);
                    const isDrawnHighlight = Boolean(
                      state.drawnPlayableCardId && card.id === state.drawnPlayableCardId,
                    );
                    const mid = (myHand.length - 1) / 2;
                    const offset = idx - mid;
                    const angle =
                      myHand.length <= 10
                        ? Math.max(-9, Math.min(9, offset * 1.9))
                        : Math.max(-5, Math.min(5, offset * 0.65));
                    const arcDrop =
                      myHand.length <= 10 ? Math.min(10, Math.abs(offset) * Math.abs(offset) * 0.45) : 0;

                    return (
                      <div
                        key={card.id}
                        style={{
                          marginLeft: idx === 0 ? 0 : cardOverlapPx,
                          transform: `translateY(${arcDrop}px) rotate(${angle}deg)`,
                          zIndex: isDrawnHighlight ? 35 : playable ? 15 + idx : idx,
                        }}
                        className="relative transition-transform duration-150 hover:z-40"
                      >
                        <PlayableUnoCard
                          card={card}
                          playable={playable}
                          highlighted={isDrawnHighlight}
                          selected={pendingWildCard?.id === card.id}
                          disabled={!playable}
                          testId={`uno-card-${card.id}`}
                          onClick={() => handleCardClick(card)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
