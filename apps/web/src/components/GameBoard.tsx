import React, { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import type { GameState, Move } from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';
import { TRANSLATIONS } from '../i18n';

interface GameBoardProps {
  state: GameState;
  theme: BoardTheme;
  lang: Lang;
  canInteract: boolean;
  confirmTapMode: boolean;
  hintMove?: Move | null;
  onMove: (move: Move) => void;
}

// Convert dark ink colors to vibrant chalk pastels on chalkboard theme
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

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function moveEquals(a: Move | null, b: Move | null): boolean {
  if (!a || !b) return false;
  return a.orientation === b.orientation && a.row === b.row && a.col === b.col;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  state,
  theme,
  lang,
  canInteract,
  confirmTapMode,
  hintMove = null,
  onMove,
}) => {
  const t = TRANSLATIONS[lang];
  const svgRef = useRef<SVGSVGElement | null>(null);
  const roughLayerRef = useRef<SVGGElement | null>(null);

  const [hoveredMove, setHoveredMove] = useState<Move | null>(null);
  const [pendingMove, setPendingMove] = useState<Move | null>(null);
  const moveLockRef = useRef(false);

  const { boxRows, boxCols } = state;
  const maxDim = Math.max(boxRows, boxCols);
  const spacing = maxDim <= 3 ? 110 : maxDim <= 4 ? 92 : maxDim <= 5 ? 78 : 66;
  const pad = 38;
  const width = boxCols * spacing + pad * 2;
  const height = boxRows * spacing + pad * 2;

  const playerMap = useMemo(() => {
    const map = new Map(state.players.map((p) => [p.id, p]));
    return map;
  }, [state.players]);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const currentInk = getThemedInk(currentPlayer?.color ?? '#1D4ED8', theme);
  const dotStroke = theme === 'chalkboard' ? '#E2E8F0' : '#1E293B';
  const neutralStroke = theme === 'chalkboard' ? '#94A3B8' : '#64748B';

  // Clear pending move & synchronous click lock when board changes or turn ends
  useEffect(() => {
    setPendingMove(null);
    moveLockRef.current = false;
  }, [state.moveCount, canInteract, state.status]);

  // Render hand-drawn Rough.js elements (closed box shading, drawn lines, hand-drawn dots)
  useEffect(() => {
    const svg = svgRef.current;
    const layer = roughLayerRef.current;
    if (!svg || !layer) return;

    while (layer.firstChild) {
      layer.removeChild(layer.firstChild);
    }

    const rc = rough.svg(svg);
    const isChalk = theme === 'chalkboard';
    const roughness = theme === 'graph' ? 0.45 : isChalk ? 1.55 : 1.25;

    // 1. Subtle hachure fill for closed boxes
    for (let r = 0; r < boxRows; r++) {
      for (let c = 0; c < boxCols; c++) {
        const cell = state.boxes[r][c];
        if (!cell) continue;
        const owner = playerMap.get(cell.ownerId);
        const ink = getThemedInk(owner?.color ?? '#1D4ED8', theme);
        const x = pad + c * spacing + 6;
        const y = pad + r * spacing + 6;
        const size = spacing - 12;

        const isFreshBox = cell.closedAtMove === state.moveCount;
        const rect = rc.rectangle(x, y, size, size, {
          fill: ink,
          fillStyle: isFreshBox ? 'cross-hatch' : 'hachure',
          fillWeight: isFreshBox ? 0.95 : 0.72,
          hachureGap: isFreshBox ? 8 : 10,
          hachureAngle: (r + c) % 2 === 0 ? -42 : 42,
          stroke: 'none',
          roughness: 0.9,
          seed: 900 + r * 31 + c * 17,
        });
        rect.setAttribute('opacity', isFreshBox ? (isChalk ? '0.30' : '0.22') : isChalk ? '0.20' : '0.14');
        layer.appendChild(rect);
      }
    }

    // 2. Drawn horizontal lines
    for (let r = 0; r <= boxRows; r++) {
      for (let c = 0; c < boxCols; c++) {
        const ownerId = state.hLines[r][c];
        if (!ownerId) continue;
        const isLast =
          state.lastMove?.orientation === 'h' &&
          state.lastMove.row === r &&
          state.lastMove.col === c;
        const ink =
          ownerId === 'neutral'
            ? neutralStroke
            : getThemedInk(playerMap.get(ownerId)?.color ?? '#1D4ED8', theme);

        const x1 = pad + c * spacing;
        const y1 = pad + r * spacing;
        const x2 = pad + (c + 1) * spacing;
        const y2 = y1;

        if (isLast) {
          const glow = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          glow.setAttribute('x1', String(x1));
          glow.setAttribute('y1', String(y1));
          glow.setAttribute('x2', String(x2));
          glow.setAttribute('y2', String(y2));
          glow.setAttribute('stroke', ink);
          glow.setAttribute('stroke-width', '12');
          glow.setAttribute('stroke-linecap', 'round');
          glow.setAttribute('opacity', '0.22');
          layer.appendChild(glow);
        }

        const line = rc.line(x1, y1, x2, y2, {
          stroke: ink,
          strokeWidth: isLast ? 4.2 : 3.3,
          roughness,
          bowing: 1.1,
          seed: 100 + r * 29 + c * 13,
        });
        layer.appendChild(line);
      }
    }

    // 3. Drawn vertical lines
    for (let r = 0; r < boxRows; r++) {
      for (let c = 0; c <= boxCols; c++) {
        const ownerId = state.vLines[r][c];
        if (!ownerId) continue;
        const isLast =
          state.lastMove?.orientation === 'v' &&
          state.lastMove.row === r &&
          state.lastMove.col === c;
        const ink =
          ownerId === 'neutral'
            ? neutralStroke
            : getThemedInk(playerMap.get(ownerId)?.color ?? '#1D4ED8', theme);

        const x1 = pad + c * spacing;
        const y1 = pad + r * spacing;
        const x2 = x1;
        const y2 = pad + (r + 1) * spacing;

        if (isLast) {
          const glow = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          glow.setAttribute('x1', String(x1));
          glow.setAttribute('y1', String(y1));
          glow.setAttribute('x2', String(x2));
          glow.setAttribute('y2', String(y2));
          glow.setAttribute('stroke', ink);
          glow.setAttribute('stroke-width', '12');
          glow.setAttribute('stroke-linecap', 'round');
          glow.setAttribute('opacity', '0.22');
          layer.appendChild(glow);
        }

        const line = rc.line(x1, y1, x2, y2, {
          stroke: ink,
          strokeWidth: isLast ? 4.2 : 3.3,
          roughness,
          bowing: 1.1,
          seed: 500 + r * 37 + c * 19,
        });
        layer.appendChild(line);
      }
    }

    // 4. Hand-drawn circle dots (matching the pen-drawn dots in the notebook photo!)
    for (let r = 0; r <= boxRows; r++) {
      for (let c = 0; c <= boxCols; c++) {
        const cx = pad + c * spacing;
        const cy = pad + r * spacing;
        const dot = rc.circle(cx, cy, maxDim >= 6 ? 10 : 12, {
          stroke: dotStroke,
          strokeWidth: 2,
          fill: theme === 'notebook' ? '#FCFDFD' : isChalk ? '#1C3129' : '#0F172A',
          fillStyle: 'solid',
          roughness: theme === 'graph' ? 0.3 : 1.15,
          seed: 1700 + r * 43 + c * 23,
        });
        layer.appendChild(dot);
      }
    }
  }, [state.moveCount, state.status, theme, boxRows, boxCols, spacing, pad, playerMap, dotStroke, neutralStroke, maxDim]);

  const dispatchMove = (move: Move) => {
    if (!canInteract || state.status !== 'playing' || moveLockRef.current) return;
    moveLockRef.current = true;
    window.setTimeout(() => {
      moveLockRef.current = false;
    }, 1500);
    onMove(move);
  };

  const handleEdgeClick = (move: Move) => {
    if (!canInteract || state.status !== 'playing') return;
    if (confirmTapMode) {
      if (moveEquals(pendingMove, move)) {
        setPendingMove(null);
        dispatchMove(move);
      } else {
        setPendingMove(move);
      }
    } else {
      dispatchMove(move);
    }
  };

  const previewMove = pendingMove ?? hoveredMove;
  const totalBoxes = boxRows * boxCols;
  const claimedBoxes = Object.values(state.scores).reduce((sum, n) => sum + n, 0);
  const remainingBoxes = Math.max(0, totalBoxes - claimedBoxes);

  return (
    <div className="flex flex-col items-center w-full">
      {/* Live Combo Streak Banner */}
      {state.status === 'playing' && (state.currentStreak ?? 0) >= 2 && (
        <div
          data-testid="dots-combo-badge"
          className={`mb-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs sm:text-sm font-extrabold animate-bounce ${
            theme === 'chalkboard'
              ? 'border-amber-300 bg-amber-300/20 text-amber-200'
              : 'border-amber-400 bg-amber-100 text-amber-900'
          }`}
        >
          <span>🔥</span>
          <span>
            {t.comboToast} ×{state.currentStreak}
          </span>
        </div>
      )}

      <div
        className={`relative w-full max-w-[540px] flex items-center justify-center rounded-2xl border-2 p-1 transition-colors duration-200 ${
          theme === 'chalkboard' ? 'bg-black/15' : 'bg-white/35'
        }`}
        style={{
          borderColor:
            state.status === 'playing' ? `${currentInk}55` : 'transparent',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto touch-manipulation select-none overflow-visible"
          role="grid"
          aria-label={t.appTitle}
        >
          {/* Faint dashed guide lines for undrawn edges */}
          <g aria-hidden="true" opacity={theme === 'chalkboard' ? 0.16 : 0.2}>
            {state.hLines.map((rowArr, r) =>
              rowArr.map((val, c) =>
                val === null ? (
                  <line
                    key={`gh-${r}-${c}`}
                    x1={pad + c * spacing + 10}
                    y1={pad + r * spacing}
                    x2={pad + (c + 1) * spacing - 10}
                    y2={pad + r * spacing}
                    stroke={dotStroke}
                    strokeWidth={1.25}
                    strokeDasharray="3 6"
                  />
                ) : null,
              ),
            )}
            {state.vLines.map((rowArr, r) =>
              rowArr.map((val, c) =>
                val === null ? (
                  <line
                    key={`gv-${r}-${c}`}
                    x1={pad + c * spacing}
                    y1={pad + r * spacing + 10}
                    x2={pad + c * spacing}
                    y2={pad + (r + 1) * spacing - 10}
                    stroke={dotStroke}
                    strokeWidth={1.25}
                    strokeDasharray="3 6"
                  />
                ) : null,
              ),
            )}
          </g>

          {/* Beginner Hint golden glowing edge */}
          {canInteract && hintMove && (
            <g className="pointer-events-none" data-testid="dots-hint-line">
              <line
                x1={pad + hintMove.col * spacing}
                y1={pad + hintMove.row * spacing}
                x2={
                  pad +
                  (hintMove.orientation === 'h' ? hintMove.col + 1 : hintMove.col) * spacing
                }
                y2={
                  pad +
                  (hintMove.orientation === 'v' ? hintMove.row + 1 : hintMove.row) * spacing
                }
                stroke="#F59E0B"
                strokeWidth={14}
                strokeLinecap="round"
                opacity={0.35}
                className="animate-pulse"
              />
              <line
                x1={pad + hintMove.col * spacing}
                y1={pad + hintMove.row * spacing}
                x2={
                  pad +
                  (hintMove.orientation === 'h' ? hintMove.col + 1 : hintMove.col) * spacing
                }
                y2={
                  pad +
                  (hintMove.orientation === 'v' ? hintMove.row + 1 : hintMove.row) * spacing
                }
                stroke="#F59E0B"
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray="7 5"
              />
            </g>
          )}

          {/* Preview line on hover or pending tap */}
          {canInteract && previewMove && (
            <line
              x1={pad + previewMove.col * spacing}
              y1={pad + previewMove.row * spacing}
              x2={
                pad +
                (previewMove.orientation === 'h' ? previewMove.col + 1 : previewMove.col) * spacing
              }
              y2={
                pad +
                (previewMove.orientation === 'v' ? previewMove.row + 1 : previewMove.row) * spacing
              }
              stroke={currentInk}
              strokeWidth={pendingMove ? 5 : 4}
              strokeLinecap="round"
              strokeDasharray={pendingMove ? '8 5' : '5 5'}
              opacity={pendingMove ? 0.9 : 0.55}
              className="pointer-events-none"
            />
          )}

          {/* Rough.js hand-drawn ink layer */}
          <g ref={roughLayerRef} className="pointer-events-none" />

          {/* Clear midpoint halo beacon on the last drawn line (GPU-friendly static halo — zero 60fps SVG re-rasterization!) */}
          {state.lastMove && (() => {
            const lm = state.lastMove;
            const mx = pad + (lm.orientation === 'h' ? lm.col + 0.5 : lm.col) * spacing;
            const my = pad + (lm.orientation === 'v' ? lm.row + 0.5 : lm.row) * spacing;
            const ink = getThemedInk(playerMap.get(lm.playerId)?.color ?? '#1D4ED8', theme);
            return (
              <g className="pointer-events-none" aria-hidden="true">
                <circle cx={mx} cy={my} r={9} fill={ink} opacity={0.24} />
                <circle cx={mx} cy={my} r={4.5} fill={ink} stroke="#FFFFFF" strokeWidth={1.8} />
              </g>
            );
          })()}

          {/* Handwritten player initials inside closed boxes */}
          <g className="pointer-events-none">
            {state.boxes.map((rowArr, r) =>
              rowArr.map((cell, c) => {
                if (!cell) return null;
                const owner = playerMap.get(cell.ownerId);
                const initial = owner?.initial ?? '★';
                const ink = getThemedInk(owner?.color ?? '#1D4ED8', theme);
                const cx = pad + c * spacing + spacing / 2;
                const cy = pad + r * spacing + spacing / 2;
                const fontSize = Math.round(spacing * (isArabicText(initial) ? 0.54 : 0.58));

                return (
                  <g key={`box-${r}-${c}-${cell.closedAtMove}`} transform={`translate(${cx}, ${cy})`}>
                    <text
                      x={0}
                      y={isArabicText(initial) ? fontSize * 0.14 : fontSize * 0.24}
                      textAnchor="middle"
                      fill={ink}
                      fontSize={fontSize}
                      fontWeight={700}
                      className={`animate-ink-pop ${
                        isArabicText(initial) ? 'font-hand-ar' : 'font-hand-en'
                      }`}
                    >
                      {initial}
                    </text>
                  </g>
                );
              }),
            )}
          </g>

          {/* Wide invisible touch hitboxes (real-area SVG rects for reliable mobile touch & keyboard access) */}
          {canInteract && state.status === 'playing' && (
            <g>
              {state.hLines.map((rowArr, r) =>
                rowArr.map((val, c) => {
                  if (val !== null) return null;
                  const move: Move = { orientation: 'h', row: r, col: c };
                  return (
                    <rect
                      key={`hit-h-${r}-${c}`}
                      data-testid={`edge-h-${r}-${c}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Horizontal line row ${r} col ${c}`}
                      x={pad + c * spacing + 8}
                      y={pad + r * spacing - 15}
                      width={spacing - 16}
                      height={30}
                      rx={10}
                      fill="transparent"
                      className="cursor-pointer focus:outline-none"
                      onMouseEnter={() => setHoveredMove(move)}
                      onMouseLeave={() => setHoveredMove(null)}
                      onClick={() => handleEdgeClick(move)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleEdgeClick(move);
                        }
                      }}
                    />
                  );
                }),
              )}

              {state.vLines.map((rowArr, r) =>
                rowArr.map((val, c) => {
                  if (val !== null) return null;
                  const move: Move = { orientation: 'v', row: r, col: c };
                  return (
                    <rect
                      key={`hit-v-${r}-${c}`}
                      data-testid={`edge-v-${r}-${c}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Vertical line row ${r} col ${c}`}
                      x={pad + c * spacing - 15}
                      y={pad + r * spacing + 8}
                      width={30}
                      height={spacing - 16}
                      rx={10}
                      fill="transparent"
                      className="cursor-pointer focus:outline-none"
                      onMouseEnter={() => setHoveredMove(move)}
                      onMouseLeave={() => setHoveredMove(null)}
                      onClick={() => handleEdgeClick(move)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleEdgeClick(move);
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

      {/* Remaining boxes progress bar + Combo heat badge */}
      <div className="mt-3 w-full max-w-[420px] space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
          <span>
            {t.boxesLeftLabel}: {remainingBoxes} / {totalBoxes}
          </span>
          {state.currentStreak >= 2 && (
            <span className="rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-2 py-0.5 text-[10px] font-black text-white shadow">
              🔥 COMBO ×{state.currentStreak}
            </span>
          )}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-current/15">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${totalBoxes > 0 ? Math.round(((totalBoxes - remainingBoxes) / totalBoxes) * 100) : 0}%`,
              backgroundColor: currentInk,
            }}
          />
        </div>
      </div>

      {/* Confirm button when Tap-to-Confirm mode is active and an edge is previewed */}
      {confirmTapMode && pendingMove && canInteract && (
        <button
          type="button"
          onClick={() => {
            const m = pendingMove;
            setPendingMove(null);
            onMove(m);
          }}
          className="mt-2 rounded-xl px-5 py-2 text-sm font-bold text-white shadow-md transition active:scale-95"
          style={{ backgroundColor: currentInk }}
        >
          {t.confirmLineBtn}
        </button>
      )}
    </div>
  );
};
