import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import type { Lang } from '../i18n';

interface TurnCountdownPillProps {
  deadline?: number | null;
  serverClockOffsetMs?: number;
  active?: boolean;
  lang: Lang;
  darkSurface?: boolean;
}

/** Server-clock-synced 250ms live Anti-AFK / turn countdown pill */
export const TurnCountdownPill: React.FC<TurnCountdownPillProps> = ({
  deadline = null,
  serverClockOffsetMs = 0,
  active = true,
  lang,
  darkSurface = true,
}) => {
  const computeSec = (dl: number | null | undefined, offset: number): number | null => {
    if (!dl || !active) return null;
    const now = Date.now() + offset;
    return Math.max(0, Math.ceil((dl - now) / 1000));
  };

  const [secLeft, setSecLeft] = useState<number | null>(() =>
    computeSec(deadline, serverClockOffsetMs),
  );

  useEffect(() => {
    if (!deadline || !active) {
      setSecLeft(null);
      return;
    }
    const tick = () => {
      const next = computeSec(deadline, serverClockOffsetMs);
      setSecLeft((prev) => (prev === next ? prev : next));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [deadline, serverClockOffsetMs, active]);

  if (secLeft === null) return null;

  const urgent = secLeft <= 5;
  return (
    <span
      data-testid="turn-countdown-pill"
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums border shadow-sm transition-colors ${
        urgent
          ? 'bg-rose-600 text-white border-rose-200 animate-pulse'
          : darkSurface
            ? 'bg-black/45 text-amber-200 border-amber-300/45'
            : 'bg-amber-100 text-amber-900 border-amber-300'
      }`}
      title={lang === 'ar' ? 'مؤقت الدور التلقائي' : 'Auto-play turn timer'}
    >
      <Timer className="h-3 w-3" />
      <span>{secLeft}s</span>
    </span>
  );
};
