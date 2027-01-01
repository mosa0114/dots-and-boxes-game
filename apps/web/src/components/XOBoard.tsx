import React, { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { getNextVanishingCell, type XOMove, type XOState } from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import { FirstMoveHint } from './FirstMoveHint';

interface XOBoardProps {
  state: XOState;
  theme: BoardTheme;
  lang: Lang;
  canInteract: boolean;
  onMove: (move: XOMove) => void;
}

const CHALK_MAP: Record<string, string> = {
  '#1D4ED8': '#60A5FA',
  '#DC2626': '#FB7185',
  '#059669': '#34D399',
  '#15803D': '#4ADE80',
  '#7C3AED': '#C084FC',
  '#EA580C': '#FB923C',
  '#B45309': '#FACC15',
  '#0D9488': '#2DD4BF',
  '#DB2777': '#F472B6',
  '#1E293B': '#F8FAFC',
  '#0F172A': '#F8FAFC',
};

function getThemedInk(hex: string, theme: BoardTheme): string {
  if (theme === 'chalkboard') {
    return CHALK_MAP[hex.toUpperCase()] ?? CHALK_MAP[hex] ?? '#F8FAFC';
  }
  return hex;
}

export const XOBoard: React.FC<XOBoardProps> = ({
  state,
  theme,
  lang,
  canInteract,
  onMove,
}) => {
  const t = TRANSLATIONS[lang];
  const svgRef = useRef<SVGSVGElement | null>(null);
  const roughLayerRef = useRef<SVGGElement | null>(null);
  const [hoveredCell, setHoveredCell] = useState<XOMove | null>(null);
  const moveLockRef = useRef(false);

  useEffect(() => {
    moveLockRef.current = false;
  }, [state.moveCount, state.status]);

  const dispatchMove = (m: XOMove) => {
    if (!canInteract || state.status !== 'playing' || moveLockRef.current) return;
    moveLockRef.current = true;
    window.setTimeout(() => {
      moveLockRef.current = false;
    }, 1500);
    onMove(m);
  };

  const { size } = state;
  const cellSize = size === 5 ? 84 : 124;
  const pad = 26;
  const totalDim = size * cellSize + pad * 2;

  const playerMap = useMemo(() => new Map(state.players.map((p) => [p.id, p])), [state.players]);
  const currentPlayer = state.players[state.currentPlayerIndex];
  const currentInk = getThemedInk(currentPlayer?.color ?? '#1D4ED8', theme);
  const gridStroke = theme === 'chalkboard' ? 'rgba(241, 245, 249, 0.72)' : '#1E293B';

  const nextVanishing = useMemo(() => getNextVanishingCell(state), [state]);

  // Render hand-drawn Rough.js grid lines, X/O marks, and winning slash
  useEffect(() => {
    const svg = svgRef.current;
    const layer = roughLayerRef.current;
    if (!svg || !layer) return;

    while (layer.firstChild) {
      layer.removeChild(layer.firstChild);
    }

    const rc = rough.svg(svg);
    const isChalk = theme === 'chalkboard';
    const roughness = theme === 'graph' ? 0.5 : isChalk ? 1.65 : 1.35;

    // 1. Hand-drawn grid dividers (# lines)
    for (let i = 1; i < size; i++) {
      const pos = pad + i * cellSize;
      // Vertical divider
      layer.appendChild(
        rc.line(pos, pad + 4, pos, totalDim - pad - 4, {
          stroke: gridStroke,
          strokeWidth: size === 5 ? 2.6 : 3.4,
          roughness,
          bowing: 1.15,
          seed: 100 + i * 17,
        }),
      );
      // Horizontal divider
      layer.appendChild(
        rc.line(pad + 4, pos, totalDim - pad - 4, pos, {
          stroke: gridStroke,
          strokeWidth: size === 5 ? 2.6 : 3.4,
          roughness,
          bowing: 1.15,
          seed: 200 + i * 23,
        }),
      );
    }

    // 2. Drawn X & O marks
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const ownerId = state.board[r][c];
        if (!ownerId) continue;
        const owner = playerMap.get(ownerId);
        const ink = getThemedInk(owner?.color ?? '#1D4ED8', theme);
        const isX = owner?.initial === 'X' || ownerId === state.players[0].id;
        const isVanishingNext =
          nextVanishing && nextVanishing.row === r && nextVanishing.col === c;
        const isLast =
          state.lastMove && state.lastMove.row === r && state.lastMove.col === c;

        const cx = pad + c * cellSize + cellSize / 2;
        const cy = pad + r * cellSize + cellSize / 2;
        const margin = size === 5 ? 20 : 28;

        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        if (isVanishingNext) {
          g.setAttribute('opacity', '0.42');
        }
        if (isLast) {
          g.setAttribute('class', 'animate-ink-pop');
          g.setAttribute('style', `transform-origin: ${cx}px ${cy}px`);
        }

        if (isX) {
          const x1 = pad + c * cellSize + margin;
          const y1 = pad + r * cellSize + margin;
          const x2 = pad + (c + 1) * cellSize - margin;
          const y2 = pad + (r + 1) * cellSize - margin;

          g.appendChild(
            rc.line(x1, y1, x2, y2, {
              stroke: ink,
              strokeWidth: size === 5 ? 4.2 : 5.4,
              roughness: 1.3,
              seed: 400 + r * 31 + c * 13,
            }),
          );
          g.appendChild(
            rc.line(x2, y1, x1, y2, {
              stroke: ink,
              strokeWidth: size === 5 ? 4.2 : 5.4,
              roughness: 1.3,
              seed: 500 + r * 37 + c * 19,
            }),
          );
        } else {
          const diameter = cellSize - margin * 1.9;
          g.appendChild(
            rc.circle(cx, cy, diameter, {
              stroke: ink,
              strokeWidth: size === 5 ? 4.2 : 5.4,
              roughness: 1.4,
              seed: 600 + r * 41 + c * 29,
            }),
          );
        }

        layer.appendChild(g);
      }
    }

    // 3. Hand-drawn winning strike-through line!
    if (state.winLine && state.winLine.cells.length >= 2) {
      const first = state.winLine.cells[0];
      const last = state.winLine.cells[state.winLine.cells.length - 1];
      const winner = playerMap.get(state.winLine.winnerId);
      const winInk = getThemedInk(winner?.color ?? '#1D4ED8', theme);

      const x1 = pad + first.col * cellSize + cellSize / 2;
      const y1 = pad + first.row * cellSize + cellSize / 2;
      const x2 = pad + last.col * cellSize + cellSize / 2;
      const y2 = pad + last.row * cellSize + cellSize / 2;

      const glow = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      glow.setAttribute('x1', String(x1));
      glow.setAttribute('y1', String(y1));
      glow.setAttribute('x2', String(x2));
      glow.setAttribute('y2', String(y2));
      glow.setAttribute('stroke', winInk);
      glow.setAttribute('stroke-width', '16');
      glow.setAttribute('stroke-linecap', 'round');
      glow.setAttribute('opacity', '0.24');
      layer.appendChild(glow);

      layer.appendChild(
        rc.line(x1, y1, x2, y2, {
          stroke: winInk,
          strokeWidth: 6.5,
          roughness: 1.4,
          seed: 999,
        }),
      );
    }
  }, [state.moveCount, state.status, theme, size, cellSize, pad, totalDim, gridStroke, playerMap, nextVanishing]);

  const currentMark = currentPlayer?.initial === 'O' ? 'O' : 'X';

  // Ultimate 9x9 Interactive Macro+Micro Board
  if (state.mode === 'ultimate-9' && state.macroBoard) {
    const isChalk = theme === 'chalkboard';
    const targetSub = state.activeSubBoard ?? null;

    return (
      <div className="flex flex-col items-center gap-2 w-full" data-testid="ultimate-xo-board">
        <FirstMoveHint
          gameKey="ultimate-xo"
          moveCount={state.moveCount}
          textAr="الخانة التي تختارها تحدد للخصم اللوحة الصغيرة التي يجب أن يلعب فيها تالياً"
          textEn="The cell you pick sends your opponent to the matching mini-board on the next turn"
          lang={lang}
          darkSurface={isChalk}
        />
        <div
          dir="ltr"
          className={`grid grid-cols-3 grid-rows-3 gap-1 sm:gap-2 w-full max-w-[500px] aspect-square rounded-2xl border-2 p-1 sm:p-2 shadow-md ${
            isChalk ? 'border-white/30 bg-black/30' : 'border-slate-500/85 bg-slate-100/80'
          }`}
        >
          {[0, 1, 2].map((br) =>
            [0, 1, 2].map((bc) => {
              const macroOwner = state.macroBoard![br][bc];
              const isOpen = macroOwner === null;
              const isForcedTarget =
                state.status === 'playing' &&
                isOpen &&
                (targetSub === null || (targetSub.row === br && targetSub.col === bc));
              const isMacroWinCell = Boolean(
                state.winLine?.cells.some((cell) => cell.row === br && cell.col === bc),
              );

              const macroPlayer =
                macroOwner && macroOwner !== 'draw' ? playerMap.get(macroOwner) : null;
              const macroInk = macroPlayer ? getThemedInk(macroPlayer.color, theme) : null;
              const macroSymbol =
                macroPlayer?.initial === 'O' || macroOwner === state.players[1].id ? 'O' : 'X';

              return (
                <div
                  key={`sub-${br}-${bc}`}
                  data-testid={`ultimate-sub-${br}-${bc}`}
                  data-active={isForcedTarget ? 'true' : 'false'}
                  className={`relative grid grid-cols-3 grid-rows-3 gap-0.5 rounded-xl border-2 p-1 transition-all ${
                    isMacroWinCell
                      ? isChalk
                        ? 'border-amber-300 bg-amber-300/20'
                        : 'border-amber-500 bg-amber-100/80'
                      : isForcedTarget && canInteract
                        ? isChalk
                          ? 'bg-white/10 shadow-md'
                          : 'bg-blue-50/70 shadow-sm'
                        : isChalk
                          ? 'border-white/25 bg-black/25 opacity-90'
                          : 'border-slate-400/90 bg-white/85 opacity-95'
                  }`}
                  style={
                    isForcedTarget && canInteract
                      ? { borderColor: currentInk, boxShadow: `0 0 0 2px ${currentInk}35` }
                      : macroInk
                        ? { borderColor: `${macroInk}88` }
                        : undefined
                  }
                >
                  {[0, 1, 2].map((lr) =>
                    [0, 1, 2].map((lc) => {
                      const r = br * 3 + lr;
                      const c = bc * 3 + lc;
                      const cellOwner = state.board[r][c];
                      const p = cellOwner ? playerMap.get(cellOwner) : null;
                      const ink = p ? getThemedInk(p.color, theme) : undefined;
                      const mark = p?.initial === 'O' || cellOwner === state.players[1].id ? 'O' : 'X';
                      const playable = canInteract && isForcedTarget && cellOwner === null;
                      const isLast =
                        state.lastMove?.row === r && state.lastMove?.col === c;

                      return (
                        <button
                          key={`u-${r}-${c}`}
                          type="button"
                          data-testid={`xo-cell-${r}-${c}`}
                          disabled={!playable}
                          onClick={() => playable && dispatchMove({ row: r, col: c })}
                          className={`relative aspect-square flex items-center justify-center rounded-md border text-lg sm:text-2xl leading-none font-black font-hand-en transition ${
                            isLast
                              ? isChalk
                                ? 'bg-amber-300/30 border-amber-300'
                                : 'bg-amber-100 border-amber-500'
                              : isChalk
                                ? 'border-white/25 bg-black/25'
                                : 'border-slate-300 bg-white'
                          } ${playable ? 'cursor-pointer hover:bg-blue-500/15' : 'cursor-default'}`}
                          style={ink ? { color: ink } : undefined}
                        >
                          {cellOwner ? mark : ''}
                        </button>
                      );
                    }),
                  )}

                  {/* Claimed Macro Sub-board Giant Overlay */}
                  {macroOwner && (
                    <div
                      className={`pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl ${
                        isChalk ? 'bg-black/55' : 'bg-white/75'
                      }`}
                    >
                      <span
                        className="text-4xl sm:text-5xl font-extrabold font-hand-en animate-ink-pop"
                        style={{ color: macroInk ?? (isChalk ? '#94A3B8' : '#64748B') }}
                      >
                        {macroOwner === 'draw' ? '—' : macroSymbol}
                      </span>
                    </div>
                  )}
                </div>
              );
            }),
          )}
        </div>

        <div className="mt-2 text-[11px] font-bold opacity-75 text-center">
          {targetSub ? t.xoUltimateHint : t.xoUltimateFreeHint}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center w-full">
      <div
        className={`relative w-full max-w-[440px] flex flex-col items-center justify-center rounded-2xl border-2 p-2.5 shadow-md transition-colors duration-200 ${
          theme === 'chalkboard'
            ? 'bg-slate-900/50 border-emerald-400/30'
            : 'bg-gradient-to-b from-indigo-50/70 to-white/90'
        }`}
        style={{
          borderColor: state.status === 'playing' ? `${currentInk}77` : 'transparent',
        }}
      >
        <div className="mb-1 flex items-center gap-1.5 rounded-full bg-current/5 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider opacity-75">
          <span>
            {state.mode === 'infinity-3'
              ? lang === 'ar'
                ? '∞ الوضع اللانهائي'
                : '∞ Infinity Mode'
              : state.mode === 'grid-5'
                ? lang === 'ar'
                  ? '⊞ شبكة 5×5 التكتيكية'
                  : '⊞ Tactical 5×5'
                : lang === 'ar'
                  ? '# كلاسيكي 3×3'
                  : '# Classic 3×3'}
          </span>
        </div>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${totalDim} ${totalDim}`}
          className="w-full h-auto touch-manipulation select-none"
          role="grid"
          aria-label={t.xoTitle}
        >
          {/* Ghost hover preview */}
          {canInteract && hoveredCell && state.board[hoveredCell.row][hoveredCell.col] === null && (
            <text
              x={pad + hoveredCell.col * cellSize + cellSize / 2}
              y={pad + hoveredCell.row * cellSize + cellSize / 2 + (size === 5 ? 16 : 24)}
              textAnchor="middle"
              fill={currentInk}
              fontSize={size === 5 ? 44 : 68}
              fontWeight={700}
              opacity={0.28}
              className="pointer-events-none font-hand-en"
            >
              {currentMark}
            </text>
          )}

          {/* Rough.js hand-drawn ink layer */}
          <g ref={roughLayerRef} className="pointer-events-none" />

          {/* Accessible real-area cell hitboxes */}
          {canInteract && state.status === 'playing' && (
            <g>
              {state.board.map((rowArr, r) =>
                rowArr.map((cell, c) => {
                  if (cell !== null) return null;
                  return (
                    <rect
                      key={`xo-hit-${r}-${c}`}
                      data-testid={`xo-cell-${r}-${c}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Cell row ${r} col ${c}`}
                      x={pad + c * cellSize + 4}
                      y={pad + r * cellSize + 4}
                      width={cellSize - 8}
                      height={cellSize - 8}
                      rx={12}
                      fill="transparent"
                      className="cursor-pointer focus:outline-none"
                      onMouseEnter={() => setHoveredCell({ row: r, col: c })}
                      onMouseLeave={() => setHoveredCell(null)}
                      onClick={() => dispatchMove({ row: r, col: c })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          dispatchMove({ row: r, col: c });
                        }
                      }}
                    />
                  );
                }),
              )}
            </g>
          )}
        </svg>
      </div>

      {/* Mode info hint below board */}
      <div className="mt-2 text-[11px] font-bold opacity-75 text-center">
        {state.mode === 'infinity-3'
          ? t.xoInfinityHint
          : state.mode === 'grid-5'
            ? t.xoGrid5Hint
            : t.xoClassicHint}
      </div>
    </div>
  );
};
