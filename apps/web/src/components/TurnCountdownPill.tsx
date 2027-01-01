import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import type { Lang } from '../i18n';

interface TurnCountdownPillProps {
  deadline?: number | null;
  lang: Lang;
  darkSurface?: boolean;
}

/** Lightweight 250ms live Anti-AFK turn countdown pill for online card & board matches */
export const TurnCountdownPill: React.FC<TurnCountdownPillProps> = ({
  deadline = null,
  lang,
  darkSurface = true,
}) => {
  const [secLeft, setSecLeft] = useState<number | null>(() =>
    deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : null,
  );

  useEffect(() => {
    if (!deadline) {
      setSecLeft(null);
      return;
    }
    const tick = () => {
      setSecLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [deadline]);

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
