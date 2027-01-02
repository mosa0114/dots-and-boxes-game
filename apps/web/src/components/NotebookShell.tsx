import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  BookOpen,
  Presentation,
  Grid3X3,
  Languages,
  Hash,
  LayoutGrid,
  Crown,
  ChevronDown,
  Check,
  Award,
  Dices,
  Layers,
  Spade,
  HelpCircle,
  Maximize2,
  Minimize2,
  Scale,
  ArrowRight,
  ArrowLeft,
  Download,
} from 'lucide-react';
import type { GameType } from '@dots/engine';
import type { ArenaSkinId } from '../guestProfile';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';

interface NotebookShellProps {
  lang: Lang;
  theme: BoardTheme;
  arenaSkin?: ArenaSkinId;
  muted: boolean;
  activeGame: GameType;
  isHubView?: boolean;
  inActiveMatch?: boolean;
  disableGameSwitch?: boolean;
  disableTwoPlayerGames?: boolean;
  badgesCount?: number;
  onChangeGame: (game: GameType) => void;
  onOpenProfile?: () => void;
  onOpenRules?: () => void;
  onOpenLegal?: () => void;
  onInstallApp?: () => void;
  showInstallBtn?: boolean;
  onExitMatch?: () => void;
  onToggleLang: () => void;
  onChangeTheme: (theme: BoardTheme) => void;
  onToggleMute: () => void;
  children: React.ReactNode;
}

export const NotebookShell: React.FC<NotebookShellProps> = ({
  lang,
  theme,
  arenaSkin = 'default',
  muted,
  activeGame,
  isHubView = false,
  inActiveMatch = false,
  disableGameSwitch = false,
  disableTwoPlayerGames = false,
  badgesCount = 0,
  onChangeGame,
  onOpenProfile,
  onOpenRules,
  onOpenLegal,
  onInstallApp,
  showInstallBtn = false,
  onExitMatch,
  onToggleLang,
  onChangeTheme,
  onToggleMute,
  children,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setFocusMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleScreenFocus = async () => {
    const next = !focusMode;
    setFocusMode(next);
    try {
      if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Focus CSS layout still applies cleanly on browsers without Fullscreen API (e.g. iOS Safari)
    }
  };

  useEffect(() => {
    if (!libraryOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setLibraryOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLibraryOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [libraryOpen]);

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

  const boardGamesCatalog = [
    {
      id: 'dots' as const,
      label: t.gameTabDots,
      desc: t.gameCardDotsDesc,
      icon: LayoutGrid,
      disabled: disableGameSwitch,
    },
    {
      id: 'xo' as const,
      label: t.gameTabXO,
      desc: t.gameCardXODesc,
      icon: Hash,
      disabled: disableGameSwitch || disableTwoPlayerGames,
    },
    {
      id: 'chess' as const,
      label: t.gameTabChess,
      desc: t.gameCardChessDesc,
      icon: Crown,
      disabled: disableGameSwitch || disableTwoPlayerGames,
    },
    {
      id: 'snakes' as const,
      label: t.gameTabSnakes,
      desc: t.gameCardSnakesDesc,
      icon: Dices,
      disabled: disableGameSwitch,
    },
    {
      id: 'ludo' as const,
      label: t.gameTabLudo,
      desc: t.gameCardLudoDesc,
      icon: Dices,
      disabled: disableGameSwitch,
    },
  ];

  const cardGamesCatalog = [
    {
      id: 'uno' as const,
      label: t.gameTabUno,
      desc: t.gameCardUnoDesc,
      icon: Layers,
      disabled: disableGameSwitch,
    },
    {
      id: 'rummy51' as const,
      label: t.gameTabRummy51,
      desc: t.gameCardRummy51Desc,
      icon: Spade,
      disabled: disableGameSwitch,
    },
  ];

  const gamesCatalog = [...boardGamesCatalog, ...cardGamesCatalog];
  const activeEntry = gamesCatalog.find((g) => g.id === activeGame) ?? gamesCatalog[0];
  const ActiveIcon = activeEntry.icon;

  // Full-bleed immersive card room for UNO & Rummy 51 (eliminates double-nested notebook paper border!)
  const isImmersiveCardMatch = inActiveMatch && (activeGame === 'uno' || activeGame === 'rummy51');
  const immersiveBg =
    arenaSkin === 'midnight_velvet'
      ? 'arena-shell-midnight text-white'
      : arenaSkin === 'mahogany_club'
        ? 'arena-shell-mahogany text-white'
        : activeGame === 'uno'
          ? 'arena-shell-uno text-white'
          : 'arena-shell-rummy text-white';
  const matchBtnCls = isImmersiveCardMatch
    ? 'border-white/20 bg-black/30 text-white hover:bg-black/50'
    : btnBase;

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      data-theme={theme}
      data-focus-mode={focusMode ? 'true' : 'false'}
      className={`min-h-dvh w-full safe-viewport-pad ${
        isImmersiveCardMatch
          ? 'px-1.5 py-1.5 sm:px-4 sm:py-3'
          : focusMode
            ? 'sm:px-2 sm:py-2'
            : 'sm:px-4 sm:py-5'
      } flex flex-col items-center justify-start transition-colors duration-200 ${
        isImmersiveCardMatch ? immersiveBg : deskClass
      }`}
    >
      <div
        className={`relative w-full ${
          isImmersiveCardMatch
            ? 'max-w-[980px] flex-1 flex flex-col pt-0'
            : focusMode
              ? 'max-w-[1040px] pt-0'
              : 'max-w-[860px] pt-2.5 sm:pt-3'
        }`}
      >
        {/* Realistic blue spiral wire coils for Notebook theme (hidden during active match / Focus Mode for clean game framing) */}
        {theme === 'notebook' && !focusMode && !inActiveMatch && (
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
          className={`relative ${
            isImmersiveCardMatch
              ? 'flex-1 flex flex-col px-1 pb-2 pt-0.5 sm:px-2 sm:pb-3'
              : `rounded-2xl ${
                  focusMode || inActiveMatch
                    ? 'px-3 pb-4 pt-3 sm:px-6 sm:pb-5 sm:pt-4'
                    : 'px-3 pb-5 pt-9 sm:px-7 sm:pb-7 sm:pt-10'
                } ${sheetClass}`
          }`}
        >
          {/* IN-GAME COMPACT COMPETITOR HUD BAR (Plato / Lichess / Jawaker / Mattel UNO Style) */}
          {inActiveMatch ? (
            <header
              data-testid="match-top-bar"
              className={`mb-2 flex items-center justify-between gap-2 ${
                isImmersiveCardMatch
                  ? 'pb-1.5 border-b border-white/15'
                  : 'mb-3 pb-2.5 border-b border-current/15'
              }`}
            >
              <button
                type="button"
                data-testid="match-exit-btn"
                onClick={onExitMatch}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-extrabold transition cursor-pointer ${matchBtnCls}`}
              >
                {lang === 'ar' ? (
                  <ArrowRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowLeft className="h-3.5 w-3.5" />
                )}
                <span>{lang === 'ar' ? 'خروج' : 'Exit'}</span>
              </button>

              <div className="flex items-center gap-1.5 min-w-0">
                <ActiveIcon
                  className={`h-4 w-4 shrink-0 ${
                    isImmersiveCardMatch || isChalk ? 'text-amber-300' : 'text-blue-600'
                  }`}
                />
                <h1 className="truncate text-sm sm:text-base font-extrabold">
                  {activeEntry.label}
                </h1>
              </div>

              <div className="flex items-center gap-1.5">
                {onOpenRules && (
                  <button
                    type="button"
                    data-testid="open-rules-btn"
                    onClick={onOpenRules}
                    aria-label={lang === 'ar' ? 'القوانين والقواعد' : 'Game Rules & Laws'}
                    title={lang === 'ar' ? 'القوانين والقواعد' : 'Game Rules & Laws'}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${matchBtnCls}`}
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  data-testid="toggle-fullscreen-btn"
                  onClick={handleToggleScreenFocus}
                  aria-label={focusMode ? 'Exit Focus Screen' : 'Focus / Fullscreen'}
                  title={focusMode ? 'Exit Focus Screen' : 'Focus / Fullscreen'}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${
                    focusMode ? activeThemeBtn : matchBtnCls
                  }`}
                >
                  {focusMode ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label="Toggle sound"
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${matchBtnCls}`}
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </header>
          ) : (
          /* OUT-OF-GAME BRANDED HEADER (Hub / Setup / Lobby) */
          <header className="mb-4 pb-3 space-y-2.5 border-b border-current/15">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Title */}
              <div>
                <h1
                  className={`text-2xl sm:text-3xl font-bold tracking-tight leading-normal pb-0.5 ${
                    lang === 'ar' ? 'font-hand-ar' : 'font-hand-en text-3xl sm:text-4xl'
                  } ${isChalk ? 'text-amber-100' : 'text-slate-900'}`}
                >
                  {isHubView
                    ? lang === 'ar'
                      ? 'ألعاب الدفتر والقلم'
                      : 'Pen & Paper Arcade'
                    : activeGame === 'chess'
                      ? t.chessTitle
                      : activeGame === 'xo'
                        ? t.xoTitle
                        : activeGame === 'snakes'
                          ? t.snakesTitle
                          : activeGame === 'ludo'
                            ? t.ludoTitle
                            : activeGame === 'uno'
                              ? t.unoTitle
                              : activeGame === 'rummy51'
                                ? t.rummy51Title
                                : t.appTitle}
                </h1>
                {isHubView && (
                  <p
                    className={`mt-0.5 text-xs ${
                      isChalk ? 'text-emerald-100/75' : 'text-slate-500'
                    }`}
                  >
                    {lang === 'ar'
                      ? '7 ألعاب لوح وورق • أونلاين وأوفلاين'
                      : '7 Board & Card Games • Online & Offline'}
                  </p>
                )}
              </div>

              {/* Scalable Corner Game Library Dropdown */}
              <div ref={menuRef} className="relative" data-testid="corner-game-switcher">
                <button
                  type="button"
                  data-testid="game-library-btn"
                  disabled={disableGameSwitch}
                  onClick={() => setLibraryOpen((o) => !o)}
                  className={`micro-squash inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-extrabold shadow-xs transition disabled:opacity-60 cursor-pointer ${
                    isChalk
                      ? 'border-amber-300/60 bg-amber-300/20 text-amber-100 hover:bg-amber-300/30'
                      : 'border-blue-300 bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {isHubView ? <LayoutGrid className="h-4 w-4" /> : <ActiveIcon className="h-4 w-4" />}
                  <span>{isHubView ? t.gameLibraryLabel : activeEntry.label}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${libraryOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {libraryOpen && (
                  <div
                    data-testid="game-library-menu"
                    className={`popover-from-trigger absolute end-0 top-full z-40 mt-2 w-72 sm:w-80 max-h-[72dvh] overflow-y-auto rounded-2xl border p-2 shadow-2xl space-y-1 ${
                      isChalk
                        ? 'border-amber-200/30 bg-[#182b24] text-white'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  >
                    {[
                      { heading: t.gameCategoryBoard, items: boardGamesCatalog },
                      { heading: t.gameCategoryCards, items: cardGamesCatalog },
                    ].map((section) => (
                      <div key={section.heading} className="space-y-1 pb-1">
                        <div className="px-2.5 py-1 text-[11px] font-extrabold opacity-65">
                          {section.heading}
                        </div>
                        {section.items.map((g) => {
                          const Icon = g.icon;
                          const isActive = activeGame === g.id;
                          return (
                            <button
                              key={g.id}
                              type="button"
                              data-testid={`switch-game-${g.id}`}
                              disabled={g.disabled}
                              onClick={() => {
                                onChangeGame(g.id);
                                setLibraryOpen(false);
                              }}
                              className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-start transition disabled:opacity-45 ${
                                isActive
                                  ? isChalk
                                    ? 'border-amber-300 bg-amber-300/15'
                                    : 'border-blue-500 bg-blue-50'
                                  : isChalk
                                    ? 'border-transparent hover:bg-white/10'
                                    : 'border-transparent hover:bg-slate-50'
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                  isActive
                                    ? isChalk
                                      ? 'bg-amber-300 text-slate-950'
                                      : 'bg-blue-600 text-white'
                                    : isChalk
                                      ? 'bg-white/10 text-amber-200'
                                      : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1 text-xs sm:text-sm font-extrabold">
                                  <span>{g.label}</span>
                                  {isActive && (
                                    <Check
                                      className={`h-4 w-4 ${
                                        isChalk ? 'text-amber-300' : 'text-blue-600'
                                      }`}
                                    />
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] leading-snug opacity-75">{g.desc}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Secondary Controls Row: Profile + Install + Theme + Sound + Language */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {onOpenProfile && (
                  <button
                    type="button"
                    data-testid="open-profile-btn"
                    onClick={onOpenProfile}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition cursor-pointer ${btnBase}`}
                  >
                    <Award className={`h-3.5 w-3.5 ${isChalk ? 'text-amber-300' : 'text-amber-600'}`} />
                    <span>{t.profileTitle}</span>
                    {badgesCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 text-[10px] font-extrabold ${
                          isChalk
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {badgesCount}
                      </span>
                    )}
                  </button>
                )}

                {showInstallBtn && onInstallApp && (
                  <button
                    type="button"
                    data-testid="install-app-btn"
                    onClick={onInstallApp}
                    aria-label={lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}
                    title={lang === 'ar' ? 'تثبيت التطبيق على جهازك' : 'Install App'}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-extrabold transition cursor-pointer ${
                      isChalk
                        ? 'border-emerald-300/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>{lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  className={`inline-flex items-center rounded-lg border p-0.5 ${
                    isChalk
                      ? 'border-white/20 bg-black/20'
                      : 'border-slate-300/80 bg-slate-100/80'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={t.themeNotebook}
                    title={t.themeNotebook}
                    onClick={() => onChangeTheme('notebook')}
                    className={`flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                      theme === 'notebook'
                        ? activeThemeBtn
                        : isChalk
                          ? 'text-white/75'
                          : 'text-slate-600'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.themeNotebook}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={t.themeChalkboard}
                    title={t.themeChalkboard}
                    onClick={() => onChangeTheme('chalkboard')}
                    className={`flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                      theme === 'chalkboard'
                        ? activeThemeBtn
                        : isChalk
                          ? 'text-white/75'
                          : 'text-slate-600'
                    }`}
                  >
                    <Presentation className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.themeChalkboard}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={t.themeGraph}
                    title={t.themeGraph}
                    onClick={() => onChangeTheme('graph')}
                    className={`flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                      theme === 'graph'
                        ? activeThemeBtn
                        : isChalk
                          ? 'text-white/75'
                          : 'text-slate-600'
                    }`}
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.themeGraph}</span>
                  </button>
                </div>

                {onOpenRules && (
                  <button
                    type="button"
                    data-testid="open-rules-btn"
                    onClick={onOpenRules}
                    aria-label={lang === 'ar' ? 'القوانين والقواعد' : 'Game Rules & Laws'}
                    title={lang === 'ar' ? 'القوانين والقواعد' : 'Game Rules & Laws'}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition cursor-pointer ${btnBase}`}
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  data-testid="toggle-fullscreen-btn"
                  onClick={handleToggleScreenFocus}
                  aria-label={
                    focusMode
                      ? lang === 'ar'
                        ? 'إنهاء ملء الشاشة'
                        : 'Exit Focus Screen'
                      : lang === 'ar'
                        ? 'توسيع / ملء الشاشة'
                        : 'Focus / Fullscreen'
                  }
                  title={
                    focusMode
                      ? lang === 'ar'
                        ? 'إنهاء ملء الشاشة'
                        : 'Exit Focus Screen'
                      : lang === 'ar'
                        ? 'توسيع / ملء الشاشة'
                        : 'Focus / Fullscreen'
                  }
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition cursor-pointer ${
                    focusMode ? activeThemeBtn : btnBase
                  }`}
                >
                  {focusMode ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={lang === 'ar' ? 'تبديل الصوت' : 'Toggle sound'}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${btnBase}`}
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={onToggleLang}
                  className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${btnBase}`}
                >
                  <Languages className="h-3.5 w-3.5" />
                  {lang === 'ar' ? 'EN' : 'عربي'}
                </button>
              </div>
            </div>
          </header>
          )}

          {children}

          {/* Clean Legal & Fair-Play Footer (shown outside active matches so game boards stay pure) */}
          {onOpenLegal && !focusMode && !inActiveMatch && (
            <footer className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t pt-3 border-current/10 text-[11px] font-semibold opacity-70">
              <button
                type="button"
                data-testid="open-legal-footer-btn"
                onClick={onOpenLegal}
                className="inline-flex items-center gap-1.5 hover:opacity-100 hover:underline cursor-pointer"
              >
                <Scale className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'الشروط والأحكام • سياسة الخصوصية • قوانين اللعب العادل و ELO'
                    : 'Terms of Use • Privacy Policy • Fair Play & ELO Laws'}
                </span>
              </button>
            </footer>
          )}
        </main>
      </div>
    </div>
  );
};
