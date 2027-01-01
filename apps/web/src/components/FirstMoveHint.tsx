import React, { useEffect, useState } from 'react';
import { Lightbulb, X } from 'lucide-react';
import type { Lang } from '../i18n';

interface FirstMoveHintProps {
  gameKey: 'rummy51' | 'ludo' | 'ultimate-xo';
  moveCount: number;
  textAr: string;
  textEn: string;
  lang: Lang;
  darkSurface?: boolean;
}

function readSeen(key: string): boolean {
  try {
    return localStorage.getItem(`dots_seen_hint_${key}`) === '1';
  } catch {
    return false;
  }
}

function writeSeen(key: string) {
  try {
    localStorage.setItem(`dots_seen_hint_${key}`, '1');
  } catch {
    // ignore storage quota errors
  }
}

/** One-time calm beginner tip shown only before the player's very first move in a game */
export const FirstMoveHint: React.FC<FirstMoveHintProps> = ({
  gameKey,
  moveCount,
  textAr,
  textEn,
  lang,
  darkSurface = false,
}) => {
  const [dismissed, setDismissed] = useState<boolean>(() => readSeen(gameKey));

  useEffect(() => {
    if (!dismissed && moveCount > 0) {
      writeSeen(gameKey);
      setDismissed(true);
    }
  }, [dismissed, gameKey, moveCount]);

  if (dismissed || moveCount > 0) return null;

  return (
    <div
      role="status"
      data-testid={`first-move-hint-${gameKey}`}
      className={`w-full max-w-[540px] mx-auto flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
        darkSurface
          ? 'border-amber-300/35 bg-black/45 text-amber-100'
          : 'border-amber-300/70 bg-amber-50/95 text-amber-950'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Lightbulb className="w-4 h-4 shrink-0 text-amber-500" />
        <span className="leading-snug">{lang === 'ar' ? textAr : textEn}</span>
      </div>
      <button
        type="button"
        aria-label={lang === 'ar' ? 'إخفاء التلميح' : 'Dismiss tip'}
        onClick={() => {
          writeSeen(gameKey);
          setDismissed(true);
        }}
        className={`shrink-0 rounded-lg p-1 transition cursor-pointer ${
          darkSurface ? 'hover:bg-white/10 text-amber-200' : 'hover:bg-amber-200/60 text-amber-800'
        }`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
