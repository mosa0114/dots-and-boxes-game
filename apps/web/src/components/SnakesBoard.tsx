import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SNAKES_AND_LADDERS_MAP,
  getSnakesSquareCoords,
  type SnakesMoveEvent,
  type SnakesState,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import { playDiceRoll, playLadderClimb, playSnakeSlide } from '../sound';

interface SnakesBoardProps {
  state: SnakesState;
  canRoll: boolean;
  onRollDice: (expectedMoveCount: number, expectedPlayerId: string) => void;
  onAnimatingChange?: (animating: boolean) => void;
  theme: BoardTheme;
  lang: Lang;
  aiThinking?: boolean;
  spectatorMode?: boolean;
}

const SNAKE_PALETTES = [
  { body: '#e11d48', belly: '#fda4af', stroke: '#881337' },
  { body: '#059669', belly: '#6ee7b7', stroke: '#064e3b' },
  { body: '#7c3aed', belly: '#c4b5fd', stroke: '#4c1d95' },
  { body: '#ea580c', belly: '#fdba74', stroke: '#7c2d12' },
];

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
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

function squareCenter(sq: number): { x: number; y: number } {
  const { row, col } = getSnakesSquareCoords(sq);
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

export const SnakesBoard: React.FC<SnakesBoardProps> = ({
  state,
  canRoll,
  onRollDice,
  onAnimatingChange,
  theme,
  lang,
  aiThinking = false,
  spectatorMode = false,
}) => {
  const isChalk = theme === 'chalkboard';
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>(state.positions);
  const [animating, setAnimating] = useState(false);
  const [diceFace, setDiceFace] = useState<number>(state.lastEvent?.dice ?? 6);
  const [diceRolling, setDiceRolling] = useState(false);
  const [settledEvent, setSettledEvent] = useState<SnakesMoveEvent | null>(state.lastEvent);
  const [activeTrail, setActiveTrail] = useState<number[]>([]);
  const [rollPending, setRollPending] = useState(false);

  const rollPendingRef = useRef(false);
  const pendingFallbackRef = useRef<number | null>(null);
  const lastMoveRef = useRef<number>(state.moveCount);
  const timersRef = useRef<number[]>([]);
  const onAnimatingChangeRef = useRef(onAnimatingChange);
  onAnimatingChangeRef.current = onAnimatingChange;

  const setAnimatingSynced = (next: boolean) => {
    setAnimating(next);
    onAnimatingChangeRef.current?.(next);
  };

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
      if (pendingFallbackRef.current !== null) {
        window.clearTimeout(pendingFallbackRef.current);
      }
      onAnimatingChangeRef.current?.(false);
    };
  }, []);

  // Release synchronous roll lock whenever moveCount advances or match ends
  useEffect(() => {
    rollPendingRef.current = false;
    setRollPending(false);
    if (pendingFallbackRef.current !== null) {
      window.clearTimeout(pendingFallbackRef.current);
      pendingFallbackRef.current = null;
    }
  }, [state.moveCount, state.status]);

  // Animate step-by-step piece hopping whenever moveCount increments
  useEffect(() => {
    if (state.moveCount === 0) {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
      setDisplayPositions(state.positions);
      setSettledEvent(null);
      setActiveTrail([]);
      setDiceRolling(false);
      setAnimatingSynced(false);
      lastMoveRef.current = 0;
      return;
    }

    if (state.moveCount === lastMoveRef.current) {
      setDisplayPositions(state.positions);
      return;
    }
    lastMoveRef.current = state.moveCount;

    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];

    const ev = state.lastEvent;
    if (!ev) {
      setDisplayPositions(state.positions);
      setAnimatingSynced(false);
      return;
    }

    playDiceRoll();
    setDiceRolling(true);
    setAnimatingSynced(true);
    setActiveTrail([]);

    // Quick dice tumble frames before landing cleanly on ev.dice
    const tumbleSteps = 3;
    for (let i = 0; i < tumbleSteps; i++) {
      const tid = window.setTimeout(() => {
        setDiceFace(((ev.dice + i + 2) % 6) + 1);
      }, i * 65);
      timersRef.current.push(tid);
    }

    const revealTid = window.setTimeout(() => {
      setDiceFace(ev.dice);
      setDiceRolling(false);
      setSettledEvent(ev);

      if (ev.path.length === 0) {
        setDisplayPositions(state.positions);
        setAnimatingSynced(false);
        return;
      }

      const hasJump = ev.jumpType !== null;
      const walkSteps = hasJump ? ev.path.slice(0, -1) : ev.path;
      const finalJumpSquare = hasJump ? ev.path[ev.path.length - 1] : null;
      setActiveTrail(walkSteps);

      walkSteps.forEach((sq, idx) => {
        const hopTid = window.setTimeout(() => {
          setDisplayPositions((prev) => ({ ...prev, [ev.playerId]: sq }));
        }, idx * 130);
        timersRef.current.push(hopTid);
      });

      const afterWalkMs = walkSteps.length * 130 + 110;
      if (hasJump && finalJumpSquare !== null) {
        const jumpTid = window.setTimeout(() => {
          if (ev.jumpType === 'ladder') playLadderClimb();
          else playSnakeSlide();
          setActiveTrail([...walkSteps, finalJumpSquare]);
          setDisplayPositions((prev) => ({ ...prev, [ev.playerId]: finalJumpSquare }));
        }, afterWalkMs);
        timersRef.current.push(jumpTid);

        const doneTid = window.setTimeout(() => {
          setDisplayPositions(state.positions);
          setAnimatingSynced(false);
        }, afterWalkMs + 430);
        timersRef.current.push(doneTid);
      } else {
        const doneTid = window.setTimeout(() => {
          setDisplayPositions(state.positions);
          setAnimatingSynced(false);
        }, afterWalkMs + 90);
        timersRef.current.push(doneTid);
      }
    }, tumbleSteps * 65 + 45);
    timersRef.current.push(revealTid);
  }, [state]);

  const squares = useMemo(() => {
    const arr: Array<{ num: number; row: number; col: number }> = [];
    for (let sq = 1; sq <= 100; sq++) {
      const { row, col } = getSnakesSquareCoords(sq);
      arr.push({ num: sq, row, col });
    }
    return arr;
  }, []);

  const ladders = useMemo(
    () => SNAKES_AND_LADDERS_MAP.filter((x) => x.type === 'ladder'),
    [],
  );
  const snakes = useMemo(
    () => SNAKES_AND_LADDERS_MAP.filter((x) => x.type === 'snake'),
    [],
  );

  const activeTrailSet = useMemo(() => new Set(activeTrail), [activeTrail]);

  // Group players sharing the same square to apply neat offsets
  const squareOccupants = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const p of state.players) {
      const sq = displayPositions[p.id] ?? 0;
      const list = map.get(sq) ?? [];
      list.push(p.id);
      map.set(sq, list);
    }
    return map;
  }, [state.players, displayPositions]);

  const currentPlayer = state.players[state.currentPlayerIndex];
  // Keep showing the moving player as active while their token is mid-hop so turns never feel skipped
  const visualActivePlayerId =
    animating && state.lastEvent ? state.lastEvent.playerId : currentPlayer?.id;
  const visualActivePlayer =
    state.players.find((p) => p.id === visualActivePlayerId) ?? currentPlayer;

  const settledPlayer = settledEvent
    ? state.players.find((p) => p.id === settledEvent.playerId)
    : null;

  const isBonusTurnNow =
    !animating &&
    !rollPending &&
    state.status === 'playing' &&
    Boolean(state.lastEvent?.extraTurn && state.lastEvent.playerId === currentPlayer?.id);

  const eventBanner = useMemo(() => {
    if (!settledEvent || !settledPlayer) return null;
    if (settledEvent.tripleSixCancelled) {
      return lang === 'ar'
        ? `⚠️ ${settledPlayer.name} رمى 6 ثالثة متتالية — أُلغيت الرمية وانتقل الدور!`
        : `⚠️ ${settledPlayer.name} rolled a 3rd consecutive 6 — roll forfeited!`;
    }
    const dicePrefix =
      lang === 'ar'
        ? `🎲 ${settledPlayer.name} رمى ${settledEvent.dice}`
        : `🎲 ${settledPlayer.name} rolled ${settledEvent.dice}`;

    if (settledEvent.jumpType === 'ladder') {
      return lang === 'ar'
        ? `${dicePrefix} • 🪜 صعد السلم ${settledEvent.landed} ← ${settledEvent.to}!`
        : `${dicePrefix} • 🪜 climbed ladder ${settledEvent.landed} → ${settledEvent.to}!`;
    }
    if (settledEvent.jumpType === 'snake') {
      return lang === 'ar'
        ? `${dicePrefix} • 🐍 ثعبان أنزله ${settledEvent.landed} ← ${settledEvent.to}`
        : `${dicePrefix} • 🐍 snake slid ${settledEvent.landed} → ${settledEvent.to}`;
    }
    if (settledEvent.bounced) {
      return lang === 'ar'
        ? `${dicePrefix} • ↩️ تجاوز 100 وارتدّ إلى ${settledEvent.to}`
        : `${dicePrefix} • ↩️ bounced off 100 to ${settledEvent.to}`;
    }
    return lang === 'ar'
      ? `${dicePrefix} • تقدّم إلى المربع ${settledEvent.to}`
      : `${dicePrefix} • moved to square ${settledEvent.to}`;
  }, [settledEvent, settledPlayer, lang]);

  const cellPalette = isChalk
    ? ['#1e293b', '#263349', '#24303f', '#1c2a3a']
    : theme === 'graph'
      ? ['#f0fdff', '#f8fafc', '#e6f6fe', '#ffffff']
      : ['#fffef9', '#fef7e4', '#eef8ff', '#fdf2f8'];

  const rollDisabled =
    !canRoll ||
    animating ||
    rollPending ||
    aiThinking ||
    spectatorMode ||
    state.status !== 'playing';

  const handleRollClick = () => {
    if (rollDisabled || rollPendingRef.current || !currentPlayer) return;
    rollPendingRef.current = true;
    setRollPending(true);
    if (pendingFallbackRef.current !== null) {
      window.clearTimeout(pendingFallbackRef.current);
    }
    // Safety release if online transaction fails silently
    pendingFallbackRef.current = window.setTimeout(() => {
      rollPendingRef.current = false;
      setRollPending(false);
    }, 3500);
    onRollDice(state.moveCount, currentPlayer.id);
  };

  const extraTurnEnabled = state.extraTurnOnSix !== false;

  return (
    <div
      className="w-full max-w-[560px] mx-auto flex flex-col gap-2.5"
      data-testid="snakes-arena"
      data-move-count={state.moveCount}
      data-current-player={currentPlayer?.id ?? ''}
      data-animating={animating ? 'true' : 'false'}
    >
      {/* ZONE 1 (Top): Clean Race Progress Strip — Single Authoritative Turn Indicator */}
      <div
        className={`grid gap-2 ${
          state.players.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {state.players.map((p) => {
          const pos = displayPositions[p.id] ?? 0;
          const isTurn = p.id === visualActivePlayerId && state.status === 'playing';
          const isExtra = isTurn && isBonusTurnNow;
          return (
            <div
              key={p.id}
              data-testid={`snakes-player-card-${p.id}`}
              data-active={isTurn ? 'true' : 'false'}
              className={`rounded-xl px-2.5 py-2 border-2 transition-colors duration-150 space-y-1.5 ${
                isExtra
                  ? isChalk
                    ? 'bg-emerald-950/75 border-emerald-400 shadow-md'
                    : 'bg-emerald-50/90 border-emerald-500 shadow-md'
                  : isTurn
                    ? isChalk
                      ? 'bg-slate-800 border-amber-400 shadow-md'
                      : 'bg-white border-amber-500 shadow-md'
                    : isChalk
                      ? 'bg-slate-800/60 border-slate-700/80 opacity-80'
                      : 'bg-white/75 border-slate-200 opacity-85'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[11px] font-extrabold shadow-xs shrink-0"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.isAI ? '🤖' : p.initial || p.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-extrabold truncate leading-tight ${
                        isChalk ? 'text-slate-100' : 'text-slate-800'
                      }`}
                    >
                      {p.name}
                    </div>
                    {isTurn && (
                      <div
                        className={`text-[9px] font-black leading-tight ${
                          isExtra
                            ? isChalk
                              ? 'text-emerald-300'
                              : 'text-emerald-700'
                            : isChalk
                              ? 'text-amber-300'
                              : 'text-amber-600'
                        }`}
                      >
                        {isExtra
                          ? lang === 'ar'
                            ? '🎉 دور إضافي (رمى 6)'
                            : '🎉 Bonus Turn (6)'
                          : animating
                            ? lang === 'ar'
                              ? 'يتحرك الآن...'
                              : 'Moving...'
                            : lang === 'ar'
                              ? '● دوره الآن'
                              : '● Current Turn'}
                      </div>
                    )}
                  </div>
                </div>
                <span
                  className={`text-xs font-black tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                    pos === 100
                      ? 'bg-emerald-500 text-white'
                      : isChalk
                        ? 'bg-slate-700 text-amber-300'
                        : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {pos}/100
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-current/10">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, pos)}%`, backgroundColor: p.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* ZONE 2 (Center): Crisp Layered 10x10 Timber Board (Numbers Always Visible Above Snakes & Ladders!) */}
      <div
        dir="ltr"
        className="arena-snakes-wood relative rounded-2xl p-2 sm:p-2.5 border-2 border-amber-900/80 overflow-hidden"
      >
        <svg
          viewBox="0 0 1000 1000"
          className="w-full h-auto block select-none rounded-xl"
          data-testid="snakes-board-svg"
        >
          {/* LAYER 1: 100 Tile Backgrounds + Last-Move Path Glow */}
          {squares.map(({ num, row, col }) => {
            const onTrail = activeTrailSet.has(num);
            const fill =
              num === 100
                ? isChalk
                  ? '#065f46'
                  : '#bbf7d0'
                : num === 1
                  ? isChalk
                    ? '#1e3a8a'
                    : '#dbeafe'
                  : cellPalette[(row * 3 + col) % cellPalette.length];
            return (
              <g key={`tile-${num}`}>
                <rect
                  x={col * 100}
                  y={row * 100}
                  width={100}
                  height={100}
                  fill={fill}
                  stroke={isChalk ? '#334155' : '#d6dee8'}
                  strokeWidth={2}
                />
                {onTrail && (
                  <rect
                    x={col * 100 + 3}
                    y={row * 100 + 3}
                    width={94}
                    height={94}
                    rx={8}
                    fill={isChalk ? 'rgba(251, 191, 36, 0.22)' : 'rgba(245, 158, 11, 0.22)'}
                    stroke="#f59e0b"
                    strokeWidth={3}
                  />
                )}
                {num === 100 && (
                  <text x={col * 100 + 54} y={row * 100 + 74} textAnchor="middle" fontSize={36}>
                    🏆
                  </text>
                )}
                {num === 1 && (
                  <text x={col * 100 + 54} y={row * 100 + 74} textAnchor="middle" fontSize={28}>
                    🚩
                  </text>
                )}
              </g>
            );
          })}

          {/* LAYER 2A: Sleek SVG Ladders */}
          {ladders.map((lad, idx) => {
            const p1 = squareCenter(lad.from);
            const p2 = squareCenter(lad.to);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy);
            const nx = (-dy / dist) * 12;
            const ny = (dx / dist) * 12;
            const rungCount = Math.max(4, Math.floor(dist / 40));
            const rungs = Array.from({ length: rungCount }, (_, r) => {
              const t = (r + 1) / (rungCount + 1);
              const cx = p1.x + dx * t;
              const cy = p1.y + dy * t;
              return { x1: cx - nx, y1: cy - ny, x2: cx + nx, y2: cy + ny };
            });
            const woodMain = isChalk ? '#fbbf24' : '#b45309';
            const woodLight = isChalk ? '#fde68a' : '#f59e0b';
            return (
              <g key={`lad-${idx}`} opacity={0.86}>
                <line
                  x1={p1.x - nx + 3}
                  y1={p1.y - ny + 3}
                  x2={p2.x - nx + 3}
                  y2={p2.y - ny + 3}
                  stroke="rgba(0,0,0,0.16)"
                  strokeWidth={7.5}
                  strokeLinecap="round"
                />
                <line
                  x1={p1.x + nx + 3}
                  y1={p1.y + ny + 3}
                  x2={p2.x + nx + 3}
                  y2={p2.y + ny + 3}
                  stroke="rgba(0,0,0,0.16)"
                  strokeWidth={7.5}
                  strokeLinecap="round"
                />
                {rungs.map((rg, rIdx) => (
                  <line
                    key={rIdx}
                    x1={rg.x1}
                    y1={rg.y1}
                    x2={rg.x2}
                    y2={rg.y2}
                    stroke={woodLight}
                    strokeWidth={6}
                    strokeLinecap="round"
                  />
                ))}
                <line
                  x1={p1.x - nx}
                  y1={p1.y - ny}
                  x2={p2.x - nx}
                  y2={p2.y - ny}
                  stroke={woodMain}
                  strokeWidth={7.5}
                  strokeLinecap="round"
                />
                <line
                  x1={p1.x + nx}
                  y1={p1.y + ny}
                  x2={p2.x + nx}
                  y2={p2.y + ny}
                  stroke={woodMain}
                  strokeWidth={7.5}
                  strokeLinecap="round"
                />
                {/* Subtle upward start indicator at ladder base */}
                <circle cx={p1.x} cy={p1.y} r={9} fill="#10b981" stroke="#ffffff" strokeWidth={2} />
                <text
                  x={p1.x}
                  y={p1.y + 3.5}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={900}
                  fill="#ffffff"
                >
                  ▲
                </text>
              </g>
            );
          })}

          {/* LAYER 2B: Smooth Curvy Bezier SVG Snakes */}
          {snakes.map((sn, idx) => {
            const head = squareCenter(sn.from);
            const tail = squareCenter(sn.to);
            const dx = tail.x - head.x;
            const dy = tail.y - head.y;
            const dist = Math.hypot(dx, dy);
            const perpX = -dy / dist;
            const perpY = dx / dist;
            const bend =
              sn.from === 99
                ? -46
                : Math.min(82, dist * 0.24) * (idx % 2 === 0 ? 1 : -1);
            const c1x = head.x + dx * 0.33 + perpX * bend;
            const c1y = head.y + dy * 0.33 + perpY * bend;
            const c2x = head.x + dx * 0.68 - perpX * bend;
            const c2y = head.y + dy * 0.68 - perpY * bend;
            const d = `M ${head.x} ${head.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tail.x} ${tail.y}`;
            const pal = SNAKE_PALETTES[idx % SNAKE_PALETTES.length];
            const headAngle = (Math.atan2(c1y - head.y, c1x - head.x) * 180) / Math.PI;
            return (
              <g key={`sn-${idx}`} opacity={0.86}>
                <path
                  d={d}
                  fill="none"
                  stroke="rgba(0,0,0,0.16)"
                  strokeWidth={18}
                  strokeLinecap="round"
                  transform="translate(3,4)"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={pal.stroke}
                  strokeWidth={16}
                  strokeLinecap="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={pal.body}
                  strokeWidth={11}
                  strokeLinecap="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={pal.belly}
                  strokeWidth={4.5}
                  strokeDasharray="9 13"
                  strokeLinecap="round"
                />
                {/* Snake head */}
                <g transform={`translate(${head.x}, ${head.y}) rotate(${headAngle + 180})`}>
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={15}
                    ry={11.5}
                    fill={pal.body}
                    stroke={pal.stroke}
                    strokeWidth={2.5}
                  />
                  <path
                    d="M 14 0 L 23 0 M 23 0 L 28 -3.5 M 23 0 L 28 3.5"
                    stroke="#ef4444"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                  <circle cx={5} cy={-4.5} r={3.4} fill="#ffffff" />
                  <circle cx={5} cy={4.5} r={3.4} fill="#ffffff" />
                  <circle cx={6.2} cy={-4.5} r={1.8} fill="#0f172a" />
                  <circle cx={6.2} cy={4.5} r={1.8} fill="#0f172a" />
                </g>
              </g>
            );
          })}

          {/* LAYER 3: Crisp High-Contrast Square Number Badges ON TOP of Ladders & Snakes */}
          {squares.map(({ num, row, col }) => {
            const x = col * 100 + 6;
            const y = row * 100 + 6;
            const pillW = num >= 100 ? 46 : num >= 10 ? 34 : 24;
            return (
              <g key={`num-${num}`}>
                <rect
                  x={x}
                  y={y}
                  width={pillW}
                  height={23}
                  rx={6}
                  fill={
                    num === 100
                      ? '#15803d'
                      : num === 1
                        ? '#1d4ed8'
                        : isChalk
                          ? 'rgba(15, 23, 42, 0.78)'
                          : 'rgba(255, 255, 255, 0.85)'
                  }
                />
                <text
                  x={x + pillW / 2}
                  y={y + 16.5}
                  textAnchor="middle"
                  fontSize={16}
                  fontWeight={800}
                  fill={
                    num === 100 || num === 1
                      ? '#ffffff'
                      : isChalk
                        ? '#e2e8f0'
                        : '#334155'
                  }
                >
                  {num}
                </text>
              </g>
            );
          })}

          {/* LAYER 4: Animated Player Tokens */}
          {state.players.map((p) => {
            const sq = displayPositions[p.id] ?? 0;
            if (sq <= 0) return null;
            const center = squareCenter(sq);
            const peers = squareOccupants.get(sq) ?? [p.id];
            const peerIdx = peers.indexOf(p.id);
            const offsets: Array<[number, number]> =
              peers.length === 1
                ? [[0, 6]]
                : [
                    [-19, -12],
                    [19, -12],
                    [-19, 20],
                    [19, 20],
                  ];
            const [ox, oy] = offsets[peerIdx % offsets.length];
            const isTurn = p.id === visualActivePlayerId && state.status === 'playing';
            return (
              <g
                key={p.id}
                style={{
                  transform: `translate(${center.x + ox}px, ${center.y + oy}px)`,
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {isTurn && (
                  <circle
                    r={28}
                    fill="none"
                    stroke={isBonusTurnNow ? '#10b981' : '#f59e0b'}
                    strokeWidth={4.5}
                    strokeDasharray="8 5"
                  />
                )}
                <circle cx={2} cy={4} r={22} fill="rgba(0,0,0,0.3)" />
                <circle r={22} fill={p.color} stroke="#ffffff" strokeWidth={4} />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#ffffff"
                  fontSize={19}
                  fontWeight={900}
                >
                  {p.initial || p.name.slice(0, 1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ZONE 3 (Bottom Command Dock): Unclipped 3D Dice Tray + Clear Action Button + Live Feed */}
      <div
        className={`rounded-2xl p-3 border-2 flex flex-col gap-2.5 shadow-sm ${
          isChalk
            ? 'bg-slate-800/90 border-slate-700 text-slate-100'
            : 'bg-white/95 border-slate-200 text-slate-800'
        }`}
      >
        {/* Top Row: Dedicated Unclipped 3D Dice Tray + Full-Width Roll Button */}
        <div className="flex items-center gap-3">
          {/* Recessed 3D Cube Dice Stage */}
          <div
            data-testid="snakes-dice-stage"
            data-dice-value={diceRolling ? 'rolling' : String(diceFace)}
            className={`relative shrink-0 w-[82px] h-[82px] rounded-xl border-2 flex items-center justify-center ${
              isChalk
                ? 'bg-slate-900/90 border-slate-600'
                : 'bg-amber-50/90 border-amber-200/90'
            }`}
          >
            <div className="dice-scene" aria-hidden="true">
              <div
                className={`dice-cube ${diceRolling ? 'rolling' : ''}`}
                style={
                  diceRolling
                    ? undefined
                    : { transform: CUBE_ROTATIONS[diceFace] ?? CUBE_ROTATIONS[6] }
                }
              >
                {[1, 2, 3, 4, 5, 6].map((face) => (
                  <div key={face} className={`dice-face dice-face-${face}`}>
                    <DiceFacePips value={face} />
                  </div>
                ))}
              </div>
            </div>
            {!diceRolling && state.moveCount > 0 && (
              <span
                data-testid="snakes-dice-badge"
                className={`absolute -top-2 -end-2 w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shadow border-2 border-white ${
                  diceFace === 6
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-900 text-white'
                }`}
              >
                {diceFace}
              </span>
            )}
          </div>

          {/* Primary Roll Dice Button */}
          <button
            type="button"
            data-testid="snakes-roll-btn"
            disabled={rollDisabled}
            onClick={handleRollClick}
            className={`flex-1 min-h-[76px] rounded-xl px-4 py-3 border-2 flex flex-col items-center justify-center gap-0.5 text-center transition-all ${
              rollDisabled
                ? isChalk
                  ? 'bg-slate-700/60 border-slate-600 text-slate-300 cursor-not-allowed'
                  : 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                : isBonusTurnNow
                  ? 'bg-gradient-to-b from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 border-emerald-700 text-white shadow-lg active:scale-[0.98] cursor-pointer'
                  : 'bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 border-amber-600 text-white shadow-lg active:scale-[0.98] cursor-pointer'
            }`}
          >
            <div className="text-base sm:text-lg font-black leading-tight">
              {animating
                ? lang === 'ar'
                  ? 'جاري تحريك القطعة...'
                  : 'Moving token...'
                : rollPending
                  ? lang === 'ar'
                    ? 'جاري الرمي...'
                    : 'Rolling...'
                  : aiThinking
                    ? lang === 'ar'
                      ? '🤖 الكمبيوتر يرمي...'
                      : '🤖 Bot rolling...'
                    : spectatorMode
                      ? lang === 'ar'
                        ? '👁️ وضع المشاهدة'
                        : '👁️ Spectator Mode'
                      : !canRoll
                        ? lang === 'ar'
                          ? `بانتظار ${currentPlayer?.name}`
                          : `Waiting for ${currentPlayer?.name}`
                        : isBonusTurnNow
                          ? lang === 'ar'
                            ? '🎉 رميت 6! ارمِ مرة أخرى'
                            : '🎉 Rolled 6! Roll Again'
                          : lang === 'ar'
                            ? '🎲 ارمِ النرد'
                            : '🎲 Roll Dice'}
            </div>
            <div className="text-[11px] font-bold opacity-90">
              {animating
                ? lang === 'ar'
                  ? `يتحرك الآن: ${visualActivePlayer?.name ?? ''}`
                  : `Moving: ${visualActivePlayer?.name ?? ''}`
                : isBonusTurnNow && canRoll
                  ? lang === 'ar'
                    ? `دور إضافي بسبب رمية 6 — ${currentPlayer?.name}`
                    : `Bonus turn for rolling 6 — ${currentPlayer?.name}`
                  : lang === 'ar'
                    ? `دور: ${currentPlayer?.name ?? ''}`
                    : `Turn: ${currentPlayer?.name ?? ''}`}
            </div>
          </button>
        </div>

        {/* Bottom Row: Unified Live Event Feed + Concise Rules Summary */}
        <div
          data-testid="snakes-event-banner"
          className={`w-full rounded-xl px-3 py-2 text-xs font-bold leading-snug border flex flex-wrap items-center justify-between gap-2 ${
            settledEvent?.jumpType === 'ladder'
              ? isChalk
                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : settledEvent?.jumpType === 'snake'
                ? isChalk
                  ? 'bg-rose-950/60 border-rose-700 text-rose-200'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
                : settledEvent?.extraTurn
                  ? isChalk
                    ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                  : isChalk
                    ? 'bg-slate-900 border-slate-700 text-slate-200'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <span>
            {eventBanner ??
              (lang === 'ar'
                ? extraTurnEnabled
                  ? 'ارمِ النرد لتبدأ السباق نحو المربع 100! (رمية 6 تمنحك دوراً إضافياً)'
                  : 'ارمِ النرد لتبدأ السباق نحو المربع 100! (أدوار متبادلة بدقة)'
                : extraTurnEnabled
                  ? 'Roll the dice to race to Square 100! (Rolling 6 grants a bonus turn)'
                  : 'Roll the dice to race to Square 100! (Strict alternating turns)')}
          </span>
          {settledEvent?.extraTurn && !settledEvent.tripleSixCancelled && (
            <span
              data-testid="snakes-extra-turn-pill"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-black text-white shadow-xs"
            >
              {lang === 'ar' ? '🎉 دور إضافي (رمى 6)' : '🎉 Bonus Turn (6)'}
            </span>
          )}
        </div>

        {/* Compact Info Footer: Off-Board Waiting Tokens + Active Rule Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold opacity-80 px-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {state.players.some((p) => (displayPositions[p.id] ?? 0) === 0) && (
              <span className="inline-flex items-center gap-1">
                <span>{lang === 'ar' ? 'عند البداية:' : 'At Start:'}</span>
                {state.players
                  .filter((p) => (displayPositions[p.id] ?? 0) === 0)
                  .map((p) => (
                    <span
                      key={p.id}
                      className="w-4 h-4 rounded-full inline-flex items-center justify-center text-white text-[9px] font-black"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.initial || p.name.slice(0, 1)}
                    </span>
                  ))}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span>🪜 8 • 🐍 8</span>
            <span>
              •{' '}
              {extraTurnEnabled
                ? lang === 'ar'
                  ? '6 = دور إضافي'
                  : '6 = Bonus'
                : lang === 'ar'
                  ? 'أدوار متبادلة'
                  : 'Alternating'}
            </span>
            {state.exactFinish && <span>• {lang === 'ar' ? 'ارتداد 100' : 'Exact 100'}</span>}
            {extraTurnEnabled && state.threeSixesPenalty && (
              <span>• {lang === 'ar' ? 'قانون 3 ستات' : '3×6 rule'}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
