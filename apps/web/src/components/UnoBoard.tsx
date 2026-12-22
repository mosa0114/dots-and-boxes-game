import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  canPlayUnoCard,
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
  { bg: string; border: string; labelAr: string; labelEn: string; dot: string }
> = {
  red: {
    bg: 'from-rose-500 to-red-600',
    border: 'border-red-700',
    labelAr: 'أحمر',
    labelEn: 'Red',
    dot: '#dc2626',
  },
  blue: {
    bg: 'from-sky-500 to-blue-600',
    border: 'border-blue-700',
    labelAr: 'أزرق',
    labelEn: 'Blue',
    dot: '#2563eb',
  },
  green: {
    bg: 'from-emerald-500 to-green-600',
    border: 'border-green-700',
    labelAr: 'أخضر',
    labelEn: 'Green',
    dot: '#16a34a',
  },
  yellow: {
    bg: 'from-amber-400 to-yellow-500',
    border: 'border-amber-600',
    labelAr: 'أصفر',
    labelEn: 'Yellow',
    dot: '#eab308',
  },
  wild: {
    bg: 'from-slate-800 via-slate-900 to-black',
    border: 'border-slate-700',
    labelAr: 'متعدد',
    labelEn: 'Wild',
    dot: '#1e293b',
  },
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
      ? 'w-24 h-36 sm:w-28 sm:h-40 rounded-2xl'
      : size === 'sm'
        ? 'w-12 h-18 rounded-lg'
        : 'w-16 h-24 sm:w-20 sm:h-28 rounded-xl';
  const textSz =
    size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-base' : 'text-2xl sm:text-3xl';

  return (
    <button
      type="button"
      data-testid={testId}
      data-playable={playable ? 'true' : 'false'}
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`relative shrink-0 ${dims} bg-gradient-to-br ${st.bg} border-2 border-white shadow-md select-none flex items-center justify-center overflow-hidden transition-all duration-150 ${
        playable
          ? 'ring-3 ring-amber-300 -translate-y-2.5 hover:-translate-y-4 hover:shadow-xl cursor-pointer'
          : onClick
            ? 'opacity-55 saturate-75 cursor-not-allowed'
            : ''
      } ${selected ? 'ring-4 ring-white -translate-y-4 scale-105' : ''}`}
    >
      {/* Classic UNO slanted white oval */}
      <span className="absolute inset-2 rounded-[50%] border-2 border-white/80 bg-white/15 -rotate-18 pointer-events-none" />
      {/* Wild 4-color quadrants */}
      {card.color === 'wild' && (
        <span className="absolute inset-3 rounded-full opacity-35 bg-[conic-gradient(#ef4444_0deg_90deg,#3b82f6_90deg_180deg,#eab308_180deg_270deg,#22c55e_270deg_360deg)] pointer-events-none" />
      )}
      {/* Corner index top-left */}
      <span className="absolute top-1 left-1.5 text-[11px] font-black text-white drop-shadow">
        {sym}
      </span>
      {/* Center bold emblem */}
      <span
        className={`relative z-10 ${textSz} font-black text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]`}
      >
        {sym}
      </span>
      {/* Corner index bottom-right */}
      <span className="absolute bottom-1 right-1.5 text-[11px] font-black text-white drop-shadow">
        {sym}
      </span>
    </button>
  );
};

export const UnoBoard: React.FC<UnoBoardProps> = ({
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
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [revealedForPlayerId, setRevealedForPlayerId] = useState<string | null>(viewerPlayerId);
  const actionPendingRef = useRef(false);

  useEffect(() => {
    actionPendingRef.current = false;
  }, [state.moveCount, state.status]);

  const dispatchTurnAction = (act: UnoPlayerAction) => {
    if (actionPendingRef.current) return;
    actionPendingRef.current = true;
    window.setTimeout(() => {
      actionPendingRef.current = false;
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

  const needsPrivacyReveal =
    isLocalPassAndPlay &&
    state.status === 'playing' &&
    currentPlayer &&
    revealedForPlayerId !== currentPlayer.id;

  const topDiscard = state.discardPile[state.discardPile.length - 1];
  const myHand = effectiveViewerId ? state.hands[effectiveViewerId] ?? [] : [];
  const opponents = state.players.filter((p) => p.id !== effectiveViewerId);

  const canCatchUno =
    !spectatorMode &&
    state.status === 'playing' &&
    Boolean(state.vulnerableUnoPlayerId && state.vulnerableUnoPlayerId !== effectiveViewerId);

  const canCallUno =
    !spectatorMode &&
    state.status === 'playing' &&
    Boolean(
      effectiveViewerId &&
        myHand.length <= 2 &&
        myHand.length >= 1 &&
        !state.unoCalledBy[effectiveViewerId],
    );

  const myWild4Challenge =
    isMyTurn &&
    state.pendingWild4Challenge &&
    state.pendingWild4Challenge.targetId === effectiveViewerId
      ? state.pendingWild4Challenge
      : null;

  const canPassDrawn = isMyTurn && Boolean(state.drawnPlayableCardId);

  const stackableHandCards = useMemo(() => {
    if (!isMyTurn || !effectiveViewerId || state.pendingDrawCount <= 0 || !state.allowStacking) {
      return [];
    }
    return myHand.filter((c) => canPlayUnoCard(state, effectiveViewerId, c));
  }, [isMyTurn, effectiveViewerId, state, myHand]);

  const activeColorMeta = COLOR_STYLES[state.activeColor];

  const lastActionText = useMemo(() => {
    const la = state.lastAction;
    if (!la) return null;
    const actor = state.players.find((p) => p.id === la.playerId)?.name ?? '';
    const target = la.targetPlayerId
      ? state.players.find((p) => p.id === la.targetPlayerId)?.name ?? ''
      : '';
    if (la.type === 'uno-call') {
      return lang === 'ar' ? `📣 ${actor} صاح: أونو (UNO)!` : `📣 ${actor} called UNO!`;
    }
    if (la.type === 'uno-catch') {
      return lang === 'ar'
        ? `🚨 ${actor} كشف ${target} (+2 عقوبة)!`
        : `🚨 ${actor} caught ${target} (+2 penalty)!`;
    }
    if (la.type === 'challenge-guilty') {
      return lang === 'ar'
        ? `⚖️ التحدي نجح! ${target} كان غشّاشاً وسحب 4 أوراق`
        : `⚖️ Challenge won! ${target} was guilty and drew 4`;
    }
    if (la.type === 'challenge-innocent') {
      return lang === 'ar'
        ? `⚖️ التحدي فشل! ${actor} سحب 6 أوراق`
        : `⚖️ Challenge failed! ${actor} drew 6 cards`;
    }
    if (la.type === 'accept-draw') {
      return lang === 'ar'
        ? `🃏 ${actor} سحب ${la.drawAmount ?? 2} أوراق`
        : `🃏 ${actor} drew ${la.drawAmount ?? 2} cards`;
    }
    if (la.type === 'draw') {
      return lang === 'ar' ? `🃏 ${actor} سحب ورقة` : `🃏 ${actor} drew a card`;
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
          ? `🔥 ${actor} كدّس [${sym}]${colLabel ? ` (${colLabel})` : ''} — العقوبة أصبحت +${la.stackedTotal}!`
          : `🔥 ${actor} stacked [${sym}]${colLabel ? ` (${colLabel})` : ''} — penalty is now +${la.stackedTotal}!`;
      }
      return lang === 'ar'
        ? `🎴 ${actor} لعب [${sym}]${colLabel ? ` واختار اللون ${colLabel}` : ''}`
        : `🎴 ${actor} played [${sym}]${colLabel ? ` → ${colLabel}` : ''}`;
    }
    return null;
  }, [state.lastAction, state.players, lang]);

  const handleCardClick = (card: UnoCard) => {
    if (!isMyTurn || !effectiveViewerId || actionPendingRef.current || !canPlayUnoCard(state, effectiveViewerId, card)) return;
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

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col gap-3">
      {/* Opponents Strip */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {opponents.map((opp) => {
          const count = (state.hands[opp.id] ?? []).length;
          const isTurn = currentPlayer?.id === opp.id && state.status === 'playing';
          const isUnoSafe = count === 1 && state.unoCalledBy[opp.id];
          const isVulnerable = state.vulnerableUnoPlayerId === opp.id;
          return (
            <div
              key={opp.id}
              className={`rounded-xl px-3 py-2 border-2 flex items-center gap-2.5 transition-all ${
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
                    className={`text-[11px] font-black px-1.5 py-0.5 rounded ${
                      count <= 2
                        ? 'bg-rose-500 text-white'
                        : isChalk
                          ? 'bg-slate-700 text-slate-200'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    🃏 {count}
                  </span>
                  {isUnoSafe && (
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-slate-900">
                      UNO!
                    </span>
                  )}
                  {isVulnerable && (
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-600 text-white animate-pulse">
                      {lang === 'ar' ? 'نسي أونو!' : 'Forgot UNO!'}
                    </span>
                  )}
                </div>
              </div>
              {/* Mini fanned card backs */}
              <div className="hidden sm:flex -space-x-2.5 ps-1">
                {Array.from({ length: Math.min(count, 5) }).map((_, i) => (
                  <span
                    key={i}
                    className="w-4 h-6 rounded bg-gradient-to-br from-slate-800 to-rose-700 border border-white/80 shadow-sm inline-block"
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Catch Vulnerable UNO Player Alert */}
      {canCatchUno && (
        <button
          type="button"
          data-testid="uno-catch-btn"
          onClick={() => {
            playUnoShout();
            onAction({ type: 'catch-uno' });
          }}
          className="mx-auto px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-sm font-black shadow-lg animate-bounce cursor-pointer"
        >
          🚨 {lang === 'ar' ? 'اكشفه! نسي يقول UNO (+2 أوراق)' : 'CATCH! Forgot UNO (+2 cards)'}
        </button>
      )}

      {/* Center Table Arena — Bespoke Ambient-Lit Arcade Tabletop */}
      <div
        className="arena-uno-felt rounded-3xl p-4 sm:p-6 border-2 flex flex-col items-center gap-4 relative overflow-hidden transition-colors duration-300"
        style={{
          borderColor: activeColorMeta.dot,
          boxShadow: `inset 0 0 55px ${activeColorMeta.dot}44, 0 14px 30px rgba(15, 23, 42, 0.25)`,
        }}
      >
        {/* Top Meta Pills: Active Color + Direction + Pending Draw */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="uno-active-color"
            className="px-3 py-1 rounded-full text-xs font-black text-white shadow flex items-center gap-1.5"
            style={{ backgroundColor: activeColorMeta.dot }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-white/90 inline-block" />
            {lang === 'ar'
              ? `اللون النشط: ${activeColorMeta.labelAr}`
              : `Color: ${activeColorMeta.labelEn}`}
          </span>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              isChalk
                ? 'bg-slate-800 border-slate-600 text-slate-200'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            {state.direction === 1
              ? lang === 'ar'
                ? '↻ مع عقارب الساعة'
                : '↻ Clockwise'
              : lang === 'ar'
                ? '↺ عكس عقارب الساعة'
                : '↺ Counter-clockwise'}
          </span>

          {state.allowStacking && (
            <span
              data-testid="uno-stacking-badge"
              className="px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-400/20 text-amber-200 border border-amber-300/40"
            >
              🔥 {lang === 'ar' ? 'تكديس +2/+4 مفعّل' : '+2/+4 Stacking ON'}
            </span>
          )}

          {state.pendingDrawCount > 0 && (
            <span
              data-testid="uno-pending-draw-pill"
              className="px-3 py-1 rounded-full text-xs font-black bg-rose-600 text-white shadow animate-pulse"
            >
              ⚡ {lang === 'ar' ? `عقوبة سحب +${state.pendingDrawCount}` : `Draw Penalty +${state.pendingDrawCount}`}
            </span>
          )}
        </div>

        {/* Draw Pile + Discard Pile */}
        <div className="flex items-center justify-center gap-6 sm:gap-10 py-1">
          {/* Draw Pile */}
          <button
            type="button"
            data-testid="uno-draw-btn"
            disabled={!isMyTurn || aiThinking || Boolean(state.drawnPlayableCardId)}
            onClick={() => {
              if (actionPendingRef.current) return;
              playCardFlip();
              dispatchTurnAction({ type: 'draw' });
            }}
            className={`relative w-24 h-36 sm:w-28 sm:h-40 rounded-2xl bg-gradient-to-br from-slate-800 via-slate-900 to-black border-2 border-white shadow-lg flex flex-col items-center justify-center gap-1 transition-all ${
              isMyTurn && !aiThinking && !state.drawnPlayableCardId
                ? 'hover:-translate-y-1 hover:shadow-xl ring-2 ring-amber-400 cursor-pointer'
                : 'opacity-70 cursor-not-allowed'
            }`}
          >
            <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-amber-300 font-black text-base tracking-wider -rotate-12 shadow">
              UNO
            </span>
            <span className="text-xs font-bold text-slate-200 mt-1">
              {state.pendingDrawCount > 0
                ? lang === 'ar'
                  ? `اسحب +${state.pendingDrawCount}`
                  : `Draw +${state.pendingDrawCount}`
                : lang === 'ar'
                  ? 'اسحب ورقة'
                  : 'Draw'}
            </span>
            <span className="absolute bottom-1.5 text-[10px] font-bold text-slate-400">
              {state.drawPile.length}
            </span>
          </button>

          {/* Discard Pile with card-land animation */}
          <div className="flex flex-col items-center gap-1">
            {topDiscard && (
              <div key={topDiscard.id} className="animate-card-land">
                <UnoCardVisual card={topDiscard} size="lg" />
              </div>
            )}
          </div>
        </div>

        {/* Last Action Status Pill (subtle floating caption on felt, never button-like) */}
        {lastActionText && (
          <div className="text-xs font-bold px-3 py-1 rounded-full bg-black/35 text-amber-100 border border-white/15 backdrop-blur-xs">
            {lastActionText}
          </div>
        )}

        {/* Active Draw Penalty / Stacking Prompt (when not in Wild+4 Challenge) */}
        {isMyTurn && state.pendingDrawCount > 0 && !myWild4Challenge && (
          <div
            data-testid="uno-stack-banner"
            className={`w-full max-w-md rounded-2xl px-3.5 py-2.5 border-2 text-center text-xs font-extrabold ${
              stackableHandCards.length > 0
                ? 'bg-emerald-950/85 border-emerald-400 text-emerald-100'
                : 'bg-rose-950/80 border-rose-400 text-rose-100'
            }`}
          >
            {stackableHandCards.length > 0 ? (
              state.pendingDrawType === 'wild4' ? (
                lang === 'ar' ? (
                  `🔥 لديك (+4) للردّ! اضغط عليها لتصبح العقوبة +${state.pendingDrawCount + 4} وتمرّرها، أو اسحب +${state.pendingDrawCount}`
                ) : (
                  `🔥 You can counter! Play (+4) to stack to +${state.pendingDrawCount + 4}, or draw +${state.pendingDrawCount}`
                )
              ) : lang === 'ar' ? (
                `🔥 لديك ورقة تكديس! اضغط على (+2) أو (+4) المضيئة لتمرير العقوبة، أو اسحب +${state.pendingDrawCount}`
              ) : (
                `🔥 You can stack! Play a glowing (+2) or (+4) to chain the penalty, or draw +${state.pendingDrawCount}`
              )
            ) : lang === 'ar' ? (
              `⚡ عقوبة سحب +${state.pendingDrawCount} — اضغط على كومة السحب لسحب الأوراق`
            ) : (
              `⚡ Draw +${state.pendingDrawCount} penalty — tap the Draw pile to draw`
            )}
          </div>
        )}

        {/* Wild +4 Official Challenge Banner */}
        {myWild4Challenge && (
          <div
            data-testid="uno-challenge-banner"
            className={`w-full max-w-md rounded-2xl p-3 border-2 flex flex-col items-center gap-2 text-center ${
              isChalk
                ? 'bg-rose-950/80 border-rose-500 text-rose-100'
                : 'bg-rose-50 border-rose-400 text-rose-900'
            }`}
          >
            <div className="text-xs font-extrabold">
              {lang === 'ar'
                ? '⚡ تم لعب (+4) ضدك! هل تعتقد أن الخصم كان يملك اللون السابق؟'
                : '⚡ Wild +4 played against you! Challenge if they had the previous color?'}
            </div>
            {stackableHandCards.length > 0 && (
              <div className="text-[11px] font-black px-2.5 py-1 rounded-lg bg-emerald-600 text-white">
                {lang === 'ar'
                  ? `🔥 أو اضغط على (+4) المضيئة في يدك لتكديسها إلى +${state.pendingDrawCount + 4}!`
                  : `🔥 Or play your glowing (+4) to stack it to +${state.pendingDrawCount + 4}!`}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="uno-challenge-yes"
                onClick={() => dispatchTurnAction({ type: 'challenge', doChallenge: true })}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
              >
                ⚖️ {lang === 'ar' ? 'تحدّي +4! (4 أو 6)' : 'Challenge! (4 or 6)'}
              </button>
              <button
                type="button"
                data-testid="uno-challenge-no"
                onClick={() => dispatchTurnAction({ type: 'challenge', doChallenge: false })}
                className="px-3.5 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
              >
                {lang === 'ar' ? 'اسحب 4 أوراق' : 'Draw 4 Cards'}
              </button>
            </div>
          </div>
        )}

        {/* Drawn Playable Card Prompt */}
        {canPassDrawn && (
          <div
            className={`rounded-xl px-4 py-2 border flex items-center gap-3 ${
              isChalk
                ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                : 'bg-amber-50 border-amber-400 text-amber-900'
            }`}
          >
            <span className="text-xs font-bold">
              {lang === 'ar'
                ? 'الورقة المسحوبة صالحة للعب! العبها أو مرّر الدور:'
                : 'Drawn card is playable! Play it or pass:'}
            </span>
            <button
              type="button"
              data-testid="uno-pass-btn"
              onClick={() => dispatchTurnAction({ type: 'pass' })}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'ar' ? 'تمرير الدور ⏭️' : 'Pass Turn ⏭️'}
            </button>
          </div>
        )}

        {/* Wild Circular 4-Slice Color Wheel Picker */}
        {pendingWildCard && (
          <div
            data-testid="uno-color-picker"
            className="rounded-2xl p-4 border-2 border-amber-400 bg-slate-900/95 text-white shadow-2xl flex flex-col items-center gap-3"
          >
            <div className="text-xs font-extrabold text-amber-200">
              {lang === 'ar' ? '🎨 اختر اللون الجديد:' : '🎨 Choose Wild Color:'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['red', 'blue', 'green', 'yellow'] as UnoColor[]).map((col, idx) => (
                <button
                  key={col}
                  type="button"
                  data-testid={`uno-pick-${col}`}
                  onClick={() => handleWildColorSelect(col)}
                  className={`w-24 py-2.5 bg-gradient-to-br ${COLOR_STYLES[col].bg} text-white text-xs font-black shadow-md hover:scale-105 transition-transform cursor-pointer ${
                    idx === 0
                      ? 'rounded-tl-2xl rounded-br-md'
                      : idx === 1
                        ? 'rounded-tr-2xl rounded-bl-md'
                        : idx === 2
                          ? 'rounded-bl-2xl rounded-tr-md'
                          : 'rounded-br-2xl rounded-tl-md'
                  }`}
                >
                  {lang === 'ar' ? COLOR_STYLES[col].labelAr : COLOR_STYLES[col].labelEn}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingWildCard(null)}
              className="px-3 py-1 rounded-lg text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        )}
      </div>

      {/* Viewer's Hand Section */}
      {!spectatorMode && effectiveViewerId && (
        <div
          className={`rounded-2xl p-3 sm:p-4 border-2 ${
            isMyTurn
              ? isChalk
                ? 'bg-slate-800/95 border-amber-400'
                : 'bg-white border-amber-400 shadow-md'
              : isChalk
                ? 'bg-slate-800/70 border-slate-700'
                : 'bg-white/85 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className={`text-xs sm:text-sm font-extrabold ${isChalk ? 'text-slate-100' : 'text-slate-800'}`}>
                {lang === 'ar'
                  ? `أوراقك (${myHand.length})`
                  : `Your Hand (${myHand.length})`}
              </span>
              {isMyTurn ? (
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                  {lang === 'ar' ? 'دورك الآن' : 'Your Turn'}
                </span>
              ) : (
                <span className={`text-[11px] font-bold ${isChalk ? 'text-slate-400' : 'text-slate-500'}`}>
                  {aiThinking
                    ? lang === 'ar'
                      ? 'الكمبيوتر يفكر...'
                      : 'AI thinking...'
                    : lang === 'ar'
                      ? `بانتظار ${currentPlayer?.name}`
                      : `Waiting for ${currentPlayer?.name}`}
                </span>
              )}
            </div>

            {canCallUno && (
              <button
                type="button"
                data-testid="uno-call-btn"
                onClick={() => {
                  playUnoShout();
                  onAction({ type: 'call-uno' });
                }}
                className="px-4 py-1.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-xs sm:text-sm font-black shadow-lg hover:scale-105 transition-transform cursor-pointer"
              >
                📣 UNO!
              </button>
            )}
          </div>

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
              data-testid="uno-hand"
              dir="ltr"
              className="flex flex-wrap items-end justify-center gap-y-3 pb-2 pt-4 px-2"
            >
              {myHand.map((card, idx) => {
                const playable =
                  isMyTurn && !aiThinking && canPlayUnoCard(state, effectiveViewerId, card);
                const overlapCls =
                  idx === 0
                    ? ''
                    : myHand.length >= 9
                      ? '-ms-5 sm:-ms-4'
                      : myHand.length >= 6
                        ? '-ms-3.5 sm:-ms-2.5'
                        : 'ms-1 sm:ms-1.5';
                const mid = (myHand.length - 1) / 2;
                const offset = idx - mid;
                const angle = myHand.length <= 8 ? Math.max(-7, Math.min(7, offset * 1.4)) : 0;
                return (
                  <div
                    key={card.id}
                    className={`${overlapCls} relative transition-transform duration-150 hover:z-30 ${
                      playable ? 'z-10' : 'z-0'
                    }`}
                    style={{
                      transform: `rotate(${angle}deg)`,
                    }}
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
  );
};
