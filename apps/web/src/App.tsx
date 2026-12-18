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
  loadRoomSession,
  saveRoomSession,
  type PublicRoomState,
  type ReactionEvent,
  type RoomSettings,
  type SeriesPlayerStats,
} from './socket';
import {
  createRoomTransport,
  detectTransportMode,
  type RoomTransport,
} from './roomTransport';
import {
  clearGuestFields,
  loadGuestProfile,
  recordGuestMatchResult,
  updateGuestIdentity,
  type GuestProfile,
} from './guestProfile';
import { VoiceChatManager, type VoiceStateSnapshot } from './voiceChat';
import { playBoxClosed, playPenStroke, playWinFanfare, setSoundMuted } from './sound';
import { NotebookShell } from './components/NotebookShell';
import { SetupPanel } from './components/SetupPanel';
import { OnlineLobby } from './components/OnlineLobby';
import { ScoreBar } from './components/ScoreBar';
import { GameBoard } from './components/GameBoard';
import { GameOverModal } from './components/GameOverModal';
import { RoomCommsBar } from './components/RoomCommsBar';

const QUICK_EMOJIS = ['👏', '🔥', '😅', '🎯', '🧠'];

const INITIAL_VOICE_STATE: VoiceStateSnapshot = {
  joined: false,
  micMuted: false,
  speakerMuted: false,
  connectedPeers: [],
  error: null,
};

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
  const [guestProfile, setGuestProfile] = useState<GuestProfile>(() => loadGuestProfile());

  const [transportMode] = useState(() => detectTransportMode());
  const [initialRoomCode] = useState(() => readRoomCodeFromUrl());
  const [serverConnected, setServerConnected] = useState(false);
  const [isRoomBusy, setIsRoomBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Offline (Local / AI) game state + continuous series score
  const [localConfig, setLocalConfig] = useState<GameConfig | null>(null);
  const [localState, setLocalState] = useState<GameState | null>(null);
  const [localRoundNumber, setLocalRoundNumber] = useState(1);
  const [localSeriesStats, setLocalSeriesStats] = useState<Record<string, SeriesPlayerStats>>({});
  const [localTurnDeadline, setLocalTurnDeadline] = useState<number | null>(null);
  const [isAIThinking, setIsAIThinking] = useState(false);

  // Online room state + 0ms optimistic move state
  const [onlineRoom, setOnlineRoom] = useState<PublicRoomState | null>(null);
  const [optimisticOnline, setOptimisticOnline] = useState<{
    roundNumber: number;
    state: GameState;
  } | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);

  // Voice chat state
  const [voiceState, setVoiceState] = useState<VoiceStateSnapshot>(INITIAL_VOICE_STATE);
  const [activeVoicePeers, setActiveVoicePeers] = useState<string[]>([]);

  // UX helpers
  const [confirmTapMode, setConfirmTapMode] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const transportRef = useRef<RoomTransport | null>(null);
  const voiceMgrRef = useRef<VoiceChatManager | null>(null);
  const activeVoicePeersRef = useRef<string[]>([]);
  const aiWorkerRef = useRef<Worker | null>(null);
  const aiReqIdRef = useRef(0);
  const prevRoundRef = useRef(0);
  const prevMoveCountRef = useRef(0);
  const optimisticTimerRef = useRef<number | null>(null);
  const recordedMatchKeyRef = useRef<string | null>(null);
  const recordedLocalSeriesRoundRef = useRef<number>(0);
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
      if (code === 'HOST_BUSY_TIMEOUT') return t.errHostBusy;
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

  // Manage VoiceChatManager lifecycle whenever player joins/leaves an online room
  useEffect(() => {
    if (!myPlayerId || !transportRef.current) {
      voiceMgrRef.current?.leave();
      voiceMgrRef.current = null;
      setVoiceState(INITIAL_VOICE_STATE);
      return;
    }

    const mgr = new VoiceChatManager({
      myId: myPlayerId,
      sendSignal: (to, signal) => transportRef.current?.sendVoiceSignal(to, signal),
      setVoiceActive: (active) => transportRef.current?.setVoiceActive(active),
      onStateChange: (snapshot) => setVoiceState(snapshot),
    });
    voiceMgrRef.current = mgr;

    return () => {
      mgr.leave();
      if (voiceMgrRef.current === mgr) voiceMgrRef.current = null;
    };
  }, [myPlayerId]);

  // Initialize unified room transport (Firebase Realtime Database on GitHub Pages OR Socket.IO locally)
  useEffect(() => {
    let attemptedReconnect = false;

    const tryRestoreSession = () => {
      if (attemptedReconnect || !transportRef.current) return;
      attemptedReconnect = true;
      const saved = loadRoomSession(initialRoomCode || undefined);
      if (!saved) return;
      transportRef.current.joinRoom(saved.code, {}, saved.token).then((res) => {
        if (res?.ok && res.room && res.playerId) {
          setOnlineRoom(res.room);
          setMyPlayerId(res.playerId);
          setClockOffsetMs(res.room.serverNow - Date.now());
        } else {
          clearRoomSession();
        }
      });
    };

    const transport = createRoomTransport(transportMode, {
      onConnectionChange: (connected) => {
        setServerConnected(connected);
        if (connected) {
          queueMicrotask(tryRestoreSession);
        }
      },
      onRoomState: (room) => {
        setOnlineRoom(room);
        setClockOffsetMs(room.serverNow - Date.now());

        // Reconcile optimistic move once server confirms or round changes
        setOptimisticOnline((prevOpt) => {
          if (!prevOpt) return null;
          if (!room.gameState || room.roundNumber !== prevOpt.roundNumber) return null;
          if (room.gameState.moveCount >= prevOpt.state.moveCount) return null;
          return prevOpt;
        });

        if (room.gameState) {
          if (room.roundNumber !== prevRoundRef.current) {
            prevRoundRef.current = room.roundNumber;
            prevMoveCountRef.current = 0;
          }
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
            prevMoveCountRef.current = mc;
          }
        } else {
          prevMoveCountRef.current = 0;
        }
      },
      onToast: (payload) => {
        if (payload.type === 'timeout') {
          showToast(t.timeoutToast);
        } else if (payload.type === 'player-left') {
          showToast(t.playerLeftToast);
        }
      },
      onReaction: (event) => {
        setReactions((prev) => [...prev.slice(-4), event]);
        window.setTimeout(() => {
          setReactions((prev) => prev.filter((r) => r.id !== event.id));
        }, 1750);
      },
      onRoomClosed: () => {
        voiceMgrRef.current?.leave();
        clearRoomSession();
        setOnlineRoom(null);
        setOptimisticOnline(null);
        setMyPlayerId(null);
        prevMoveCountRef.current = 0;
        window.history.replaceState({}, '', window.location.pathname || '/');
        setErrorText(t.hostClosedRoomToast);
      },
      onVoiceSignal: (payload) => {
        voiceMgrRef.current?.handleSignal(payload);
      },
      onVoicePeersChange: (activeIds) => {
        activeVoicePeersRef.current = activeIds;
        setActiveVoicePeers(activeIds);
        voiceMgrRef.current?.syncPeers(activeIds);
      },
    });

    transportRef.current = transport;
    return () => {
      transport.dispose();
      transportRef.current = null;
    };
  }, [
    transportMode,
    initialRoomCode,
    showToast,
    t.doubleBoxToast,
    t.extraTurnToast,
    t.timeoutToast,
    t.playerLeftToast,
    t.hostClosedRoomToast,
  ]);

  // Record finished match into zero-login Guest Account stats (once per match)
  useEffect(() => {
    if (onlineRoom?.status === 'finished' && onlineRoom.gameState && myPlayerId) {
      const key = `online-${onlineRoom.code}-${onlineRoom.roundNumber}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        const gs = onlineRoom.gameState;
        const draw = gs.winnerIds.length > 1;
        const won = !draw && gs.winnerIds.includes(myPlayerId);
        setGuestProfile(
          recordGuestMatchResult({ won, draw, boxesClosed: gs.scores[myPlayerId] ?? 0 }),
        );
      }
    }
  }, [onlineRoom, myPlayerId]);

  // Record Local / AI finished match into both Local Series Stats and Guest Account Stats
  useEffect(() => {
    if (!localState || localState.status !== 'finished') return;

    if (recordedLocalSeriesRoundRef.current !== localRoundNumber) {
      recordedLocalSeriesRoundRef.current = localRoundNumber;
      const isDraw = localState.winnerIds.length > 1;
      setLocalSeriesStats((prev) => {
        const next: Record<string, SeriesPlayerStats> = { ...prev };
        for (const p of localState.players) {
          const cur = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
          const won = !isDraw && localState.winnerIds.includes(p.id);
          next[p.id] = {
            wins: cur.wins + (won ? 1 : 0),
            draws: cur.draws + (isDraw ? 1 : 0),
            totalBoxes: cur.totalBoxes + (localState.scores[p.id] ?? 0),
            gamesPlayed: cur.gamesPlayed + 1,
          };
        }
        return next;
      });
    }

    if (localState.players.some((p) => p.isAI)) {
      const key = `ai-${localRoundNumber}-${localState.moveCount}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        const draw = localState.winnerIds.length > 1;
        const won = !draw && localState.winnerIds.includes('human');
        setGuestProfile(
          recordGuestMatchResult({ won, draw, boxesClosed: localState.scores['human'] ?? 0 }),
        );
      }
    }
  }, [localState, localRoundNumber]);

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
    }, 320);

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
  const handleCreateOnlineRoom = async (
    player: { guestId: string; name: string; initial: string; color: string },
    settings: RoomSettings,
  ) => {
    if (!transportRef.current || isRoomBusy) return;
    setErrorText(null);
    setIsRoomBusy(true);
    try {
      const res = await transportRef.current.createRoom(player, settings);
      if (!res?.ok || !res.room || !res.playerId || !res.token || !res.code) {
        setErrorText(mapServerError(res?.error));
        return;
      }
      saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
      setOnlineRoom(res.room);
      setOptimisticOnline(null);
      setMyPlayerId(res.playerId);
      setClockOffsetMs(res.room.serverNow - Date.now());
      setConfirmTapMode(res.room.settings.boxRows >= 6);
      const basePath = window.location.pathname || '/';
      window.history.replaceState({}, '', `${basePath}?room=${res.code}`);
    } finally {
      setIsRoomBusy(false);
    }
  };

  const handleJoinOnlineRoom = async (
    code: string,
    player: { guestId: string; name: string; initial: string; color: string },
  ) => {
    if (!transportRef.current || isRoomBusy) return;
    setErrorText(null);
    setIsRoomBusy(true);
    try {
      const existing = loadRoomSession(code);
      const res = await transportRef.current.joinRoom(code, player, existing?.token);
      if (!res?.ok || !res.room || !res.playerId || !res.token || !res.code) {
        setErrorText(mapServerError(res?.error));
        return;
      }
      saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
      setOnlineRoom(res.room);
      setOptimisticOnline(null);
      setMyPlayerId(res.playerId);
      setClockOffsetMs(res.room.serverNow - Date.now());
      setConfirmTapMode(res.room.settings.boxRows >= 6);
      const basePath = window.location.pathname || '/';
      window.history.replaceState({}, '', `${basePath}?room=${res.code}`);
    } finally {
      setIsRoomBusy(false);
    }
  };

  // ZERO-LAG Optimistic Move: renders locally in 0ms while committing atomically to Firebase!
  const handleOnlineMove = (move: Move) => {
    if (!onlineRoom || !onlineRoom.gameState || !myPlayerId) return;
    const baseState =
      optimisticOnline && optimisticOnline.roundNumber === onlineRoom.roundNumber
        ? optimisticOnline.state
        : onlineRoom.gameState;

    const expectedCount = baseState.moveCount;
    const optRes = applyMove(baseState, move, myPlayerId);
    if (!optRes.ok) return;

    // Instant 0ms local visual + audio feedback!
    prevRoundRef.current = onlineRoom.roundNumber;
    prevMoveCountRef.current = optRes.state.moveCount;
    if (optRes.state.status === 'finished') {
      playWinFanfare();
    } else if (optRes.closedBoxes.length > 0) {
      playBoxClosed(optRes.closedBoxes.length);
      showToast(optRes.closedBoxes.length >= 2 ? t.doubleBoxToast : t.extraTurnToast);
    } else {
      playPenStroke();
    }

    setOptimisticOnline({ roundNumber: onlineRoom.roundNumber, state: optRes.state });
    if (optimisticTimerRef.current) window.clearTimeout(optimisticTimerRef.current);
    optimisticTimerRef.current = window.setTimeout(() => {
      setOptimisticOnline(null);
    }, 3500);

    transportRef.current?.makeMove(move, expectedCount);
  };

  const handleLeaveOnlineRoom = () => {
    voiceMgrRef.current?.leave();
    transportRef.current?.leaveRoom();
    clearRoomSession();
    setOnlineRoom(null);
    setOptimisticOnline(null);
    setMyPlayerId(null);
    prevMoveCountRef.current = 0;
    window.history.replaceState({}, '', window.location.pathname || '/');
  };

  const handleStartLocalOrAI = (config: GameConfig) => {
    setErrorText(null);
    const state = createGameState(config);
    setLocalConfig(config);
    setLocalState(state);
    setLocalRoundNumber(1);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setConfirmTapMode(config.boxRows >= 6);
    setLocalTurnDeadline(config.blitzSeconds ? Date.now() + config.blitzSeconds * 1000 : null);
  };

  const handleLocalRematch = () => {
    if (!localConfig) return;
    const nextRound = localRoundNumber + 1;
    // Rotate starting player each round for fairness
    const rotated = localConfig.players.map(
      (_, i) => localConfig.players[(i + (nextRound - 1)) % localConfig.players.length],
    );
    const nextState = createGameState({ ...localConfig, players: rotated });
    setLocalRoundNumber(nextRound);
    setLocalState(nextState);
    setLocalTurnDeadline(
      localConfig.blitzSeconds ? Date.now() + localConfig.blitzSeconds * 1000 : null,
    );
  };

  const handleExitLocal = () => {
    setLocalState(null);
    setLocalConfig(null);
    setLocalSeriesStats({});
    setLocalRoundNumber(1);
    recordedLocalSeriesRoundRef.current = 0;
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
  const displayOnlineState =
    activeOnlineGame &&
    optimisticOnline &&
    optimisticOnline.roundNumber === onlineRoom.roundNumber &&
    optimisticOnline.state.moveCount > onlineRoom.gameState!.moveCount
      ? optimisticOnline.state
      : onlineRoom?.gameState ?? null;

  const myOnlinePlayer = onlineRoom?.players.find((p) => p.id === myPlayerId);
  const canInteractOnline = Boolean(
    activeOnlineGame &&
      displayOnlineState &&
      displayOnlineState.status === 'playing' &&
      displayOnlineState.players[displayOnlineState.currentPlayerIndex]?.id === myPlayerId,
  );

  const canInteractLocal = Boolean(
    localState &&
      localState.status === 'playing' &&
      !localState.players[localState.currentPlayerIndex]?.isAI,
  );

  const commsBarNode =
    onlineRoom && myPlayerId ? (
      <RoomCommsBar
        lang={lang}
        theme={theme}
        myPlayerId={myPlayerId}
        messages={onlineRoom.messages ?? []}
        voiceState={voiceState}
        activeVoiceCount={activeVoicePeers.length}
        onSendChat={(text) => transportRef.current?.sendChat(text)}
        onJoinVoice={() => {
          voiceMgrRef.current?.join(activeVoicePeersRef.current);
        }}
        onLeaveVoice={() => voiceMgrRef.current?.leave()}
        onToggleMicMute={() => voiceMgrRef.current?.toggleMicMute()}
        onToggleSpeakerMute={() => voiceMgrRef.current?.toggleSpeakerMute()}
      />
    ) : null;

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
          guestProfile={guestProfile}
          initialRoomCode={initialRoomCode}
          serverConnected={serverConnected}
          isBusy={isRoomBusy}
          transportMode={transportMode}
          errorText={errorText}
          onUpdateGuest={(patch) => setGuestProfile(updateGuestIdentity(patch))}
          onClearGuest={() => setGuestProfile(clearGuestFields())}
          onCreateOnlineRoom={handleCreateOnlineRoom}
          onJoinOnlineRoom={handleJoinOnlineRoom}
          onStartLocalOrAI={handleStartLocalOrAI}
        />
      )}

      {/* VIEW 2: Online Private Room Lobby */}
      {onlineRoom && onlineRoom.status === 'lobby' && myPlayerId && (
        <div>
          <OnlineLobby
            room={onlineRoom}
            myPlayerId={myPlayerId}
            lang={lang}
            theme={theme}
            transportMode={transportMode}
            onUpdateProfile={(patch) => transportRef.current?.updateProfile(patch)}
            onUpdateSettings={(patch) => transportRef.current?.updateSettings(patch)}
            onStartGame={() => transportRef.current?.startGame()}
            onLeaveRoom={handleLeaveOnlineRoom}
          />
          {commsBarNode}
        </div>
      )}

      {/* VIEW 3: Active Online Match */}
      {activeOnlineGame && displayOnlineState && (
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
            state={displayOnlineState}
            theme={theme}
            lang={lang}
            isOnline
            myPlayerId={myPlayerId ?? undefined}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
            toastText={toastText}
            seriesStats={onlineRoom.seriesStats}
            roundNumber={onlineRoom.roundNumber}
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
            state={displayOnlineState}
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
                  onClick={() => transportRef.current?.sendReaction(emoji)}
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

          {/* Live Voice + Text Chat Panel */}
          {commsBarNode}

          {onlineRoom.status === 'finished' && onlineRoom.gameState && (
            <GameOverModal
              state={onlineRoom.gameState}
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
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
            seriesStats={localSeriesStats}
            roundNumber={localRoundNumber}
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
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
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
