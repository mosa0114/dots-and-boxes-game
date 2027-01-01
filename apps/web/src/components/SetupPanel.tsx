import React, { useEffect, useRef, useState } from 'react';
import {
  Globe,
  Bot,
  Users,
  Play,
  LogIn,
  PlusCircle,
  Eye,
  ArrowRight,
  ArrowLeft,
  Pencil,
  SlidersHorizontal,
  ChevronDown,
  HelpCircle,
} from 'lucide-react';
import {
  CHESS_CLOCK_PRESETS,
  PEN_COLORS,
  PRESET_GRIDS,
  XO_MODE_PRESETS,
  type AIDifficulty,
  type ChessClockConfig,
  type ChessConfig,
  type GameConfig,
  type GameType,
  type GameVariant,
  type LudoConfig,
  type PlayerInfo,
  type Rummy51Config,
  type SnakesConfig,
  type UnoConfig,
  type XOConfig,
  type XOMode,
} from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import type { RoomSettings } from '../socket';
import type { TransportMode } from '../roomTransport';
import { normalizeRoomCode } from '../firebaseRoom';
import type { GuestProfile } from '../guestProfile';

export type SetupMode = 'online' | 'ai' | 'local';

interface SetupPanelProps {
  lang: Lang;
  theme: BoardTheme;
  activeGame: GameType;
  guestProfile: GuestProfile;
  initialRoomCode?: string;
  serverConnected: boolean;
  isBusy?: boolean;
  transportMode?: TransportMode;
  errorText?: string | null;
  canOfferSpectate?: boolean;
  onUpdateGuest: (patch: Partial<Pick<GuestProfile, 'name' | 'initial' | 'color'>>) => void;
  onClearGuest: () => void;
  onCreateOnlineRoom: (
    player: { guestId: string; name: string; initial: string; color: string },
    settings: RoomSettings,
  ) => void;
  onJoinOnlineRoom: (
    code: string,
    player: { guestId: string; name: string; initial: string; color: string },
  ) => void;
  onJoinAsSpectator?: (
    code: string,
    player: { guestId: string; name: string; color: string },
  ) => void;
  onPeekRoomGameType?: (code: string) => Promise<GameType | null>;
  onStartLocalOrAI: (config: GameConfig, seriesTargetWins: number | null) => void;
  onStartLocalOrAIXO: (config: XOConfig, seriesTargetWins: number | null) => void;
  onStartLocalOrAIChess: (config: ChessConfig, seriesTargetWins: number | null) => void;
  onStartLocalOrAISnakes: (config: SnakesConfig, seriesTargetWins: number | null) => void;
  onStartLocalOrAILudo: (config: LudoConfig, seriesTargetWins: number | null) => void;
  onStartLocalOrAIUno: (config: UnoConfig, seriesTargetWins: number | null) => void;
  onStartLocalOrAIRummy51: (config: Rummy51Config, seriesTargetWins: number | null) => void;
  onBackToHub?: () => void;
  onOpenProfileEdit?: () => void;
  onOpenRules?: () => void;
}

const BLITZ_OPTIONS: (number | null)[] = [null, 10, 15, 30];
const DOTS_TOTAL_CLOCK_OPTIONS: (number | null)[] = [null, 120, 180, 300];
const TOURNAMENT_OPTIONS: (number | null)[] = [null, 2, 3];

export const SetupPanel: React.FC<SetupPanelProps> = ({
  lang,
  theme,
  activeGame,
  guestProfile,
  initialRoomCode = '',
  serverConnected,
  isBusy = false,
  transportMode = 'socket',
  errorText,
  canOfferSpectate = false,
  onUpdateGuest,
  onClearGuest,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onJoinAsSpectator,
  onPeekRoomGameType,
  onStartLocalOrAI,
  onStartLocalOrAIXO,
  onStartLocalOrAIChess,
  onStartLocalOrAISnakes,
  onStartLocalOrAILudo,
  onStartLocalOrAIUno,
  onStartLocalOrAIRummy51,
  onBackToHub,
  onOpenProfileEdit,
  onOpenRules,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';
  const isXO = activeGame === 'xo';
  const isChess = activeGame === 'chess';
  const isDots = activeGame === 'dots';
  const isSnakes = activeGame === 'snakes';
  const isLudo = activeGame === 'ludo';
  const isUno = activeGame === 'uno';
  const isRummy51 = activeGame === 'rummy51';
  const supportsMultiplayer = isDots || isSnakes || isLudo || isUno || isRummy51;

  const [mode, setMode] = useState<SetupMode>(() => {
    if (initialRoomCode) return 'online';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'ai';
    return 'online';
  });
  const [onlineSubTab, setOnlineSubTab] = useState<'create' | 'join'>(() =>
    initialRoomCode ? 'join' : 'create',
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [xoMode, setXoMode] = useState<XOMode>('classic-3');

  // Guest profile fields — synced live with Welcome modal & ProfileModal edits
  const [myName, setMyName] = useState(guestProfile.name);
  const [myInitial, setMyInitial] = useState(guestProfile.initial);
  const [myColor, setMyColor] = useState<string>(guestProfile.color || PEN_COLORS[0].hex);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    setMyName(guestProfile.name);
    setMyInitial(guestProfile.initial);
    setMyColor(guestProfile.color || PEN_COLORS[0].hex);
  }, [guestProfile.name, guestProfile.initial, guestProfile.color]);

  // Room join code
  const [joinCode, setJoinCode] = useState(initialRoomCode);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode);
      setMode('online');
      setOnlineSubTab('join');
    }
  }, [initialRoomCode]);

  // Shared board settings
  const [boxRows, setBoxRows] = useState(4);
  const [boxCols, setBoxCols] = useState(4);
  const [variant, setVariant] = useState<GameVariant>('classic');
  const [blitzSeconds, setBlitzSeconds] = useState<number | null>(null);
  const [dotsTotalClockSec, setDotsTotalClockSec] = useState<number | null>(null);
  const [chessClock, setChessClock] = useState<ChessClockConfig | null>(null);
  const [seriesTargetWins, setSeriesTargetWins] = useState<number | null>(null);
  const [maxPlayers, setMaxPlayers] = useState(2);
  const [snakesExactFinish, setSnakesExactFinish] = useState(true);
  const [snakesTripleSixPenalty, setSnakesTripleSixPenalty] = useState(true);
  const [snakesExtraTurnOnSix, setSnakesExtraTurnOnSix] = useState(true);
  const [ludoQuickMode, setLudoQuickMode] = useState(true);
  const [unoAllowStacking, setUnoAllowStacking] = useState(true);

  // AI settings
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>('medium');
  const [aiBotCount, setAiBotCount] = useState(1);

  // Local Pass & Play players — empty names & symbols so every player enters their own
  const [localCount, setLocalCount] = useState(2);
  const [localPlayers, setLocalPlayers] = useState<
    { name: string; initial: string; color: string }[]
  >([
    { name: '', initial: '', color: PEN_COLORS[0].hex },
    { name: '', initial: '', color: PEN_COLORS[1].hex },
    { name: '', initial: '', color: PEN_COLORS[2].hex },
    { name: '', initial: '', color: PEN_COLORS[3].hex },
  ]);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const initialInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  const cardCls = isChalk
    ? 'border-white/15 bg-black/20'
    : 'border-slate-300/80 bg-white/75';
  const inputCls = isChalk
    ? 'border-white/20 bg-black/30 text-white placeholder:text-white/40 focus:border-amber-300'
    : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-600';
  const chipInactive = isChalk
    ? 'border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
    : 'border-slate-300 bg-white/80 text-slate-700 hover:bg-slate-50';
  const chipActive = isChalk
    ? 'border-amber-300 bg-amber-300/20 text-amber-100 font-bold'
    : 'border-blue-600 bg-blue-50 text-blue-800 font-bold';

  const validateSingleIdentity = (): { name: string; initial: string } | null => {
    const cleanName = myName.trim();
    const cleanInitial = Array.from(myInitial.trim()).slice(0, 2).join('');
    if (!cleanName) {
      setValidationError(t.valNameRequired);
      nameInputRef.current?.focus();
      return null;
    }
    if (isDots && !cleanInitial) {
      setValidationError(t.valInitialRequired);
      initialInputRef.current?.focus();
      return null;
    }
    const effectiveInitial = isDots
      ? cleanInitial
      : isChess
        ? '♔'
        : isXO
          ? cleanInitial || 'X'
          : cleanInitial || Array.from(cleanName)[0] || '★';
    setValidationError(null);
    onUpdateGuest({
      name: cleanName,
      ...(cleanInitial ? { initial: cleanInitial } : {}),
      color: myColor,
    });
    return { name: cleanName, initial: effectiveInitial };
  };

  const handleCreateRoom = () => {
    const id = validateSingleIdentity();
    if (!id) return;
    onCreateOnlineRoom(
      { guestId: guestProfile.guestId, name: id.name, initial: id.initial, color: myColor },
      {
        gameType: activeGame,
        xoMode,
        boxRows,
        boxCols,
        variant,
        blitzSeconds: isDots || isXO ? blitzSeconds : null,
        totalClockSeconds: isDots ? dotsTotalClockSec : null,
        chessClock: isChess ? chessClock : null,
        snakesExactFinish,
        snakesTripleSixPenalty,
        snakesExtraTurnOnSix,
        ludoQuickMode,
        unoAllowStacking,
        seriesTargetWins,
        maxPlayers: supportsMultiplayer ? maxPlayers : 2,
      },
    );
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = myName.trim();
    const cleanInitial = Array.from(myInitial.trim()).slice(0, 2).join('');
    if (!cleanName) {
      setValidationError(t.valNameRequired);
      nameInputRef.current?.focus();
      return;
    }
    const cleanedCode = normalizeRoomCode(joinCode);
    if (!cleanedCode || cleanedCode.length < 4) {
      setValidationError(t.valCodeRequired);
      codeInputRef.current?.focus();
      return;
    }

    // If user is on the default Dots tab with an empty box symbol, peek the target room:
    // allow joining Chess or X-O rooms directly by code without demanding a box symbol!
    let effectiveInitial = cleanInitial;
    if (isDots && !cleanInitial) {
      const targetGame = onPeekRoomGameType ? await onPeekRoomGameType(cleanedCode) : null;
      if (targetGame === 'chess') {
        effectiveInitial = '♚';
      } else if (targetGame === 'xo') {
        effectiveInitial = 'O';
      } else if (
        targetGame === 'snakes' ||
        targetGame === 'ludo' ||
        targetGame === 'uno' ||
        targetGame === 'rummy51'
      ) {
        effectiveInitial = Array.from(cleanName)[0] || '★';
      } else {
        setValidationError(t.valInitialRequired);
        initialInputRef.current?.focus();
        return;
      }
    } else if (!cleanInitial) {
      effectiveInitial = isChess ? '♚' : isXO ? 'O' : Array.from(cleanName)[0] || '★';
    }

    setValidationError(null);
    onUpdateGuest({
      name: cleanName,
      ...(cleanInitial ? { initial: cleanInitial } : {}),
      color: myColor,
    });
    setJoinCode(cleanedCode);
    onJoinOnlineRoom(cleanedCode, {
      guestId: guestProfile.guestId,
      name: cleanName,
      initial: effectiveInitial,
      color: myColor,
    });
  };

  const handleStartAI = () => {
    const id = validateSingleIdentity();
    if (!id) return;
    const aiColor = PEN_COLORS.find((c) => c.hex !== myColor)?.hex ?? PEN_COLORS[1].hex;

    if (isSnakes || isLudo || isUno || isRummy51) {
      const botPalette = PEN_COLORS.filter((c) => c.hex !== myColor);
      const botCount = Math.min(3, Math.max(1, aiBotCount));
      const players: PlayerInfo[] = [
        { id: 'human', name: id.name, initial: Array.from(id.name)[0] || '★', color: myColor },
      ];
      for (let i = 0; i < botCount; i++) {
        players.push({
          id: `ai-bot-${i + 1}`,
          name:
            botCount === 1
              ? lang === 'ar'
                ? 'الكمبيوتر'
                : 'AI Bot'
              : lang === 'ar'
                ? `كمبيوتر ${i + 1}`
                : `Bot ${i + 1}`,
          initial: `B${i + 1}`,
          color: botPalette[i % botPalette.length].hex,
          isAI: true,
          aiDifficulty,
        });
      }
      if (isSnakes) {
        onStartLocalOrAISnakes(
          {
            players,
            exactFinish: snakesExactFinish,
            threeSixesPenalty: snakesTripleSixPenalty,
            extraTurnOnSix: snakesExtraTurnOnSix,
          },
          seriesTargetWins,
        );
      } else if (isLudo) {
        onStartLocalOrAILudo({ players, quickMode: ludoQuickMode }, seriesTargetWins);
      } else if (isUno) {
        onStartLocalOrAIUno({ players, allowStacking: unoAllowStacking }, seriesTargetWins);
      } else {
        onStartLocalOrAIRummy51({ players }, seriesTargetWins);
      }
      return;
    }

    if (isChess) {
      onStartLocalOrAIChess(
        {
          blitzSeconds: null,
          clock: chessClock,
          players: [
            { id: 'human', name: id.name, initial: '♔', color: myColor },
            {
              id: 'ai-bot',
              name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot',
              initial: '♚',
              color: aiColor,
              isAI: true,
              aiDifficulty,
            },
          ],
        },
        seriesTargetWins,
      );
      return;
    }

    if (isXO) {
      onStartLocalOrAIXO(
        {
          mode: xoMode,
          blitzSeconds,
          players: [
            { id: 'human', name: id.name, initial: 'X', color: myColor },
            {
              id: 'ai-bot',
              name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot',
              initial: 'O',
              color: aiColor,
              isAI: true,
              aiDifficulty,
            },
          ],
        },
        seriesTargetWins,
      );
      return;
    }

    const aiInitial = id.initial.toUpperCase() === 'AI' ? 'BOT' : 'AI';
    const players: PlayerInfo[] = [
      {
        id: 'human',
        name: id.name,
        initial: id.initial,
        color: myColor,
      },
      {
        id: 'ai-bot',
        name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot',
        initial: aiInitial,
        color: aiColor,
        isAI: true,
        aiDifficulty,
      },
    ];
    onStartLocalOrAI(
      {
        boxRows,
        boxCols,
        variant,
        blitzSeconds,
        totalClockSeconds: dotsTotalClockSec,
        players,
      },
      seriesTargetWins,
    );
  };

  const handleStartLocal = () => {
    if (isChess) {
      const p1 = localPlayers[0];
      const p2 = localPlayers[1];
      if (!p1.name.trim() || !p2.name.trim()) {
        setValidationError(t.valLocalNamesIncomplete);
        return;
      }
      if (p1.color === p2.color) {
        setValidationError(t.valDuplicateColor);
        return;
      }
      setValidationError(null);
      onStartLocalOrAIChess(
        {
          blitzSeconds: null,
          clock: chessClock,
          players: [
            { id: 'local-1', name: p1.name.trim(), initial: '♔', color: p1.color },
            { id: 'local-2', name: p2.name.trim(), initial: '♚', color: p2.color },
          ],
        },
        seriesTargetWins,
      );
      return;
    }

    if (isXO) {
      const p1 = localPlayers[0];
      const p2 = localPlayers[1];
      if (!p1.name.trim() || !p2.name.trim()) {
        setValidationError(t.valLocalNamesIncomplete);
        return;
      }
      if (p1.color === p2.color) {
        setValidationError(t.valDuplicateColor);
        return;
      }
      setValidationError(null);
      onStartLocalOrAIXO(
        {
          mode: xoMode,
          blitzSeconds,
          players: [
            { id: 'local-1', name: p1.name.trim(), initial: 'X', color: p1.color },
            { id: 'local-2', name: p2.name.trim(), initial: 'O', color: p2.color },
          ],
        },
        seriesTargetWins,
      );
      return;
    }

    if (isSnakes || isLudo || isUno || isRummy51) {
      const active = localPlayers.slice(0, localCount);
      for (const p of active) {
        if (!p.name.trim()) {
          setValidationError(t.valLocalNamesIncomplete);
          return;
        }
      }
      const colors = new Set(active.map((p) => p.color));
      if (colors.size < active.length) {
        setValidationError(t.valDuplicateColor);
        return;
      }
      setValidationError(null);
      const players: PlayerInfo[] = active.map((p, idx) => ({
        id: `local-${idx + 1}`,
        name: p.name.trim(),
        initial: Array.from(p.name.trim())[0] || `${idx + 1}`,
        color: p.color,
      }));
      if (isSnakes) {
        onStartLocalOrAISnakes(
          {
            players,
            exactFinish: snakesExactFinish,
            threeSixesPenalty: snakesTripleSixPenalty,
            extraTurnOnSix: snakesExtraTurnOnSix,
          },
          seriesTargetWins,
        );
      } else if (isLudo) {
        onStartLocalOrAILudo({ players, quickMode: ludoQuickMode }, seriesTargetWins);
      } else if (isUno) {
        onStartLocalOrAIUno({ players, allowStacking: unoAllowStacking }, seriesTargetWins);
      } else {
        onStartLocalOrAIRummy51({ players }, seriesTargetWins);
      }
      return;
    }

    const active = localPlayers.slice(0, localCount);
    for (const p of active) {
      if (!p.name.trim() || !p.initial.trim()) {
        setValidationError(t.valLocalIncomplete);
        return;
      }
    }
    const initials = new Set(active.map((p) => p.initial.trim().toLowerCase()));
    if (initials.size < active.length) {
      setValidationError(t.valDuplicateInitial);
      return;
    }
    const colors = new Set(active.map((p) => p.color));
    if (colors.size < active.length) {
      setValidationError(t.valDuplicateColor);
      return;
    }

    setValidationError(null);
    const players: PlayerInfo[] = active.map((p, idx) => ({
      id: `local-${idx + 1}`,
      name: p.name.trim(),
      initial: Array.from(p.initial.trim()).slice(0, 2).join(''),
      color: p.color,
    }));
    onStartLocalOrAI(
      {
        boxRows,
        boxCols,
        variant,
        blitzSeconds,
        totalClockSeconds: dotsTotalClockSec,
        players,
      },
      seriesTargetWins,
    );
  };

  const updateLocalPlayer = (
    idx: number,
    patch: Partial<{ name: string; initial: string; color: string }>,
  ) => {
    setValidationError(null);
    setLocalPlayers((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleClearFields = () => {
    setMyName('');
    setMyInitial('');
    setValidationError(null);
    onClearGuest();
    nameInputRef.current?.focus();
  };
  void handleClearFields;

  const shownError = validationError || errorText;
  const hasRegisteredIdentity = Boolean(myName.trim() && (!isDots || myInitial.trim()));
  const displayInitial =
    Array.from(myInitial.trim()).slice(0, 2).join('') ||
    (myName.trim() ? Array.from(myName.trim())[0] : '★');

  const advancedSummaryChips: string[] = [];
  if (isDots && variant === 'random-start') advancedSummaryChips.push(t.variantRandom);
  if ((isDots || isXO) && blitzSeconds) advancedSummaryChips.push(`${blitzSeconds}s`);
  if (isDots && dotsTotalClockSec) advancedSummaryChips.push(`${dotsTotalClockSec / 60}m`);
  if (seriesTargetWins) {
    advancedSummaryChips.push(seriesTargetWins === 2 ? 'Bo3' : 'Bo5');
  }
  if (isSnakes) {
    advancedSummaryChips.push(
      snakesExtraTurnOnSix
        ? lang === 'ar'
          ? '6=إضافي'
          : '6=Bonus'
        : lang === 'ar'
          ? 'أدوار متبادلة'
          : 'Alternating',
    );
  }
  if (isUno && unoAllowStacking) {
    advancedSummaryChips.push(lang === 'ar' ? 'تكديس +2/+4' : '+2/+4 Stack');
  }

  return (
    <div className="@container animate-view-in space-y-3.5" data-testid="setup-panel">
      {/* Slim Top Navigation Bar: Back to Hub + Quick Rules */}
      <div className="flex items-center justify-between gap-2">
        {onBackToHub ? (
          <button
            type="button"
            data-testid="back-to-hub-btn"
            onClick={onBackToHub}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              isChalk
                ? 'border-white/20 bg-white/10 text-amber-100 hover:bg-white/20'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {lang === 'ar' ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
            <span>{lang === 'ar' ? 'صالة الألعاب' : 'All Games'}</span>
          </button>
        ) : (
          <div />
        )}

        {onOpenRules && (
          <button
            type="button"
            onClick={onOpenRules}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              isChalk
                ? 'border-white/15 bg-white/10 text-amber-100 hover:bg-white/20'
                : 'border-slate-200 bg-white/80 text-slate-600 hover:bg-white'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'القواعد' : 'Rules'}</span>
          </button>
        )}
      </div>

      {/* Mode Tabs (Clean 3-segment strip) */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { id: 'online', label: t.modeOnline, icon: Globe },
            { id: 'ai', label: t.modeAI, icon: Bot },
            { id: 'local', label: t.modeLocal, icon: Users },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setValidationError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs sm:text-sm transition cursor-pointer ${
                active ? chipActive : chipInactive
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {shownError && (
        <div
          role="alert"
          className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold space-y-2 ${
            isChalk
              ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
              : 'border-rose-300 bg-rose-50 text-rose-700'
          }`}
        >
          <div>{shownError}</div>
          {canOfferSpectate && onJoinAsSpectator && normalizeRoomCode(joinCode).length >= 4 && (
            <button
              type="button"
              data-testid="join-spectator-btn"
              onClick={() => {
                const cleanName = myName.trim() || (lang === 'ar' ? 'مشاهد' : 'Spectator');
                onJoinAsSpectator(normalizeRoomCode(joinCode), {
                  guestId: guestProfile.guestId,
                  name: cleanName,
                  color: myColor,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-blue-700 cursor-pointer"
            >
              <Eye className="h-4 w-4" />
              {t.spectatorJoinBtn}
            </button>
          )}
        </div>
      )}

      {/* ISOLATED COMPACT IDENTITY STRIP (Line 1: Slim Name + Symbol pill | Line 2: Compact Color Dots below!) */}
      {mode !== 'local' && (
        <div className="space-y-2" data-testid="setup-identity-compact">
          {/* Top Isolated Line: Name & Symbol (compact, clean, editable in Profile!) */}
          {hasRegisteredIdentity ? (
            <div
              className={`inline-flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 ${cardCls}`}
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold text-white font-hand-ar"
                style={{ backgroundColor: myColor }}
              >
                {displayInitial}
              </span>
              <span className="text-sm font-extrabold">{myName}</span>
              {isDots && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-xs font-black font-hand-ar ${
                    isChalk ? 'bg-white/10 text-amber-200' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {myInitial}
                </span>
              )}
              {onOpenProfileEdit && (
                <button
                  type="button"
                  data-testid="setup-edit-identity-btn"
                  onClick={onOpenProfileEdit}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                    isChalk
                      ? 'bg-white/10 text-amber-200 hover:bg-white/20'
                      : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                  <span>{lang === 'ar' ? 'تعديل' : 'Edit'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className={`inline-flex flex-wrap items-center gap-2 rounded-xl border p-2 ${cardCls}`}>
              <input
                ref={nameInputRef}
                type="text"
                maxLength={18}
                value={myName}
                placeholder={t.yourNamePlaceholder}
                onChange={(e) => {
                  setMyName(e.target.value);
                  setValidationError(null);
                }}
                className={`w-40 sm:w-48 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold outline-none ${inputCls}`}
              />
              {isDots && (
                <input
                  ref={initialInputRef}
                  type="text"
                  maxLength={2}
                  value={myInitial}
                  placeholder={lang === 'ar' ? 'الرمز' : 'M'}
                  onChange={(e) => {
                    setMyInitial(e.target.value);
                    setValidationError(null);
                  }}
                  className={`w-16 rounded-lg border px-2 py-1.5 text-center text-sm font-bold font-hand-ar outline-none ${inputCls}`}
                />
              )}
            </div>
          )}

          {/* Compact Color Row Below (Small neat pill — NOT stretched wide!) */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold opacity-70">{lang === 'ar' ? 'اللون:' : 'Color:'}</span>
            <div
              data-testid="setup-color-strip"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${cardCls}`}
            >
              {PEN_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={lang === 'ar' ? c.nameAr : c.nameEn}
                  onClick={() => {
                    setMyColor(c.hex);
                    onUpdateGuest({ color: c.hex });
                  }}
                  className={`h-5 w-5 sm:h-6 sm:w-6 rounded-full transition-transform cursor-pointer ${
                    myColor === c.hex
                      ? 'ring-2 ring-offset-2 ring-blue-500 scale-110'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Online Sub-Tabs: Clean Separation Between Create Room vs Join with Code */}
      {mode === 'online' && (
        <div
          className={`grid grid-cols-2 gap-1.5 rounded-xl border p-1 ${
            isChalk ? 'border-white/15 bg-black/25' : 'border-slate-300/80 bg-slate-100/80'
          }`}
        >
          <button
            type="button"
            data-testid="online-tab-create"
            onClick={() => {
              setOnlineSubTab('create');
              setValidationError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              onlineSubTab === 'create'
                ? isChalk
                  ? 'bg-amber-300 text-slate-950 shadow-xs'
                  : 'bg-blue-600 text-white shadow-xs'
                : isChalk
                  ? 'text-white/75 hover:bg-white/10'
                  : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            <span>{t.createRoom}</span>
          </button>
          <button
            type="button"
            data-testid="online-tab-join"
            onClick={() => {
              setOnlineSubTab('join');
              setValidationError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              onlineSubTab === 'join'
                ? isChalk
                  ? 'bg-emerald-400 text-slate-950 shadow-xs'
                  : 'bg-emerald-600 text-white shadow-xs'
                : isChalk
                  ? 'text-white/75 hover:bg-white/10'
                  : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            <LogIn className="h-4 w-4" />
            <span>{t.joinRoomBtn}</span>
          </button>
        </div>
      )}

      {/* Join Existing Online Room Card (Only shown on Join sub-tab!) */}
      {mode === 'online' && onlineSubTab === 'join' && (
        <form
          onSubmit={handleJoinRoom}
          className={`rounded-xl border p-4 space-y-2.5 ${
            initialRoomCode
              ? isChalk
                ? 'border-amber-300 bg-amber-300/10'
                : 'border-blue-500 bg-blue-50/70'
              : cardCls
          }`}
        >
          <div className="flex items-center justify-between">
            <label className="text-xs sm:text-sm font-bold">{t.joinRoomTitle}</label>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                serverConnected
                  ? isChalk
                    ? 'text-emerald-300'
                    : 'text-emerald-700'
                  : isChalk
                    ? 'text-amber-300'
                    : 'text-amber-600'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  serverConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              {serverConnected
                ? transportMode === 'firebase'
                  ? `${t.connected} (Firebase)`
                  : t.connected
                : t.connecting}
            </span>
          </div>
          <div className="flex gap-2">
            <input
              ref={codeInputRef}
              type="text"
              value={joinCode}
              onChange={(e) => {
                const raw = e.target.value;
                setValidationError(null);
                setJoinCode(
                  raw.includes('http') || raw.includes('room=')
                    ? normalizeRoomCode(raw)
                    : raw.toUpperCase(),
                );
              }}
              placeholder={t.roomCodePlaceholder}
              className={`flex-1 min-w-0 rounded-lg border px-2.5 sm:px-3 py-2.5 text-center font-mono text-base font-bold tracking-widest uppercase outline-none placeholder:font-sans placeholder:tracking-normal placeholder:text-xs sm:placeholder:text-sm ${inputCls}`}
            />
            <button
              type="submit"
              disabled={!serverConnected || isBusy}
              className="btn-game-success inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-extrabold disabled:opacity-50 cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              {isBusy ? t.connecting : t.joinRoomBtn}
            </button>
          </div>
        </form>
      )}

      {/* Local Players Customizer */}
      {mode === 'local' && (
        <section className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
          {supportsMultiplayer && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold opacity-80">{t.playerCount}</span>
              <div className="flex gap-1.5">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setLocalCount(n);
                      setValidationError(null);
                    }}
                    className={`rounded-lg border px-3 py-1 text-xs transition ${
                      localCount === n ? chipActive : chipInactive
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {localPlayers.slice(0, supportsMultiplayer ? localCount : 2).map((p, idx) => (
              <div
                key={idx}
                className={`rounded-lg border p-2.5 space-y-2 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex gap-2 items-center">
                  <input
                    type="text"
                    maxLength={14}
                    value={p.name}
                    placeholder={
                      isChess
                        ? `${t.playerPlaceholder} (${idx === 0 ? t.chessWhite : t.chessBlack})`
                        : `${t.playerPlaceholder} ${idx + 1}`
                    }
                    onChange={(e) => updateLocalPlayer(idx, { name: e.target.value })}
                    className={`flex-1 min-w-0 rounded-md border px-2 py-1 text-xs font-semibold outline-none ${inputCls}`}
                  />
                  {isChess ? (
                    <span
                      className="flex h-8 w-10 shrink-0 items-center justify-center rounded-md text-lg font-extrabold text-white"
                      style={{ backgroundColor: p.color }}
                    >
                      {idx === 0 ? '♔' : '♚'}
                    </span>
                  ) : isXO ? (
                    <span
                      className="flex h-8 w-10 shrink-0 items-center justify-center rounded-md text-base font-extrabold text-white font-hand-en"
                      style={{ backgroundColor: p.color }}
                    >
                      {idx === 0 ? 'X' : 'O'}
                    </span>
                  ) : isDots ? (
                    <input
                      type="text"
                      maxLength={2}
                      value={p.initial}
                      placeholder={idx === 0 ? 'ع' : idx === 1 ? 'M' : `${idx + 1}`}
                      onChange={(e) => updateLocalPlayer(idx, { initial: e.target.value })}
                      className={`w-14 rounded-md border px-1 py-1 text-center text-sm font-bold font-hand-ar outline-none ${inputCls}`}
                    />
                  ) : (
                    <span
                      className="flex h-8 w-10 shrink-0 items-center justify-center rounded-md text-sm font-extrabold text-white"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.name.trim() ? Array.from(p.name.trim())[0] : `${idx + 1}`}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateLocalPlayer(idx, { color: c.hex })}
                      className={`h-5 w-5 rounded-full transition ${
                        p.color === c.hex
                          ? 'ring-2 ring-offset-1 ring-blue-500 scale-110'
                          : 'opacity-70'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* AI Difficulty Picker */}
      {mode === 'ai' && (
        <section className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
          {!isSnakes && (
            <div className="space-y-2">
              <label className="block text-xs font-bold opacity-80">{t.aiDifficulty}</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'easy', label: t.aiEasy },
                    { id: 'medium', label: t.aiMedium },
                    { id: 'hard', label: t.aiHard },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setAiDifficulty(d.id)}
                    className={`rounded-lg border px-2 py-2 text-xs sm:text-sm transition ${
                      aiDifficulty === d.id ? chipActive : chipInactive
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(isSnakes || isLudo || isUno || isRummy51) && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold opacity-80">{t.aiBotsCountLabel}</span>
              <div className="flex gap-1.5">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAiBotCount(n)}
                    className={`rounded-lg border px-3 py-1 text-xs transition ${
                      aiBotCount === n ? chipActive : chipInactive
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Board Settings: Clean Essential Controls + Collapsible Advanced Options */}
      {!(mode === 'online' && onlineSubTab === 'join') && (
      <section className={`rounded-xl border p-3.5 space-y-3 ${cardCls}`}>
        {/* PRIMARY ESSENTIAL SETTING (1 concise row per game) */}
        {isChess ? (
          <div>
            <label className="mb-1.5 block text-xs font-bold opacity-80">{t.chessClockLabel}</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {CHESS_CLOCK_PRESETS.map((preset) => {
                const active =
                  (chessClock === null && preset.clock === null) ||
                  (chessClock !== null &&
                    preset.clock !== null &&
                    chessClock.initialSec === preset.clock.initialSec &&
                    chessClock.incrementSec === preset.clock.incrementSec);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`chess-clock-preset-${preset.id}`}
                    onClick={() => setChessClock(preset.clock)}
                    className={`rounded-lg border px-2 py-1.5 text-xs transition cursor-pointer ${
                      active ? chipActive : chipInactive
                    }`}
                  >
                    {lang === 'ar' ? preset.labelAr : preset.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        ) : isXO ? (
          <div>
            <label className="mb-1.5 block text-xs font-bold opacity-80">{t.xoModeLabel}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {XO_MODE_PRESETS.map((preset) => {
                const active = xoMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`xo-mode-${preset.id}`}
                    onClick={() => setXoMode(preset.id)}
                    className={`rounded-lg border px-2.5 py-2 text-start text-xs font-bold transition cursor-pointer ${
                      active ? chipActive : chipInactive
                    }`}
                  >
                    {lang === 'ar' ? preset.labelAr : preset.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        ) : isDots ? (
          <div>
            <label className="mb-1.5 block text-xs font-bold opacity-80">{t.gridSize}</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {PRESET_GRIDS.map((g) => {
                const active = boxRows === g.boxRows && boxCols === g.boxCols;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setBoxRows(g.boxRows);
                      setBoxCols(g.boxCols);
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-xs transition cursor-pointer ${
                      active ? chipActive : chipInactive
                    }`}
                  >
                    {lang === 'ar' ? g.labelAr : g.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        ) : isLudo ? (
          <div>
            <label className="mb-1.5 block text-xs font-bold opacity-80">
              {lang === 'ar' ? 'نظام لودو' : 'Ludo Mode'}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="ludo-mode-quick"
                onClick={() => setLudoQuickMode(true)}
                className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
                  ludoQuickMode ? chipActive : chipInactive
                }`}
              >
                {lang === 'ar' ? '⚡ سريع (2 للقلب)' : '⚡ Quick (2 Home)'}
              </button>
              <button
                type="button"
                data-testid="ludo-mode-classic"
                onClick={() => setLudoQuickMode(false)}
                className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
                  !ludoQuickMode ? chipActive : chipInactive
                }`}
              >
                {lang === 'ar' ? '👑 كلاسيك (4 للقلب)' : '👑 Classic (4 Home)'}
              </button>
            </div>
          </div>
        ) : null}

        {mode === 'online' && supportsMultiplayer && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold opacity-80">{t.maxPlayers}</span>
            <div className="flex gap-1.5">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMaxPlayers(n)}
                  className={`rounded-lg border px-3 py-1 text-xs transition cursor-pointer ${
                    maxPlayers === n ? chipActive : chipInactive
                  }`}
                >
                  {n} {t.playersUnit}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* COLLAPSIBLE ADVANCED OPTIONS (keeps primary Create/Start button above the fold!) */}
        <div className="border-t pt-2.5 border-current/10">
          <button
            type="button"
            data-testid="setup-advanced-toggle"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-xs font-bold opacity-85 hover:opacity-100 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'خيارات إضافية' : 'More Options'}</span>
              {!showAdvanced && advancedSummaryChips.length > 0 && (
                <span className="text-[10px] font-semibold opacity-70">
                  ({advancedSummaryChips.join(' · ')})
                </span>
              )}
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
            />
          </button>

          {showAdvanced && (
            <div className="mt-3 space-y-3">
              {isSnakes && (
                <div className="space-y-2">
                  <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                    <span>{t.snakesExtraTurnOnSixLabel}</span>
                    <input
                      type="checkbox"
                      data-testid="snakes-extra-six-toggle"
                      checked={snakesExtraTurnOnSix}
                      onChange={(e) => setSnakesExtraTurnOnSix(e.target.checked)}
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                    <span>{t.snakesExactFinishLabel}</span>
                    <input
                      type="checkbox"
                      checked={snakesExactFinish}
                      onChange={(e) => setSnakesExactFinish(e.target.checked)}
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>
                  {snakesExtraTurnOnSix && (
                    <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                      <span>{t.snakesTripleSixLabel}</span>
                      <input
                        type="checkbox"
                        checked={snakesTripleSixPenalty}
                        onChange={(e) => setSnakesTripleSixPenalty(e.target.checked)}
                        className="h-4 w-4 accent-blue-600"
                      />
                    </label>
                  )}
                </div>
              )}

              {isUno && (
                <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                  <span>{t.unoStackingLabel}</span>
                  <input
                    type="checkbox"
                    checked={unoAllowStacking}
                    onChange={(e) => setUnoAllowStacking(e.target.checked)}
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>
              )}

              {(isDots || isXO) && (
                <div className={`grid grid-cols-1 ${isDots ? 'sm:grid-cols-2' : ''} gap-3`}>
                  {isDots && (
                    <div>
                      <label className="mb-1.5 block text-xs font-bold opacity-80">{t.variant}</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVariant('classic')}
                          className={`rounded-lg border px-2 py-1.5 text-xs transition cursor-pointer ${
                            variant === 'classic' ? chipActive : chipInactive
                          }`}
                        >
                          {t.variantClassic}
                        </button>
                        <button
                          type="button"
                          onClick={() => setVariant('random-start')}
                          className={`rounded-lg border px-2 py-1.5 text-xs transition cursor-pointer ${
                            variant === 'random-start' ? chipActive : chipInactive
                          }`}
                        >
                          {t.variantRandom}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-bold opacity-80">{t.blitzTimer}</label>
                    <div className="grid grid-cols-4 gap-1">
                      {BLITZ_OPTIONS.map((sec) => (
                        <button
                          key={String(sec)}
                          type="button"
                          onClick={() => setBlitzSeconds(sec)}
                          className={`rounded-lg border px-1.5 py-1.5 text-xs transition cursor-pointer ${
                            blitzSeconds === sec ? chipActive : chipInactive
                          }`}
                        >
                          {sec === null ? t.blitzOff : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {isDots && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold opacity-80">
                    {t.dotsTotalClockLabel}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DOTS_TOTAL_CLOCK_OPTIONS.map((sec) => (
                      <button
                        key={String(sec)}
                        type="button"
                        onClick={() => setDotsTotalClockSec(sec)}
                        className={`rounded-lg border px-1.5 py-1.5 text-xs transition cursor-pointer ${
                          dotsTotalClockSec === sec ? chipActive : chipInactive
                        }`}
                      >
                        {sec === null ? t.dotsTotalClockOff : `${sec / 60}m`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Mini-Tournament Selector (Best of 3 / Best of 5) */}
              <div>
                <label className="mb-1.5 block text-xs font-bold opacity-80">{t.tournamentLabel}</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {TOURNAMENT_OPTIONS.map((target) => (
                    <button
                      key={String(target)}
                      type="button"
                      data-testid={`tournament-target-${target ?? 'open'}`}
                      onClick={() => setSeriesTargetWins(target)}
                      className={`rounded-lg border px-2 py-1.5 text-xs transition cursor-pointer ${
                        seriesTargetWins === target ? chipActive : chipInactive
                      }`}
                    >
                      {target === null
                        ? t.tournamentOpen
                        : target === 2
                          ? t.tournamentBo3
                          : t.tournamentBo5}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
      )}

      {/* Primary Action Button */}
      {mode === 'online' ? (
        onlineSubTab === 'create' ? (
          <button
            type="button"
            disabled={!serverConnected || isBusy}
            onClick={handleCreateRoom}
            className="btn-game-primary flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-extrabold disabled:opacity-50 cursor-pointer"
          >
            <PlusCircle className="h-5 w-5" />
            {isBusy ? t.connecting : t.createRoom}
          </button>
        ) : null
      ) : (
        <button
          type="button"
          onClick={mode === 'ai' ? handleStartAI : handleStartLocal}
          className="btn-game-primary flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-extrabold cursor-pointer"
        >
          <Play className="h-5 w-5" />
          {t.startGame}
        </button>
      )}
    </div>
  );
};
