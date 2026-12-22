import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SNAKES_AND_LADDERS_MAP,
  getSnakesSquareCoords,
  type SnakesState,
} from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import { playDiceRoll, playLadderClimb, playSnakeSlide } from '../sound';

interface SnakesBoardProps {
  state: SnakesState;
  canRoll: boolean;
  onRollDice: () => void;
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
  1: 'rotateX(-14deg) rotateY(16deg)',
  2: 'rotateX(-14deg) rotateY(196deg)',
  3: 'rotateX(-14deg) rotateY(-74deg)',
  4: 'rotateX(-14deg) rotateY(106deg)',
  5: 'rotateX(-104deg) rotateZ(-16deg)',
  6: 'rotateX(76deg) rotateZ(16deg)',
};

const DiceFacePips: React.FC<{ value: number }> = ({ value }) => (
  <svg viewBox="0 0 100 100" className="w-12 h-12">
    {(PIP_LAYOUTS[value] ?? PIP_LAYOUTS[1]).map(([cx, cy], idx) => (
      <circle
        key={idx}
        cx={cx}
        cy={cy}
        r={10}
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
  const lastMoveRef = useRef<number>(state.moveCount);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  // Animate step-by-step piece hopping whenever moveCount increments
  useEffect(() => {
    if (state.moveCount === 0) {
      setDisplayPositions(state.positions);
      setAnimating(false);
      setDiceRolling(false);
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
      return;
    }

    playDiceRoll();
    setDiceRolling(true);
    setAnimating(true);

    // Quick dice tumble frames
    const tumbleSteps = 3;
    for (let i = 0; i < tumbleSteps; i++) {
      const tid = window.setTimeout(() => {
        setDiceFace(((ev.dice + i + 2) % 6) + 1);
      }, i * 55);
      timersRef.current.push(tid);
    }

    const revealTid = window.setTimeout(() => {
      setDiceFace(ev.dice);
      setDiceRolling(false);

      if (ev.path.length === 0) {
        setDisplayPositions(state.positions);
        setAnimating(false);
        return;
      }

      const hasJump = ev.jumpType !== null;
      const walkSteps = hasJump ? ev.path.slice(0, -1) : ev.path;
      const finalJumpSquare = hasJump ? ev.path[ev.path.length - 1] : null;

      walkSteps.forEach((sq, idx) => {
        const hopTid = window.setTimeout(() => {
          setDisplayPositions((prev) => ({ ...prev, [ev.playerId]: sq }));
        }, idx * 125);
        timersRef.current.push(hopTid);
      });

      const afterWalkMs = walkSteps.length * 125 + 90;
      if (hasJump && finalJumpSquare !== null) {
        const jumpTid = window.setTimeout(() => {
          if (ev.jumpType === 'ladder') playLadderClimb();
          else playSnakeSlide();
          setDisplayPositions((prev) => ({ ...prev, [ev.playerId]: finalJumpSquare }));
        }, afterWalkMs);
        timersRef.current.push(jumpTid);

        const doneTid = window.setTimeout(() => {
          setDisplayPositions(state.positions);
          setAnimating(false);
        }, afterWalkMs + 420);
        timersRef.current.push(doneTid);
      } else {
        const doneTid = window.setTimeout(() => {
          setDisplayPositions(state.positions);
          setAnimating(false);
        }, afterWalkMs + 60);
        timersRef.current.push(doneTid);
      }
    }, tumbleSteps * 55 + 35);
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
  const lastEvent = state.lastEvent;
  const lastPlayer = lastEvent
    ? state.players.find((p) => p.id === lastEvent.playerId)
    : null;

  const eventBanner = useMemo(() => {
    if (!lastEvent || !lastPlayer) return null;
    if (lastEvent.tripleSixCancelled) {
      return lang === 'ar'
        ? `⚠️ ${lastPlayer.name}: ثلاث ستات متتالية — أُلغيت الرمية!`
        : `⚠️ ${lastPlayer.name}: Triple 6 — roll forfeited!`;
    }
    if (lastEvent.jumpType === 'ladder') {
      return lang === 'ar'
        ? `🪜 ${lastPlayer.name} صعد السلم من ${lastEvent.landed} إلى ${lastEvent.to}!`
        : `🪜 ${lastPlayer.name} climbed a ladder from ${lastEvent.landed} to ${lastEvent.to}!`;
    }
    if (lastEvent.jumpType === 'snake') {
      return lang === 'ar'
        ? `🐍 يا ساتر! ثعبان أنزل ${lastPlayer.name} من ${lastEvent.landed} إلى ${lastEvent.to}`
        : `🐍 Oh no! Snake slid ${lastPlayer.name} from ${lastEvent.landed} to ${lastEvent.to}`;
    }
    if (lastEvent.bounced) {
      return lang === 'ar'
        ? `↩️ ${lastPlayer.name} تجاوز 100 وارتدّ إلى ${lastEvent.to}`
        : `↩️ ${lastPlayer.name} bounced off 100 to ${lastEvent.to}`;
    }
    if (lastEvent.extraTurn) {
      return lang === 'ar'
        ? `🎲 ${lastPlayer.name} رمى 6 — دور إضافي!`
        : `🎲 ${lastPlayer.name} rolled a 6 — extra turn!`;
    }
    return lang === 'ar'
      ? `🎲 ${lastPlayer.name} رمى ${lastEvent.dice} وتقدّم إلى المربع ${lastEvent.to}`
      : `🎲 ${lastPlayer.name} rolled ${lastEvent.dice} → square ${lastEvent.to}`;
  }, [lastEvent, lastPlayer, lang]);

  const cellPalette = isChalk
    ? ['#1e293b', '#263349', '#24303f', '#1c2a3a']
    : theme === 'graph'
      ? ['#ecfeff', '#f0f9ff', '#e0f2fe', '#f8fafc']
      : ['#fffef8', '#fef3c7', '#e0f2fe', '#fce7f3'];

  const rollDisabled = !canRoll || animating || aiThinking || spectatorMode || state.status !== 'playing';

  return (
    <div className="w-full max-w-[560px] mx-auto flex flex-col gap-3">
      {/* ZONE 1 (Top): Compact Race Progress Tracker (Ludo King / Snakes King style) */}
      <div className={`grid gap-2 ${state.players.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
        {state.players.map((p, idx) => {
          const pos = displayPositions[p.id] ?? 0;
          const isTurn = idx === state.currentPlayerIndex && state.status === 'playing';
          return (
            <div
              key={p.id}
              className={`rounded-xl px-2.5 py-2 border-2 transition-all space-y-1.5 ${
                isTurn
                  ? isChalk
                    ? 'bg-slate-800 border-amber-400 shadow-md'
                    : 'bg-white border-amber-500 shadow-md'
                  : isChalk
                    ? 'bg-slate-800/70 border-slate-700'
                    : 'bg-white/85 border-slate-200'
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
                  <span
                    className={`text-xs font-extrabold truncate ${
                      isChalk ? 'text-slate-100' : 'text-slate-800'
                    }`}
                  >
                    {p.name}
                  </span>
                </div>
                <span
                  className={`text-xs font-black tabular-nums px-1.5 py-0.5 rounded-md ${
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
              {/* Visual Race Progress Bar */}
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

      {/* ZONE 2 (Center): Full-Width Centered 10x10 Timber Board */}
      <div
        dir="ltr"
        className="arena-snakes-wood relative rounded-2xl p-2 sm:p-3 border-2 border-amber-900/80 overflow-hidden"
      >
          <svg
            viewBox="0 0 1000 1000"
            className="w-full h-auto block select-none rounded-xl"
            data-testid="snakes-board-svg"
          >
            {/* 100 Squares */}
            {squares.map(({ num, row, col }) => {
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
                <g key={num}>
                  <rect
                    x={col * 100}
                    y={row * 100}
                    width={100}
                    height={100}
                    fill={fill}
                    stroke={isChalk ? '#334155' : '#cbd5e1'}
                    strokeWidth={2}
                  />
                  <text
                    x={col * 100 + 10}
                    y={row * 100 + 26}
                    fontSize={22}
                    fontWeight={800}
                    fill={
                      num === 100
                        ? isChalk
                          ? '#6ee7b7'
                          : '#15803d'
                        : isChalk
                          ? '#94a3b8'
                          : '#64748b'
                    }
                  >
                    {num}
                  </text>
                  {num === 100 && (
                    <text x={col * 100 + 50} y={row * 100 + 72} textAnchor="middle" fontSize={36}>
                      🏆
                    </text>
                  )}
                  {num === 1 && (
                    <text x={col * 100 + 50} y={row * 100 + 74} textAnchor="middle" fontSize={28}>
                      🚩
                    </text>
                  )}
                </g>
              );
            })}

            {/* Crisp SVG Ladders */}
            {ladders.map((lad, idx) => {
              const p1 = squareCenter(lad.from);
              const p2 = squareCenter(lad.to);
              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const dist = Math.hypot(dx, dy);
              const nx = (-dy / dist) * 14;
              const ny = (dx / dist) * 14;
              const rungCount = Math.max(4, Math.floor(dist / 38));
              const rungs = Array.from({ length: rungCount }, (_, r) => {
                const t = (r + 1) / (rungCount + 1);
                const cx = p1.x + dx * t;
                const cy = p1.y + dy * t;
                return { x1: cx - nx, y1: cy - ny, x2: cx + nx, y2: cy + ny };
              });
              const woodMain = isChalk ? '#fbbf24' : '#b45309';
              const woodLight = isChalk ? '#fde68a' : '#f59e0b';
              return (
                <g key={`lad-${idx}`} opacity={0.92}>
                  {/* Soft shadow */}
                  <line
                    x1={p1.x - nx + 4}
                    y1={p1.y - ny + 4}
                    x2={p2.x - nx + 4}
                    y2={p2.y - ny + 4}
                    stroke="rgba(0,0,0,0.18)"
                    strokeWidth={9}
                    strokeLinecap="round"
                  />
                  <line
                    x1={p1.x + nx + 4}
                    y1={p1.y + ny + 4}
                    x2={p2.x + nx + 4}
                    y2={p2.y + ny + 4}
                    stroke="rgba(0,0,0,0.18)"
                    strokeWidth={9}
                    strokeLinecap="round"
                  />
                  {/* Rungs */}
                  {rungs.map((rg, rIdx) => (
                    <line
                      key={rIdx}
                      x1={rg.x1}
                      y1={rg.y1}
                      x2={rg.x2}
                      y2={rg.y2}
                      stroke={woodLight}
                      strokeWidth={7}
                      strokeLinecap="round"
                    />
                  ))}
                  {/* Rails */}
                  <line
                    x1={p1.x - nx}
                    y1={p1.y - ny}
                    x2={p2.x - nx}
                    y2={p2.y - ny}
                    stroke={woodMain}
                    strokeWidth={9}
                    strokeLinecap="round"
                  />
                  <line
                    x1={p1.x + nx}
                    y1={p1.y + ny}
                    x2={p2.x + nx}
                    y2={p2.y + ny}
                    stroke={woodMain}
                    strokeWidth={9}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Smooth Curvy Bezier SVG Snakes */}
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
                  ? -48
                  : Math.min(90, dist * 0.26) * (idx % 2 === 0 ? 1 : -1);
              const c1x = head.x + dx * 0.33 + perpX * bend;
              const c1y = head.y + dy * 0.33 + perpY * bend;
              const c2x = head.x + dx * 0.68 - perpX * bend;
              const c2y = head.y + dy * 0.68 - perpY * bend;
              const d = `M ${head.x} ${head.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tail.x} ${tail.y}`;
              const pal = SNAKE_PALETTES[idx % SNAKE_PALETTES.length];
              const headAngle = (Math.atan2(c1y - head.y, c1x - head.x) * 180) / Math.PI;
              return (
                <g key={`sn-${idx}`} opacity={0.93}>
                  <path
                    d={d}
                    fill="none"
                    stroke="rgba(0,0,0,0.18)"
                    strokeWidth={22}
                    strokeLinecap="round"
                    transform="translate(4,5)"
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={pal.stroke}
                    strokeWidth={20}
                    strokeLinecap="round"
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={pal.body}
                    strokeWidth={14}
                    strokeLinecap="round"
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={pal.belly}
                    strokeWidth={6}
                    strokeDasharray="10 14"
                    strokeLinecap="round"
                  />
                  {/* Snake head */}
                  <g transform={`translate(${head.x}, ${head.y}) rotate(${headAngle + 180})`}>
                    <ellipse cx={0} cy={0} rx={17} ry={13} fill={pal.body} stroke={pal.stroke} strokeWidth={3} />
                    {/* Forked tongue */}
                    <path d="M 16 0 L 26 0 M 26 0 L 31 -4 M 26 0 L 31 4" stroke="#ef4444" strokeWidth={2.5} strokeLinecap="round" />
                    {/* Eyes */}
                    <circle cx={6} cy={-5} r={3.8} fill="#ffffff" />
                    <circle cx={6} cy={5} r={3.8} fill="#ffffff" />
                    <circle cx={7.2} cy={-5} r={2} fill="#0f172a" />
                    <circle cx={7.2} cy={5} r={2} fill="#0f172a" />
                  </g>
                </g>
              );
            })}

            {/* Animated Player Tokens */}
            {state.players.map((p) => {
              const sq = displayPositions[p.id] ?? 0;
              if (sq <= 0) return null;
              const center = squareCenter(sq);
              const peers = squareOccupants.get(sq) ?? [p.id];
              const peerIdx = peers.indexOf(p.id);
              const offsets: Array<[number, number]> =
                peers.length === 1
                  ? [[0, 0]]
                  : [
                      [-20, -18],
                      [20, -18],
                      [-20, 18],
                      [20, 18],
                    ];
              const [ox, oy] = offsets[peerIdx % offsets.length];
              const isTurn =
                state.players[state.currentPlayerIndex]?.id === p.id &&
                state.status === 'playing';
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
                      stroke="#f59e0b"
                      strokeWidth={4}
                      strokeDasharray="7 5"
                    />
                  )}
                  <circle cx={2} cy={4} r={22} fill="rgba(0,0,0,0.28)" />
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

        {/* ZONE 3 (Bottom Thumb Dock): Sleek Horizontal 3D Dice & Live Event Bar */}
        <div
          className={`rounded-2xl p-3 border-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 shadow-sm ${
            isChalk
              ? 'bg-slate-800/90 border-slate-700 text-slate-100'
              : 'bg-white/95 border-slate-200 text-slate-800'
          }`}
        >
          {/* Interactive True 3D CSS Tumbling Cube Dice Button */}
          <button
            type="button"
            data-testid="snakes-roll-btn"
            disabled={rollDisabled}
            onClick={onRollDice}
            className={`group relative flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl w-full sm:w-auto sm:min-w-[195px] transition-all border-2 shrink-0 ${
              rollDisabled
                ? isChalk
                  ? 'bg-slate-700/60 border-slate-600 opacity-60 cursor-not-allowed'
                  : 'bg-slate-100 border-slate-200 opacity-65 cursor-not-allowed'
                : 'bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 border-amber-600 text-white shadow-lg active:scale-95 cursor-pointer'
            }`}
          >
            <div className="dice-scene scale-75 -my-2" aria-hidden="true">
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
            <div className="text-start">
              <div className="text-sm font-black leading-tight">
                {aiThinking
                  ? lang === 'ar'
                    ? 'الكمبيوتر يرمي...'
                    : 'Bot rolling...'
                  : animating
                    ? lang === 'ar'
                      ? 'جاري التحرك...'
                      : 'Moving...'
                    : lang === 'ar'
                      ? '🎲 ارمِ النرد'
                      : '🎲 Roll Dice'}
              </div>
              <div className="text-[10px] font-bold opacity-85">
                {currentPlayer?.name}
              </div>
            </div>
          </button>

          {/* Right/Center Status: Last Event Feed + Off-Board Dock */}
          <div className="flex-1 min-w-0 space-y-1.5">
            {eventBanner ? (
              <div
                data-testid="snakes-event-banner"
                className={`w-full rounded-xl px-3 py-2 text-xs font-bold leading-snug border ${
                  lastEvent?.jumpType === 'ladder'
                    ? isChalk
                      ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : lastEvent?.jumpType === 'snake'
                      ? isChalk
                        ? 'bg-rose-950/60 border-rose-700 text-rose-200'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                      : isChalk
                        ? 'bg-slate-900 border-slate-700 text-slate-200'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                {eventBanner}
              </div>
            ) : (
              <div className={`text-xs font-semibold ${isChalk ? 'text-slate-300' : 'text-slate-600'}`}>
                {lang === 'ar'
                  ? 'ارمِ النرد لتبدأ السباق نحو المربع 100! (6 = دور إضافي)'
                  : 'Roll the dice to begin the race to 100! (6 = bonus turn)'}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold opacity-75">
              {state.players.some((p) => (displayPositions[p.id] ?? 0) === 0) && (
                <span className="inline-flex items-center gap-1">
                  <span>{lang === 'ar' ? 'بالانتظار:' : 'Start:'}</span>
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
              <span>🪜 8 • 🐍 8</span>
              {state.exactFinish && <span>• {lang === 'ar' ? 'ارتداد 100' : 'Exact 100'}</span>}
              {state.threeSixesPenalty && <span>• {lang === 'ar' ? 'قانون 3 ستات' : '3×6 rule'}</span>}
            </div>
          </div>
        </div>
    </div>
  );
};
