import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  canPlayUnoCard,
  type PlayerInfo,
  type UnoCard,
  type UnoColor,
  type UnoState,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import type { CardBackSkinId } from '../guestProfile';
import type { SeriesPlayerStats, UnoPlayerAction } from '../socket';
import { TurnCountdownPill } from './TurnCountdownPill';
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
  viewerPlayerId: string | null;
  isLocalPassAndPlay?: boolean;
  onAction: (action: UnoPlayerAction) => void;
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

const COLOR_SORT_ORDER: Record<UnoColor | 'wild', number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
};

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
  red: 'bg-rose-600 border-rose-100 text-white',
  blue: 'bg-sky-600 border-sky-100 text-white',
  green: 'bg-emerald-600 border-emerald-100 text-white',
  yellow: 'bg-amber-400 border-white text-slate-950',
  fire: 'bg-gradient-to-r from-rose-600 to-amber-500 border-amber-100 text-white',
  gold: 'bg-gradient-to-r from-amber-400 to-yellow-300 border-white text-slate-950',
  neutral: 'bg-slate-900 border-white/50 text-white',
};

/** 100% Opaque Solid Physical UNO Card (uses brightness filter instead of opacity so cards NEVER ghost-bleed!) */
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
      className={`relative shrink-0 w-[72px] h-[108px] sm:w-[86px] sm:h-[129px] rounded-[12px] select-none transition-transform duration-150 focus:outline-none ${
        playable
          ? 'cursor-pointer -translate-y-4 hover:-translate-y-6 active:scale-95 ring-3 ring-amber-300 shadow-[0_12px_22px_rgba(0,0,0,0.52)]'
          : 'uno-card-dimmed translate-y-1.5 cursor-not-allowed shadow-[0_6px_12px_rgba(0,0,0,0.42)]'
      } ${highlighted ? 'ring-4 ring-emerald-300 -translate-y-6 shadow-[0_0_26px_rgba(52,211,153,0.75)]' : ''} ${
        selected ? 'ring-4 ring-white -translate-y-7 scale-105' : ''
      }`}
    >
      <UnoCardSvg card={card} />
    </button>
  );
});

/** Frameless Mattel163 Floating Circular Avatar Seat (no heavy dashboard boxes!) */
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
  cardBackSkin?: CardBackSkinId;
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
  cardBackSkin = 'classic',
}) => {
  const visibleCards = Math.max(0, Math.min(count, compact ? 5 : 6));
  const mid = (visibleCards - 1) / 2;

  return (
    <div
      data-testid={`uno-opponent-${opp.id}`}
      data-card-count={count}
      className={`relative flex flex-col items-center gap-1 px-1.5 py-1 transition-transform duration-200 ${
        isTurn ? 'scale-105' : 'scale-100'
      }`}
    >
      {/* Floating Event Pill ("+4!", "⊘ تخطّى!", "+1") */}
      {seatEventText && (
        <span className="pointer-events-none absolute -top-3 z-30 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow-lg border-2 border-white whitespace-nowrap animate-uno-callout">
          {seatEventText}
        </span>
      )}

      {/* Glossy Circular Portrait + Fanned Mini UNO Cards */}
      <div className="relative flex items-center gap-1.5">
        {/* Circular Avatar Medallion with Glowing Turn Halo */}
        <div className="relative shrink-0">
          <div
            className={`w-11 h-11 sm:w-13 sm:h-13 rounded-full flex items-center justify-center text-white text-base sm:text-lg font-black border-3 shadow-lg transition-all ${
              isTurn
                ? 'border-amber-300 ring-4 ring-amber-400/55 shadow-[0_0_22px_rgba(251,191,36,0.75)]'
                : 'border-white/75'
            }`}
            style={{ backgroundColor: opp.color }}
          >
            {opp.isAI ? '🤖' : opp.initial || opp.name.slice(0, 1)}
          </div>

          {/* Crisp Card-Count Badge pinned to Avatar rim */}
          <span
            data-testid={`uno-opponent-count-${opp.id}`}
            className={`absolute -bottom-1 -end-1 min-w-[23px] h-[23px] px-1 rounded-full flex items-center justify-center text-[11px] font-black tabular-nums border-2 border-white shadow-md ${
              count <= 1
                ? 'bg-rose-600 text-white animate-pulse'
                : count <= 2
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-950 text-white'
            }`}
          >
            {count}
          </span>
        </div>

        {/* Mini Fanned UNO Card Silhouette beside Avatar */}
        <div
          dir="ltr"
          className="relative flex items-end justify-center pt-1 min-h-[34px]"
          aria-label={`${opp.name}: ${count}`}
        >
          {Array.from({ length: visibleCards }).map((_, idx) => {
            const offset = idx - mid;
            const rot = visibleCards === 1 ? 0 : offset * (compact ? 9 : 8);
            const liftY = Math.abs(offset) * 1.4;
            return (
              <span
                key={idx}
                style={{
                  transform: `rotate(${rot}deg) translateY(${liftY}px)`,
                  marginLeft: idx === 0 ? 0 : compact ? -12 : -10,
                }}
                className={`relative inline-block ${
                  compact ? 'w-[19px] h-[28px]' : 'w-[22px] h-[33px]'
                } rounded-[4px] shadow-md overflow-hidden ${
                  count === 1 ? 'ring-2 ring-rose-500' : ''
                }`}
              >
                <UnoCardBackSvg skin={cardBackSkin} />
              </span>
            );
          })}
        </div>
      </div>

      {/* Sleek Floating Nameplate Pill */}
      <div
        className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-extrabold shadow border ${
          isTurn
            ? 'bg-amber-400 text-slate-950 border-white'
            : 'bg-slate-950/75 text-white border-white/20'
        }`}
      >
        <span className="truncate max-w-[78px] sm:max-w-[100px]">{opp.name}</span>
        {wins > 0 && <span className="text-[9px] opacity-90">🏆{wins}</span>}
      </div>

      {isUnoSafe && (
        <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-400 text-white text-[9px] font-black tracking-wide shadow border border-white/80">
          UNO!
        </span>
      )}

      {isVulnerable && onCatch && (
        <button
          type="button"
          data-testid="uno-catch-btn"
          onClick={onCatch}
          className="px-2.5 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black shadow-lg animate-bounce cursor-pointer border-2 border-white"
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
  turnDeadline = null,
  serverClockOffsetMs = 0,
  cardBackSkin = 'classic',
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

  // Trigger Action Callouts, Seat Badges & Dedicated Sound FX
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
          text: la.stackedTotal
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
      nextBurst = { id: state.moveCount, text: `📣 UNO! — ${actorName}`, tone: 'gold' };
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
          ? 'دورك — العب ورقة مضيئة'
          : 'Your turn — play a glowing card'
        : lang === 'ar'
          ? 'لا توجد ورقة مطابقة — اسحب من الكومة'
          : 'No match — draw from deck';
    }
    if (aiThinking || (!isMyTurn && currentPlayer)) {
      return lang === 'ar'
        ? `دور ${currentPlayer?.name ?? ''}...`
        : `${currentPlayer?.name ?? ''}'s turn...`;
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
        onCatch={isVulnerable ? () => onAction({ type: 'catch-uno' }) : undefined}
        compact={compact}
        lang={lang}
        cardBackSkin={cardBackSkin}
      />
    );
  };

  const leftOpp = seatedOpponents.length === 3 ? seatedOpponents[0] : null;
  const topOpps = seatedOpponents.length === 3 ? [seatedOpponents[1]] : seatedOpponents;
  const rightOpp = seatedOpponents.length === 3 ? seatedOpponents[2] : null;
  const myWins = effectiveViewerId ? seriesStats?.[effectiveViewerId]?.wins ?? 0 : 0;

  // Elastic overlap sized cleanly for 72px mobile cards (fits 7 cards with clean left/right breathing room!)
  const cardOverlapPx =
    myHand.length <= 4 ? 6 : myHand.length <= 6 ? -20 : myHand.length <= 8 ? -33 : -40;

  return (
    <div
      className="w-full flex-1 flex flex-col justify-between"
      data-testid="uno-arena"
      data-move-count={state.moveCount}
      data-pending-draw={state.pendingDrawCount}
    >
      {/* FULL-BLEED VIBRANT MATTEL163 STADIUM ARENA */}
      <div
        className="arena-uno-pro relative flex-1 rounded-[28px] px-2.5 py-3 sm:p-5 border-2 flex flex-col items-center justify-between gap-2 overflow-hidden transition-colors duration-300 min-h-[76dvh] sm:min-h-[620px]"
        style={{
          borderColor: `${activeColorMeta.light}88`,
          boxShadow: `inset 0 0 80px ${activeColorMeta.aura}, 0 16px 36px rgba(4, 10, 28, 0.5)`,
        }}
      >
        {/* Subtle Embossed Circular Tabletop Medallion Rings */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div
            className="w-[330px] h-[330px] sm:w-[440px] sm:h-[440px] rounded-full border-2 border-white/10 transition-colors duration-300"
            style={{
              background: `radial-gradient(circle, ${activeColorMeta.aura} 0%, transparent 70%)`,
            }}
          />
        </div>

        {/* TOP SECTION: Slim Meta Pills + Floating Circular Opponents */}
        <div className="relative z-10 w-full flex flex-col items-center gap-2">
          <div className="w-full flex items-center justify-between gap-1.5 px-1">
            <div className="flex items-center gap-1.5">
              <span
                data-testid="uno-active-color"
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black text-white shadow-md border-2 border-white/50"
                style={{ backgroundColor: activeColorMeta.primary }}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white shadow-xs" />
                {lang === 'ar' ? activeColorMeta.labelAr : activeColorMeta.labelEn}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-black/35 border border-white/15 px-2.5 py-1 text-[10px] font-extrabold text-sky-100">
                {lang === 'ar' ? `جولة ${roundNumber}` : `R${roundNumber}`}
                {seriesTargetWins ? ` • 🏆${seriesTargetWins}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <TurnCountdownPill
                deadline={turnDeadline}
                serverClockOffsetMs={serverClockOffsetMs}
                active={state.status === 'playing'}
                lang={lang}
              />
              {state.allowStacking && (
                <span
                  data-testid="uno-stacking-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-black/35 border border-amber-300/45 px-2.5 py-1 text-[10px] font-black text-amber-200"
                >
                  <span>🔥</span>
                  <span dir="ltr">+2/+4</span>
                </span>
              )}
              <span className="inline-flex items-center justify-center rounded-full bg-black/35 border border-white/15 px-2.5 py-1 text-[10px] font-black text-white">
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

          {/* Floating Opponent Seats */}
          {seatedOpponents.length === 3 ? (
            <>
              <div className="w-full grid grid-cols-3 gap-1 items-end sm:hidden pt-1">
                {renderSeat(seatedOpponents[0], true)}
                <div className="-translate-y-1.5">{renderSeat(seatedOpponents[1], true)}</div>
                {renderSeat(seatedOpponents[2], true)}
              </div>
              <div className="hidden sm:flex w-full items-center justify-center">
                {renderSeat(seatedOpponents[1], false)}
              </div>
            </>
          ) : (
            <div className="w-full flex items-center justify-center gap-4 sm:gap-10 pt-1">
              {topOpps.map((opp) => renderSeat(opp, topOpps.length > 1))}
            </div>
          )}
        </div>

        {/* MIDDLE STAGE: Left Seat + Giant Rotating Orbit Ring + 3D Draw & Discard + Right Seat */}
        <div className="relative z-10 w-full flex-1 flex items-center justify-center gap-2 sm:gap-6 py-2">
          {leftOpp && <div className="hidden sm:block shrink-0 z-10">{renderSeat(leftOpp, true)}</div>}

          <div className="relative flex-1 max-w-[340px] flex items-center justify-center gap-6 sm:gap-10 py-4">
            <OrbitDirectionRing direction={state.direction} activeColor={state.activeColor} />

            {/* 3D Stacked UNO Draw Deck */}
            <button
              type="button"
              data-testid="uno-draw-btn"
              disabled={drawDisabled}
              aria-label={lang === 'ar' ? 'كومة السحب' : 'Draw Deck'}
              onClick={() => {
                if (drawDisabled || actionPendingRef.current) return;
                dispatchTurnAction({ type: 'draw' });
              }}
              className={`relative z-10 w-[86px] h-[128px] sm:w-[100px] sm:h-[148px] rounded-[13px] transition-transform duration-150 select-none ${
                state.pendingDrawCount > 0 && !drawDisabled
                  ? 'ring-4 ring-rose-400 shadow-[0_0_28px_rgba(244,63,94,0.85)] hover:-translate-y-1.5 active:scale-95 cursor-pointer'
                  : shouldHighlightDraw
                    ? 'ring-4 ring-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.75)] hover:-translate-y-1.5 active:scale-95 cursor-pointer'
                    : !drawDisabled
                      ? 'hover:-translate-y-1 active:scale-95 cursor-pointer shadow-2xl'
                      : 'uno-card-dimmed cursor-not-allowed shadow-xl'
              }`}
            >
              <span className="pointer-events-none absolute inset-0 translate-x-[5px] translate-y-[6px] rounded-[13px] bg-slate-900 border border-white/55" />
              <span className="pointer-events-none absolute inset-0 translate-x-[2.5px] translate-y-[3px] rounded-[13px] bg-slate-800 border border-white/80" />
              <span className="relative block w-full h-full">
                <UnoCardBackSvg skin={cardBackSkin} />
              </span>

              <span
                className={`absolute -bottom-3 inset-x-1 py-0.5 rounded-full text-[10px] font-black text-center shadow-md border border-white/50 ${
                  state.pendingDrawCount > 0 && !drawDisabled
                    ? 'bg-rose-600 text-white animate-pulse'
                    : shouldHighlightDraw
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-950 text-white'
                }`}
              >
                {state.pendingDrawCount > 0 && !drawDisabled
                  ? lang === 'ar'
                    ? `اسحب +${state.pendingDrawCount}`
                    : `Draw +${state.pendingDrawCount}`
                  : `${lang === 'ar' ? 'سحب' : 'Draw'} (${state.drawPile.length})`}
              </span>
            </button>

            {/* Realistic Messy Multi-Card Discard Stack */}
            <div className="relative z-10 w-[90px] h-[134px] sm:w-[104px] sm:h-[154px] flex items-center justify-center">
              {state.pendingDrawCount > 0 && (
                <span
                  data-testid="uno-pending-draw-pill"
                  className="absolute -top-4 -end-3 z-30 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black shadow-lg border-2 border-white animate-pulse"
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
                    className={`absolute inset-0 rounded-[13px] shadow-2xl ${
                      isTop ? flyAnimClass : 'brightness-90'
                    }`}
                  >
                    <UnoCardSvg card={c} />
                  </div>
                );
              })}
            </div>

            {/* Center Action Burst Callout */}
            {burst && (
              <div
                key={burst.id}
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
              >
                <div
                  className={`animate-uno-callout px-5 py-2 rounded-2xl border-2 text-sm sm:text-base font-black shadow-2xl ${BURST_CLASSES[burst.tone]}`}
                >
                  {burst.text}
                </div>
              </div>
            )}
          </div>

          {rightOpp && <div className="hidden sm:block shrink-0 z-10">{renderSeat(rightOpp, true)}</div>}

          {/* Floating Iconic Right-Thumb UNO! Medallion */}
          {canCallUno && (
            <button
              type="button"
              data-testid="uno-call-btn"
              onClick={() => onAction({ type: 'call-uno' })}
              className="absolute bottom-2 end-2 sm:end-5 z-30 w-16 h-16 sm:w-18 sm:h-18 rounded-full bg-gradient-to-br from-rose-500 via-red-600 to-amber-500 border-3 border-amber-200 text-white font-black italic text-base sm:text-lg shadow-[0_0_28px_rgba(251,191,36,0.9)] hover:scale-110 active:scale-95 transition-transform cursor-pointer animate-bounce flex items-center justify-center"
              aria-label="Call UNO!"
            >
              UNO!
            </button>
          )}
        </div>

        {/* CONTEXTUAL PROMPTS (Wild+4 Challenge / Drawn Playable Card / Calm Turn Pill) */}
        <div className="relative z-20 w-full flex flex-col items-center gap-2">
          {myWild4Challenge && (
            <div
              data-testid="uno-challenge-banner"
              className="w-full max-w-md rounded-2xl px-3.5 py-2.5 border-2 border-rose-300 bg-rose-950/95 text-rose-50 flex flex-col items-center gap-2 text-center shadow-2xl"
            >
              <div className="text-xs font-extrabold">
                {lang === 'ar'
                  ? '⚡ تلقّيت (+4)! تحدّاه إذا كان يملك اللون السابق:'
                  : '⚡ Hit with (+4)! Challenge if they held the previous color:'}
              </div>
              {stackableHandCards.length > 0 && (
                <div className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950">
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
                  className="btn-game-primary px-4 py-1.5 rounded-xl text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  ⚖️ {lang === 'ar' ? 'تحدّي +4!' : 'Challenge!'}
                </button>
                <button
                  type="button"
                  data-testid="uno-challenge-no"
                  disabled={actionPending}
                  onClick={() => dispatchTurnAction({ type: 'challenge', doChallenge: false })}
                  className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/20 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {lang === 'ar' ? 'اسحب 4 أوراق' : 'Draw 4'}
                </button>
              </div>
            </div>
          )}

          {drawnCard && (
            <div className="w-full max-w-md rounded-2xl px-3.5 py-2 border-2 border-emerald-300 bg-emerald-950/95 text-emerald-50 flex items-center justify-between gap-2 shadow-xl">
              <span className="text-xs font-extrabold">
                {lang === 'ar' ? '✨ الورقة المسحوبة صالحة!' : '✨ Drawn card is playable!'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={() => handleCardClick(drawnCard)}
                  className="btn-game-success px-3.5 py-1 rounded-xl text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  {lang === 'ar' ? 'العبها ⬆' : 'Play ⬆'}
                </button>
                <button
                  type="button"
                  data-testid="uno-pass-btn"
                  disabled={actionPending}
                  onClick={() => dispatchTurnAction({ type: 'pass' })}
                  className="px-3.5 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  {lang === 'ar' ? 'احتفظ بها ⏭' : 'Keep ⏭'}
                </button>
              </div>
            </div>
          )}

          {statusLine && !drawnCard && !myWild4Challenge && (
            <div
              data-testid="uno-status-bar"
              className={`px-4 py-1 rounded-full border text-[11px] sm:text-xs font-extrabold text-center shadow ${
                state.pendingDrawCount > 0 && isMyTurn
                  ? stackableHandCards.length > 0
                    ? 'bg-emerald-600 border-emerald-200 text-white'
                    : 'bg-rose-600 border-rose-200 text-white'
                  : isMyTurn
                    ? 'bg-amber-400 border-white text-slate-950'
                    : 'bg-black/45 border-white/20 text-sky-100'
              }`}
            >
              {statusLine}
            </div>
          )}
        </div>

        {/* TRUE CIRCULAR RADIAL WILD COLOR WHEEL */}
        {pendingWildCard && (
          <WildColorWheel
            lang={lang}
            onSelect={handleWildColorSelect}
            onCancel={() => setPendingWildCard(null)}
          />
        )}

        {/* FRAMELESS FLOATING CURVED PLAYER HAND AT THE RIM OF THE ARENA */}
        {!spectatorMode && effectiveViewerId && (
          <div className="relative z-10 w-full flex flex-col items-center pt-1">
            {/* Minimal Floating Hand Controls Row */}
            <div className="w-full flex items-center justify-between px-2 mb-0.5">
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-black/40 border border-white/15 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                  {lang === 'ar' ? `أوراقك (${myHand.length})` : `Hand (${myHand.length})`}
                </span>
                {myWins > 0 && (
                  <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    🏆 {myWins}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSortByColor((s) => !s)}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                  sortByColor
                    ? 'bg-white/20 border-white/40 text-white'
                    : 'bg-black/30 border-white/15 text-sky-100/80 hover:bg-white/15'
                }`}
              >
                {lang === 'ar' ? '🎨 مرتّبة' : '🎨 Sorted'}
              </button>
            </div>

            {needsPrivacyReveal ? (
              <div className="py-6 flex flex-col items-center justify-center gap-2.5 text-center">
                <div className="text-xs sm:text-sm font-bold text-white">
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
              /* Frameless Curved Solid-Card Fan floating directly over the table rim */
              <div className="w-full overflow-x-auto no-scrollbar pt-6 pb-2 px-1">
                <div
                  data-testid="uno-hand"
                  dir="ltr"
                  className="flex items-end w-fit mx-auto px-4"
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
                        ? Math.max(-10, Math.min(10, offset * 2.1))
                        : Math.max(-5, Math.min(5, offset * 0.7));
                    const arcDrop =
                      myHand.length <= 10
                        ? Math.min(12, Math.abs(offset) * Math.abs(offset) * 0.5)
                        : 0;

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
