import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { PEN_COLORS } from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';

interface WelcomeProfileModalProps {
  initialColor: string;
  theme: BoardTheme;
  lang: Lang;
  onComplete: (identity: { name: string; initial: string; color: string }) => void;
}

export const WelcomeProfileModal: React.FC<WelcomeProfileModalProps> = ({
  initialColor,
  theme,
  lang,
  onComplete,
}) => {
  const isChalk = theme === 'chalkboard';
  const [name, setName] = useState('');
  const [initial, setInitial] = useState('');
  const [color, setColor] = useState(initialColor || PEN_COLORS[0].hex);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const guestName = lang === 'ar' ? 'لاعب' : 'Player';
        onComplete({ name: guestName, initial: lang === 'ar' ? 'ل' : 'P', color });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lang, color, onComplete]);

  const previewSymbol =
    Array.from(initial.trim()).slice(0, 2).join('') ||
    (name.trim() ? Array.from(name.trim())[0] : '★');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError(lang === 'ar' ? 'يرجى كتابة اسمك أولاً' : 'Please enter your name first');
      return;
    }
    const cleanInitial =
      Array.from(initial.trim()).slice(0, 2).join('') || Array.from(cleanName)[0] || '★';
    onComplete({ name: cleanName, initial: cleanInitial, color });
  };

  const inputCls = isChalk
    ? 'border-white/20 bg-black/35 text-white placeholder:text-white/40 focus:border-amber-300'
    : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-600';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'بطاقة اللاعب' : 'Player Card'}
      data-testid="welcome-profile-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className={`animate-modal-in w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-4 ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-200 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        {/* Header + Live Avatar Preview */}
        <div className="flex items-center gap-3">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-extrabold text-white shadow-md font-hand-ar"
            style={{ backgroundColor: color }}
          >
            {previewSymbol}
          </span>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold flex items-center gap-1.5">
              <span>{lang === 'ar' ? 'بطاقة اللاعب' : 'Player Card'}</span>
            </h2>
            <p className="text-xs opacity-75">
              {lang === 'ar'
                ? 'اختر اسمك ورمزك أو ادخل مباشرة كضيف'
                : 'Pick your name & symbol, or jump straight in as a guest'}
            </p>
          </div>
        </div>

        {/* Name + Symbol on one clean compact row */}
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label htmlFor="welcome-name-field" className="mb-1 block text-[11px] font-bold opacity-80">
              {lang === 'ar' ? 'اسمك' : 'Your Name'}
            </label>
            <input
              id="welcome-name-field"
              type="text"
              autoFocus
              maxLength={18}
              data-testid="welcome-name-input"
              value={name}
              placeholder={lang === 'ar' ? 'اكتب اسمك...' : 'Enter name...'}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold outline-none ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="welcome-initial-field" className="mb-1 block text-[11px] font-bold opacity-80">
              {lang === 'ar' ? 'الرمز' : 'Symbol'}
            </label>
            <input
              id="welcome-initial-field"
              type="text"
              maxLength={2}
              data-testid="welcome-initial-input"
              value={initial}
              placeholder={lang === 'ar' ? 'ع / M' : 'M'}
              onChange={(e) => setInitial(e.target.value)}
              className={`w-full rounded-xl border px-2 py-2 text-center text-base font-bold font-hand-ar outline-none ${inputCls}`}
            />
          </div>
        </div>

        {/* Compact Color Row (small & neat, never stretched!) */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-bold opacity-80">
            {lang === 'ar' ? 'لونك المفضّل' : 'Your Color'}
          </span>
          <div
            className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border px-2.5 py-1.5 ${
              isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-slate-50'
            }`}
          >
            {PEN_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={lang === 'ar' ? c.nameAr : c.nameEn}
                onClick={() => setColor(c.hex)}
                className={`h-6 w-6 rounded-full transition-transform cursor-pointer ${
                  color === c.hex
                    ? 'ring-2 ring-offset-2 ring-blue-500 scale-110'
                    : isChalk
                      ? 'ring-1 ring-white/35 opacity-90 hover:opacity-100'
                      : 'ring-1 ring-slate-900/15 opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="text-xs font-bold text-rose-500">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <button
            type="submit"
            data-testid="welcome-submit-btn"
            className="btn-game-primary flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>{lang === 'ar' ? 'حفظ والدخول للألعاب' : 'Save & Enter'}</span>
          </button>

          <button
            type="button"
            data-testid="welcome-skip-guest-btn"
            onClick={() => {
              const guestNum = Math.floor(100 + Math.random() * 899);
              onComplete({
                name: lang === 'ar' ? `ضيف ${guestNum}` : `Guest ${guestNum}`,
                initial: lang === 'ar' ? 'ض' : 'G',
                color,
              });
            }}
            className={`w-full rounded-xl py-2 text-xs font-medium transition cursor-pointer ${
              isChalk
                ? 'text-slate-300 hover:bg-white/10'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            {lang === 'ar' ? 'تخطي والدخول السريع كضيف' : 'Skip & browse as guest'}
          </button>
        </div>
      </form>
    </div>
  );
};
