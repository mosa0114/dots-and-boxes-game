import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LUDO_HOME_STRETCH_COORDS,
  LUDO_OUTER_TRACK_COORDS,
  LUDO_SEAT_HEX,
  LUDO_STAR_TRACK_INDICES,
  LUDO_START_OFFSET,
  LUDO_YARD_SLOTS,
  getLegalLudoTokenIndices,
  getLudoTokenBoardCoord,
  type LudoState,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import { playDiceRoll, playLadderClimb, playPenStroke, playSnakeSlide } from '../sound';
import { TurnCountdownPill } from './TurnCountdownPill';
import { FirstMoveHint } from './FirstMoveHint';

interface LudoBoardProps {
  state: LudoState;
  canAct: boolean;
  onRollDice: (expectedMoveCount: number, expectedPlayerId: string) => void;
  onMoveToken: (tokenIndex: number, expectedMoveCount: number, expectedPlayerId: string) => void;
  theme: BoardTheme;
  lang: Lang;
  aiThinking?: boolean;
  spectatorMode?: boolean;
  turnDeadline?: number | null;
  serverClockOffsetMs?: number;
}

const CELL = 60; // 15 * 60 = 900x900 SVG viewBox

const SEAT_FILLS: Record<
  number,
  { main: string; light: string; dark: string; soft: string; labelAr: string; labelEn: string }
> = {
  0: { main: '#DC2626', light: '#FCA5A5', dark: '#991B1B', soft: '#FEE2E2', labelAr: 'الأحمر', labelEn: 'Red' },
  1: { main: '#16A34A', light: '#86EFAC', dark: '#166534', soft: '#DCFCE7', labelAr: 'الأخضر', labelEn: 'Green' },
  2: { main: '#EAB308', light: '#FDE047', dark: '#A16207', soft: '#FEF9C3', labelAr: 'الأصفر', labelEn: 'Yellow' },
  3: { main: '#2563EB', light: '#93C5FD', dark: '#1E40AF', soft: '#DBEAFE', labelAr: 'الأزرق', labelEn: 'Blue' },
};

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

const CUBE_ROTATIONS: Record<number, string> = {
  1: 'rotateX(-12deg) rotateY(14deg)',
  2: 'rotateX(-12deg) rotateY(194deg)',
  3: 'rotateX(-12deg) rotateY(-76deg)',
  4: 'rotateX(-12deg) rotateY(104deg)',
  5: 'rotateX(-102deg) rotateZ(-14deg)',
  6: 'rotateX(78deg) rotateZ(14deg)',
};

const DiceFacePips: React.FC<{ value: number }> = ({ value }) => (
  <svg viewBox="0 0 100 100" className="w-11 h-11">
    {(PIP_LAYOUTS[value] ?? PIP_LAYOUTS[1]).map(([cx, cy], idx) => (
      <circle
        key={idx}
        cx={cx}
        cy={cy}
        r={10.5}
        fill={value === 6 ? '#dc2626' : '#0f172a'}
      />
    ))}
  </svg>
);

const StaticLudoBoard = React.memo<{ isChalk: boolean }>(({ isChalk }) => {
  const cellBg = isChalk ? '#1E293B' : '#FFFFFF';
  const cellStroke = isChalk ? '#475569' : '#CBD5E1';
  const starFill = isChalk ? '#FBBF24' : '#D97706';

  const startMap = new Map<number, number>();
  LUDO_START_OFFSET.forEach((trackIdx, seatIdx) => startMap.set(trackIdx, seatIdx));

  const yardBoxes: Array<{ seat: number; x: number; y: number }> = [
    { seat: 0, x: 0, y: 0 },
    { seat: 1, x: 9 * CELL, y: 0 },
    { seat: 2, x: 9 * CELL, y: 9 * CELL },
    { seat: 3, x: 0, y: 9 * CELL },
  ];

  return (
    <>
      {/* Base Board Background */}
      <rect x="0" y="0" width="900" height="900" rx="18" fill={cellBg} />

      {/* 52 Outer Track Cells */}
      {LUDO_OUTER_TRACK_COORDS.map(([r, c], idx) => {
        const startSeat = startMap.get(idx);
        const isStar = LUDO_STAR_TRACK_INDICES.has(idx);
        const fill =
          startSeat !== undefined
            ? SEAT_FILLS[startSeat].main
            : isStar
              ? isChalk
                ? '#334155'
                : '#FEF3C7'
              : cellBg;
        return (
          <g key={`track-${idx}`}>
            <rect
              x={c * CELL}
              y={r * CELL}
              width={CELL}
              height={CELL}
              fill={fill}
              stroke={cellStroke}
              strokeWidth="2"
            />
            {startSeat !== undefined && (
              <text
                x={c * CELL + CELL / 2}
                y={r * CELL + CELL / 2 + 8}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="24"
                fontWeight="900"
              >
                ★
              </text>
            )}
            {isStar && (
              <text
                x={c * CELL + CELL / 2}
                y={r * CELL + CELL / 2 + 9}
                textAnchor="middle"
                fill={starFill}
                fontSize="26"
                fontWeight="900"
              >
                ★
              </text>
            )}
          </g>
        );
      })}

      {/* 4 Colored Home Stretch Columns (5 cells each) */}
      {[0, 1, 2, 3].map((seat) =>
        LUDO_HOME_STRETCH_COORDS[seat].map(([r, c], i) => (
          <rect
            key={`hs-${seat}-${i}`}
            x={c * CELL}
            y={r * CELL}
            width={CELL}
            height={CELL}
            fill={SEAT_FILLS[seat].main}
            fillOpacity={isChalk ? 0.85 : 0.88}
            stroke={cellStroke}
            strokeWidth="2"
          />
        )),
      )}

      {/* 4 Corner Yards (6x6 each) */}
      {yardBoxes.map(({ seat, x, y }) => {
        const pal = SEAT_FILLS[seat];
        const slots = LUDO_YARD_SLOTS[seat];
        return (
          <g key={`yard-${seat}`}>
            <rect
              x={x + 2}
              y={y + 2}
              width={6 * CELL - 4}
              height={6 * CELL - 4}
              rx="14"
              fill={pal.main}
              stroke={pal.dark}
              strokeWidth="4"
            />
            {/* Crisp Inner White Token Pad */}
            <rect
              x={x + 48}
              y={y + 48}
              width={6 * CELL - 96}
              height={6 * CELL - 96}
              rx="18"
              fill={isChalk ? '#0F172A' : '#FFFFFF'}
              stroke={pal.light}
              strokeWidth="3"
            />
            {/* 4 Recessed Circular Token Sockets */}
            {slots.map(([sr, sc], idx) => (
              <circle
                key={`slot-${seat}-${idx}`}
                cx={sc * CELL + CELL / 2}
                cy={sr * CELL + CELL / 2}
                r="24"
                fill={isChalk ? '#1E293B' : pal.soft}
                stroke={pal.main}
                strokeWidth="3"
              />
            ))}
          </g>
        );
      })}

      {/* Center Home Crown (3x3 = 6..8, 6..8 -> 360..540) */}
      <g>
        {/* Left = Red (Seat 0) */}
        <polygon points="360,360 450,450 360,540" fill={SEAT_FILLS[0].main} stroke="#FFFFFF" strokeWidth="2.5" />
        {/* Top = Green (Seat 1) */}
        <polygon points="360,360 540,360 450,450" fill={SEAT_FILLS[1].main} stroke="#FFFFFF" strokeWidth="2.5" />
        {/* Right = Yellow (Seat 2) */}
        <polygon points="540,360 540,540 450,450" fill={SEAT_FILLS[2].main} stroke="#FFFFFF" strokeWidth="2.5" />
        {/* Bottom = Blue (Seat 3) */}
        <polygon points="360,540 540,540 450,450" fill={SEAT_FILLS[3].main} stroke="#FFFFFF" strokeWidth="2.5" />
        {/* Central Golden Crown Emblem */}
        <circle cx="450" cy="450" r="24" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="3.5" />
        <text x="450" y="459" textAnchor="middle" fontSize="24">
          🏆
        </text>
      </g>
    </>
  );
});

export const LudoBoard: React.FC<LudoBoardProps> = ({
  state,
  canAct,
  onRollDice,
  onMoveToken,
  theme,
  lang,
  aiThinking = false,
  spectatorMode = false,
  turnDeadline = null,
  serverClockOffsetMs = 0,
}) => {
  const isChalk = theme === 'chalkboard';
  const [diceRolling, setDiceRolling] = useState(false);
  const [actionLock, setActionLock] = useState(false);
  const lockRef = useRef(false);
  const lastMoveCountRef = useRef<number>(state.moveCount);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const legalTokens = useMemo(() => {
    if (!currentPlayer || state.turnPhase !== 'move' || !state.diceValue) return [];
    return getLegalLudoTokenIndices(state, currentPlayer.id, state.diceValue);
  }, [state, currentPlayer]);

  // Release pending lock & play rich SFX whenever game state advances
  useEffect(() => {
    lockRef.current = false;
    setActionLock(false);

    if (state.moveCount !== lastMoveCountRef.current) {
      lastMoveCountRef.current = state.moveCount;
      const ev = state.lastEvent;
      if (ev) {
        if (ev.type === 'roll' || ev.type === 'no-moves' || ev.type === 'triple-six') {
          playDiceRoll();
          setDiceRolling(true);
          const t = window.setTimeout(() => setDiceRolling(false), 320);
          return () => window.clearTimeout(t);
        }
        if (ev.type === 'move') {
          if (ev.captured && ev.captured.length > 0) {
            playSnakeSlide();
          } else if (ev.reachedHome || ev.fromProgress === -1) {
            playLadderClimb();
          } else {
            playPenStroke();
          }
        }
      }
    }
  }, [state.moveCount, state.lastEvent]);

  const handleRoll = () => {
    if (!canAct || spectatorMode || state.turnPhase !== 'roll' || lockRef.current || !currentPlayer) {
      return;
    }
    lockRef.current = true;
    setActionLock(true);
    setDiceRolling(true);
    playDiceRoll();
    window.setTimeout(() => {
      lockRef.current = false;
      setActionLock(false);
      setDiceRolling(false);
    }, 2500);
    onRollDice(state.moveCount, currentPlayer.id);
  };

  const handlePickToken = (tokenIndex: number) => {
    if (
      !canAct ||
      spectatorMode ||
      state.turnPhase !== 'move' ||
      lockRef.current ||
      !currentPlayer ||
      !legalTokens.includes(tokenIndex)
    ) {
      return;
    }
    lockRef.current = true;
    setActionLock(true);
    window.setTimeout(() => {
      lockRef.current = false;
      setActionLock(false);
    }, 2000);
    onMoveToken(tokenIndex, state.moveCount, currentPlayer.id);
  };

  // Group tokens occupying the exact same (row,col) cell so multiple pawns fan out cleanly!
  const renderedTokens = useMemo(() => {
    interface TokenRenderItem {
      playerId: string;
      tokenIndex: number;
      seat: number;
      progress: number;
      row: number;
      col: number;
      color: string;
      initial: string;
      isLegal: boolean;
      cellKey: string;
    }
    const items: TokenRenderItem[] = [];
    for (const p of state.players) {
      const seat = state.seatByPlayer[p.id] ?? 0;
      const arr = state.tokens[p.id] ?? [];
      arr.forEach((prog, ti) => {
        const { row, col } = getLudoTokenBoardCoord(seat, prog, ti);
        const isLegal =
          canAct &&
          !spectatorMode &&
          state.status === 'playing' &&
          state.turnPhase === 'move' &&
          currentPlayer?.id === p.id &&
          legalTokens.includes(ti);
        items.push({
          playerId: p.id,
          tokenIndex: ti,
          seat,
          progress: prog,
          row,
          col,
          color: LUDO_SEAT_HEX[seat] ?? p.color,
          initial: p.isAI ? '🤖' : p.initial || p.name.slice(0, 1),
          isLegal,
          cellKey: `${row.toFixed(1)},${col.toFixed(1)}`,
        });
      });
    }

    const byCell = new Map<string, TokenRenderItem[]>();
    for (const it of items) {
      const list = byCell.get(it.cellKey) ?? [];
      list.push(it);
      byCell.set(it.cellKey, list);
    }

    return items.map((it) => {
      const peers = byCell.get(it.cellKey) ?? [it];
      const peerIdx = peers.indexOf(it);
      const offsets: Array<[number, number]> =
        peers.length <= 1
          ? [[0, 0]]
          : peers.length === 2
            ? [[-11, -6], [11, 6]]
            : peers.length === 3
              ? [[-11, -8], [11, -8], [0, 11]]
              : [[-11, -10], [11, -10], [-11, 10], [11, 10]];
      const [ox, oy] = offsets[peerIdx % offsets.length];
      return {
        ...it,
        x: it.col * CELL + CELL / 2 + ox,
        y: it.row * CELL + CELL / 2 + oy,
        compact: peers.length > 1,
      };
    });
  }, [state, canAct, spectatorMode, currentPlayer, legalTokens]);

  // Sort so legal clickable tokens always sit on top in SVG paint order!
  const sortedTokens = useMemo(
    () => [...renderedTokens].sort((a, b) => Number(a.isLegal) - Number(b.isLegal)),
    [renderedTokens],
  );

  // Clear Arabic/English live status banner
  const statusBanner = useMemo(() => {
    const ev = state.lastEvent;
    if (state.status === 'finished') {
      const w = state.players.find((p) => state.winnerIds.includes(p.id));
      return lang === 'ar' ? `🏆 فاز ${w?.name ?? ''}!` : `🏆 ${w?.name ?? ''} wins!`;
    }
    if (ev?.type === 'triple-six') {
      return lang === 'ar'
        ? `⚡ ثلاث ستات متتالية! انتقل الدور إلى ${currentPlayer?.name}`
        : `⚡ Triple 6! Turn passed to ${currentPlayer?.name}`;
    }
    if (ev?.type === 'no-moves') {
      return lang === 'ar'
        ? `رمى ${ev.dice} — لا توجد نقلة متاحة • دور ${currentPlayer?.name}`
        : `Rolled ${ev.dice} — no moves • ${currentPlayer?.name}'s turn`;
    }
    if (canAct && !spectatorMode) {
      if (state.turnPhase === 'roll') {
        if (ev?.type === 'move' && ev.bonusTurn && ev.playerId === currentPlayer?.id) {
          return ev.captured?.length
            ? lang === 'ar'
              ? '⚔️ أكلت قطعة خصم! لديك رمية إضافية!'
              : '⚔️ Captured a rival! Bonus roll!'
            : ev.reachedHome
              ? lang === 'ar'
                ? '🏠 وصلت قطعة للقلب! رمية إضافية!'
                : '🏠 Token reached home! Bonus roll!'
              : lang === 'ar'
                ? '🎉 رميت 6! لديك رمية إضافية!'
                : '🎉 Rolled 6! Bonus roll!';
        }
        return lang === 'ar' ? 'دورك — اضغط لرمي النرد 🎲' : 'Your turn — Roll the dice 🎲';
      }
      return lang === 'ar'
        ? `رميت ${state.diceValue} — اضغط على قطعة مضيئة للتحريك`
        : `Rolled ${state.diceValue} — Tap a glowing pawn to move`;
    }
    return lang === 'ar'
      ? `دور ${currentPlayer?.name ?? ''}...`
      : `${currentPlayer?.name ?? ''}'s turn...`;
  }, [state, canAct, spectatorMode, currentPlayer, lang]);

  const displayedDie = state.diceValue ?? 6;
  const rollBtnDisabled =
    !canAct || spectatorMode || state.status !== 'playing' || state.turnPhase !== 'roll' || actionLock || aiThinking;

  return (
    <div
      className="w-full max-w-[880px] mx-auto flex flex-col gap-2.5"
      data-testid="ludo-arena"
      data-move-count={state.moveCount}
      data-turn-phase={state.turnPhase}
    >
      {/* Top Progress Strip + Optional Anti-AFK Timer */}
      {!spectatorMode && (
        <FirstMoveHint
          gameKey="ludo"
          moveCount={state.moveCount}
          textAr="اضغط رمي النرد ثم المس القطعة المضيئة للتحريك — رقم 6 يخرج قطعة من القاعدة"
          textEn="Roll the dice, then tap a glowing pawn to move — rolling a 6 releases a pawn from base"
          lang={lang}
          darkSurface={isChalk}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black border ${
            isChalk
              ? 'border-white/15 bg-black/30 text-amber-200'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {state.quickMode
            ? lang === 'ar'
              ? `⚡ وضع سريع (${state.targetTokensToWin} قطع للفوز)`
              : `⚡ Quick (${state.targetTokensToWin} home to win)`
            : lang === 'ar'
              ? '👑 كلاسيك (4 قطع للفوز)'
              : '👑 Classic (4 home to win)'}
        </span>
        <TurnCountdownPill
          deadline={turnDeadline}
          serverClockOffsetMs={serverClockOffsetMs}
          active={state.status === 'playing'}
          lang={lang}
          darkSurface={isChalk}
        />
      </div>

      {/* Responsive Arena: stacked on mobile, side-by-side board + dice/players dock on desktop so Roll stays above the fold! */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,520px)_minmax(240px,1fr)] items-start gap-3">
        {/* Center 15x15 Luxury Ludo Board */}
        <div
          dir="ltr"
          className="arena-snakes-wood relative w-full max-w-[540px] mx-auto rounded-2xl p-2 sm:p-2.5 border-2 border-amber-900/80 shadow-xl overflow-hidden"
        >
          <svg
            viewBox="0 0 900 900"
            className="w-full h-auto max-h-[min(64dvh,500px)] block mx-auto select-none rounded-xl"
            data-testid="ludo-board-svg"
          >
            <StaticLudoBoard isChalk={isChalk} />

            {/* Interactive Pawn Tokens */}
            {sortedTokens.map((tk) => (
              <g
                key={`${tk.playerId}-${tk.tokenIndex}`}
                data-testid={`ludo-token-${tk.playerId}-${tk.tokenIndex}`}
                data-legal={tk.isLegal ? 'true' : 'false'}
                onClick={() => tk.isLegal && handlePickToken(tk.tokenIndex)}
                style={{
                  transform: `translate(${tk.x}px, ${tk.y}px)`,
                  transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  cursor: tk.isLegal ? 'pointer' : 'default',
                }}
              >
                {/* Glowing Pulsing Selection Ring for Legal Clickable Tokens */}
                {tk.isLegal && (
                  <circle
                    r={tk.compact ? 27 : 31}
                    fill="rgba(251, 191, 36, 0.28)"
                    stroke="#FACC15"
                    strokeWidth="4.5"
                    className="animate-pulse"
                  />
                )}

                {/* Subtle Drop Shadow */}
                <ellipse cx="0" cy={tk.compact ? 14 : 17} rx={tk.compact ? 13 : 16} ry="6" fill="rgba(0,0,0,0.32)" />

                {/* Glossy 3D Pawn Disc */}
                <circle
                  r={tk.compact ? 16 : 20}
                  fill={tk.color}
                  stroke={tk.isLegal ? '#FEF08A' : '#FFFFFF'}
                  strokeWidth={tk.isLegal ? '4' : '3'}
                />
                <circle
                  cx="-4"
                  cy="-5"
                  r={tk.compact ? 5 : 6.5}
                  fill="rgba(255,255,255,0.38)"
                />
                <text
                  x="0"
                  y="5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={tk.compact ? '12' : '14'}
                  fontWeight="900"
                >
                  {tk.progress === 56 ? '★' : tk.tokenIndex + 1}
                </text>

                {/* Generous Invisible Touch Target for Mobile Finger Accuracy */}
                {tk.isLegal && <circle r="38" fill="transparent" />}
              </g>
            ))}
          </svg>
        </div>

        {/* Right / Bottom Dock: Dice Action First on Desktop + Player Seat Cards */}
        <div className="flex flex-col gap-2.5">
          {/* Interactive Dice & Turn Action Dock */}
          <div
            className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
              isChalk ? 'border-white/15 bg-black/30' : 'border-slate-200 bg-white shadow-xs'
            }`}
          >
            {/* 3D CSS Tumbling Dice */}
            <div className="dice-scene shrink-0" aria-hidden="true">
              <div
                className={`dice-cube ${diceRolling ? 'rolling' : ''}`}
                style={{
                  transform: diceRolling ? undefined : CUBE_ROTATIONS[displayedDie] ?? CUBE_ROTATIONS[1],
                }}
              >
                <div className="dice-face dice-face-1"><DiceFacePips value={1} /></div>
                <div className="dice-face dice-face-2"><DiceFacePips value={2} /></div>
                <div className="dice-face dice-face-3"><DiceFacePips value={3} /></div>
                <div className="dice-face dice-face-4"><DiceFacePips value={4} /></div>
                <div className="dice-face dice-face-5"><DiceFacePips value={5} /></div>
                <div className="dice-face dice-face-6"><DiceFacePips value={6} /></div>
              </div>
            </div>

            {/* Status Message + Roll / Quick Move Action */}
            <div className="flex-1 min-w-0 space-y-2">
              <div
                data-testid="ludo-status-banner"
                className="text-xs sm:text-sm font-extrabold leading-snug"
              >
                {statusBanner}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="ludo-roll-btn"
                  disabled={rollBtnDisabled}
                  onClick={handleRoll}
                  className="btn-game-primary flex-1 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold disabled:opacity-45 cursor-pointer"
                >
                  {state.turnPhase === 'move' && canAct
                    ? lang === 'ar'
                      ? `اختر قطعة (${state.diceValue})`
                      : `Pick Pawn (${state.diceValue})`
                    : lang === 'ar'
                      ? '🎲 ارمِ النرد'
                      : '🎲 Roll Dice'}
                </button>

                {/* 1-Tap Quick Move when player rolled and has legal token(s) */}
                {canAct && !spectatorMode && state.turnPhase === 'move' && legalTokens.length === 1 && (
                  <button
                    type="button"
                    data-testid="ludo-quick-move-btn"
                    onClick={() => handlePickToken(legalTokens[0])}
                    className="btn-game-success rounded-xl px-3.5 py-2.5 text-xs font-extrabold cursor-pointer"
                  >
                    {lang === 'ar' ? `حرّك #${legalTokens[0] + 1}` : `Move #${legalTokens[0] + 1}`}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Player Seat Cards */}
          <div
            className={`grid gap-2 ${
              state.players.length <= 2 ? 'grid-cols-2 lg:grid-cols-1' : 'grid-cols-2 lg:grid-cols-1'
            }`}
          >
            {state.players.map((p) => {
              const isTurn = currentPlayer?.id === p.id && state.status === 'playing';
              const homeCount = state.scores[p.id] ?? 0;
              const caps = state.capturesByPlayer[p.id] ?? 0;
              return (
                <div
                  key={p.id}
                  data-testid={`ludo-player-${p.id}`}
                  data-active={isTurn ? 'true' : 'false'}
                  className={`rounded-xl border-2 px-2.5 py-2 transition-colors ${
                    isTurn
                      ? isChalk
                        ? 'border-amber-400 bg-slate-800 shadow-md'
                        : 'border-amber-500 bg-white shadow-md'
                      : isChalk
                        ? 'border-white/10 bg-black/25 opacity-75'
                        : 'border-slate-200 bg-white/80 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white shadow-xs"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.isAI ? '🤖' : p.initial || p.name.slice(0, 1)}
                      </span>
                      <span className="truncate text-xs font-extrabold">{p.name}</span>
                    </div>
                    <span className="shrink-0 rounded-md bg-current/10 px-1.5 py-0.5 text-[10px] font-black tabular-nums">
                      🏆 {homeCount}/{state.targetTokensToWin}
                    </span>
                  </div>
                  {caps > 0 && (
                    <div className="mt-1 text-[10px] font-bold opacity-75">
                      ⚔️ {caps} {lang === 'ar' ? 'أكل' : 'captures'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
