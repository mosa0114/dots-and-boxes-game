import React, { useState } from 'react';
import { Globe, Bot, Users, Play, LogIn, PlusCircle, Sparkles } from 'lucide-react';
import {
  PEN_COLORS,
  PRESET_GRIDS,
  type AIDifficulty,
  type GameConfig,
  type GameVariant,
  type PlayerInfo,
} from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from '../i18n';
import type { RoomSettings } from '../socket';
import type { TransportMode } from '../roomTransport';
import { normalizeRoomCode } from '../cloudRoom';

export type SetupMode = 'online' | 'ai' | 'local';

interface SetupPanelProps {
  lang: Lang;
  theme: BoardTheme;
  initialRoomCode?: string;
  serverConnected: boolean;
  isBusy?: boolean;
  transportMode?: TransportMode;
  errorText?: string | null;
  onCreateOnlineRoom: (
    player: { name: string; initial: string; color: string },
    settings: RoomSettings,
  ) => void;
  onJoinOnlineRoom: (
    code: string,
    player: { name: string; initial: string; color: string },
  ) => void;
  onStartLocalOrAI: (config: GameConfig) => void;
}

const BLITZ_OPTIONS: (number | null)[] = [null, 10, 15, 30];

export const SetupPanel: React.FC<SetupPanelProps> = ({
  lang,
  theme,
  initialRoomCode = '',
  serverConnected,
  isBusy = false,
  transportMode = 'socket',
  errorText,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onStartLocalOrAI,
}) => {
  const t = TRANSLATIONS[lang];
  const isChalk = theme === 'chalkboard';

  const [mode, setMode] = useState<SetupMode>('online');

  // Shared player profile for Online & AI
  const [myName, setMyName] = useState(lang === 'ar' ? 'علي' : 'Ali');
  const [myInitial, setMyInitial] = useState(lang === 'ar' ? 'ع' : 'A');
  const [myColor, setMyColor] = useState<string>(PEN_COLORS[0].hex);

  // Room join code
  const [joinCode, setJoinCode] = useState(initialRoomCode);

  // Shared board settings
  const [boxRows, setBoxRows] = useState(4);
  const [boxCols, setBoxCols] = useState(4);
  const [variant, setVariant] = useState<GameVariant>('classic');
  const [blitzSeconds, setBlitzSeconds] = useState<number | null>(null);
  const [maxPlayers, setMaxPlayers] = useState(2);

  // AI settings
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>('medium');

  // Local Pass & Play players
  const [localCount, setLocalCount] = useState(2);
  const [localPlayers, setLocalPlayers] = useState<
    { name: string; initial: string; color: string }[]
  >([
    { name: lang === 'ar' ? 'علي' : 'Player 1', initial: 'ع', color: PEN_COLORS[0].hex },
    { name: lang === 'ar' ? 'محمد' : 'Player 2', initial: 'M', color: PEN_COLORS[1].hex },
    { name: lang === 'ar' ? 'سارة' : 'Player 3', initial: 'س', color: PEN_COLORS[2].hex },
    { name: lang === 'ar' ? 'نور' : 'Player 4', initial: 'N', color: PEN_COLORS[3].hex },
  ]);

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

  const handleCreateRoom = () => {
    onCreateOnlineRoom(
      { name: myName.trim() || t.playerPlaceholder, initial: myInitial.trim() || 'ع', color: myColor },
      { boxRows, boxCols, variant, blitzSeconds, maxPlayers },
    );
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinCode);
    if (!cleaned) return;
    setJoinCode(cleaned);
    onJoinOnlineRoom(cleaned, {
      name: myName.trim() || t.playerPlaceholder,
      initial: myInitial.trim() || 'M',
      color: myColor === PEN_COLORS[0].hex ? PEN_COLORS[1].hex : myColor,
    });
  };

  const handleStartAI = () => {
    const aiColor =
      PEN_COLORS.find((c) => c.hex !== myColor)?.hex ?? PEN_COLORS[1].hex;
    const players: PlayerInfo[] = [
      {
        id: 'human',
        name: myName.trim() || t.playerPlaceholder,
        initial: myInitial.trim() || 'ع',
        color: myColor,
      },
      {
        id: 'ai-bot',
        name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot',
        initial: 'AI',
        color: aiColor,
        isAI: true,
        aiDifficulty,
      },
    ];
    onStartLocalOrAI({ boxRows, boxCols, variant, blitzSeconds, players });
  };

  const handleStartLocal = () => {
    const players: PlayerInfo[] = localPlayers.slice(0, localCount).map((p, idx) => ({
      id: `local-${idx + 1}`,
      name: p.name.trim() || `${t.playerPlaceholder} ${idx + 1}`,
      initial: p.initial.trim() || String(idx + 1),
      color: p.color,
    }));
    onStartLocalOrAI({ boxRows, boxCols, variant, blitzSeconds, players });
  };

  const updateLocalPlayer = (
    idx: number,
    patch: Partial<{ name: string; initial: string; color: string }>,
  ) => {
    setLocalPlayers((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  return (
    <div className="space-y-5">
      {/* Compact Rules Banner */}
      <p
        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
          isChalk
            ? 'border-amber-200/20 bg-amber-300/10 text-amber-100'
            : 'border-blue-200/80 bg-blue-50/70 text-slate-700'
        }`}
      >
        <Sparkles className="inline h-4 w-4 me-1.5 text-amber-500" />
        {t.rulesHint}
      </p>

      {/* Mode Tabs */}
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
              onClick={() => setMode(id)}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs sm:text-sm transition ${
                active ? chipActive : chipInactive
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {errorText && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-3.5 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-200">
          {errorText}
        </div>
      )}

      {/* Player Identity Section (for Online & AI) */}
      {mode !== 'local' && (
        <section className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold opacity-80">{t.yourName}</label>
              <input
                type="text"
                maxLength={18}
                value={myName}
                onChange={(e) => setMyName(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm outline-none transition ${inputCls}`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold opacity-80">{t.yourInitial}</label>
              <input
                type="text"
                maxLength={2}
                value={myInitial}
                onChange={(e) => setMyInitial(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-center text-lg font-bold font-hand-ar outline-none transition ${inputCls}`}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold opacity-80">{t.penColor}</label>
            <div className="flex flex-wrap gap-2">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={lang === 'ar' ? c.nameAr : c.nameEn}
                  onClick={() => setMyColor(c.hex)}
                  className={`h-8 w-8 rounded-full transition ${
                    myColor === c.hex ? 'ring-2 ring-offset-2 ring-blue-500 scale-110' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Join Existing Online Room Card (highlighted when opened via invite link) */}
      {mode === 'online' && (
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
                serverConnected ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  serverConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              {serverConnected
                ? transportMode === 'cloud'
                  ? `${t.connected} (Cloud)`
                  : t.connected
                : t.connecting}
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => {
                const raw = e.target.value;
                // Allow pasting full invite link or typing Arabic/English code
                setJoinCode(raw.includes('http') || raw.includes('room=') ? normalizeRoomCode(raw) : raw.toUpperCase());
              }}
              placeholder={t.roomCodePlaceholder}
              className={`flex-1 rounded-lg border px-3 py-2.5 text-center font-mono text-base font-bold tracking-widest uppercase outline-none ${inputCls}`}
            />
            <button
              type="submit"
              disabled={!serverConnected || isBusy || !joinCode.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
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
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold opacity-80">{t.playerCount}</span>
            <div className="flex gap-1.5">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLocalCount(n)}
                  className={`rounded-lg border px-3 py-1 text-xs transition ${
                    localCount === n ? chipActive : chipInactive
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {localPlayers.slice(0, localCount).map((p, idx) => (
              <div
                key={idx}
                className={`rounded-lg border p-2.5 space-y-2 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={14}
                    value={p.name}
                    onChange={(e) => updateLocalPlayer(idx, { name: e.target.value })}
                    className={`flex-1 min-w-0 rounded-md border px-2 py-1 text-xs font-semibold outline-none ${inputCls}`}
                  />
                  <input
                    type="text"
                    maxLength={2}
                    value={p.initial}
                    onChange={(e) => updateLocalPlayer(idx, { initial: e.target.value })}
                    className={`w-12 rounded-md border px-1 py-1 text-center text-sm font-bold font-hand-ar outline-none ${inputCls}`}
                  />
                </div>
                <div className="flex gap-1.5">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateLocalPlayer(idx, { color: c.hex })}
                      className={`h-5 w-5 rounded-full transition ${
                        p.color === c.hex ? 'ring-2 ring-offset-1 ring-blue-500 scale-110' : 'opacity-70'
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
        <section className={`rounded-xl border p-4 space-y-2 ${cardCls}`}>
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
        </section>
      )}

      {/* Board Settings */}
      <section className={`rounded-xl border p-4 space-y-4 ${cardCls}`}>
        {/* Grid Size */}
        <div>
          <label className="mb-1.5 block text-xs font-bold opacity-80">{t.gridSize}</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                  className={`rounded-lg border px-2.5 py-2 text-xs transition ${
                    active ? chipActive : chipInactive
                  }`}
                >
                  {lang === 'ar' ? g.labelAr : g.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Variant + Blitz Timer + Max Players */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-bold opacity-80">{t.variant}</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setVariant('classic')}
                className={`rounded-lg border px-2 py-1.5 text-xs transition ${
                  variant === 'classic' ? chipActive : chipInactive
                }`}
              >
                {t.variantClassic}
              </button>
              <button
                type="button"
                onClick={() => setVariant('random-start')}
                className={`rounded-lg border px-2 py-1.5 text-xs transition ${
                  variant === 'random-start' ? chipActive : chipInactive
                }`}
              >
                {t.variantRandom}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold opacity-80">{t.blitzTimer}</label>
            <div className="grid grid-cols-4 gap-1">
              {BLITZ_OPTIONS.map((sec) => (
                <button
                  key={String(sec)}
                  type="button"
                  onClick={() => setBlitzSeconds(sec)}
                  className={`rounded-lg border px-1.5 py-1.5 text-xs transition ${
                    blitzSeconds === sec ? chipActive : chipInactive
                  }`}
                >
                  {sec === null ? t.blitzOff : `${sec}s`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {mode === 'online' && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold opacity-80">{t.maxPlayers}</span>
            <div className="flex gap-1.5">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMaxPlayers(n)}
                  className={`rounded-lg border px-3 py-1 text-xs transition ${
                    maxPlayers === n ? chipActive : chipInactive
                  }`}
                >
                  {n} {t.playersUnit}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Primary Action Button */}
      {mode === 'online' ? (
        <button
          type="button"
          disabled={!serverConnected || isBusy}
          onClick={handleCreateRoom}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
        >
          <PlusCircle className="h-5 w-5" />
          {isBusy ? t.connecting : t.createRoom}
        </button>
      ) : (
        <button
          type="button"
          onClick={mode === 'ai' ? handleStartAI : handleStartLocal}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-blue-700 active:scale-[0.99]"
        >
          <Play className="h-5 w-5" />
          {t.startGame}
        </button>
      )}
    </div>
  );
};
