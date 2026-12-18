import React from 'react';
import { Volume2, VolumeX, BookOpen, Presentation, Grid3X3, Languages } from 'lucide-react';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface NotebookShellProps {
  lang: Lang;
  theme: BoardTheme;
  muted: boolean;
  onToggleLang: () => void;
  onChangeTheme: (theme: BoardTheme) => void;
  onToggleMute: () => void;
  children: React.ReactNode;
}

export const NotebookShell: React.FC<NotebookShellProps> = ({
  lang,
  theme,
  muted,
  onToggleLang,
  onChangeTheme,
  onToggleMute,
  children,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const deskClass =
    theme === 'notebook'
      ? 'desk-notebook'
      : theme === 'chalkboard'
        ? 'desk-chalkboard'
        : 'desk-graph';

  const sheetClass =
    theme === 'notebook'
      ? `sheet-notebook ${lang === 'ar' ? 'margin-rule-rtl' : 'margin-rule-ltr'}`
      : theme === 'chalkboard'
        ? 'sheet-chalkboard'
        : 'sheet-graph';

  const btnBase = isChalk
    ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
    : 'border-slate-300/90 bg-white/80 text-slate-700 hover:bg-white';

  const activeThemeBtn = isChalk
    ? 'border-amber-300 bg-amber-300/20 text-amber-200'
    : 'border-blue-600 bg-blue-50 text-blue-700';

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`min-h-dvh w-full px-2 py-4 sm:px-4 sm:py-6 flex flex-col items-center justify-start transition-colors duration-300 ${deskClass}`}
    >
      <div className="relative w-full max-w-[760px] pt-3">
        {/* Realistic blue spiral wire coils for Notebook theme */}
        {theme === 'notebook' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-5 right-5 z-20 flex items-center justify-between px-1"
          >
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center">
                <div className="spiral-ring" />
                <div className="-mt-2.5 h-2.5 w-2.5 rounded-full bg-slate-800/35" />
              </div>
            ))}
          </div>
        )}

        <main
          className={`relative rounded-2xl px-4 pb-6 pt-7 sm:px-8 sm:pb-8 sm:pt-9 transition-all duration-300 ${sheetClass}`}
        >
          {/* Header */}
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-3.5 border-current/15">
            <div>
              <h1
                className={`text-2xl sm:text-3xl font-bold tracking-tight leading-tight ${
                  lang === 'ar' ? 'font-hand-ar' : 'font-hand-en text-3xl sm:text-4xl'
                } ${isChalk ? 'text-amber-100' : 'text-slate-900'}`}
              >
                {t.appTitle}
              </h1>
              <p className={`text-xs sm:text-sm ${isChalk ? 'text-emerald-100/75' : 'text-slate-500'}`}>
                {t.appSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Theme Switcher */}
              <div
                className={`inline-flex items-center rounded-lg border p-0.5 ${
                  isChalk ? 'border-white/20 bg-black/20' : 'border-slate-300/80 bg-slate-100/80'
                }`}
              >
                <button
                  type="button"
                  title={t.themeNotebook}
                  onClick={() => onChangeTheme('notebook')}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                    theme === 'notebook' ? activeThemeBtn : isChalk ? 'text-white/75' : 'text-slate-600'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.themeNotebook}</span>
                </button>
                <button
                  type="button"
                  title={t.themeChalkboard}
                  onClick={() => onChangeTheme('chalkboard')}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                    theme === 'chalkboard' ? activeThemeBtn : isChalk ? 'text-white/75' : 'text-slate-600'
                  }`}
                >
                  <Presentation className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.themeChalkboard}</span>
                </button>
                <button
                  type="button"
                  title={t.themeGraph}
                  onClick={() => onChangeTheme('graph')}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                    theme === 'graph' ? activeThemeBtn : isChalk ? 'text-white/75' : 'text-slate-600'
                  }`}
                >
                  <Grid3X3 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.themeGraph}</span>
                </button>
              </div>

              {/* Sound toggle */}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label="Toggle sound"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${btnBase}`}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              {/* Language toggle */}
              <button
                type="button"
                onClick={onToggleLang}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${btnBase}`}
              >
                <Languages className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'EN' : 'عربي'}
              </button>
            </div>
          </header>

          {children}
        </main>
      </div>
    </div>
  );
};
