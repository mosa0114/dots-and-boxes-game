import React from 'react';
import type { UnoCard, UnoColor } from '@dots/engine';
import type { CardBackSkinId } from '../guestProfile';
import type { Lang } from '../i18n';

export const UNO_COLOR_PALETTE: Record<
  UnoColor | 'wild',
  {
    primary: string;
    dark: string;
    light: string;
    glow: string;
    aura: string;
    labelAr: string;
    labelEn: string;
  }
> = {
  red: {
    primary: '#E11D48',
    dark: '#9F1239',
    light: '#FB7185',
    glow: 'rgba(225, 29, 72, 0.45)',
    aura: 'rgba(225, 29, 72, 0.24)',
    labelAr: 'أحمر',
    labelEn: 'Red',
  },
  blue: {
    primary: '#0284C7',
    dark: '#1E3A8A',
    light: '#38BDF8',
    glow: 'rgba(2, 132, 199, 0.45)',
    aura: 'rgba(2, 132, 199, 0.24)',
    labelAr: 'أزرق',
    labelEn: 'Blue',
  },
  green: {
    primary: '#16A34A',
    dark: '#14532D',
    light: '#4ADE80',
    glow: 'rgba(22, 163, 74, 0.45)',
    aura: 'rgba(22, 163, 74, 0.24)',
    labelAr: 'أخضر',
    labelEn: 'Green',
  },
  yellow: {
    primary: '#EAB308',
    dark: '#A16207',
    light: '#FDE047',
    glow: 'rgba(234, 179, 8, 0.48)',
    aura: 'rgba(234, 179, 8, 0.22)',
    labelAr: 'أصفر',
    labelEn: 'Yellow',
  },
  wild: {
    primary: '#1E293B',
    dark: '#020617',
    light: '#475569',
    glow: 'rgba(148, 163, 184, 0.35)',
    aura: 'rgba(148, 163, 184, 0.16)',
    labelAr: 'متعدد',
    labelEn: 'Wild',
  },
};

export function unoCornerLabel(val: UnoCard['value']): string {
  if (val === 'skip') return '⊘';
  if (val === 'reverse') return '⇄';
  if (val === 'draw2') return '+2';
  if (val === 'wild') return 'W';
  if (val === 'wild4') return '+4';
  return val;
}

/** Authentic Mattel UNO! Mobile SVG Card Face (GPU-friendly: zero SVG blur filters, crisp offset shadows) */
export const UnoCardSvg = React.memo<{
  card: UnoCard;
  className?: string;
}>(({ card, className = 'w-full h-full' }) => {
  const uid = React.useId().replace(/:/g, '');
  const pal = UNO_COLOR_PALETTE[card.color];
  const corner = unoCornerLabel(card.value);
  const isWild = card.color === 'wild';
  const showUnderline = card.value === '6' || card.value === '9';
  const gradId = `ug_${uid}`;
  const sheenId = `us_${uid}`;
  const wildClipId = `uw_${uid}`;

  return (
    <svg
      viewBox="0 0 100 150"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={pal.light} />
          <stop offset="45%" stopColor={pal.primary} />
          <stop offset="100%" stopColor={pal.dark} />
        </linearGradient>
        <linearGradient id={sheenId} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.38)" />
          <stop offset="42%" stopColor="rgba(255,255,255,0.06)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>

      {/* Crisp Outer White Frame */}
      <rect x="0" y="0" width="100" height="150" rx="13" fill="#FFFFFF" />
      {/* Colored Card Body */}
      <rect x="5" y="5" width="90" height="140" rx="9" fill={`url(#${gradId})`} />
      {/* Top Gloss Sheen */}
      <path d="M5,14 Q5,5 14,5 L86,5 Q95,5 95,14 L95,58 Q50,74 5,48 Z" fill={`url(#${sheenId})`} />

      {/* Iconic Tilted Oval */}
      {isWild && card.value === 'wild' ? (
        <g transform="rotate(-26 50 75)">
          <ellipse cx="50" cy="75" rx="34" ry="50" fill="#FFFFFF" />
          {/* 4 Multicolor Quadrants inside the Wild Oval */}
          <clipPath id={wildClipId}>
            <ellipse cx="50" cy="75" rx="30" ry="46" />
          </clipPath>
          <g clipPath={`url(#${wildClipId})`}>
            <rect x="16" y="25" width="34" height="50" fill="#E11D48" />
            <rect x="50" y="25" width="34" height="50" fill="#0284C7" />
            <rect x="16" y="75" width="34" height="50" fill="#EAB308" />
            <rect x="50" y="75" width="34" height="50" fill="#16A34A" />
          </g>
          <ellipse cx="50" cy="75" rx="30" ry="46" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
        </g>
      ) : (
        <g transform="rotate(-26 50 75)">
          <ellipse
            cx="50"
            cy="75"
            rx="34"
            ry="50"
            fill={isWild ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.18)'}
            stroke="#FFFFFF"
            strokeWidth="4.5"
          />
        </g>
      )}

      {/* Top-Left Corner Pip */}
      <g>
        <text
          x="15"
          y="27"
          fill="rgba(0,0,0,0.5)"
          fontSize={corner.length > 1 ? '17' : '21'}
          fontWeight="900"
          fontStyle="italic"
          fontFamily="system-ui, -apple-system, sans-serif"
          direction="ltr"
        >
          {corner}
        </text>
        <text
          x="13.5"
          y="25.5"
          fill="#FFFFFF"
          fontSize={corner.length > 1 ? '17' : '21'}
          fontWeight="900"
          fontStyle="italic"
          fontFamily="system-ui, -apple-system, sans-serif"
          direction="ltr"
        >
          {corner}
        </text>
      </g>

      {/* Bottom-Right Corner Pip (Rotated 180) */}
      <g transform="rotate(180 50 75)">
        <text
          x="15"
          y="27"
          fill="rgba(0,0,0,0.5)"
          fontSize={corner.length > 1 ? '17' : '21'}
          fontWeight="900"
          fontStyle="italic"
          fontFamily="system-ui, -apple-system, sans-serif"
          direction="ltr"
        >
          {corner}
        </text>
        <text
          x="13.5"
          y="25.5"
          fill="#FFFFFF"
          fontSize={corner.length > 1 ? '17' : '21'}
          fontWeight="900"
          fontStyle="italic"
          fontFamily="system-ui, -apple-system, sans-serif"
          direction="ltr"
        >
          {corner}
        </text>
      </g>

      {/* CENTER ARTWORK BY CARD VALUE */}
      {card.value === 'draw2' ? (
        /* +2: Two Crisp Overlapping Fanned Mini Cards */
        <g>
          <g transform="translate(29 56) rotate(-10)">
            <rect x="2" y="3" width="26" height="38" rx="4.5" fill="rgba(0,0,0,0.45)" />
            <rect x="0" y="0" width="26" height="38" rx="4.5" fill="#FFFFFF" />
            <rect x="3" y="3" width="20" height="32" rx="2.5" fill={pal.primary} />
          </g>
          <g transform="translate(46 45) rotate(8)">
            <rect x="2" y="3" width="26" height="38" rx="4.5" fill="rgba(0,0,0,0.45)" />
            <rect x="0" y="0" width="26" height="38" rx="4.5" fill="#FFFFFF" />
            <rect x="3" y="3" width="20" height="32" rx="2.5" fill={pal.light} />
          </g>
        </g>
      ) : card.value === 'wild4' ? (
        /* +4: Four Vibrant Multicolored Mini Cards Fanned */
        <g>
          {[
            { x: 22, y: 63, rot: -16, fill: '#E11D48' },
            { x: 35, y: 52, rot: -6, fill: '#0284C7' },
            { x: 48, y: 59, rot: 6, fill: '#EAB308' },
            { x: 56, y: 46, rot: 16, fill: '#16A34A' },
          ].map((mc, i) => (
            <g key={i} transform={`translate(${mc.x} ${mc.y}) rotate(${mc.rot})`}>
              <rect x="2" y="3" width="22" height="33" rx="4" fill="rgba(0,0,0,0.55)" />
              <rect x="0" y="0" width="22" height="33" rx="4" fill="#FFFFFF" />
              <rect x="2.6" y="2.6" width="16.8" height="27.8" rx="2.2" fill={mc.fill} />
            </g>
          ))}
        </g>
      ) : card.value === 'skip' ? (
        /* Skip: Iconic Bold Prohibition Ring */
        <g>
          <g transform="translate(2.5 3.5)" opacity="0.48">
            <circle cx="50" cy="75" r="22" fill="none" stroke="#000000" strokeWidth="8.5" />
            <line x1="35" y1="60" x2="65" y2="90" stroke="#000000" strokeWidth="8.5" strokeLinecap="round" />
          </g>
          <circle cx="50" cy="75" r="22" fill="none" stroke="#FFFFFF" strokeWidth="8.5" />
          <line x1="35" y1="60" x2="65" y2="90" stroke="#FFFFFF" strokeWidth="8.5" strokeLinecap="round" />
        </g>
      ) : card.value === 'reverse' ? (
        /* Reverse: Iconic Interlocking Twin Arrows */
        <g>
          {[
            { dx: 2.5, dy: 3.5, color: 'rgba(0,0,0,0.48)' },
            { dx: 0, dy: 0, color: '#FFFFFF' },
          ].map((layer, idx) => (
            <g key={idx} transform={`translate(${layer.dx} ${layer.dy})`}>
              {/* Upper-right arrow */}
              <path
                d="M32 68 C32 54, 48 48, 62 56 L58 47 L73 56 L61 68 L62 60 C52 56, 42 60, 41 69 Z"
                fill={layer.color}
              />
              {/* Lower-left arrow */}
              <path
                d="M68 82 C68 96, 52 102, 38 94 L42 103 L27 94 L39 82 L38 90 C48 94, 58 90, 59 81 Z"
                fill={layer.color}
              />
            </g>
          ))}
        </g>
      ) : card.value === 'wild' ? null : (
        /* Number 0-9: Bold Tilted UNO Typography + Underline on 6 & 9 */
        <g>
          <text
            x="52.5"
            y="95.5"
            textAnchor="middle"
            fill="rgba(0,0,0,0.52)"
            fontSize="58"
            fontWeight="900"
            fontStyle="italic"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {card.value}
          </text>
          <text
            x="49"
            y="92"
            textAnchor="middle"
            fill="#FFFFFF"
            stroke="rgba(0,0,0,0.28)"
            strokeWidth="1.5"
            fontSize="58"
            fontWeight="900"
            fontStyle="italic"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {card.value}
          </text>
          {showUnderline && (
            <>
              <rect x="35" y="101" width="32" height="5" rx="2.5" fill="rgba(0,0,0,0.45)" />
              <rect x="33.5" y="99.5" width="32" height="5" rx="2.5" fill="#FFFFFF" />
            </>
          )}
        </g>
      )}
    </svg>
  );
});

/** Authentic Black & Crimson UNO Card Back SVG with Cosmetics Skin support (unique gradient IDs per instance!) */
export const UnoCardBackSvg = React.memo<{
  className?: string;
  skin?: CardBackSkinId;
}>(({ className = 'w-full h-full', skin = 'classic' }) => {
  const uid = React.useId().replace(/:/g, '');
  const bgId = `ubb_${uid}`;
  const ovalId = `ubo_${uid}`;
  const palette =
    skin === 'royal_gold'
      ? {
          frame: '#FDE68A',
          bg0: '#1C1917',
          bg1: '#0C0A09',
          bg2: '#000000',
          ov0: '#F59E0B',
          ov1: '#B45309',
          stroke: '#FEF3C7',
          text: '#FFFBEB',
        }
      : skin === 'neon_cyber'
        ? {
            frame: '#67E8F9',
            bg0: '#1E1B4B',
            bg1: '#312E81',
            bg2: '#090D1F',
            ov0: '#E879F9',
            ov1: '#06B6D4',
            stroke: '#A5F3FC',
            text: '#FFFFFF',
          }
        : skin === 'emerald_arabesque'
          ? {
              frame: '#FDE047',
              bg0: '#065F46',
              bg1: '#064E3B',
              bg2: '#022C22',
              ov0: '#10B981',
              ov1: '#047857',
              stroke: '#FCD34D',
              text: '#FEF08A',
            }
          : {
              frame: '#FFFFFF',
              bg0: '#1E293B',
              bg1: '#0F172A',
              bg2: '#020617',
              ov0: '#F43F5E',
              ov1: '#BE123C',
              stroke: '#FDE047',
              text: '#FACC15',
            };
  return (
    <svg viewBox="0 0 100 150" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.bg0} />
          <stop offset="55%" stopColor={palette.bg1} />
          <stop offset="100%" stopColor={palette.bg2} />
        </linearGradient>
        <linearGradient id={ovalId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.ov0} />
          <stop offset="100%" stopColor={palette.ov1} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="100" height="150" rx="13" fill={palette.frame} />
      <rect x="5" y="5" width="90" height="140" rx="9" fill={`url(#${bgId})`} />
      <g transform="rotate(-26 50 75)">
        <ellipse
          cx="50"
          cy="75"
          rx="34"
          ry="51"
          fill={`url(#${ovalId})`}
          stroke={palette.stroke}
          strokeWidth="2.5"
        />
      </g>
      <g transform="rotate(-18 50 78)">
        <text
          x="52"
          y="88"
          textAnchor="middle"
          fill="#000000"
          fontSize="27"
          fontWeight="900"
          fontStyle="italic"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          UNO
        </text>
        <text
          x="49.5"
          y="85.5"
          textAnchor="middle"
          fill={palette.text}
          stroke="#0F172A"
          strokeWidth="1.4"
          fontSize="27"
          fontWeight="900"
          fontStyle="italic"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          UNO
        </text>
      </g>
    </svg>
  );
});

/** Giant Rotating Glowing Direction Ring around the center pile (Mattel163 UNO signature visual!) */
export const OrbitDirectionRing = React.memo<{
  direction: 1 | -1;
  activeColor: UnoColor;
}>(({ direction, activeColor }) => {
  const pal = UNO_COLOR_PALETTE[activeColor];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
    >
      <svg
        viewBox="0 0 260 260"
        className={`w-[250px] h-[250px] sm:w-[310px] sm:h-[310px] opacity-55 transition-colors duration-300 ${
          direction === 1 ? 'animate-uno-orbit-cw' : 'animate-uno-orbit-ccw'
        }`}
        style={{ color: pal.light }}
      >
        {/* Subtle dashed orbit track */}
        <circle
          cx="130"
          cy="130"
          r="112"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeDasharray="16 14"
          opacity="0.35"
        />
        {/* 2 Bold Curved Directional Arrows (flipped cleanly when CCW) */}
        <g transform={direction === -1 ? 'scale(-1,1) translate(-260,0)' : undefined}>
          {/* Top-right sweeping arrow */}
          <path
            d="M 130 18 A 112 112 0 0 1 232 84"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <polygon points="237,93 221,82 238,74" fill="currentColor" opacity="0.95" />
          {/* Bottom-left sweeping arrow */}
          <path
            d="M 130 242 A 112 112 0 0 1 28 176"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <polygon points="23,167 39,178 22,186" fill="currentColor" opacity="0.95" />
        </g>
      </svg>
    </div>
  );
});

/** True Circular 4-Quadrant Radial Wild Color Wheel (Fitts's Law equidistant taps!) */
export const WildColorWheel: React.FC<{
  lang: Lang;
  onSelect: (color: UnoColor) => void;
  onCancel: () => void;
}> = ({ lang, onSelect, onCancel }) => {
  const slices: Array<{
    color: UnoColor;
    path: string;
    labelX: number;
    labelY: number;
    fill: string;
    hover: string;
  }> = [
    {
      color: 'red',
      path: 'M 100 100 L 100 10 A 90 90 0 0 0 10 100 Z',
      labelX: 54,
      labelY: 62,
      fill: '#E11D48',
      hover: 'hover:brightness-110',
    },
    {
      color: 'blue',
      path: 'M 100 100 L 190 100 A 90 90 0 0 0 100 10 Z',
      labelX: 146,
      labelY: 62,
      fill: '#0284C7',
      hover: 'hover:brightness-110',
    },
    {
      color: 'yellow',
      path: 'M 100 100 L 10 100 A 90 90 0 0 0 100 190 Z',
      labelX: 54,
      labelY: 145,
      fill: '#EAB308',
      hover: 'hover:brightness-110',
    },
    {
      color: 'green',
      path: 'M 100 100 L 100 190 A 90 90 0 0 0 190 100 Z',
      labelX: 146,
      labelY: 145,
      fill: '#16A34A',
      hover: 'hover:brightness-110',
    },
  ];

  return (
    <div
      data-testid="uno-color-picker"
      className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/80 p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-uno-wheel-bloom flex flex-col items-center gap-3"
      >
        <div className="px-4 py-1 rounded-full bg-slate-900 border border-amber-300/60 text-amber-200 text-xs sm:text-sm font-black shadow-lg">
          {lang === 'ar' ? '🎨 اختر اللون الجديد' : '🎨 Choose Next Color'}
        </div>

        <div className="relative w-56 h-56 sm:w-64 sm:h-64">
          <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-2xl">
            <circle cx="100" cy="100" r="95" fill="#FFFFFF" />
            {slices.map((s) => (
              <g
                key={s.color}
                role="button"
                tabIndex={0}
                aria-label={lang === 'ar' ? UNO_COLOR_PALETTE[s.color].labelAr : UNO_COLOR_PALETTE[s.color].labelEn}
                data-testid={`uno-pick-${s.color}`}
                onClick={() => onSelect(s.color)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(s.color);
                  }
                }}
                className={`cursor-pointer transition-all duration-150 ${s.hover} outline-none`}
              >
                <path d={s.path} fill={s.fill} stroke="#FFFFFF" strokeWidth="5" />
                <text
                  x={s.labelX}
                  y={s.labelY}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="14"
                  fontWeight="900"
                  style={{ pointerEvents: 'none', textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}
                >
                  {lang === 'ar' ? UNO_COLOR_PALETTE[s.color].labelAr : UNO_COLOR_PALETTE[s.color].labelEn}
                </text>
              </g>
            ))}
            {/* Center Wild Hub */}
            <circle cx="100" cy="100" r="24" fill="#0F172A" stroke="#FFFFFF" strokeWidth="4" />
            <text
              x="100"
              y="105"
              textAnchor="middle"
              fill="#FACC15"
              fontSize="13"
              fontWeight="900"
              fontStyle="italic"
              style={{ pointerEvents: 'none' }}
            >
              UNO
            </text>
          </svg>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-1.5 rounded-full bg-slate-900/90 border border-white/20 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
        </button>
      </div>
    </div>
  );
};
