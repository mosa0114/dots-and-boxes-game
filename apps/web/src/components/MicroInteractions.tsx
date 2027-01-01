import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

/* ───────────────────────────────────────────────────────────────────────────
 * 1. SquashSwitch — "دائرة المفتاح بتطول وهي بتتحرك"
 *    Circular thumb elongates horizontally during travel and snaps back round.
 * ─────────────────────────────────────────────────────────────────────────── */
interface SquashSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  testId?: string;
  accent?: 'blue' | 'emerald' | 'amber';
}

export const SquashSwitch: React.FC<SquashSwitchProps> = ({
  checked,
  onChange,
  label,
  testId,
  accent = 'blue',
}) => {
  const [stretching, setStretching] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const trigger = () => {
    setStretching(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setStretching(false), 210);
    onChange(!checked);
  };

  const trackActive =
    accent === 'emerald'
      ? 'bg-emerald-600'
      : accent === 'amber'
        ? 'bg-amber-500'
        : 'bg-blue-600';

  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-bold leading-snug select-none">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        data-testid={testId}
        onClick={trigger}
        dir="ltr"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-500 ${
          checked ? trackActive : 'bg-slate-400/50'
        }`}
      >
        <span
          className={`block h-5 rounded-full bg-white shadow-sm transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
            stretching ? 'w-7' : 'w-5'
          }`}
          style={{
            transform: checked
              ? `translateX(${stretching ? 12 : 20}px)`
              : 'translateX(0px)',
          }}
        />
      </button>
    </div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * 2. HoldToConfirmButton — "هذا ما بيتنفذ إلا إذا ضليت ضاغط"
 *    Requires holding press for `durationMs` (default 650ms) so destructive
 *    actions never fire accidentally.
 * ─────────────────────────────────────────────────────────────────────────── */
interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  label: string;
  holdingLabel?: string;
  hintLabel?: string;
  durationMs?: number;
  className?: string;
  testId?: string;
  icon?: React.ReactNode;
}

export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  label,
  holdingLabel,
  hintLabel,
  durationMs = 650,
  className = '',
  testId,
  icon,
}) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [shortTapHint, setShortTapHint] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const completedRef = useRef(false);

  const stopHold = (cancelled: boolean) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const elapsed = Date.now() - startRef.current;
    setHolding(false);
    setProgress(0);
    if (cancelled && !completedRef.current && elapsed > 0 && elapsed < durationMs) {
      setShortTapHint(true);
      window.setTimeout(() => setShortTapHint(false), 1400);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const beginHold = () => {
    if (holding) return;
    completedRef.current = false;
    setShortTapHint(false);
    setHolding(true);
    startRef.current = Date.now();

    const tick = () => {
      const pct = Math.min(1, (Date.now() - startRef.current) / durationMs);
      setProgress(pct);
      if (pct >= 1) {
        completedRef.current = true;
        stopHold(false);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try {
            navigator.vibrate(20);
          } catch {
            // ignore
          }
        }
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  return (
    <button
      type="button"
      data-testid={testId}
      data-holding={holding ? 'true' : 'false'}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        beginHold();
      }}
      onPointerUp={() => stopHold(true)}
      onPointerLeave={() => holding && stopHold(true)}
      onPointerCancel={() => holding && stopHold(true)}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          beginHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          stopHold(true);
        }
      }}
      className={`micro-squash relative overflow-hidden select-none touch-none ${className}`}
    >
      {/* Sweeping Fill Bar */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 start-0 bg-black/25 transition-none"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {icon}
        <span>
          {holding
            ? holdingLabel || label
            : shortTapHint && hintLabel
              ? hintLabel
              : label}
        </span>
      </span>
    </button>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * 3. MagneticButton — "جرب الماوس والزر بيجي لعندك"
 *    Subtle spring magnetic attraction toward cursor on desktop pointers,
 *    combined with tactile trigger squash on press.
 * ─────────────────────────────────────────────────────────────────────────── */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 7,
  className = '',
  style,
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    if (rest.disabled) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    setOffset({
      x: Math.max(-strength, Math.min(strength, relX * strength)),
      y: Math.max(-strength, Math.min(strength, relY * strength)),
    });
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    setOffset({ x: 0, y: 0 });
  };

  return (
    <button
      ref={ref}
      {...rest}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        ...style,
        transform:
          offset.x !== 0 || offset.y !== 0
            ? `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`
            : undefined,
      }}
      className={`micro-squash transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${className}`}
    >
      {children}
    </button>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * 4. ElasticTabs — "الخلفية بتتمدد وهي رايحة للتاب الثاني"
 *    Active pill background glides & elastically stretches between tabs.
 * ─────────────────────────────────────────────────────────────────────────── */
export interface ElasticTabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number;
  testId?: string;
}

interface ElasticTabsProps<T extends string> {
  items: ElasticTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  isChalk?: boolean;
  className?: string;
}

export function ElasticTabs<T extends string>({
  items,
  activeId,
  onChange,
  isChalk = false,
  className = '',
}: ElasticTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number; stretching: boolean }>({
    left: 0,
    width: 0,
    stretching: false,
  });
  const prevLeftRef = useRef<number | null>(null);

  const measure = (animateStretch: boolean) => {
    const container = containerRef.current;
    const target = btnRefs.current[activeId];
    if (!container || !target) return;
    const cRect = container.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const nextLeft = tRect.left - cRect.left;
    const nextWidth = tRect.width;

    if (animateStretch && prevLeftRef.current !== null && Math.abs(prevLeftRef.current - nextLeft) > 8) {
      // Stretch bridge toward destination, then snap cleanly to target width
      const bridgeLeft = Math.min(prevLeftRef.current, nextLeft);
      const bridgeWidth = Math.max(nextWidth, Math.abs(nextLeft - prevLeftRef.current) + nextWidth * 0.65);
      setPill({ left: bridgeLeft, width: bridgeWidth, stretching: true });
      window.setTimeout(() => {
        setPill({ left: nextLeft, width: nextWidth, stretching: false });
      }, 115);
    } else {
      setPill({ left: nextLeft, width: nextWidth, stretching: false });
    }
    prevLeftRef.current = nextLeft;
  };

  useLayoutEffect(() => {
    measure(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, items.length]);

  useEffect(() => {
    const onResize = () => measure(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  return (
    <div
      ref={containerRef}
      className={`relative grid rounded-xl p-1 ${
        isChalk ? 'bg-black/30 border border-white/10' : 'bg-slate-100/95 border border-slate-200/80'
      } ${className}`}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {/* Elastic Gliding Pill Background */}
      {pill.width > 0 && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1 bottom-1 rounded-lg transition-all duration-220 ease-[cubic-bezier(0.34,1.35,0.64,1)] ${
            isChalk
              ? 'bg-amber-400 shadow-md'
              : 'bg-white shadow-sm ring-1 ring-slate-200/80'
          }`}
          style={{
            left: `${pill.left}px`,
            width: `${pill.width}px`,
          }}
        />
      )}

      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            data-testid={item.testId}
            onClick={() => onChange(item.id)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-extrabold transition-colors cursor-pointer ${
              active
                ? isChalk
                  ? 'text-slate-950'
                  : 'text-blue-700'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.2 text-[10px] font-black text-white">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────────────────────────────────────────────────────────
 * 5. MorphProgressButton — "كبسة تحميل، الزر نفسه بيصير شريط"
 *    Button itself morphs seamlessly into an animated pill progress bar when busy!
 * ─────────────────────────────────────────────────────────────────────────── */
interface MorphProgressButtonProps {
  loading: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
  label: string;
  loadingLabel?: string;
  icon?: React.ReactNode;
  variant?: 'primary' | 'success';
  className?: string;
  testId?: string;
}

export const MorphProgressButton: React.FC<MorphProgressButtonProps> = ({
  loading,
  disabled = false,
  onClick,
  type = 'button',
  label,
  loadingLabel,
  icon,
  variant = 'primary',
  className = '',
  testId,
}) => {
  const baseVariant = variant === 'success' ? 'btn-game-success' : 'btn-game-primary';

  return (
    <div className={`w-full flex flex-col items-center justify-center ${className}`}>
      <button
        type={type}
        data-testid={testId}
        data-morph-loading={loading ? 'true' : 'false'}
        disabled={disabled || loading}
        onClick={onClick}
        className={`micro-squash relative overflow-hidden flex items-center justify-center gap-2 font-extrabold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer disabled:cursor-default ${
          loading
            ? 'h-4 w-[82%] rounded-full bg-blue-600/20 border border-blue-500/40 shadow-inner'
            : `${baseVariant} h-12 w-full rounded-xl px-5 text-sm sm:text-base disabled:opacity-45`
        }`}
      >
        {loading ? (
          <span
            aria-label={loadingLabel || 'Loading'}
            className="morph-progress-runner absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-blue-600"
          />
        ) : (
          <>
            {icon}
            <span>{label}</span>
          </>
        )}
      </button>
      {loading && loadingLabel && (
        <span className="mt-1.5 text-[11px] font-bold opacity-75 animate-pulse">
          {loadingLabel}
        </span>
      )}
    </div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * 6. VelocitySlider — "اسحب بسرعة والرقم اللي فوقه لحاله بيميل"
 *    Floating value pill above thumb tilts smoothly based on drag velocity!
 * ─────────────────────────────────────────────────────────────────────────── */
interface VelocitySliderProps {
  label: string;
  options: Array<{ value: number; label: string }>;
  selectedIndex: number;
  onChangeIndex: (idx: number) => void;
  isChalk?: boolean;
  testId?: string;
}

export const VelocitySlider: React.FC<VelocitySliderProps> = ({
  label,
  options,
  selectedIndex,
  onChangeIndex,
  isChalk = false,
  testId,
}) => {
  const [tiltDeg, setTiltDeg] = useState(0);
  const [dragging, setDragging] = useState(false);
  const lastXRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const maxIdx = Math.max(1, options.length - 1);
  const pct = (selectedIndex / maxIdx) * 100;
  const activeOption = options[selectedIndex] ?? options[0];

  const handlePointerMove = (e: React.PointerEvent<HTMLInputElement>) => {
    if (!dragging) return;
    const now = performance.now();
    if (lastXRef.current !== null && now - lastTimeRef.current > 8) {
      const vx = (e.clientX - lastXRef.current) / Math.max(10, now - lastTimeRef.current);
      const clamped = Math.max(-22, Math.min(22, vx * 16));
      setTiltDeg(clamped);
    }
    lastXRef.current = e.clientX;
    lastTimeRef.current = now;
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setTiltDeg(0), 140);
  };

  return (
    <div className="space-y-1.5 pt-2" dir="ltr">
      <div className="flex items-center justify-between text-xs font-bold" dir="auto">
        <span className="opacity-80">{label}</span>
        <span className="font-mono text-[11px] font-black text-blue-600 dark:text-amber-300">
          {activeOption?.label}
        </span>
      </div>
      <div className="relative pt-7 pb-1">
        {/* Velocity-Tilted Floating Pill above Thumb (edge-clamped so it never overflows card borders) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            left: `${pct}%`,
            transform: `translateX(${pct <= 5 ? '0%' : pct >= 95 ? '-100%' : '-50%'}) rotate(${tiltDeg.toFixed(1)}deg) scale(${dragging ? 1.12 : 1})`,
          }}
        >
          <span
            className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-black shadow-md whitespace-nowrap ${
              isChalk ? 'bg-amber-400 text-slate-950' : 'bg-blue-600 text-white'
            }`}
          >
            {activeOption?.label}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={maxIdx}
          step={1}
          value={selectedIndex}
          data-testid={testId}
          aria-label={label}
          onPointerDown={(e) => {
            setDragging(true);
            lastXRef.current = e.clientX;
            lastTimeRef.current = performance.now();
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={() => {
            setDragging(false);
            setTiltDeg(0);
          }}
          onPointerCancel={() => {
            setDragging(false);
            setTiltDeg(0);
          }}
          onChange={(e) => onChangeIndex(Number(e.target.value))}
          className="w-full h-2 rounded-full accent-blue-600 cursor-pointer"
        />
      </div>
    </div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * 7. MorphSearchAction — "الحدث نفسه بيصير مربع بحث"
 *    Compact action pill smoothly expands into a live Game Search + Room Code input!
 * ─────────────────────────────────────────────────────────────────────────── */
interface MorphSearchActionProps {
  value: string;
  onChange: (val: string) => void;
  onSubmitCode: () => void;
  canJoinCode: boolean;
  joinBusy?: boolean;
  placeholder: string;
  triggerLabel: string;
  joinLabel: string;
  isChalk?: boolean;
}

export const MorphSearchAction: React.FC<MorphSearchActionProps> = ({
  value,
  onChange,
  onSubmitCode,
  canJoinCode,
  joinBusy = false,
  placeholder,
  triggerLabel,
  joinLabel,
  isChalk = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (expanded) {
      inputRef.current?.focus();
    }
  }, [expanded]);

  const isOpen = expanded || value.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canJoinCode) onSubmitCode();
      }}
      data-testid="morph-search-bar"
      data-expanded={isOpen ? 'true' : 'false'}
      className={`flex items-center overflow-hidden rounded-xl border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen ? 'w-full sm:w-72 px-2 py-1 gap-1.5' : 'w-auto px-3 py-2 gap-1.5'
      } ${
        isChalk
          ? 'border-white/20 bg-black/35 text-white'
          : 'border-slate-300 bg-white text-slate-900 shadow-2xs'
      }`}
    >
      {!isOpen ? (
        <button
          type="button"
          data-testid="morph-search-trigger"
          onClick={() => setExpanded(true)}
          className="micro-squash inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer whitespace-nowrap"
        >
          <Search className="h-3.5 w-3.5 text-blue-500" />
          <span>{triggerLabel}</span>
        </button>
      ) : (
        <>
          <Search className="h-3.5 w-3.5 shrink-0 opacity-60" />
          <input
            ref={inputRef}
            type="text"
            data-testid="morph-search-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              if (!value.trim()) setExpanded(false);
            }}
            placeholder={placeholder}
            className="min-w-0 flex-1 bg-transparent py-1 text-xs font-bold outline-none placeholder:opacity-55"
          />
          {canJoinCode && (
            <button
              type="submit"
              disabled={joinBusy}
              className="btn-game-success shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
            >
              {joinBusy ? '...' : joinLabel}
            </button>
          )}
          <button
            type="button"
            aria-label="Close search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              setExpanded(false);
            }}
            className="rounded-md p-1 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </form>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * 8. ShimmerSkeleton — "لمعة التحميل بتظهر وبتكشف المحتوى"
 * ─────────────────────────────────────────────────────────────────────────── */
export const ShimmerListSkeleton: React.FC<{ rows?: number; isChalk?: boolean }> = ({
  rows = 4,
  isChalk = false,
}) => (
  <div className="space-y-2" aria-busy="true" data-testid="shimmer-skeleton">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className={`shimmer-sweep h-12 rounded-xl border ${
          isChalk ? 'border-white/10 bg-white/5' : 'border-slate-200/80 bg-slate-100'
        }`}
      />
    ))}
  </div>
);
