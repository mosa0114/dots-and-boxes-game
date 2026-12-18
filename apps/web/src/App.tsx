import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Home, CheckSquare, Square, Users } from 'lucide-react';
import {
  applyMove,
  createGameState,
  getAvailableMoves,
  type AIDifficulty,
  type GameConfig,
  type GameState,
  type Move,
} from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from './i18n';
import {
  clearRoomSession,
  getSocket,
  loadRoomSession,
  saveRoomSession,
  type PublicRoomState,
  type ReactionEvent,
  type RoomSettings,
} from './socket';
import { playBoxClosed, playPenStroke, playWinFanfare, setSoundMuted } from './sound';
import { NotebookShell } from './components/NotebookShell';
import { SetupPanel } from './components/SetupPanel';
import { OnlineLobby } from './components/OnlineLobby';
import { ScoreBar } from './components/ScoreBar';
import { GameBoard } from './components/GameBoard';
import { GameOverModal } from './components/GameOverModal';

const QUICK_EMOJIS = ['👏', '🔥', '😅', '🎯', '🧠'];

function readRoomCodeFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('room');
  if (fromQuery) return fromQuery.trim().toUpperCase();
  const match = window.location.pathname.match(/\/room\/([A-Za-z0-9]+)/i);
  return match ? match[1].toUpperCase() : '';
}

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>('ar');
  const [theme, setTheme] = useState<BoardTheme>('notebook');
  const [muted, setMuted] = useState(false);

  const [initialRoomCode] = useState(() => readRoomCodeFromUrl());
  const [serverConnected, setServerConnected] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Offline (Local / AI) game state
  const [localConfig, setLocalConfig] = useState<GameConfig | null>(null);
  const [localState, setLocalState] = useState<GameState | null>(null);
  const [localTurnDeadline, setLocalTurnDeadline] = useState<number | null>(null);
  const [isAIThinking, setIsAIThinking] = useState(false);

  // Online room state
  const [onlineRoom, setOnlineRoom] = useState<PublicRoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);

  // UX helpers
  const [confirmTapMode, setConfirmTapMode] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const aiWorkerRef = useRef<Worker | null>(null);
  const aiReqIdRef = useRef(0);
  const prevMoveCountRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const t = TRANSLATIONS[lang];

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 2200);
  }, []);

  const mapServerError = useCallback(
    (code?: string) => {
      if (code === 'ROOM_NOT_FOUND') return t.errRoomNotFound;
      if (code === 'ROOM_FULL') return t.errRoomFull;
      if (code === 'GAME_ALREADY_STARTED') return t.errGameStarted;
      return t.errGeneric;
    },
    [t],
  );

  // Keep <html lang dir> synced
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Initialize AI Web Worker
  useEffect(() => {
    const worker = new Worker(new URL('./workers/ai.worker.ts', import.meta.url), {
      type: 'module',
    });
    aiWorkerRef.current = worker;
    return () => {
      worker.terminate();
      aiWorkerRef.current = null;
    };
  }, []);

  // Initialize Socket.IO listeners + auto-reconnect to active room if token saved
  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      setServerConnected(true);
      const saved = loadRoomSession(initialRoomCode || undefined);
      if (saved) {
        socket.emit(
          'room:join',
          { code: saved.code, token: saved.token },
          (res: { ok?: boolean; room?: PublicRoomState; playerId?: string; token?: string }) => {
            if (res?.ok && res.room && res.playerId) {
              setOnlineRoom(res.room);
              setMyPlayerId(res.playerId);
              setClockOffsetMs(res.room.serverNow - Date.now());
            } else {
              clearRoomSession();
            }
          },
        );
      }
    };

    const onDisconnect = () => setServerConnected(false);

    const onRoomState = (room: PublicRoomState) => {
      setOnlineRoom(room);
      setClockOffsetMs(room.serverNow - Date.now());
      if (room.gameState) {
        const mc = room.gameState.moveCount;
        if (mc > prevMoveCountRef.current) {
          const lm = room.gameState.lastMove;
          if (room.gameState.status === 'finished') {
            playWinFanfare();
          } else if (lm && lm.closedBoxes.length > 0) {
            playBoxClosed(lm.closedBoxes.length);
            showToast(lm.closedBoxes.length >= 2 ? t.doubleBoxToast : t.extraTurnToast);
          } else {
            playPenStroke();
          }
        }
        prevMoveCountRef.current = mc;
      } else {
        prevMoveCountRef.current = 0;
      }
    };

    const onRoomToast = (payload: { type: string }) => {
      if (payload.type === 'timeout') {
        showToast(t.timeoutToast);
      }
    };

    const onReaction = (event: ReactionEvent) => {
      setReactions((prev) => [...prev.slice(-4), event]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== event.id));
      }, 1750);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);
    socket.on('room:toast', onRoomToast);
    socket.on('room:reaction', onReaction);

    if (socket.connected) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      socket.off('room:toast', onRoomToast);
      socket.off('room:reaction', onReaction);
    };
  }, [initialRoomCode, showToast, t.doubleBoxToast, t.extraTurnToast, t.timeoutToast]);

  // Apply a local/AI move
  const commitLocalMove = useCallback(
    (move: Move) => {
      setLocalState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const res = applyMove(prev, move);
        if (!res.ok) return prev;

        if (res.state.status === 'finished') {
          playWinFanfare();
          setLocalTurnDeadline(null);
        } else if (res.closedBoxes.length > 0) {
          playBoxClosed(res.closedBoxes.length);
          showToast(res.closedBoxes.length >= 2 ? t.doubleBoxToast : t.extraTurnToast);
          if (res.state.blitzSeconds) {
            setLocalTurnDeadline(Date.now() + res.state.blitzSeconds * 1000);
          }
        } else {
          playPenStroke();
          if (res.state.blitzSeconds) {
            setLocalTurnDeadline(Date.now() + res.state.blitzSeconds * 1000);
          }
        }
        return res.state;
      });
    },
    [showToast, t.doubleBoxToast, t.extraTurnToast],
  );

  // Trigger AI turn when current player is AI
  useEffect(() => {
    if (!localState || localState.status !== 'playing') {
      setIsAIThinking(false);
      return;
    }
    const current = localState.players[localState.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }

    setIsAIThinking(true);
    const worker = aiWorkerRef.current;
    const reqId = ++aiReqIdRef.current;
    const difficulty: AIDifficulty = current.aiDifficulty ?? 'medium';

    let cancelled = false;
    const delayTimer = window.setTimeout(() => {
      if (cancelled || !worker) return;
      const handleMessage = (ev: MessageEvent<{ requestId: number; move: Move | null }>) => {
        if (ev.data.requestId !== reqId) return;
        worker.removeEventListener('message', handleMessage);
        if (!cancelled && ev.data.move) {
          commitLocalMove(ev.data.move);
        }
      };
      worker.addEventListener('message', handleMessage);
      worker.postMessage({ requestId: reqId, state: localState, difficulty });
    }, 340);

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
    };
  }, [localState, commitLocalMove]);

  // Local Blitz timer auto-move
  useEffect(() => {
    if (!localState || localState.status !== 'playing' || !localTurnDeadline) return;
    const current = localState.players[localState.currentPlayerIndex];
    if (current?.isAI) return;

    const ms = Math.max(150, localTurnDeadline - Date.now());
    const timer = window.setTimeout(() => {
      const avail = getAvailableMoves(localState);
      if (avail.length > 0) {
        const randMove = avail[Math.floor(Math.random() * avail.length)];
        showToast(t.timeoutToast);
        commitLocalMove(randMove);
      }
    }, ms);

    return () => window.clearTimeout(timer);
  }, [localState, localTurnDeadline, commitLocalMove, showToast, t.timeoutToast]);

  // Online room handlers
  const handleCreateOnlineRoom = (
    player: { name: string; initial: string; color: string },
    settings: RoomSettings,
  ) => {
    setErrorText(null);
    const socket = getSocket();
    socket.emit(
      'room:create',
      { player, settings },
      (res: { ok?: boolean; code?: string; playerId?: string; token?: string; room?: PublicRoomState; error?: string }) => {
        if (!res?.ok || !res.room || !res.playerId || !res.token || !res.code) {
          setErrorText(mapServerError(res?.error));
          return;
        }
        saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
        setOnlineRoom(res.room);
        setMyPlayerId(res.playerId);
        setClockOffsetMs(res.room.serverNow - Date.now());
        setConfirmTapMode(res.room.settings.boxRows >= 6);
        window.history.replaceState({}, '', `/?room=${res.code}`);
      },
    );
  };

  const handleJoinOnlineRoom = (
    code: string,
    player: { name: string; initial: string; color: string },
  ) => {
    setErrorText(null);
    const socket = getSocket();
    const existing = loadRoomSession(code);
    socket.emit(
      'room:join',
      { code, player, token: existing?.token },
      (res: { ok?: boolean; code?: string; playerId?: string; token?: string; room?: PublicRoomState; error?: string }) => {
        if (!res?.ok || !res.room || !res.playerId || !res.token || !res.code) {
          setErrorText(mapServerError(res?.error));
          return;
        }
        saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
        setOnlineRoom(res.room);
        setMyPlayerId(res.playerId);
        setClockOffsetMs(res.room.serverNow - Date.now());
        setConfirmTapMode(res.room.settings.boxRows >= 6);
        window.history.replaceState({}, '', `/?room=${res.code}`);
      },
    );
  };

  const handleOnlineMove = (move: Move) => {
    getSocket().emit('room:move', move);
  };

  const handleLeaveOnlineRoom = () => {
    getSocket().emit('room:leave');
    clearRoomSession();
    setOnlineRoom(null);
    setMyPlayerId(null);
    prevMoveCountRef.current = 0;
    window.history.replaceState({}, '', '/');
  };

  const handleStartLocalOrAI = (config: GameConfig) => {
    setErrorText(null);
    const state = createGameState(config);
    setLocalConfig(config);
    setLocalState(state);
    setConfirmTapMode(config.boxRows >= 6);
    setLocalTurnDeadline(config.blitzSeconds ? Date.now() + config.blitzSeconds * 1000 : null);
  };

  const handleLocalRematch = () => {
    if (!localConfig) return;
    handleStartLocalOrAI(localConfig);
  };

  const handleExitLocal = () => {
    setLocalState(null);
    setLocalConfig(null);
    setLocalTurnDeadline(null);
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  };

  const isChalk = theme === 'chalkboard';
  const activeOnlineGame = onlineRoom && onlineRoom.gameState && onlineRoom.status !== 'lobby';
  const myOnlinePlayer = onlineRoom?.players.find((p) => p.id === myPlayerId);
  const canInteractOnline = Boolean(
    activeOnlineGame &&
      onlineRoom.gameState &&
      onlineRoom.gameState.status === 'playing' &&
      onlineRoom.gameState.players[onlineRoom.gameState.currentPlayerIndex]?.id === myPlayerId,
  );

  const canInteractLocal = Boolean(
    localState &&
      localState.status === 'playing' &&
      !localState.players[localState.currentPlayerIndex]?.isAI,
  );

  return (
    <NotebookShell
      lang={lang}
      theme={theme}
      muted={muted}
      onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
      onChangeTheme={setTheme}
      onToggleMute={toggleMute}
    >
      {/* VIEW 1: Setup Menu */}
      {!onlineRoom && !localState && (
        <SetupPanel
          lang={lang}
          theme={theme}
          initialRoomCode={initialRoomCode}
          serverConnected={serverConnected}
          errorText={errorText}
          onCreateOnlineRoom={handleCreateOnlineRoom}
          onJoinOnlineRoom={handleJoinOnlineRoom}
          onStartLocalOrAI={handleStartLocalOrAI}
        />
      )}

      {/* VIEW 2: Online Private Room Lobby */}
      {onlineRoom && onlineRoom.status === 'lobby' && myPlayerId && (
        <OnlineLobby
          room={onlineRoom}
          myPlayerId={myPlayerId}
          lang={lang}
          theme={theme}
          onUpdateProfile={(patch) => getSocket().emit('room:update-profile', patch)}
          onUpdateSettings={(patch) => getSocket().emit('room:update-settings', patch)}
          onStartGame={() => getSocket().emit('room:start')}
          onLeaveRoom={handleLeaveOnlineRoom}
        />
      )}

      {/* VIEW 3: Active Online Match */}
      {activeOnlineGame && onlineRoom.gameState && (
        <div className="relative">
          {/* Top room info ribbon */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
            </span>
            <button
              type="button"
              onClick={handleLeaveOnlineRoom}
              className="text-rose-600 dark:text-rose-300 hover:underline"
            >
              {t.leaveRoom}
            </button>
          </div>

          <ScoreBar
            state={onlineRoom.gameState}
            theme={theme}
            lang={lang}
            myPlayerId={myPlayerId ?? undefined}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
            toastText={toastText}
          />

          {/* Floating quick emoji reactions */}
          <div className="pointer-events-none relative h-0">
            {reactions.map((r, idx) => {
              const sender = onlineRoom.players.find((p) => p.id === r.playerId);
              return (
                <div
                  key={r.id}
                  className="animate-float-up absolute top-2 z-30 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-base shadow-md text-slate-900"
                  style={{ left: `${20 + ((idx * 17) % 60)}%` }}
                >
                  <span>{r.emoji}</span>
                  {sender && (
                    <span className="text-[10px] font-bold" style={{ color: sender.color }}>
                      {sender.initial}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <GameBoard
            state={onlineRoom.gameState}
            theme={theme}
            lang={lang}
            canInteract={canInteractOnline}
            confirmTapMode={confirmTapMode}
            onMove={handleOnlineMove}
          />

          {/* Bottom Bar: Quick Reactions + Tap-Confirm toggle */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 border-current/10">
            <div className="flex items-center gap-1">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => getSocket().emit('room:reaction', { emoji })}
                  className={`rounded-lg border px-2 py-1 text-base transition active:scale-90 ${
                    isChalk
                      ? 'border-white/15 bg-white/10 hover:bg-white/20'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setConfirmTapMode((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-80 hover:opacity-100"
            >
              {confirmTapMode ? (
                <CheckSquare className="h-4 w-4 text-blue-600" />
              ) : (
                <Square className="h-4 w-4" />
              )}
              {t.confirmTapMode}
            </button>
          </div>

          {onlineRoom.status === 'finished' && (
            <GameOverModal
              state={onlineRoom.gameState}
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => getSocket().emit('room:rematch')}
              onBackToLobby={() => getSocket().emit('room:back-to-lobby')}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 4: Active Local / AI Match */}
      {localState && (
        <div>
          <ScoreBar
            state={localState}
            theme={theme}
            lang={lang}
            myPlayerId={localState.players.some((p) => p.isAI) ? 'human' : undefined}
            isAIThinking={isAIThinking}
            turnDeadline={localTurnDeadline}
            toastText={toastText}
          />

          <GameBoard
            state={localState}
            theme={theme}
            lang={lang}
            canInteract={canInteractLocal}
            confirmTapMode={confirmTapMode}
            onMove={commitLocalMove}
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 border-current/10">
            <button
              type="button"
              onClick={handleExitLocal}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                isChalk
                  ? 'border-white/20 bg-white/10 hover:bg-white/20'
                  : 'border-slate-300 bg-white hover:bg-slate-50'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              {t.backToMenu}
            </button>

            <button
              type="button"
              onClick={() => setConfirmTapMode((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-80 hover:opacity-100"
            >
              {confirmTapMode ? (
                <CheckSquare className="h-4 w-4 text-blue-600" />
              ) : (
                <Square className="h-4 w-4" />
              )}
              {t.confirmTapMode}
            </button>
          </div>

          {localState.status === 'finished' && (
            <GameOverModal
              state={localState}
              theme={theme}
              lang={lang}
              onRematch={handleLocalRematch}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}
    </NotebookShell>
  );
};

export default App;
