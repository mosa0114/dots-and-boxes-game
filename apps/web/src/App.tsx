import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckSquare, Square, Users, Lightbulb, Eye, RefreshCw, Bot, FastForward, Mail } from 'lucide-react';
import {
  applyChessMove,
  applyMove,
  applyXOMove,
  callUno,
  catchUnoPlayer,
  challengeUnoWild4,
  createChessState,
  createGameState,
  createLudoState,
  createRummy51State,
  createSnakesState,
  createUnoState,
  createXOState,
  discardRummyCard,
  drawRummyCard,
  drawUnoCard,
  getAvailableMoves,
  getAvailableXOMoves,
  getLegalChessMoves,
  layOffRummyCard,
  meldRummyGroups,
  moveLudoToken,
  offerChessDraw,
  passAfterUnoDraw,
  playUnoCard,
  resignChessGame,
  respondChessDraw,
  rollLudoDice,
  rollSnakesDice,
  suggestSafeHintMove,
  swapRummyJoker,
  timeoutChessGame,
  timeoutDotsGame,
  undoChessMove,
  type AIDifficulty,
  type ChessConfig,
  type ChessEndReason,
  type ChessMoveInput,
  type ChessState,
  type GameConfig,
  type GameState,
  type GameType,
  type LudoConfig,
  type LudoState,
  type Move,
  type PlayerInfo,
  type Rummy51AIDecision,
  type Rummy51Config,
  type Rummy51State,
  type SnakesConfig,
  type SnakesState,
  type UnoAIDecision,
  type UnoConfig,
  type UnoState,
  type XOConfig,
  type XOMove,
  type XOState,
} from '@dots/engine';
import { TRANSLATIONS, type BoardTheme, type Lang } from './i18n';
import {
  clearRoomSession,
  loadRoomSession,
  saveRoomSession,
  type PublicRoomState,
  type ReactionEvent,
  type RoomSettings,
  type Rummy51PlayerAction,
  type SeriesPlayerStats,
  type UnoPlayerAction,
} from './socket';
import {
  createRoomTransport,
  detectTransportMode,
  type RoomTransport,
} from './roomTransport';
import {
  blockPlayerInProfile,
  claimDailyLoginReward,
  claimDailyQuestReward,
  clearGuestFields,
  loadGuestProfile,
  purchaseOrEquipCosmetic,
  recordGuestMatchResult,
  recordRecentOnlinePlayers,
  removeFriendFromProfile,
  setLeaderboardOptIn,
  syncFriendsFromCloud,
  unblockPlayerInProfile,
  updateGuestIdentity,
  type GuestProfile,
} from './guestProfile';
import {
  removeLeaderboardEntries,
  submitLeaderboardScore,
  subscribePublicRooms,
  syncAllLeaderboardScores,
  type PublicRoomListing,
} from './firebaseLeaderboard';
import {
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  dismissDirectInvite,
  publishMyPresence,
  sendDirectRoomInvite,
  sendFriendRequest,
  subscribeIncomingInvites,
  subscribeSocialGraph,
  unfriendMutual,
  type DirectRoomInvite,
  type IncomingFriendRequest,
  type OutgoingFriendRequest,
} from './firebaseSocial';
import { VoiceChatManager, type VoiceStateSnapshot } from './voiceChat';
import { disposeAIWorker, requestAIMove } from './aiClient';
import {
  playBoxClosed,
  playCardFlip,
  playNotifyChime,
  playPenStroke,
  playUnoShout,
  playWinFanfare,
  setSoundMuted,
} from './sound';
import { NotebookShell } from './components/NotebookShell';
import { GameHub } from './components/GameHub';
import { SetupPanel } from './components/SetupPanel';
import { ScoreBar, type ScoreBarGameView } from './components/ScoreBar';
import { GameOverModal, type GameOverStateView } from './components/GameOverModal';
import { RoomCommsBar } from './components/RoomCommsBar';
import { ConfirmExitModal } from './components/ConfirmExitModal';
import { WelcomeProfileModal } from './components/WelcomeProfileModal';
import { GAME_REGISTRY_MAP, normalizeGameTypeId } from './gameRegistry';
import type { RulesModalTab } from './components/RulesModal';
import { usePwaInstall } from './hooks/usePwaInstall';

// Code-split all 7 game boards + Lobby + Modals so initial Hub download is >50% smaller!
const OnlineLobby = lazy(() => import('./components/OnlineLobby').then((m) => ({ default: m.OnlineLobby })));
const GameBoard = lazy(() => import('./components/GameBoard').then((m) => ({ default: m.GameBoard })));
const XOBoard = lazy(() => import('./components/XOBoard').then((m) => ({ default: m.XOBoard })));
const ChessBoard = lazy(() => import('./components/ChessBoard').then((m) => ({ default: m.ChessBoard })));
const SnakesBoard = lazy(() => import('./components/SnakesBoard').then((m) => ({ default: m.SnakesBoard })));
const LudoBoard = lazy(() => import('./components/LudoBoard').then((m) => ({ default: m.LudoBoard })));
const UnoBoard = lazy(() => import('./components/UnoBoard').then((m) => ({ default: m.UnoBoard })));
const Rummy51Board = lazy(() => import('./components/Rummy51Board').then((m) => ({ default: m.Rummy51Board })));
const QuestsShopModal = lazy(() => import('./components/QuestsShopModal').then((m) => ({ default: m.QuestsShopModal })));
const LeaderboardModal = lazy(() => import('./components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })));
const ProfileModal = lazy(() => import('./components/ProfileModal').then((m) => ({ default: m.ProfileModal })));
const RulesModal = lazy(() => import('./components/RulesModal').then((m) => ({ default: m.RulesModal })));
const InstallAppModal = lazy(() => import('./components/InstallAppModal').then((m) => ({ default: m.InstallAppModal })));
const FriendsModal = lazy(() => import('./components/FriendsModal').then((m) => ({ default: m.FriendsModal })));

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

function readGameFromUrl(): GameType {
  const params = new URLSearchParams(window.location.search);
  return normalizeGameTypeId(params.get('game')?.trim().toLowerCase());
}

function xoToScoreView(
  xo: XOState,
  seriesStats?: Record<string, SeriesPlayerStats>,
): ScoreBarGameView {
  const scores: Record<string, number> = {};
  for (const p of xo.players) {
    scores[p.id] = seriesStats?.[p.id]?.wins ?? 0;
  }
  return {
    players: xo.players,
    currentPlayerIndex: xo.currentPlayerIndex,
    scores,
    status: xo.status,
  };
}

function xoToGameOverView(
  xo: XOState,
  seriesStats?: Record<string, SeriesPlayerStats>,
): GameOverStateView {
  const scores: Record<string, number> = {};
  for (const p of xo.players) {
    scores[p.id] = seriesStats?.[p.id]?.wins ?? 0;
  }
  return {
    players: xo.players,
    scores,
    winnerIds: xo.winnerIds,
  };
}

function normalizeGameType(gt?: GameType): GameType {
  return normalizeGameTypeId(gt);
}

function genericToScoreView(
  st: { players: PlayerInfo[]; currentPlayerIndex: number; status: 'playing' | 'finished' },
  seriesStats?: Record<string, SeriesPlayerStats>,
): ScoreBarGameView {
  const scores: Record<string, number> = {};
  for (const p of st.players) {
    scores[p.id] = seriesStats?.[p.id]?.wins ?? 0;
  }
  return {
    players: st.players,
    currentPlayerIndex: st.currentPlayerIndex,
    scores,
    status: st.status,
  };
}

function genericToGameOverView(
  st: { players: PlayerInfo[]; winnerIds: string[] },
  seriesStats?: Record<string, SeriesPlayerStats>,
): GameOverStateView {
  const scores: Record<string, number> = {};
  for (const p of st.players) {
    scores[p.id] = seriesStats?.[p.id]?.wins ?? 0;
  }
  return {
    players: st.players,
    scores,
    winnerIds: st.winnerIds,
  };
}

function chessToScoreView(
  chess: ChessState,
  seriesStats?: Record<string, SeriesPlayerStats>,
): ScoreBarGameView {
  const scores: Record<string, number> = {};
  for (const p of chess.players) {
    scores[p.id] = seriesStats?.[p.id]?.wins ?? 0;
  }
  return {
    players: chess.players,
    currentPlayerIndex: chess.currentPlayerIndex,
    scores,
    status: chess.status,
  };
}

function chessToGameOverView(
  chess: ChessState,
  seriesStats?: Record<string, SeriesPlayerStats>,
): GameOverStateView {
  const scores: Record<string, number> = {};
  for (const p of chess.players) {
    scores[p.id] = seriesStats?.[p.id]?.wins ?? 0;
  }
  return {
    players: chess.players,
    scores,
    winnerIds: chess.winnerIds,
  };
}

function formatChessEndReason(
  reason: ChessEndReason | null,
  t: (typeof TRANSLATIONS)['ar'] | (typeof TRANSLATIONS)['en'],
): string | null {
  switch (reason) {
    case 'checkmate':
      return t.chessEndCheckmate;
    case 'stalemate':
      return t.chessEndStalemate;
    case 'threefold':
      return t.chessEndThreefold;
    case 'insufficient':
      return t.chessEndInsufficient;
    case 'draw':
      return t.chessEndDraw;
    case 'agreed-draw':
      return t.chessEndAgreedDraw;
    case 'resign':
      return t.chessEndResign;
    case 'timeout':
      return t.chessEndTimeout;
    default:
      return null;
  }
}

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>('ar');
  const [theme, setTheme] = useState<BoardTheme>('notebook');
  const [activeGame, setActiveGame] = useState<GameType>(() => readGameFromUrl());
  const [muted, setMuted] = useState(false);
  const [guestProfile, setGuestProfile] = useState<GuestProfile>(() => loadGuestProfile());

  const [transportMode] = useState(() => detectTransportMode());
  const [initialRoomCode, setInitialRoomCode] = useState(() => readRoomCodeFromUrl());
  const [showHub, setShowHub] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return !readRoomCodeFromUrl() && !params.get('game');
  });
  const [serverConnected, setServerConnected] = useState(false);
  const [isRoomBusy, setIsRoomBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [canOfferSpectate, setCanOfferSpectate] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileEditMode, setProfileEditMode] = useState(false);
  const [rulesModalTab, setRulesModalTab] = useState<RulesModalTab | null>(null);
  const [questsShopTab, setQuestsShopTab] = useState<'quests' | 'shop' | null>(null);
  const [leaderboardTab, setLeaderboardTab] = useState<'quickmatch' | 'leaderboard' | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomListing[]>([]);
  const [quickMatchBusy, setQuickMatchBusy] = useState(false);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const pwaInstall = usePwaInstall();

  // Detect new Service Worker version so returning players never stay stuck on stale cached UI
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let mounted = true;
    const hadController = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (mounted && hadController) setSwUpdateReady(true);
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg || !mounted) return;
      if (reg.waiting) setSwUpdateReady(true);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller && mounted) {
            setSwUpdateReady(true);
          }
        });
      });
    }).catch(() => {});
    return () => {
      mounted = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);
  const [hubQuickJoinError, setHubQuickJoinError] = useState<string | null>(null);
  const [hubQuickJoinBusy, setHubQuickJoinBusy] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [incomingInvites, setIncomingInvites] = useState<DirectRoomInvite[]>([]);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<IncomingFriendRequest[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<OutgoingFriendRequest[]>([]);
  const [socialPermissionDenied, setSocialPermissionDenied] = useState(false);
  const seenInviteIdsRef = useRef<Set<string>>(new Set());
  const seenFriendReqIdsRef = useRef<Set<string>>(new Set());
  const [pendingExitAction, setPendingExitAction] = useState<(() => void) | null>(null);
  const [lobbySwitchNotice, setLobbySwitchNotice] = useState<string | null>(null);
  const [dotsHintMove, setDotsHintMove] = useState<Move | null>(null);
  const [chessReplayMode, setChessReplayMode] = useState(false);
  const [isSnakesAnimating, setIsSnakesAnimating] = useState(false);

  // Offline (Local / AI) state for Dots & Boxes
  const [localConfig, setLocalConfig] = useState<GameConfig | null>(null);
  const [localState, setLocalState] = useState<GameState | null>(null);

  // Offline (Local / AI) state for X-O
  const [localXOConfig, setLocalXOConfig] = useState<XOConfig | null>(null);
  const [localXOState, setLocalXOState] = useState<XOState | null>(null);

  // Offline (Local / AI) state for Chess
  const [localChessConfig, setLocalChessConfig] = useState<ChessConfig | null>(null);
  const [localChessState, setLocalChessState] = useState<ChessState | null>(null);

  // Offline (Local / AI) state for Snakes & Ladders, Ludo, UNO, and Rummy 51
  const [localSnakesConfig, setLocalSnakesConfig] = useState<SnakesConfig | null>(null);
  const [localSnakesState, setLocalSnakesState] = useState<SnakesState | null>(null);
  const [localLudoConfig, setLocalLudoConfig] = useState<LudoConfig | null>(null);
  const [localLudoState, setLocalLudoState] = useState<LudoState | null>(null);
  const [localUnoConfig, setLocalUnoConfig] = useState<UnoConfig | null>(null);
  const [localUnoState, setLocalUnoState] = useState<UnoState | null>(null);
  const [localRummy51Config, setLocalRummy51Config] = useState<Rummy51Config | null>(null);
  const [localRummy51State, setLocalRummy51State] = useState<Rummy51State | null>(null);

  // Shared local series stats & timer
  const [localRoundNumber, setLocalRoundNumber] = useState(1);
  const [localSeriesTargetWins, setLocalSeriesTargetWins] = useState<number | null>(null);
  const [localSeriesStats, setLocalSeriesStats] = useState<Record<string, SeriesPlayerStats>>({});
  const [localTurnDeadline, setLocalTurnDeadline] = useState<number | null>(null);
  const [isAIThinking, setIsAIThinking] = useState(false);

  // Online room state + 0ms optimistic move state (for Dots, X-O, and Chess)
  const [onlineRoom, setOnlineRoom] = useState<PublicRoomState | null>(null);
  const [optimisticOnline, setOptimisticOnline] = useState<{
    roundNumber: number;
    state: GameState;
  } | null>(null);
  const [optimisticXO, setOptimisticXO] = useState<{
    roundNumber: number;
    state: XOState;
  } | null>(null);
  const [optimisticChess, setOptimisticChess] = useState<{
    roundNumber: number;
    state: ChessState;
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
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  const transportRef = useRef<RoomTransport | null>(null);
  const voiceMgrRef = useRef<VoiceChatManager | null>(null);
  const activeVoicePeersRef = useRef<string[]>([]);
  const prevRoundRef = useRef(0);
  const prevMoveCountRef = useRef(0);
  const optimisticTimerRef = useRef<number | null>(null);
  const recordedMatchKeyRef = useRef<string | null>(null);
  const recordedLocalSeriesRoundRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const lobbySwitchTimerRef = useRef<number | null>(null);
  const prevLobbyGameRef = useRef<GameType | null>(null);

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

  // Keep <html lang dir> and document.title synced with active game & language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    const gameName =
      activeGame === 'chess'
        ? t.chessTitle
        : activeGame === 'xo'
          ? t.xoTitle
          : activeGame === 'snakes'
            ? t.snakesTitle
            : activeGame === 'uno'
              ? t.unoTitle
              : activeGame === 'rummy51'
                ? t.rummy51Title
                : t.appTitle;
    document.title =
      lang === 'ar'
        ? `${gameName} | ألعاب الدفتر والقلم`
        : `${gameName} | Pen & Paper Arcade`;
  }, [
    lang,
    activeGame,
    t.appTitle,
    t.xoTitle,
    t.chessTitle,
    t.snakesTitle,
    t.unoTitle,
    t.rummy51Title,
  ]);

  // Keep browser URL ?room=CODE&game=... synced if Host switches game inside Lobby
  useEffect(() => {
    if (!onlineRoom) {
      prevLobbyGameRef.current = null;
      return;
    }
    const gType = normalizeGameType(onlineRoom.settings.gameType);
    const basePath = window.location.pathname || '/';
    const desired = `${basePath}?room=${onlineRoom.code}&game=${gType}`;
    if (`${window.location.pathname}${window.location.search}` !== desired) {
      window.history.replaceState({}, '', desired);
    }

    // Notify non-host guests when Host switches game inside Lobby!
    const me = onlineRoom.players.find((p) => p.id === myPlayerId);
    if (onlineRoom.status === 'lobby') {
      if (prevLobbyGameRef.current && prevLobbyGameRef.current !== gType && !me?.isHost) {
        const gLabel =
          gType === 'chess'
            ? t.chessTitle
            : gType === 'xo'
              ? t.xoTitle
              : gType === 'snakes'
                ? t.snakesTitle
                : gType === 'uno'
                  ? t.unoTitle
                  : gType === 'rummy51'
                    ? t.rummy51Title
                    : t.appTitle;
        const gRule =
          gType === 'chess'
            ? t.chessRulesHint
            : gType === 'xo'
              ? t.xoRulesHint
              : gType === 'snakes'
                ? t.snakesRulesHint
                : gType === 'uno'
                  ? t.unoRulesHint
                  : gType === 'rummy51'
                    ? t.rummy51RulesHint
                    : t.rulesHint;
        setLobbySwitchNotice(`${t.lobbyGameSwitchedToast} ${gLabel} — ${gRule}`);
        playNotifyChime(false);
        if (lobbySwitchTimerRef.current) window.clearTimeout(lobbySwitchTimerRef.current);
        lobbySwitchTimerRef.current = window.setTimeout(() => setLobbySwitchNotice(null), 6000);
      }
      prevLobbyGameRef.current = gType;
    }
  }, [
    onlineRoom?.code,
    onlineRoom?.status,
    onlineRoom?.settings.gameType,
    myPlayerId,
    t.lobbyGameSwitchedToast,
    t.chessTitle,
    t.xoTitle,
    t.appTitle,
    t.chessRulesHint,
    t.xoRulesHint,
    t.rulesHint,
  ]);

  useEffect(() => {
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      disposeAIWorker();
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
          setActiveGame(normalizeGameType(res.room.settings.gameType));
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
        setActiveGame(normalizeGameType(room.settings.gameType));
        setClockOffsetMs(room.serverNow - Date.now());

        // Reconcile optimistic Dots move
        setOptimisticOnline((prevOpt) => {
          if (!prevOpt) return null;
          if (!room.gameState || room.roundNumber !== prevOpt.roundNumber) return null;
          if (room.gameState.moveCount >= prevOpt.state.moveCount) return null;
          return prevOpt;
        });

        // Reconcile optimistic X-O move
        setOptimisticXO((prevOpt) => {
          if (!prevOpt) return null;
          if (!room.xoState || room.roundNumber !== prevOpt.roundNumber) return null;
          if (room.xoState.moveCount >= prevOpt.state.moveCount) return null;
          return prevOpt;
        });

        // Reconcile optimistic Chess move
        setOptimisticChess((prevOpt) => {
          if (!prevOpt) return null;
          if (!room.chessState || room.roundNumber !== prevOpt.roundNumber) return null;
          if (room.chessState.moveCount >= prevOpt.state.moveCount) return null;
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
              playBoxClosed(lm.closedBoxes.length, room.gameState.currentStreak || 1);
              showToast(lm.closedBoxes.length >= 2 ? t.doubleBoxToast : t.extraTurnToast);
            } else {
              playPenStroke();
            }
            prevMoveCountRef.current = mc;
          }
        } else if (room.xoState) {
          if (room.roundNumber !== prevRoundRef.current) {
            prevRoundRef.current = room.roundNumber;
            prevMoveCountRef.current = 0;
          }
          const mc = room.xoState.moveCount;
          if (mc > prevMoveCountRef.current) {
            if (room.xoState.status === 'finished') {
              playWinFanfare();
            } else {
              playPenStroke();
            }
            prevMoveCountRef.current = mc;
          }
        } else if (room.chessState) {
          if (room.roundNumber !== prevRoundRef.current) {
            prevRoundRef.current = room.roundNumber;
            prevMoveCountRef.current = 0;
          }
          const mc = room.chessState.moveCount;
          if (mc > prevMoveCountRef.current) {
            if (room.chessState.status === 'finished') {
              playWinFanfare();
            } else if (room.chessState.inCheck) {
              playNotifyChime(true);
            } else {
              playPenStroke();
            }
            prevMoveCountRef.current = mc;
          }
        } else if (room.snakesState) {
          if (room.roundNumber !== prevRoundRef.current) {
            prevRoundRef.current = room.roundNumber;
            prevMoveCountRef.current = 0;
          }
          const mc = room.snakesState.moveCount;
          if (mc > prevMoveCountRef.current) {
            if (room.snakesState.status === 'finished') playWinFanfare();
            prevMoveCountRef.current = mc;
          }
        } else if (room.unoState) {
          if (room.roundNumber !== prevRoundRef.current) {
            prevRoundRef.current = room.roundNumber;
            prevMoveCountRef.current = 0;
          }
          const mc = room.unoState.moveCount;
          if (mc > prevMoveCountRef.current) {
            if (room.unoState.status === 'finished') playWinFanfare();
            prevMoveCountRef.current = mc;
          }
        } else if (room.rummy51State) {
          if (room.roundNumber !== prevRoundRef.current) {
            prevRoundRef.current = room.roundNumber;
            prevMoveCountRef.current = 0;
          }
          const mc = room.rummy51State.moveCount;
          if (mc > prevMoveCountRef.current) {
            if (room.rummy51State.status === 'finished') playWinFanfare();
            else if (room.rummy51State.lastAction?.type === 'meld') playUnoShout();
            else playCardFlip();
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
        setOptimisticXO(null);
        setOptimisticChess(null);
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

  // Record finished online match into zero-login Guest Account stats & badges (players only)
  const prevGamesPlayedRef = useRef<number>(guestProfile.stats.gamesPlayed);
  useEffect(() => {
    if (guestProfile.stats.gamesPlayed > prevGamesPlayedRef.current) {
      prevGamesPlayedRef.current = guestProfile.stats.gamesPlayed;
      submitLeaderboardScore(guestProfile, activeGame);
    } else {
      prevGamesPlayedRef.current = guestProfile.stats.gamesPlayed;
    }
  }, [guestProfile, activeGame]);

  // Subscribe to live public open rooms list only while on Hub / Setup / Leaderboard modal
  useEffect(() => {
    if (transportMode !== 'firebase' || !serverConnected) {
      setPublicRooms([]);
      return;
    }
    if (onlineRoom) return;
    const unsub = subscribePublicRooms(setPublicRooms);
    return () => unsub();
  }, [transportMode, serverConnected, onlineRoom]);

  // Record finished online match into zero-login Guest Account stats & badges (players only)
  useEffect(() => {
    if (onlineRoom?.status === 'finished' && myPlayerId) {
      const isActivePlayer = onlineRoom.players.some((p) => p.id === myPlayerId);
      if (!isActivePlayer) return;
      const key = `online-${onlineRoom.code}-${onlineRoom.roundNumber}`;
      if (recordedMatchKeyRef.current !== key) {
        if (onlineRoom.gameState) {
          recordedMatchKeyRef.current = key;
          const gs = onlineRoom.gameState;
          const draw = gs.winnerIds.length > 1;
          const won = !draw && gs.winnerIds.includes(myPlayerId);
          setGuestProfile(
            recordGuestMatchResult({
              gameType: 'dots',
              won,
              draw,
              boxesClosed: gs.scores[myPlayerId] ?? 0,
              maxCombo: gs.maxStreakByPlayer?.[myPlayerId] ?? 0,
            }),
          );
        } else if (onlineRoom.xoState) {
          recordedMatchKeyRef.current = key;
          const xs = onlineRoom.xoState;
          const draw = xs.winnerIds.length > 1;
          const won = !draw && xs.winnerIds.includes(myPlayerId);
          setGuestProfile(
            recordGuestMatchResult({
              gameType: 'xo',
              won,
              draw,
              boxesClosed: 0,
              ultimateXOWin: won && xs.mode === 'ultimate-9',
            }),
          );
        } else if (onlineRoom.chessState) {
          recordedMatchKeyRef.current = key;
          const cs = onlineRoom.chessState;
          const draw = cs.winnerIds.length > 1;
          const won = !draw && cs.winnerIds.includes(myPlayerId);
          setGuestProfile(
            recordGuestMatchResult({
              gameType: 'chess',
              won,
              draw,
              boxesClosed: 0,
              chessQuickMate: won && cs.endReason === 'checkmate' && cs.moveCount <= 20,
            }),
          );
        } else if (onlineRoom.snakesState) {
          recordedMatchKeyRef.current = key;
          const ss = onlineRoom.snakesState;
          const won = ss.winnerIds.includes(myPlayerId);
          setGuestProfile(
            recordGuestMatchResult({ gameType: 'snakes', won, draw: false, boxesClosed: 0 }),
          );
        } else if (onlineRoom.unoState) {
          recordedMatchKeyRef.current = key;
          const us = onlineRoom.unoState;
          const won = us.winnerIds.includes(myPlayerId);
          setGuestProfile(
            recordGuestMatchResult({ gameType: 'uno', won, draw: false, boxesClosed: 0 }),
          );
        } else if (onlineRoom.rummy51State) {
          recordedMatchKeyRef.current = key;
          const rs = onlineRoom.rummy51State;
          const won = rs.winnerIds.includes(myPlayerId);
          setGuestProfile(
            recordGuestMatchResult({ gameType: 'rummy51', won, draw: false, boxesClosed: 0 }),
          );
        } else if (onlineRoom.ludoState) {
          recordedMatchKeyRef.current = key;
          const ls = onlineRoom.ludoState;
          const won = ls.winnerIds.includes(myPlayerId);
          setGuestProfile(
            recordGuestMatchResult({ gameType: 'ludo', won, draw: false, boxesClosed: 0 }),
          );
        }
      }
    }
  }, [onlineRoom, myPlayerId]);

  // Record Local / AI Dots finished match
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
      const key = `ai-dots-${localRoundNumber}-${localState.moveCount}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        const draw = localState.winnerIds.length > 1;
        const won = !draw && localState.winnerIds.includes('human');
        setGuestProfile(
          recordGuestMatchResult({
            gameType: 'dots',
            won,
            draw,
            boxesClosed: localState.scores['human'] ?? 0,
            maxCombo: localState.maxStreakByPlayer?.['human'] ?? 0,
          }),
        );
      }
    }
  }, [localState, localRoundNumber]);

  // Record Local / AI X-O finished match
  useEffect(() => {
    if (!localXOState || localXOState.status !== 'finished') return;

    if (recordedLocalSeriesRoundRef.current !== localRoundNumber) {
      recordedLocalSeriesRoundRef.current = localRoundNumber;
      const isDraw = localXOState.winnerIds.length > 1;
      setLocalSeriesStats((prev) => {
        const next: Record<string, SeriesPlayerStats> = { ...prev };
        for (const p of localXOState.players) {
          const cur = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
          const won = !isDraw && localXOState.winnerIds.includes(p.id);
          next[p.id] = {
            wins: cur.wins + (won ? 1 : 0),
            draws: cur.draws + (isDraw ? 1 : 0),
            totalBoxes: cur.totalBoxes + (won ? 1 : 0),
            gamesPlayed: cur.gamesPlayed + 1,
          };
        }
        return next;
      });
    }

    if (localXOState.players.some((p) => p.isAI)) {
      const key = `ai-xo-${localRoundNumber}-${localXOState.moveCount}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        const draw = localXOState.winnerIds.length > 1;
        const won = !draw && localXOState.winnerIds.includes('human');
        setGuestProfile(
          recordGuestMatchResult({
            gameType: 'xo',
            won,
            draw,
            boxesClosed: 0,
            ultimateXOWin: won && localXOState.mode === 'ultimate-9',
          }),
        );
      }
    }
  }, [localXOState, localRoundNumber]);

  // Record Local / AI Chess finished match
  useEffect(() => {
    if (!localChessState || localChessState.status !== 'finished') return;

    if (recordedLocalSeriesRoundRef.current !== localRoundNumber) {
      recordedLocalSeriesRoundRef.current = localRoundNumber;
      const isDraw = localChessState.winnerIds.length > 1;
      setLocalSeriesStats((prev) => {
        const next: Record<string, SeriesPlayerStats> = { ...prev };
        for (const p of localChessState.players) {
          const cur = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
          const won = !isDraw && localChessState.winnerIds.includes(p.id);
          next[p.id] = {
            wins: cur.wins + (won ? 1 : 0),
            draws: cur.draws + (isDraw ? 1 : 0),
            totalBoxes: cur.totalBoxes + (won ? 1 : 0),
            gamesPlayed: cur.gamesPlayed + 1,
          };
        }
        return next;
      });
    }

    if (localChessState.players.some((p) => p.isAI)) {
      const key = `ai-chess-${localRoundNumber}-${localChessState.moveCount}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        const draw = localChessState.winnerIds.length > 1;
        const won = !draw && localChessState.winnerIds.includes('human');
        setGuestProfile(
          recordGuestMatchResult({
            gameType: 'chess',
            won,
            draw,
            boxesClosed: 0,
            chessQuickMate:
              won && localChessState.endReason === 'checkmate' && localChessState.moveCount <= 20,
          }),
        );
      }
    }
  }, [localChessState, localRoundNumber]);

  // Record Local / AI Snakes, Ludo, UNO, and Rummy 51 finished matches
  useEffect(() => {
    const active = localSnakesState
      ? { gt: 'snakes' as const, st: localSnakesState }
      : localLudoState
        ? { gt: 'ludo' as const, st: localLudoState }
        : localUnoState
          ? { gt: 'uno' as const, st: localUnoState }
          : localRummy51State
            ? { gt: 'rummy51' as const, st: localRummy51State }
            : null;
    if (!active || active.st.status !== 'finished') return;

    if (recordedLocalSeriesRoundRef.current !== localRoundNumber) {
      recordedLocalSeriesRoundRef.current = localRoundNumber;
      const isDraw = active.st.winnerIds.length > 1;
      setLocalSeriesStats((prev) => {
        const next: Record<string, SeriesPlayerStats> = { ...prev };
        for (const p of active.st.players) {
          const cur = next[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
          const won = !isDraw && active.st.winnerIds.includes(p.id);
          next[p.id] = {
            wins: cur.wins + (won ? 1 : 0),
            draws: cur.draws + (isDraw ? 1 : 0),
            totalBoxes: cur.totalBoxes + (won ? 1 : 0),
            gamesPlayed: cur.gamesPlayed + 1,
          };
        }
        return next;
      });
    }

    if (active.st.players.some((p) => p.isAI)) {
      const key = `ai-${active.gt}-${localRoundNumber}-${active.st.moveCount}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        const won = active.st.winnerIds.includes('human');
        setGuestProfile(
          recordGuestMatchResult({
            gameType: active.gt,
            won,
            draw: false,
            boxesClosed: 0,
          }),
        );
      }
    }
  }, [localSnakesState, localLudoState, localUnoState, localRummy51State, localRoundNumber]);

  // Apply local/AI Ludo roll & token move (guarded against stale double-taps)
  const commitLocalLudoRoll = useCallback(
    (expectedMoveCount?: number, expectedPlayerId?: string) => {
      setLocalLudoState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        if (typeof expectedMoveCount === 'number' && prev.moveCount !== expectedMoveCount) {
          return prev;
        }
        const pid = expectedPlayerId ?? prev.players[prev.currentPlayerIndex]?.id;
        if (!pid) return prev;
        const res = rollLudoDice(prev, pid);
        if (!res.ok) return prev;
        return res.state;
      });
    },
    [],
  );

  const commitLocalLudoMove = useCallback(
    (tokenIndex: number, expectedMoveCount?: number, expectedPlayerId?: string) => {
      setLocalLudoState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        if (typeof expectedMoveCount === 'number' && prev.moveCount !== expectedMoveCount) {
          return prev;
        }
        const pid = expectedPlayerId ?? prev.players[prev.currentPlayerIndex]?.id;
        if (!pid) return prev;
        const res = moveLudoToken(prev, pid, tokenIndex);
        if (!res.ok) return prev;
        if (res.state.status === 'finished') playWinFanfare();
        return res.state;
      });
    },
    [],
  );

  // Apply local/AI Snakes roll (guarded against stale double-taps or out-of-turn fires)
  const commitLocalSnakesRoll = useCallback(
    (expectedMoveCount?: number, expectedPlayerId?: string) => {
      setLocalSnakesState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        if (typeof expectedMoveCount === 'number' && prev.moveCount !== expectedMoveCount) {
          return prev;
        }
        const res = rollSnakesDice(prev, expectedPlayerId);
        if (!res.ok) return prev;
        if (res.state.status === 'finished') playWinFanfare();
        return res.state;
      });
    },
    [],
  );

  // Apply local/AI UNO action (guarded against stale double-tap draws/plays)
  const commitLocalUnoAction = useCallback(
    (action: UnoPlayerAction, actorId?: string, expectedMoveCount?: number) => {
      setLocalUnoState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const isOutOfTurnShout = action.type === 'call-uno' || action.type === 'catch-uno';
        if (
          !isOutOfTurnShout &&
          typeof expectedMoveCount === 'number' &&
          prev.moveCount !== expectedMoveCount
        ) {
          return prev;
        }
        const pid = actorId ?? prev.players[prev.currentPlayerIndex]?.id;
        if (!pid) return prev;
        let res;
        if (action.type === 'play') {
          res = playUnoCard(prev, pid, action.cardId, action.chosenColor);
        } else if (action.type === 'draw') {
          res = drawUnoCard(prev, pid);
        } else if (action.type === 'pass') {
          res = passAfterUnoDraw(prev, pid);
        } else if (action.type === 'call-uno') {
          res = callUno(prev, pid);
        } else if (action.type === 'catch-uno') {
          res = catchUnoPlayer(prev, pid);
        } else {
          res = challengeUnoWild4(prev, pid, action.doChallenge);
        }
        if (!res.ok) return prev;
        if (res.state.status === 'finished') playWinFanfare();
        return res.state;
      });
    },
    [],
  );

  // Apply local/AI Rummy 51 action (guarded against stale double-tap draws/discards)
  const commitLocalRummy51Action = useCallback(
    (action: Rummy51PlayerAction, actorId?: string, expectedMoveCount?: number) => {
      setLocalRummy51State((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        if (typeof expectedMoveCount === 'number' && prev.moveCount !== expectedMoveCount) {
          return prev;
        }
        const pid = actorId ?? prev.players[prev.currentPlayerIndex]?.id;
        if (!pid) return prev;
        let res;
        if (action.type === 'draw') {
          res = drawRummyCard(prev, pid, action.source);
        } else if (action.type === 'meld') {
          res = meldRummyGroups(prev, pid, action.groups);
        } else if (action.type === 'layoff') {
          res = layOffRummyCard(prev, pid, action.cardId, action.meldId);
        } else if (action.type === 'swap-joker') {
          res = swapRummyJoker(prev, pid, action.cardId, action.meldId);
        } else {
          res = discardRummyCard(prev, pid, action.cardId);
        }
        if (!res.ok) return prev;
        if (res.state.status === 'finished') playWinFanfare();
        return res.state;
      });
    },
    [],
  );

  // Apply local/AI Dots move
  const commitLocalMove = useCallback(
    (move: Move) => {
      setDotsHintMove(null);
      setLocalState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const res = applyMove(prev, move);
        if (!res.ok) return prev;

        if (res.state.status === 'finished') {
          playWinFanfare();
          setLocalTurnDeadline(null);
        } else {
          const nextIsAI = Boolean(res.state.players[res.state.currentPlayerIndex]?.isAI);
          if (res.closedBoxes.length > 0) {
            playBoxClosed(res.closedBoxes.length, res.state.currentStreak || 1);
            showToast(res.closedBoxes.length >= 2 ? t.doubleBoxToast : t.extraTurnToast);
          } else {
            playPenStroke();
          }
          if (res.state.blitzSeconds) {
            setLocalTurnDeadline(nextIsAI ? null : Date.now() + res.state.blitzSeconds * 1000);
          }
        }
        return res.state;
      });
    },
    [showToast, t.doubleBoxToast, t.extraTurnToast],
  );

  // Apply local/AI X-O move
  const commitLocalXOMove = useCallback((move: XOMove) => {
    setLocalXOState((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const res = applyXOMove(prev, move);
      if (!res.ok) return prev;

      if (res.state.status === 'finished') {
        playWinFanfare();
        setLocalTurnDeadline(null);
      } else {
        const nextIsAI = Boolean(res.state.players[res.state.currentPlayerIndex]?.isAI);
        playPenStroke();
        if (res.state.blitzSeconds) {
          setLocalTurnDeadline(nextIsAI ? null : Date.now() + res.state.blitzSeconds * 1000);
        }
      }
      return res.state;
    });
  }, []);

  // Apply local/AI Chess move
  const commitLocalChessMove = useCallback((move: ChessMoveInput) => {
    setLocalChessState((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const res = applyChessMove(prev, move);
      if (!res.ok) return prev;

      if (res.state.status === 'finished') {
        playWinFanfare();
        setLocalTurnDeadline(null);
      } else {
        const nextIsAI = Boolean(res.state.players[res.state.currentPlayerIndex]?.isAI);
        if (res.state.inCheck) {
          playBoxClosed(1);
        } else {
          playPenStroke();
        }
        if (res.state.blitzSeconds) {
          setLocalTurnDeadline(nextIsAI ? null : Date.now() + res.state.blitzSeconds * 1000);
        }
      }
      return res.state;
    });
  }, []);

  const handleLocalChessResign = useCallback(() => {
    setLocalChessState((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const human = prev.players.find((p) => !p.isAI);
      const resigningId = prev.players.some((p) => p.isAI)
        ? (human?.id ?? prev.players[prev.currentPlayerIndex].id)
        : prev.players[prev.currentPlayerIndex].id;
      const res = resignChessGame(prev, resigningId);
      if (!res.ok) return prev;
      playWinFanfare();
      setLocalTurnDeadline(null);
      return res.state;
    });
  }, []);

  const handleLocalChessUndo = useCallback(() => {
    setLocalChessState((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const isAI = prev.players.some((p) => p.isAI);
      const steps = isAI && prev.fenHistory.length >= 3 ? 2 : 1;
      const res = undoChessMove(prev, steps);
      return res.ok ? res.state : prev;
    });
  }, []);

  const handleLocalChessOfferDraw = useCallback(() => {
    setLocalChessState((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const cur = prev.players[prev.currentPlayerIndex];
      const res = offerChessDraw(prev, cur.id);
      return res.ok ? res.state : prev;
    });
  }, []);

  const handleLocalChessRespondDraw = useCallback((accept: boolean) => {
    setLocalChessState((prev) => {
      if (!prev || prev.status !== 'playing' || !prev.drawOfferBy) return prev;
      const opp = prev.players.find((p) => p.id !== prev.drawOfferBy);
      if (!opp) return prev;
      const res = respondChessDraw(prev, opp.id, accept);
      if (!res.ok) return prev;
      if (res.state.status === 'finished') playWinFanfare();
      return res.state;
    });
  }, []);

  const handleLocalChessClockExpired = useCallback(() => {
    setLocalChessState((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const cur = prev.players[prev.currentPlayerIndex];
      const res = timeoutChessGame(prev, cur.id);
      if (!res.ok) return prev;
      playWinFanfare();
      return res.state;
    });
  }, []);

  const handleLocalDotsClockExpired = useCallback(() => {
    setLocalState((prev) => {
      if (!prev || prev.status !== 'playing') return prev;
      const cur = prev.players[prev.currentPlayerIndex];
      const res = timeoutDotsGame(prev, cur.id);
      if (!res.ok) return prev;
      playWinFanfare();
      return res.state;
    });
  }, []);

  const handleDotsHint = useCallback(() => {
    if (!localState || localState.status !== 'playing') return;
    const hint = suggestSafeHintMove(localState);
    if (!hint) return;
    setDotsHintMove(hint);
    playNotifyChime(false);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setDotsHintMove(null), 2600);
  }, [localState]);

  // Trigger AI turn for Dots & Boxes (Worker + guaranteed main-thread offline fallback!)
  useEffect(() => {
    if (!localState || localState.status !== 'playing') {
      if (!localXOState && !localChessState) setIsAIThinking(false);
      return;
    }
    const current = localState.players[localState.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }

    setIsAIThinking(true);
    const difficulty: AIDifficulty = current.aiDifficulty ?? 'medium';

    let cancelled = false;
    const delayTimer = window.setTimeout(() => {
      if (cancelled) return;
      requestAIMove({ kind: 'dots', state: localState, difficulty }).then((move) => {
        if (cancelled) return;
        if (move) commitLocalMove(move);
        else setIsAIThinking(false);
      });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
    };
  }, [localState, localXOState, localChessState, commitLocalMove]);

  // Trigger AI turn for X-O (Worker + guaranteed main-thread offline fallback!)
  useEffect(() => {
    if (!localXOState || localXOState.status !== 'playing') {
      if (!localState && !localChessState) setIsAIThinking(false);
      return;
    }
    const current = localXOState.players[localXOState.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }

    setIsAIThinking(true);
    const difficulty: AIDifficulty = current.aiDifficulty ?? 'medium';

    let cancelled = false;
    const delayTimer = window.setTimeout(() => {
      if (cancelled) return;
      requestAIMove({ kind: 'xo', state: localXOState, difficulty }).then((move) => {
        if (cancelled) return;
        if (move) commitLocalXOMove(move);
        else setIsAIThinking(false);
      });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
    };
  }, [localXOState, localState, localChessState, commitLocalXOMove]);

  // Trigger AI turn for Chess (Worker + guaranteed main-thread offline fallback!)
  useEffect(() => {
    if (!localChessState || localChessState.status !== 'playing') {
      if (!localState && !localXOState) setIsAIThinking(false);
      return;
    }
    const current = localChessState.players[localChessState.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }

    setIsAIThinking(true);
    const difficulty: AIDifficulty = current.aiDifficulty ?? 'medium';

    let cancelled = false;
    const delayTimer = window.setTimeout(() => {
      if (cancelled) return;
      requestAIMove({ kind: 'chess', fen: localChessState.fen, difficulty }).then((move) => {
        if (cancelled) return;
        if (move) commitLocalChessMove(move);
        else setIsAIThinking(false);
      });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
    };
  }, [localChessState, localState, localXOState, commitLocalChessMove]);

  // Trigger AI turn for Ludo (rolls dice automatically, then picks optimal legal pawn via AI Worker + offline fallback!)
  useEffect(() => {
    if (!localLudoState || localLudoState.status !== 'playing') {
      if (!localState && !localXOState && !localChessState && !localSnakesState && !localUnoState && !localRummy51State) {
        setIsAIThinking(false);
      }
      return;
    }
    const current = localLudoState.players[localLudoState.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }
    setIsAIThinking(true);
    const expectedMove = localLudoState.moveCount;
    const expectedId = current.id;

    if (localLudoState.turnPhase === 'roll') {
      const timer = window.setTimeout(() => {
        commitLocalLudoRoll(expectedMove, expectedId);
      }, 560);
      return () => window.clearTimeout(timer);
    }

    let cancelled = false;
    const difficulty: AIDifficulty = current.aiDifficulty ?? 'medium';
    const timer = window.setTimeout(() => {
      requestAIMove({ kind: 'ludo', state: localLudoState, difficulty }).then((tokenIdx) => {
        if (cancelled) return;
        if (typeof tokenIdx === 'number') {
          commitLocalLudoMove(tokenIdx, expectedMove, expectedId);
        }
        setIsAIThinking(false);
      });
    }, 520);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    localLudoState,
    localState,
    localXOState,
    localChessState,
    localSnakesState,
    localUnoState,
    localRummy51State,
    commitLocalLudoRoll,
    commitLocalLudoMove,
  ]);

  // Trigger AI turn for Snakes & Ladders (strictly waits until the previous move's animation finishes!)
  useEffect(() => {
    if (!localSnakesState || localSnakesState.status !== 'playing') {
      if (!localState && !localXOState && !localChessState && !localUnoState && !localRummy51State) {
        setIsAIThinking(false);
      }
      return;
    }
    const current = localSnakesState.players[localSnakesState.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }
    if (isSnakesAnimating) {
      setIsAIThinking(false);
      return;
    }
    setIsAIThinking(true);
    const expectedMove = localSnakesState.moveCount;
    const expectedId = current.id;
    const timer = window.setTimeout(() => {
      commitLocalSnakesRoll(expectedMove, expectedId);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [
    localSnakesState,
    isSnakesAnimating,
    localState,
    localXOState,
    localChessState,
    localUnoState,
    localRummy51State,
    commitLocalSnakesRoll,
  ]);

  // Trigger AI turn for UNO (Worker + guaranteed main-thread offline fallback!)
  useEffect(() => {
    if (!localUnoState || localUnoState.status !== 'playing') {
      if (!localState && !localXOState && !localChessState && !localSnakesState && !localRummy51State) {
        setIsAIThinking(false);
      }
      return;
    }
    const current = localUnoState.players[localUnoState.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }
    setIsAIThinking(true);
    const difficulty: AIDifficulty = current.aiDifficulty ?? 'medium';
    let cancelled = false;
    const lastAct = localUnoState.lastAction;
    const wasDramaticAction = Boolean(
      lastAct &&
        (lastAct.type === 'accept-draw' ||
          lastAct.type === 'uno-catch' ||
          lastAct.type === 'challenge-guilty' ||
          lastAct.type === 'challenge-innocent' ||
          (lastAct.type === 'play' &&
            lastAct.card &&
            ['skip', 'reverse', 'draw2', 'wild4', 'wild'].includes(lastAct.card.value))),
    );
    const aiPaceMs = wasDramaticAction ? 1150 : 860;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      requestAIMove({ kind: 'uno', state: localUnoState, difficulty }).then((m) => {
        if (cancelled || !m) {
          if (!cancelled) setIsAIThinking(false);
          return;
        }
        if (m.kind === 'play') {
          if (m.shouldCallUno) {
            commitLocalUnoAction({ type: 'call-uno' }, current.id);
          }
          commitLocalUnoAction({ type: 'play', cardId: m.cardId, chosenColor: m.chosenColor }, current.id);
        } else if (m.kind === 'draw') {
          commitLocalUnoAction({ type: 'draw' }, current.id);
        } else if (m.kind === 'pass') {
          commitLocalUnoAction({ type: 'pass' }, current.id);
        } else if (m.kind === 'catch') {
          commitLocalUnoAction({ type: 'catch-uno' }, current.id);
        } else if (m.kind === 'challenge') {
          commitLocalUnoAction({ type: 'challenge', doChallenge: m.acceptChallenge }, current.id);
        }
      });
    }, aiPaceMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    localUnoState,
    localState,
    localXOState,
    localChessState,
    localSnakesState,
    localRummy51State,
    commitLocalUnoAction,
  ]);

  // Trigger AI turn for Rummy 51 (Worker + guaranteed main-thread offline fallback!)
  useEffect(() => {
    if (!localRummy51State || localRummy51State.status !== 'playing') {
      if (!localState && !localXOState && !localChessState && !localSnakesState && !localUnoState) {
        setIsAIThinking(false);
      }
      return;
    }
    const current = localRummy51State.players[localRummy51State.currentPlayerIndex];
    if (!current?.isAI) {
      setIsAIThinking(false);
      return;
    }
    setIsAIThinking(true);
    const difficulty: AIDifficulty = current.aiDifficulty ?? 'medium';
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      requestAIMove({ kind: 'rummy51', state: localRummy51State, difficulty }).then((m) => {
        if (cancelled || !m) {
          if (!cancelled) setIsAIThinking(false);
          return;
        }
        if (m.kind === 'draw') {
          commitLocalRummy51Action({ type: 'draw', source: m.source }, current.id);
        } else if (m.kind === 'meld') {
          commitLocalRummy51Action({ type: 'meld', groups: m.groups }, current.id);
        } else if (m.kind === 'layoff') {
          commitLocalRummy51Action({ type: 'layoff', cardId: m.cardId, meldId: m.meldId }, current.id);
        } else if (m.kind === 'swap-joker') {
          commitLocalRummy51Action({ type: 'swap-joker', cardId: m.cardId, meldId: m.meldId }, current.id);
        } else if (m.kind === 'discard') {
          commitLocalRummy51Action({ type: 'discard', cardId: m.cardId }, current.id);
        }
      });
    }, 580);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    localRummy51State,
    localState,
    localXOState,
    localChessState,
    localSnakesState,
    localUnoState,
    commitLocalRummy51Action,
  ]);

  // Local Blitz timer auto-move (supports Dots, X-O, and Chess)
  useEffect(() => {
    if (!localTurnDeadline) return;

    if (localState && localState.status === 'playing') {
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
    }

    if (localXOState && localXOState.status === 'playing') {
      const current = localXOState.players[localXOState.currentPlayerIndex];
      if (current?.isAI) return;
      const ms = Math.max(150, localTurnDeadline - Date.now());
      const timer = window.setTimeout(() => {
        const avail = getAvailableXOMoves(localXOState);
        if (avail.length > 0) {
          const randMove = avail[Math.floor(Math.random() * avail.length)];
          showToast(t.timeoutToast);
          commitLocalXOMove(randMove);
        }
      }, ms);
      return () => window.clearTimeout(timer);
    }

    if (localChessState && localChessState.status === 'playing') {
      const current = localChessState.players[localChessState.currentPlayerIndex];
      if (current?.isAI) return;
      const ms = Math.max(150, localTurnDeadline - Date.now());
      const timer = window.setTimeout(() => {
        const avail = getLegalChessMoves(localChessState.fen);
        if (avail.length > 0) {
          const pick = avail[Math.floor(Math.random() * avail.length)];
          showToast(t.timeoutToast);
          commitLocalChessMove({ from: pick.from, to: pick.to, promotion: 'q' });
        }
      }, ms);
      return () => window.clearTimeout(timer);
    }
  }, [
    localState,
    localXOState,
    localChessState,
    localTurnDeadline,
    commitLocalMove,
    commitLocalXOMove,
    commitLocalChessMove,
    showToast,
    t.timeoutToast,
  ]);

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
      setActiveGame(normalizeGameType(res.room.settings.gameType));
      setOptimisticOnline(null);
      setOptimisticXO(null);
      setOptimisticChess(null);
      setMyPlayerId(res.playerId);
      setClockOffsetMs(res.room.serverNow - Date.now());
      setConfirmTapMode(res.room.settings.boxRows >= 6);
      const basePath = window.location.pathname || '/';
      window.history.replaceState(
        {},
        '',
        `${basePath}?room=${res.code}&game=${normalizeGameType(res.room.settings.gameType)}`,
      );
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
    setCanOfferSpectate(false);
    setIsRoomBusy(true);
    try {
      const existing = loadRoomSession(code);
      const res = await transportRef.current.joinRoom(code, player, existing?.token);
      if (!res?.ok || !res.room || !res.playerId || !res.token || !res.code) {
        setErrorText(mapServerError(res?.error));
        if (res?.error === 'ROOM_FULL' || res?.error === 'GAME_ALREADY_STARTED') {
          setCanOfferSpectate(true);
        }
        return;
      }
      saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
      setOnlineRoom(res.room);
      setActiveGame(normalizeGameType(res.room.settings.gameType));
      setOptimisticOnline(null);
      setOptimisticXO(null);
      setOptimisticChess(null);
      setChessReplayMode(false);
      setMyPlayerId(res.playerId);
      setClockOffsetMs(res.room.serverNow - Date.now());
      setConfirmTapMode(res.room.settings.boxRows >= 6);
      const basePath = window.location.pathname || '/';
      window.history.replaceState(
        {},
        '',
        `${basePath}?room=${res.code}&game=${normalizeGameType(res.room.settings.gameType)}`,
      );
    } finally {
      setIsRoomBusy(false);
    }
  };

  const handleJoinAsSpectator = async (
    code: string,
    player: { guestId: string; name: string; color: string },
  ) => {
    if (!transportRef.current || isRoomBusy) return;
    setErrorText(null);
    setCanOfferSpectate(false);
    setIsRoomBusy(true);
    try {
      const res = await transportRef.current.joinAsSpectator(code, player);
      if (!res?.ok || !res.room || !res.playerId || !res.token || !res.code) {
        setErrorText(mapServerError(res?.error));
        return;
      }
      saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
      setOnlineRoom(res.room);
      setActiveGame(normalizeGameType(res.room.settings.gameType));
      setMyPlayerId(res.playerId);
      setClockOffsetMs(res.room.serverNow - Date.now());
      const basePath = window.location.pathname || '/';
      window.history.replaceState(
        {},
        '',
        `${basePath}?room=${res.code}&game=${normalizeGameType(res.room.settings.gameType)}`,
      );
    } finally {
      setIsRoomBusy(false);
    }
  };

  // ZERO-LAG Optimistic Move for Dots & Boxes
  const handleOnlineMove = (move: Move) => {
    if (!onlineRoom || !onlineRoom.gameState || !myPlayerId) return;
    const baseState =
      optimisticOnline && optimisticOnline.roundNumber === onlineRoom.roundNumber
        ? optimisticOnline.state
        : onlineRoom.gameState;

    const expectedCount = baseState.moveCount;
    const optRes = applyMove(baseState, move, myPlayerId);
    if (!optRes.ok) return;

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
    optimisticTimerRef.current = window.setTimeout(() => setOptimisticOnline(null), 3500);

    transportRef.current?.makeMove(move, expectedCount);
  };

  // ZERO-LAG Optimistic Move for X-O
  const handleOnlineXOMove = (move: XOMove) => {
    if (!onlineRoom || !onlineRoom.xoState || !myPlayerId) return;
    const baseState =
      optimisticXO && optimisticXO.roundNumber === onlineRoom.roundNumber
        ? optimisticXO.state
        : onlineRoom.xoState;

    const expectedCount = baseState.moveCount;
    const optRes = applyXOMove(baseState, move, myPlayerId);
    if (!optRes.ok) return;

    prevRoundRef.current = onlineRoom.roundNumber;
    prevMoveCountRef.current = optRes.state.moveCount;
    if (optRes.state.status === 'finished') {
      playWinFanfare();
    } else {
      playPenStroke();
    }

    setOptimisticXO({ roundNumber: onlineRoom.roundNumber, state: optRes.state });
    if (optimisticTimerRef.current) window.clearTimeout(optimisticTimerRef.current);
    optimisticTimerRef.current = window.setTimeout(() => setOptimisticXO(null), 3500);

    transportRef.current?.makeXOMove(move, expectedCount);
  };

  // ZERO-LAG Optimistic Move for Chess
  const handleOnlineChessMove = (move: ChessMoveInput) => {
    if (!onlineRoom || !onlineRoom.chessState || !myPlayerId) return;
    const baseState =
      optimisticChess && optimisticChess.roundNumber === onlineRoom.roundNumber
        ? optimisticChess.state
        : onlineRoom.chessState;

    const expectedCount = baseState.moveCount;
    const optRes = applyChessMove(baseState, move, myPlayerId);
    if (!optRes.ok) return;

    prevRoundRef.current = onlineRoom.roundNumber;
    prevMoveCountRef.current = optRes.state.moveCount;
    if (optRes.state.status === 'finished') {
      playWinFanfare();
    } else if (optRes.state.inCheck) {
      playBoxClosed(1);
    } else {
      playPenStroke();
    }

    setOptimisticChess({ roundNumber: onlineRoom.roundNumber, state: optRes.state });
    if (optimisticTimerRef.current) window.clearTimeout(optimisticTimerRef.current);
    optimisticTimerRef.current = window.setTimeout(() => setOptimisticChess(null), 3500);

    transportRef.current?.makeChessMove(move, expectedCount);
  };

  const handleOnlineChessResign = () => {
    transportRef.current?.resignChess();
  };

  const handleLeaveOnlineRoom = () => {
    voiceMgrRef.current?.leave();
    transportRef.current?.leaveRoom();
    clearRoomSession();
    setOnlineRoom(null);
    setOptimisticOnline(null);
    setOptimisticXO(null);
    setOptimisticChess(null);
    setChessReplayMode(false);
    setLobbySwitchNotice(null);
    setCanOfferSpectate(false);
    setMyPlayerId(null);
    prevMoveCountRef.current = 0;
    setShowHub(true);
    window.history.replaceState({}, '', window.location.pathname || '/');
  };

  const clearAllLocalGames = () => {
    setLocalState(null);
    setLocalConfig(null);
    setLocalXOState(null);
    setLocalXOConfig(null);
    setLocalChessState(null);
    setLocalChessConfig(null);
    setLocalSnakesState(null);
    setLocalSnakesConfig(null);
    setLocalLudoState(null);
    setLocalLudoConfig(null);
    setLocalUnoState(null);
    setLocalUnoConfig(null);
    setLocalRummy51State(null);
    setLocalRummy51Config(null);
    setDotsHintMove(null);
    setChessReplayMode(false);
    setIsSnakesAnimating(false);
    setIsAIThinking(false);
    setLocalTurnDeadline(null);
  };

  const handleStartLocalOrAI = (config: GameConfig, seriesTargetWins: number | null) => {
    setErrorText(null);
    clearAllLocalGames();
    const state = createGameState(config);
    setLocalConfig(config);
    setLocalState(state);
    setLocalRoundNumber(1);
    setLocalSeriesTargetWins(seriesTargetWins);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setConfirmTapMode(config.boxRows >= 6);
    setLocalTurnDeadline(config.blitzSeconds ? Date.now() + config.blitzSeconds * 1000 : null);
  };

  const handleStartLocalOrAIXO = (config: XOConfig, seriesTargetWins: number | null) => {
    setErrorText(null);
    clearAllLocalGames();
    const state = createXOState(config);
    setLocalXOConfig(config);
    setLocalXOState(state);
    setLocalRoundNumber(1);
    setLocalSeriesTargetWins(seriesTargetWins);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setLocalTurnDeadline(config.blitzSeconds ? Date.now() + config.blitzSeconds * 1000 : null);
  };

  const handleStartLocalOrAIChess = (config: ChessConfig, seriesTargetWins: number | null) => {
    setErrorText(null);
    clearAllLocalGames();
    const state = createChessState(config);
    setLocalChessConfig(config);
    setLocalChessState(state);
    setLocalRoundNumber(1);
    setLocalSeriesTargetWins(seriesTargetWins);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setLocalTurnDeadline(config.blitzSeconds ? Date.now() + config.blitzSeconds * 1000 : null);
  };

  const handleStartLocalOrAISnakes = (config: SnakesConfig, seriesTargetWins: number | null) => {
    setErrorText(null);
    clearAllLocalGames();
    setLocalSnakesConfig(config);
    setLocalSnakesState(createSnakesState(config));
    setLocalRoundNumber(1);
    setLocalSeriesTargetWins(seriesTargetWins);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setShowHub(false);
  };

  const handleStartLocalOrAILudo = (config: LudoConfig, seriesTargetWins: number | null) => {
    setErrorText(null);
    clearAllLocalGames();
    setLocalLudoConfig(config);
    setLocalLudoState(createLudoState(config));
    setLocalRoundNumber(1);
    setLocalSeriesTargetWins(seriesTargetWins);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setShowHub(false);
  };

  const handleStartLocalOrAIUno = (config: UnoConfig, seriesTargetWins: number | null) => {
    setErrorText(null);
    clearAllLocalGames();
    setLocalUnoConfig(config);
    setLocalUnoState(createUnoState(config));
    setLocalRoundNumber(1);
    setLocalSeriesTargetWins(seriesTargetWins);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setShowHub(false);
  };

  const handleStartLocalOrAIRummy51 = (config: Rummy51Config, seriesTargetWins: number | null) => {
    setErrorText(null);
    clearAllLocalGames();
    setLocalRummy51Config(config);
    setLocalRummy51State(createRummy51State(config));
    setLocalRoundNumber(1);
    setLocalSeriesTargetWins(seriesTargetWins);
    setLocalSeriesStats({});
    recordedLocalSeriesRoundRef.current = 0;
    setShowHub(false);
  };

  const handleLocalNewTournament = () => {
    setChessReplayMode(false);
    setIsSnakesAnimating(false);
    setIsAIThinking(false);
    setLocalSeriesStats({});
    setLocalRoundNumber(1);
    recordedLocalSeriesRoundRef.current = 0;
    if (localConfig) {
      setLocalState(createGameState(localConfig));
      setLocalTurnDeadline(
        localConfig.blitzSeconds ? Date.now() + localConfig.blitzSeconds * 1000 : null,
      );
    } else if (localXOConfig) {
      setLocalXOState(createXOState(localXOConfig));
      setLocalTurnDeadline(
        localXOConfig.blitzSeconds ? Date.now() + localXOConfig.blitzSeconds * 1000 : null,
      );
    } else if (localChessConfig) {
      setLocalChessState(createChessState(localChessConfig));
      setLocalTurnDeadline(
        localChessConfig.blitzSeconds ? Date.now() + localChessConfig.blitzSeconds * 1000 : null,
      );
    } else if (localSnakesConfig) {
      setLocalSnakesState(createSnakesState(localSnakesConfig));
    } else if (localLudoConfig) {
      setLocalLudoState(createLudoState(localLudoConfig));
    } else if (localUnoConfig) {
      setLocalUnoState(createUnoState(localUnoConfig));
    } else if (localRummy51Config) {
      setLocalRummy51State(createRummy51State(localRummy51Config));
    }
  };

  const handleLocalRematch = () => {
    setChessReplayMode(false);
    setIsSnakesAnimating(false);
    setIsAIThinking(false);
    const nextRound = localRoundNumber + 1;
    const announceNextRound = () =>
      showToast(
        lang === 'ar'
          ? `🔁 بدأت الجولة #${nextRound} — تم تبديل دور البداية!`
          : `🔁 Round #${nextRound} started — starting turn rotated!`,
      );
    if (localConfig) {
      const rotated = localConfig.players.map(
        (_, i) => localConfig.players[(i + (nextRound - 1)) % localConfig.players.length],
      );
      const nextState = createGameState({ ...localConfig, players: rotated });
      setLocalRoundNumber(nextRound);
      setLocalState(nextState);
      setLocalTurnDeadline(
        localConfig.blitzSeconds ? Date.now() + localConfig.blitzSeconds * 1000 : null,
      );
      announceNextRound();
      return;
    }
    if (localXOConfig) {
      const swap = nextRound % 2 === 0;
      const [a, b] = localXOConfig.players;
      const players: [typeof a, typeof b] = swap
        ? [{ ...b, initial: 'X' }, { ...a, initial: 'O' }]
        : [{ ...a, initial: 'X' }, { ...b, initial: 'O' }];
      const nextState = createXOState({ ...localXOConfig, players });
      setLocalRoundNumber(nextRound);
      setLocalXOState(nextState);
      setLocalTurnDeadline(
        localXOConfig.blitzSeconds ? Date.now() + localXOConfig.blitzSeconds * 1000 : null,
      );
      announceNextRound();
      return;
    }
    if (localChessConfig) {
      const swap = nextRound % 2 === 0;
      const [a, b] = localChessConfig.players;
      const players: [typeof a, typeof b] = swap
        ? [{ ...b, initial: '♔' }, { ...a, initial: '♚' }]
        : [{ ...a, initial: '♔' }, { ...b, initial: '♚' }];
      const nextState = createChessState({ ...localChessConfig, players });
      setLocalRoundNumber(nextRound);
      setLocalChessState(nextState);
      setLocalTurnDeadline(
        localChessConfig.blitzSeconds ? Date.now() + localChessConfig.blitzSeconds * 1000 : null,
      );
      announceNextRound();
      return;
    }
    if (localSnakesConfig) {
      const rotated = localSnakesConfig.players.map(
        (_, i) => localSnakesConfig.players[(i + (nextRound - 1)) % localSnakesConfig.players.length],
      );
      setLocalRoundNumber(nextRound);
      setLocalSnakesState(createSnakesState({ ...localSnakesConfig, players: rotated }));
      announceNextRound();
      return;
    }
    if (localLudoConfig) {
      const rotated = localLudoConfig.players.map(
        (_, i) => localLudoConfig.players[(i + (nextRound - 1)) % localLudoConfig.players.length],
      );
      setLocalRoundNumber(nextRound);
      setLocalLudoState(createLudoState({ ...localLudoConfig, players: rotated }));
      announceNextRound();
      return;
    }
    if (localUnoConfig) {
      const rotated = localUnoConfig.players.map(
        (_, i) => localUnoConfig.players[(i + (nextRound - 1)) % localUnoConfig.players.length],
      );
      setLocalRoundNumber(nextRound);
      setLocalUnoState(createUnoState({ ...localUnoConfig, players: rotated }));
      announceNextRound();
      return;
    }
    if (localRummy51Config) {
      const rotated = localRummy51Config.players.map(
        (_, i) =>
          localRummy51Config.players[(i + (nextRound - 1)) % localRummy51Config.players.length],
      );
      setLocalRoundNumber(nextRound);
      setLocalRummy51State(createRummy51State({ ...localRummy51Config, players: rotated }));
      announceNextRound();
    }
  };

  const handleExitLocal = () => {
    clearAllLocalGames();
    setLocalSeriesStats({});
    setLocalSeriesTargetWins(null);
    setLocalRoundNumber(1);
    recordedLocalSeriesRoundRef.current = 0;
    setLocalTurnDeadline(null);
    setShowHub(true);
  };

  const handleCornerGameSwitch = (nextGame: GameType) => {
    setErrorText(null);
    // Allow Host to switch the room's game live while in Lobby (unless >2 players for 2P games)
    if (onlineRoom && onlineRoom.status === 'lobby') {
      const me = onlineRoom.players.find((p) => p.id === myPlayerId);
      if (me?.isHost) {
        if ((nextGame === 'xo' || nextGame === 'chess') && onlineRoom.players.length > 2) {
          return;
        }
        transportRef.current?.updateSettings({ gameType: nextGame });
        setActiveGame(nextGame);
      }
      return;
    }
    setActiveGame(nextGame);
    setShowHub(false);
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  };

  const isChalk = theme === 'chalkboard';
  const activeOnlineDots = Boolean(onlineRoom && onlineRoom.gameState && onlineRoom.status !== 'lobby');
  const activeOnlineXO = Boolean(onlineRoom && onlineRoom.xoState && onlineRoom.status !== 'lobby');
  const activeOnlineChess = Boolean(
    onlineRoom && onlineRoom.chessState && onlineRoom.status !== 'lobby',
  );
  const activeOnlineSnakes = Boolean(
    onlineRoom && onlineRoom.snakesState && onlineRoom.status !== 'lobby',
  );
  const activeOnlineLudo = Boolean(
    onlineRoom && onlineRoom.ludoState && onlineRoom.status !== 'lobby',
  );
  const activeOnlineUno = Boolean(
    onlineRoom && onlineRoom.unoState && onlineRoom.status !== 'lobby',
  );
  const activeOnlineRummy51 = Boolean(
    onlineRoom && onlineRoom.rummy51State && onlineRoom.status !== 'lobby',
  );
  const inActiveMatch = Boolean(
    activeOnlineDots ||
      activeOnlineXO ||
      activeOnlineChess ||
      activeOnlineSnakes ||
      activeOnlineLudo ||
      activeOnlineUno ||
      activeOnlineRummy51 ||
      localState ||
      localXOState ||
      localChessState ||
      localSnakesState ||
      localLudoState ||
      localUnoState ||
      localRummy51State,
  );

  const displayOnlineDots =
    activeOnlineDots &&
    onlineRoom?.gameState &&
    optimisticOnline &&
    optimisticOnline.roundNumber === onlineRoom.roundNumber &&
    optimisticOnline.state.moveCount > onlineRoom.gameState.moveCount
      ? optimisticOnline.state
      : onlineRoom?.gameState ?? null;

  const displayOnlineXO =
    activeOnlineXO &&
    onlineRoom?.xoState &&
    optimisticXO &&
    optimisticXO.roundNumber === onlineRoom.roundNumber &&
    optimisticXO.state.moveCount > onlineRoom.xoState.moveCount
      ? optimisticXO.state
      : onlineRoom?.xoState ?? null;

  const displayOnlineChess =
    activeOnlineChess &&
    onlineRoom?.chessState &&
    optimisticChess &&
    optimisticChess.roundNumber === onlineRoom.roundNumber &&
    optimisticChess.state.moveCount > onlineRoom.chessState.moveCount
      ? optimisticChess.state
      : onlineRoom?.chessState ?? null;

  const myOnlinePlayer = onlineRoom?.players.find((p) => p.id === myPlayerId);
  const mySpectator = onlineRoom?.spectators?.find((s) => s.id === myPlayerId);
  const isSpectator = Boolean(onlineRoom && myPlayerId && !myOnlinePlayer && mySpectator);

  const inPlayingMatch = Boolean(
    (!isSpectator && onlineRoom?.status === 'playing') ||
      localState?.status === 'playing' ||
      localXOState?.status === 'playing' ||
      localChessState?.status === 'playing' ||
      localSnakesState?.status === 'playing' ||
      localLudoState?.status === 'playing' ||
      localUnoState?.status === 'playing' ||
      localRummy51State?.status === 'playing',
  );

  // Browser tab / accidental refresh guard while actively playing
  useEffect(() => {
    if (!inPlayingMatch) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [inPlayingMatch]);

  // Phone & Browser Back-Button Navigation: always return to the Main Hub instead of exiting the app!
  const logicalView: 'hub' | 'setup' | 'room' =
    onlineRoom || inActiveMatch ? 'room' : showHub ? 'hub' : 'setup';
  const prevLogicalViewRef = useRef<'hub' | 'setup' | 'room'>(logicalView);
  const navSnapshotRef = useRef({
    logicalView,
    inPlayingMatch,
    inActiveMatch,
    hasOnlineRoom: Boolean(onlineRoom),
    profileOpen,
    rulesOpen: Boolean(rulesModalTab),
    questsOpen: Boolean(questsShopTab),
    leaderboardOpen: Boolean(leaderboardTab),
    installOpen: pwaInstall.showGuideModal,
    exitOpen: Boolean(pendingExitAction),
    leaveOnline: handleLeaveOnlineRoom,
    exitLocal: handleExitLocal,
  });
  navSnapshotRef.current = {
    logicalView,
    inPlayingMatch,
    inActiveMatch,
    hasOnlineRoom: Boolean(onlineRoom),
    profileOpen,
    rulesOpen: Boolean(rulesModalTab),
    questsOpen: Boolean(questsShopTab),
    leaderboardOpen: Boolean(leaderboardTab),
    installOpen: pwaInstall.showGuideModal,
    exitOpen: Boolean(pendingExitAction),
    leaveOnline: handleLeaveOnlineRoom,
    exitLocal: handleExitLocal,
  };

  // Seed initial history entry & push a history layer whenever moving deeper than the Main Hub
  useEffect(() => {
    if (!window.history.state || !window.history.state.agyView) {
      window.history.replaceState({ agyView: logicalView }, '', window.location.href);
    }
    if (logicalView !== 'hub' && prevLogicalViewRef.current === 'hub') {
      window.history.pushState({ agyView: logicalView }, '', window.location.href);
    } else if (logicalView === 'room' && prevLogicalViewRef.current === 'setup') {
      window.history.pushState({ agyView: 'room' }, '', window.location.href);
    }
    prevLogicalViewRef.current = logicalView;
  }, [logicalView]);

  useEffect(() => {
    const onPopState = () => {
      const snap = navSnapshotRef.current;
      if (snap.exitOpen) {
        setPendingExitAction(null);
        window.history.pushState({ agyView: snap.logicalView }, '', window.location.href);
        return;
      }
      if (snap.rulesOpen) {
        setRulesModalTab(null);
        window.history.pushState({ agyView: snap.logicalView }, '', window.location.href);
        return;
      }
      if (snap.questsOpen) {
        setQuestsShopTab(null);
        window.history.pushState({ agyView: snap.logicalView }, '', window.location.href);
        return;
      }
      if (snap.leaderboardOpen) {
        setLeaderboardTab(null);
        window.history.pushState({ agyView: snap.logicalView }, '', window.location.href);
        return;
      }
      if (snap.installOpen) {
        pwaInstall.setShowGuideModal(false);
        window.history.pushState({ agyView: snap.logicalView }, '', window.location.href);
        return;
      }
      if (snap.profileOpen) {
        setProfileOpen(false);
        setProfileEditMode(false);
        window.history.pushState({ agyView: snap.logicalView }, '', window.location.href);
        return;
      }
      if (snap.inPlayingMatch) {
        window.history.pushState({ agyView: 'room' }, '', window.location.href);
        setPendingExitAction(() => (snap.hasOnlineRoom ? snap.leaveOnline : snap.exitLocal));
        return;
      }
      if (snap.hasOnlineRoom) {
        snap.leaveOnline();
        return;
      }
      if (snap.inActiveMatch) {
        snap.exitLocal();
        return;
      }
      if (snap.logicalView === 'setup') {
        setShowHub(true);
        setErrorText(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const requestProtectedExit = (action: () => void) => {
    if (inPlayingMatch) {
      setPendingExitAction(() => action);
      return;
    }
    action();
  };

  const localTournamentWinnerId = useMemo(() => {
    if (!localSeriesTargetWins || localSeriesTargetWins < 2) return null;
    for (const [pid, st] of Object.entries(localSeriesStats)) {
      if (st.wins >= localSeriesTargetWins) return pid;
    }
    return null;
  }, [localSeriesStats, localSeriesTargetWins]);

  const disableGameSwitch =
    inActiveMatch || Boolean(onlineRoom && onlineRoom.status === 'lobby' && !myOnlinePlayer?.isHost);
  const disableTwoPlayerGames = Boolean(
    onlineRoom && onlineRoom.status === 'lobby' && onlineRoom.players.length > 2,
  );

  const canInteractOnlineDots = Boolean(
    activeOnlineDots &&
      displayOnlineDots &&
      displayOnlineDots.status === 'playing' &&
      displayOnlineDots.players[displayOnlineDots.currentPlayerIndex]?.id === myPlayerId,
  );

  const canInteractOnlineXO = Boolean(
    activeOnlineXO &&
      displayOnlineXO &&
      displayOnlineXO.status === 'playing' &&
      displayOnlineXO.players[displayOnlineXO.currentPlayerIndex]?.id === myPlayerId,
  );

  const canInteractOnlineChess = Boolean(
    activeOnlineChess &&
      displayOnlineChess &&
      displayOnlineChess.status === 'playing' &&
      displayOnlineChess.players[displayOnlineChess.currentPlayerIndex]?.id === myPlayerId,
  );

  const canInteractLocalDots = Boolean(
    localState &&
      localState.status === 'playing' &&
      !localState.players[localState.currentPlayerIndex]?.isAI,
  );

  const canInteractLocalXO = Boolean(
    localXOState &&
      localXOState.status === 'playing' &&
      !localXOState.players[localXOState.currentPlayerIndex]?.isAI,
  );

  const canInteractLocalChess = Boolean(
    localChessState &&
      localChessState.status === 'playing' &&
      !localChessState.players[localChessState.currentPlayerIndex]?.isAI,
  );

  const onlineXOScoreView = useMemo(
    () => (displayOnlineXO ? xoToScoreView(displayOnlineXO, onlineRoom?.seriesStats) : null),
    [displayOnlineXO, onlineRoom?.seriesStats],
  );

  const localXOScoreView = useMemo(
    () => (localXOState ? xoToScoreView(localXOState, localSeriesStats) : null),
    [localXOState, localSeriesStats],
  );

  const onlineChessScoreView = useMemo(
    () => (displayOnlineChess ? chessToScoreView(displayOnlineChess, onlineRoom?.seriesStats) : null),
    [displayOnlineChess, onlineRoom?.seriesStats],
  );

  const localChessScoreView = useMemo(
    () => (localChessState ? chessToScoreView(localChessState, localSeriesStats) : null),
    [localChessState, localSeriesStats],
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

  const handleToggleLeaderboardOptIn = useCallback(async (enabled: boolean) => {
    const updated = setLeaderboardOptIn(enabled);
    setGuestProfile(updated);
    if (enabled) {
      await syncAllLeaderboardScores(updated);
    } else {
      await removeLeaderboardEntries(updated.guestId);
    }
  }, []);

  // Publish live social presence for Friends & listen for direct room invites
  useEffect(() => {
    if (transportMode !== 'firebase' || !serverConnected || !guestProfile.name.trim()) return;
    publishMyPresence(
      guestProfile,
      onlineRoom
        ? { code: onlineRoom.code, gameType: normalizeGameType(onlineRoom.settings.gameType) }
        : null,
    );
  }, [
    transportMode,
    serverConnected,
    guestProfile.guestId,
    guestProfile.name,
    guestProfile.initial,
    guestProfile.color,
    onlineRoom?.code,
    onlineRoom?.settings.gameType,
  ]);

  useEffect(() => {
    if (transportMode !== 'firebase' || !serverConnected || !guestProfile.guestId) return;
    return subscribeIncomingInvites(guestProfile.guestId, guestProfile.blockedIds, (invites) => {
      setIncomingInvites(invites);
      for (const inv of invites) {
        if (!seenInviteIdsRef.current.has(inv.id)) {
          seenInviteIdsRef.current.add(inv.id);
          playNotifyChime();
        }
      }
    });
  }, [transportMode, serverConnected, guestProfile.guestId, guestProfile.blockedIds]);

  // Live Mutual Friends + Incoming/Outgoing Friend Requests Sync
  useEffect(() => {
    if (transportMode !== 'firebase' || !serverConnected || !guestProfile.guestId) return;
    return subscribeSocialGraph(guestProfile.guestId, guestProfile.blockedIds, (snap) => {
      setSocialPermissionDenied(Boolean(snap.permissionDenied));
      setIncomingFriendRequests(snap.incoming);
      setOutgoingFriendRequests(snap.outgoing);
      if (!snap.permissionDenied) {
        setGuestProfile((prev) => {
          const prevKey = prev.friends.map((f) => `${f.guestId}:${f.name}`).join('|');
          const nextKey = snap.friends.map((f) => `${f.guestId}:${f.name}`).join('|');
          if (prevKey === nextKey) return prev;
          return syncFriendsFromCloud(snap.friends);
        });
      }
      for (const req of snap.incoming) {
        if (!seenFriendReqIdsRef.current.has(req.fromGuestId)) {
          seenFriendReqIdsRef.current.add(req.fromGuestId);
          playNotifyChime();
        }
      }
    });
  }, [transportMode, serverConnected, guestProfile.guestId, guestProfile.blockedIds]);

  // Remember recent online players so you can add them as Friends in 1 tap!
  useEffect(() => {
    if (!onlineRoom || onlineRoom.players.length < 2) return;
    const humansWithIds = onlineRoom.players.filter(
      (p) => !p.isBot && p.guestId && p.guestId !== guestProfile.guestId,
    );
    if (humansWithIds.length === 0) return;
    setGuestProfile(recordRecentOnlinePlayers(humansWithIds));
  }, [onlineRoom?.code, onlineRoom?.players.length, guestProfile.guestId]);

  const offlineOpponentInMatch =
    onlineRoom && onlineRoom.status === 'playing' && myOnlinePlayer?.isHost
      ? onlineRoom.players.find((p) => !p.isHost && !p.isBot && !p.connected) ?? null
      : null;

  const spectatorBannerNode = (
    <>
      {isSpectator && onlineRoom && (
        <div
          data-testid="spectator-banner"
          className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold ${
            isChalk
              ? 'border-sky-400/40 bg-sky-400/15 text-sky-100'
              : 'border-blue-300 bg-blue-50 text-blue-900'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Eye className="h-4 w-4" />
            {t.spectatorModeBanner}
          </span>
          <button
            type="button"
            data-testid="spectator-queue-btn"
            onClick={() => transportRef.current?.toggleSpectatorQueue()}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-white transition ${
              mySpectator?.wantsToPlayNext
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {mySpectator?.wantsToPlayNext ? t.spectatorQueueActive : t.spectatorQueueJoin}
          </button>
        </div>
      )}

      {offlineOpponentInMatch && (
        <div
          data-testid="offline-player-rescue-banner"
          className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
            isChalk
              ? 'border-amber-300/45 bg-amber-400/15 text-amber-100'
              : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <span>
            {lang === 'ar'
              ? `اللاعب «${offlineOpponentInMatch.name}» انقطع اتصاله — يمكنك إكمال اللعب بدونه:`
              : `“${offlineOpponentInMatch.name}” disconnected — keep playing seamlessly:`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="rescue-replace-bot-btn"
              onClick={() => transportRef.current?.replacePlayerWithBot(offlineOpponentInMatch.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-violet-700 cursor-pointer"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'استبدله ببوت ذكي' : 'Replace with AI Bot'}</span>
            </button>
            <button
              type="button"
              data-testid="rescue-skip-turn-btn"
              onClick={() => transportRef.current?.skipCurrentTurn()}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-blue-700 cursor-pointer"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'تخطي الدور' : 'Skip Turn'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );

  return (
    <NotebookShell
      lang={lang}
      theme={theme}
      arenaSkin={guestProfile.cosmetics?.equippedArenaSkin ?? 'default'}
      muted={muted}
      activeGame={activeGame}
      isHubView={showHub && !onlineRoom && !inActiveMatch}
      inActiveMatch={inActiveMatch}
      disableGameSwitch={disableGameSwitch}
      disableTwoPlayerGames={disableTwoPlayerGames}
      badgesCount={guestProfile.stats.badges.length}
      onChangeGame={handleCornerGameSwitch}
      onOpenProfile={
        showHub
          ? undefined
          : () => {
              setProfileEditMode(false);
              setProfileOpen(true);
            }
      }
      onOpenRules={() => setRulesModalTab('rules')}
      onOpenLegal={() => setRulesModalTab('legal')}
      showInstallBtn={!pwaInstall.isInstalled}
      onInstallApp={pwaInstall.triggerInstall}
      onExitMatch={() =>
        requestProtectedExit(onlineRoom ? handleLeaveOnlineRoom : handleExitLocal)
      }
      onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
      onChangeTheme={setTheme}
      onToggleMute={toggleMute}
    >
      {/* Non-intrusive Service Worker Update Banner */}
      {/* Live Incoming Friend Request Toast (Accept or Decline right away from anywhere!) */}
      {incomingFriendRequests.length > 0 && !inActiveMatch && !friendsOpen && (
        <div
          data-testid="incoming-friend-request-banner"
          className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2.5 text-xs font-bold shadow-md ${
            isChalk
              ? 'border-violet-400/60 bg-violet-500/20 text-violet-50'
              : 'border-violet-300 bg-violet-50 text-violet-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Users className="h-4 w-4 shrink-0 text-violet-600" />
            <span className="leading-snug">
              {lang === 'ar'
                ? `أرسل لك «${incomingFriendRequests[0].fromName}» طلب صداقة`
                : `${incomingFriendRequests[0].fromName} sent you a friend request`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="banner-accept-friend-btn"
              onClick={async () => {
                const req = incomingFriendRequests[0];
                const ok = await acceptFriendRequest(guestProfile, req);
                if (ok) playNotifyChime();
              }}
              className="btn-game-success rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer"
            >
              {lang === 'ar' ? 'قبول' : 'Accept'}
            </button>
            <button
              type="button"
              data-testid="banner-decline-friend-btn"
              onClick={() =>
                declineOrCancelFriendRequest(
                  guestProfile.guestId,
                  incomingFriendRequests[0].fromGuestId,
                )
              }
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                isChalk ? 'border-white/20 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
              }`}
            >
              {lang === 'ar' ? 'رفض' : 'Decline'}
            </button>
          </div>
        </div>
      )}

      {/* Live Incoming Direct Room Invite Toast (1-tap Join from a Friend!) */}
      {incomingInvites.length > 0 && !inActiveMatch && (
        <div
          data-testid="incoming-friend-invite-banner"
          className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2.5 text-xs font-bold shadow-md ${
            isChalk
              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-50'
              : 'border-emerald-400 bg-emerald-50 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="leading-snug">
              {lang === 'ar'
                ? `دعاك «${incomingInvites[0].fromName}» للعب ${GAME_REGISTRY_MAP[incomingInvites[0].gameType]?.shortAr ?? ''} (${incomingInvites[0].roomCode})`
                : `${incomingInvites[0].fromName} invited you to play ${GAME_REGISTRY_MAP[incomingInvites[0].gameType]?.shortEn ?? ''} (${incomingInvites[0].roomCode})`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="accept-friend-invite-btn"
              onClick={async () => {
                const inv = incomingInvites[0];
                await dismissDirectInvite(guestProfile.guestId, inv.id);
                setIncomingInvites((prev) => prev.filter((x) => x.id !== inv.id));
                const name = guestProfile.name.trim() || (lang === 'ar' ? 'لاعب' : 'Player');
                const initial =
                  inv.gameType === 'chess'
                    ? '♚'
                    : inv.gameType === 'xo'
                      ? 'O'
                      : guestProfile.initial.trim() || Array.from(name)[0] || '★';
                setActiveGame(inv.gameType);
                setShowHub(false);
                await handleJoinOnlineRoom(inv.roomCode, {
                  guestId: guestProfile.guestId,
                  name,
                  initial,
                  color: guestProfile.color,
                });
              }}
              className="btn-game-success rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer"
            >
              {lang === 'ar' ? 'انضمام الآن' : 'Join Now'}
            </button>
            <button
              type="button"
              onClick={() => {
                const inv = incomingInvites[0];
                dismissDirectInvite(guestProfile.guestId, inv.id);
                setIncomingInvites((prev) => prev.filter((x) => x.id !== inv.id));
              }}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                isChalk ? 'border-white/20 hover:bg-white/10' : 'border-slate-300 bg-white hover:bg-slate-100'
              }`}
            >
              {lang === 'ar' ? 'تجاهل' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}

      {swUpdateReady && !inActiveMatch && (
        <div
          data-testid="sw-update-banner"
          className={`mb-3 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            isChalk
              ? 'border-amber-300/40 bg-amber-400/15 text-amber-100'
              : 'border-blue-200 bg-blue-50 text-blue-900'
          }`}
        >
          <span>
            {lang === 'ar'
              ? 'يوجد إصدار جديد جاهز للتطبيق'
              : 'A newer version of the app is ready'}
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'تحديث الآن' : 'Reload'}</span>
          </button>
        </div>
      )}

      {/* Reassuring Offline Ready Banner (when no internet, lets players know AI & Local work 100%!) */}
      <Suspense
        fallback={
          <div className="py-12 flex flex-col items-center justify-center gap-2 opacity-70">
            <div className="h-6 w-6 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
            <span className="text-xs font-medium">
              {lang === 'ar' ? 'جاري تجهيز الطاولة...' : 'Loading table...'}
            </span>
          </div>
        }
      >
      {!isBrowserOnline && !inActiveMatch && !onlineRoom && (
        <div
          data-testid="offline-mode-banner"
          className={`mb-3 flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold ${
            isChalk
              ? 'border-amber-300/40 bg-amber-400/15 text-amber-100'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <span>📡</span>
          <span>
            {lang === 'ar'
              ? 'وضع عدم الاتصال (أوفلاين) — اللعب ضد الكمبيوتر واللعب المحلي يعملان بالكامل!'
              : 'Offline Mode — Playing vs Robot & Local Pass-and-Play work 100%!'}
          </span>
        </div>
      )}

      {/* VIEW 0 / VIEW 1: Arcade Hub OR Game Setup Menu */}
      {!onlineRoom &&
        !localState &&
        !localXOState &&
        !localChessState &&
        !localSnakesState &&
        !localLudoState &&
        !localUnoState &&
        !localRummy51State &&
        (showHub ? (
          <GameHub
            lang={lang}
            theme={theme}
            guestProfile={guestProfile}
            serverConnected={serverConnected}
            publicRoomsCount={publicRooms.length}
            pendingFriendRequestsCount={incomingFriendRequests.length}
            quickJoinError={hubQuickJoinError}
            quickJoinBusy={hubQuickJoinBusy}
            onClearQuickJoinError={() => setHubQuickJoinError(null)}
            onOpenQuestsShop={(tab = 'quests') => setQuestsShopTab(tab)}
            onOpenLeaderboard={(tab = 'quickmatch') => setLeaderboardTab(tab)}
            onOpenFriends={() => setFriendsOpen(true)}
            onSelectGame={(g) => {
              setActiveGame(g);
              setShowHub(false);
              setErrorText(null);
              setHubQuickJoinError(null);
            }}
            onQuickJoinCode={async (code) => {
              setHubQuickJoinError(null);
              setHubQuickJoinBusy(true);
              try {
                const peek = transportRef.current
                  ? await transportRef.current.peekRoomGameType(code)
                  : null;
                if (!peek) {
                  setHubQuickJoinError(t.errRoomNotFound);
                  return;
                }
                setActiveGame(peek);
                setInitialRoomCode(code);
                const savedName = guestProfile.name.trim();
                const savedInit = guestProfile.initial.trim();
                const readyForDirectJoin = Boolean(savedName && (peek !== 'dots' || savedInit));
                if (readyForDirectJoin) {
                  const effInit =
                    peek === 'dots'
                      ? savedInit
                      : peek === 'chess'
                        ? '♚'
                        : peek === 'xo'
                          ? 'O'
                          : Array.from(savedName)[0] || '★';
                  setShowHub(false);
                  await handleJoinOnlineRoom(code, {
                    guestId: guestProfile.guestId,
                    name: savedName,
                    initial: effInit,
                    color: guestProfile.color,
                  });
                } else {
                  setErrorText(
                    lang === 'ar'
                      ? `تم العثور على الغرفة (${code}) — أدخل اسمك واضغط انضمام للغرفة!`
                      : `Room (${code}) found — enter your name and tap Join Room!`,
                  );
                  setShowHub(false);
                }
              } finally {
                setHubQuickJoinBusy(false);
              }
            }}
            onOpenProfile={() => {
              setProfileEditMode(false);
              setProfileOpen(true);
            }}
          />
        ) : (
        <SetupPanel
          lang={lang}
          theme={theme}
          activeGame={activeGame}
          guestProfile={guestProfile}
          initialRoomCode={initialRoomCode}
          serverConnected={serverConnected}
          isBusy={isRoomBusy}
          transportMode={transportMode}
          errorText={errorText}
          canOfferSpectate={canOfferSpectate}
          onUpdateGuest={(patch) => setGuestProfile(updateGuestIdentity(patch))}
          onClearGuest={() => setGuestProfile(clearGuestFields())}
          onCreateOnlineRoom={handleCreateOnlineRoom}
          onJoinOnlineRoom={handleJoinOnlineRoom}
          onJoinAsSpectator={handleJoinAsSpectator}
          onPeekRoomGameType={(code) =>
            transportRef.current ? transportRef.current.peekRoomGameType(code) : Promise.resolve(null)
          }
          onStartLocalOrAI={handleStartLocalOrAI}
          onStartLocalOrAIXO={handleStartLocalOrAIXO}
          onStartLocalOrAIChess={handleStartLocalOrAIChess}
          onStartLocalOrAISnakes={handleStartLocalOrAISnakes}
          onStartLocalOrAILudo={handleStartLocalOrAILudo}
          onStartLocalOrAIUno={handleStartLocalOrAIUno}
          onStartLocalOrAIRummy51={handleStartLocalOrAIRummy51}
          onBackToHub={() => {
            setShowHub(true);
            setErrorText(null);
            window.history.replaceState({ agyView: 'hub' }, '', window.location.pathname || '/');
          }}
          onOpenProfileEdit={() => {
            setProfileEditMode(true);
            setProfileOpen(true);
          }}
          onOpenRules={() => setRulesModalTab('rules')}
        />
      ))}

      {/* VIEW 2: Online Private Room Lobby */}
      {onlineRoom && onlineRoom.status === 'lobby' && myPlayerId && (
        <div>
          <OnlineLobby
            room={onlineRoom}
            myPlayerId={myPlayerId}
            isSpectator={isSpectator}
            gameSwitchNotice={lobbySwitchNotice}
            lang={lang}
            theme={theme}
            transportMode={transportMode}
            onUpdateProfile={(patch) => transportRef.current?.updateProfile(patch)}
            onUpdateSettings={(patch) => transportRef.current?.updateSettings(patch)}
            onAddBotPlayer={() => transportRef.current?.addBotPlayer()}
            onRemovePlayer={(pid) => transportRef.current?.removePlayer(pid)}
            onOpenInviteFriends={() => setFriendsOpen(true)}
            onAddFriendPlayer={async (pl) => {
              const res = await sendFriendRequest(guestProfile, pl.guestId, pl);
              if (res.ok) {
                playNotifyChime();
                showToast(
                  res.status === 'auto_accepted'
                    ? lang === 'ar'
                      ? `أصبحتما أصدقاء مع ${pl.name}`
                      : `Now friends with ${pl.name}`
                    : lang === 'ar'
                      ? `تم إرسال طلب صداقة إلى ${pl.name}`
                      : `Friend request sent to ${pl.name}`,
                );
              }
            }}
            friendIds={guestProfile.friends.map((f) => f.guestId)}
            outgoingRequestIds={outgoingFriendRequests.map((r) => r.toGuestId)}
            onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
            onPlayBotFallback={() => {
              const gType = normalizeGameType(onlineRoom.settings.gameType);
              const myName = guestProfile.name.trim() || (lang === 'ar' ? 'لاعب' : 'Player');
              const myInit = guestProfile.initial.trim() || Array.from(myName)[0] || '★';
              const myCol = guestProfile.color || '#1D4ED8';
              const botCol = myCol === '#DC2626' ? '#1D4ED8' : '#DC2626';
              handleLeaveOnlineRoom();
              setActiveGame(gType);
              if (gType === 'chess') {
                handleStartLocalOrAIChess(
                  {
                    blitzSeconds: null,
                    clock: onlineRoom.settings.chessClock ?? null,
                    players: [
                      { id: 'human', name: myName, initial: '♔', color: myCol },
                      { id: 'ai-bot', name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot', initial: '♚', color: botCol, isAI: true, aiDifficulty: 'medium' },
                    ],
                  },
                  null,
                );
              } else if (gType === 'xo') {
                handleStartLocalOrAIXO(
                  {
                    mode: onlineRoom.settings.xoMode ?? 'classic-3',
                    blitzSeconds: null,
                    players: [
                      { id: 'human', name: myName, initial: 'X', color: myCol },
                      { id: 'ai-bot', name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot', initial: 'O', color: botCol, isAI: true, aiDifficulty: 'medium' },
                    ],
                  },
                  null,
                );
              } else if (gType === 'snakes') {
                handleStartLocalOrAISnakes(
                  {
                    players: [
                      { id: 'human', name: myName, initial: myInit, color: myCol },
                      { id: 'ai-bot-1', name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot', initial: 'B1', color: botCol, isAI: true, aiDifficulty: 'medium' },
                    ],
                  },
                  null,
                );
              } else if (gType === 'ludo') {
                handleStartLocalOrAILudo(
                  {
                    quickMode: true,
                    players: [
                      { id: 'human', name: myName, initial: myInit, color: myCol },
                      { id: 'ai-bot-1', name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot', initial: 'B1', color: botCol, isAI: true, aiDifficulty: 'medium' },
                    ],
                  },
                  null,
                );
              } else if (gType === 'uno') {
                handleStartLocalOrAIUno(
                  {
                    allowStacking: true,
                    players: [
                      { id: 'human', name: myName, initial: myInit, color: myCol },
                      { id: 'ai-bot-1', name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot', initial: 'B1', color: botCol, isAI: true, aiDifficulty: 'medium' },
                    ],
                  },
                  null,
                );
              } else if (gType === 'rummy51') {
                handleStartLocalOrAIRummy51(
                  {
                    players: [
                      { id: 'human', name: myName, initial: myInit, color: myCol },
                      { id: 'ai-bot-1', name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot', initial: 'B1', color: botCol, isAI: true, aiDifficulty: 'medium' },
                    ],
                  },
                  null,
                );
              } else {
                handleStartLocalOrAI(
                  {
                    boxRows: 4,
                    boxCols: 4,
                    variant: 'classic',
                    blitzSeconds: null,
                    players: [
                      { id: 'human', name: myName, initial: myInit, color: myCol },
                      { id: 'ai-bot', name: lang === 'ar' ? 'الكمبيوتر' : 'AI Bot', initial: 'B', color: botCol, isAI: true, aiDifficulty: 'medium' },
                    ],
                  },
                  null,
                );
              }
            }}
            onStartGame={() => transportRef.current?.startGame()}
            onLeaveRoom={handleLeaveOnlineRoom}
          />
          {commsBarNode}
        </div>
      )}

      {/* VIEW 3A: Active Online Dots & Boxes Match */}
      {activeOnlineDots && displayOnlineDots && onlineRoom && (
        <div className="relative">
          {spectatorBannerNode}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
              {onlineRoom.spectators && onlineRoom.spectators.length > 0 && (
                <span className="ms-1 inline-flex items-center gap-0.5 rounded-full bg-current/10 px-2 py-0.5 text-[10px]">
                  <Eye className="h-3 w-3" /> {onlineRoom.spectators.length}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => requestProtectedExit(handleLeaveOnlineRoom)}
              className={`hover:underline ${isChalk ? 'text-rose-300' : 'text-rose-600'}`}
            >
              {t.leaveRoom}
            </button>
          </div>

          <ScoreBar
            state={displayOnlineDots}
            gameType="dots"
            theme={theme}
            lang={lang}
            isOnline
            myPlayerId={myPlayerId ?? undefined}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
            toastText={toastText}
            seriesStats={onlineRoom.seriesStats}
            seriesTargetWins={onlineRoom.settings.seriesTargetWins ?? null}
            roundNumber={onlineRoom.roundNumber}
            dotsClockMsByPlayer={displayOnlineDots.clockMsByPlayer ?? null}
            dotsClockUpdatedAt={displayOnlineDots.clockUpdatedAt ?? null}
            onDotsClockExpired={() => transportRef.current?.claimClockTimeout()}
          />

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
            state={displayOnlineDots}
            theme={theme}
            lang={lang}
            canInteract={canInteractOnlineDots}
            confirmTapMode={confirmTapMode}
            onMove={handleOnlineMove}
          />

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
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-current/15 px-2.5 py-1.5 text-xs font-semibold opacity-85 hover:opacity-100"
            >
              {confirmTapMode ? (
                <CheckSquare className="h-4 w-4 text-blue-600" />
              ) : (
                <Square className="h-4 w-4" />
              )}
              {t.confirmTapMode}
            </button>
          </div>

          {commsBarNode}

          {onlineRoom.status === 'finished' && onlineRoom.gameState && (
            <GameOverModal
              state={onlineRoom.gameState}
              gameType="dots"
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              isSpectator={isSpectator}
              spectatorQueued={Boolean(mySpectator?.wantsToPlayNext)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              tournamentWinnerId={onlineRoom.tournamentWinnerId}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onNewTournament={() => transportRef.current?.resetSeriesAndStart()}
              onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 3B: Active Online X-O Match */}
      {activeOnlineXO && displayOnlineXO && onlineXOScoreView && onlineRoom && (
        <div className="relative">
          {spectatorBannerNode}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
              {onlineRoom.spectators && onlineRoom.spectators.length > 0 && (
                <span className="ms-1 inline-flex items-center gap-0.5 rounded-full bg-current/10 px-2 py-0.5 text-[10px]">
                  <Eye className="h-3 w-3" /> {onlineRoom.spectators.length}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => requestProtectedExit(handleLeaveOnlineRoom)}
              className={`hover:underline ${isChalk ? 'text-rose-300' : 'text-rose-600'}`}
            >
              {t.leaveRoom}
            </button>
          </div>

          <ScoreBar
            state={onlineXOScoreView}
            gameType="xo"
            theme={theme}
            lang={lang}
            isOnline
            myPlayerId={myPlayerId ?? undefined}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
            toastText={toastText}
            seriesStats={onlineRoom.seriesStats}
            seriesTargetWins={onlineRoom.settings.seriesTargetWins ?? null}
            roundNumber={onlineRoom.roundNumber}
          />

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

          <XOBoard
            state={displayOnlineXO}
            theme={theme}
            lang={lang}
            canInteract={canInteractOnlineXO}
            onMove={handleOnlineXOMove}
          />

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
          </div>

          {commsBarNode}

          {onlineRoom.status === 'finished' && onlineRoom.xoState && (
            <GameOverModal
              state={xoToGameOverView(onlineRoom.xoState, onlineRoom.seriesStats)}
              gameType="xo"
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              isSpectator={isSpectator}
              spectatorQueued={Boolean(mySpectator?.wantsToPlayNext)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              tournamentWinnerId={onlineRoom.tournamentWinnerId}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onNewTournament={() => transportRef.current?.resetSeriesAndStart()}
              onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 3C: Active Online Chess Match */}
      {activeOnlineChess && displayOnlineChess && onlineChessScoreView && onlineRoom && (
        <div className="relative">
          {spectatorBannerNode}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
              {onlineRoom.spectators && onlineRoom.spectators.length > 0 && (
                <span className="ms-1 inline-flex items-center gap-0.5 rounded-full bg-current/10 px-2 py-0.5 text-[10px]">
                  <Eye className="h-3 w-3" /> {onlineRoom.spectators.length}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => requestProtectedExit(handleLeaveOnlineRoom)}
              className={`hover:underline ${isChalk ? 'text-rose-300' : 'text-rose-600'}`}
            >
              {t.leaveRoom}
            </button>
          </div>

          <ScoreBar
            state={onlineChessScoreView}
            gameType="chess"
            compactMode
            theme={theme}
            lang={lang}
            isOnline
            myPlayerId={myPlayerId ?? undefined}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
            toastText={toastText}
            inCheck={displayOnlineChess.inCheck}
            seriesStats={onlineRoom.seriesStats}
            seriesTargetWins={onlineRoom.settings.seriesTargetWins ?? null}
            roundNumber={onlineRoom.roundNumber}
          />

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

          <ChessBoard
            state={displayOnlineChess}
            theme={theme}
            lang={lang}
            canInteract={canInteractOnlineChess}
            defaultFlipped={displayOnlineChess.players[1].id === myPlayerId}
            myPlayerId={myPlayerId ?? undefined}
            canOfferDraw={!isSpectator}
            replayMode={chessReplayMode}
            serverClockOffsetMs={clockOffsetMs}
            onMove={handleOnlineChessMove}
            onResign={!isSpectator ? handleOnlineChessResign : undefined}
            onOfferDraw={!isSpectator ? () => transportRef.current?.offerChessDraw() : undefined}
            onRespondDraw={
              !isSpectator ? (accept) => transportRef.current?.respondChessDraw(accept) : undefined
            }
            onClockExpired={() => transportRef.current?.claimClockTimeout()}
            onExitReplay={() => setChessReplayMode(false)}
          />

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
          </div>

          {commsBarNode}

          {onlineRoom.status === 'finished' && onlineRoom.chessState && !chessReplayMode && (
            <GameOverModal
              state={chessToGameOverView(onlineRoom.chessState, onlineRoom.seriesStats)}
              gameType="chess"
              endReasonText={formatChessEndReason(onlineRoom.chessState.endReason, t)}
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              isSpectator={isSpectator}
              spectatorQueued={Boolean(mySpectator?.wantsToPlayNext)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              tournamentWinnerId={onlineRoom.tournamentWinnerId}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onNewTournament={() => transportRef.current?.resetSeriesAndStart()}
              onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
              onReviewMoves={() => setChessReplayMode(true)}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 4A: Active Local / AI Dots & Boxes Match */}
      {localState && (
        <div>
          <ScoreBar
            state={localState}
            gameType="dots"
            theme={theme}
            lang={lang}
            myPlayerId={localState.players.some((p) => p.isAI) ? 'human' : undefined}
            isAIThinking={isAIThinking}
            turnDeadline={localTurnDeadline}
            toastText={toastText}
            seriesStats={localSeriesStats}
            seriesTargetWins={localSeriesTargetWins}
            roundNumber={localRoundNumber}
            dotsClockMsByPlayer={localState.clockMsByPlayer ?? null}
            dotsClockUpdatedAt={localState.clockUpdatedAt ?? null}
            onDotsClockExpired={handleLocalDotsClockExpired}
          />

          <GameBoard
            state={localState}
            theme={theme}
            lang={lang}
            canInteract={canInteractLocalDots}
            confirmTapMode={confirmTapMode}
            hintMove={dotsHintMove}
            onMove={commitLocalMove}
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 border-current/10">
            <div className="flex items-center gap-2">
              {localState.players.some((p) => p.isAI) && canInteractLocalDots && (
                <button
                  type="button"
                  data-testid="dots-hint-btn"
                  onClick={handleDotsHint}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    isChalk
                      ? 'border-amber-300/50 bg-amber-300/15 text-amber-200 hover:bg-amber-300/25'
                      : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {t.hintBtn}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setConfirmTapMode((v) => !v)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-current/15 px-2.5 py-1.5 text-xs font-semibold opacity-85 hover:opacity-100"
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
              gameType="dots"
              theme={theme}
              lang={lang}
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
              tournamentWinnerId={localTournamentWinnerId}
              onRematch={handleLocalRematch}
              onNewTournament={handleLocalNewTournament}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}

      {/* VIEW 4B: Active Local / AI X-O Match */}
      {localXOState && localXOScoreView && (
        <div>
          <ScoreBar
            state={localXOScoreView}
            gameType="xo"
            theme={theme}
            lang={lang}
            myPlayerId={localXOState.players.some((p) => p.isAI) ? 'human' : undefined}
            isAIThinking={isAIThinking}
            turnDeadline={localTurnDeadline}
            toastText={toastText}
            seriesStats={localSeriesStats}
            seriesTargetWins={localSeriesTargetWins}
            roundNumber={localRoundNumber}
          />

          <XOBoard
            state={localXOState}
            theme={theme}
            lang={lang}
            canInteract={canInteractLocalXO}
            onMove={commitLocalXOMove}
          />

          {localXOState.status === 'finished' && (
            <GameOverModal
              state={xoToGameOverView(localXOState, localSeriesStats)}
              gameType="xo"
              theme={theme}
              lang={lang}
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
              tournamentWinnerId={localTournamentWinnerId}
              onRematch={handleLocalRematch}
              onNewTournament={handleLocalNewTournament}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}

      {/* VIEW 4C: Active Local / AI Chess Match */}
      {localChessState && localChessScoreView && (
        <div>
          <ScoreBar
            state={localChessScoreView}
            gameType="chess"
            compactMode
            hideTurnBar
            theme={theme}
            lang={lang}
            myPlayerId={localChessState.players.some((p) => p.isAI) ? 'human' : undefined}
            isAIThinking={isAIThinking}
            turnDeadline={localTurnDeadline}
            toastText={toastText}
            inCheck={localChessState.inCheck}
            seriesStats={localSeriesStats}
            seriesTargetWins={localSeriesTargetWins}
            roundNumber={localRoundNumber}
          />

          <ChessBoard
            state={localChessState}
            theme={theme}
            lang={lang}
            canInteract={canInteractLocalChess}
            defaultFlipped={
              localChessState.players.some((p) => p.isAI) &&
              localChessState.players[1].id === 'human'
            }
            showEvalBarOption={localChessState.players.some((p) => p.isAI)}
            canUndo
            canOfferDraw={!localChessState.players.some((p) => p.isAI)}
            replayMode={chessReplayMode}
            onMove={commitLocalChessMove}
            onResign={handleLocalChessResign}
            onUndo={handleLocalChessUndo}
            onOfferDraw={handleLocalChessOfferDraw}
            onRespondDraw={handleLocalChessRespondDraw}
            onClockExpired={handleLocalChessClockExpired}
            onExitReplay={() => setChessReplayMode(false)}
          />

          {localChessState.status === 'finished' && !chessReplayMode && (
            <GameOverModal
              state={chessToGameOverView(localChessState, localSeriesStats)}
              gameType="chess"
              endReasonText={formatChessEndReason(localChessState.endReason, t)}
              theme={theme}
              lang={lang}
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
              tournamentWinnerId={localTournamentWinnerId}
              onRematch={handleLocalRematch}
              onNewTournament={handleLocalNewTournament}
              onReviewMoves={() => setChessReplayMode(true)}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}

      {/* VIEW 3G: Active Online Ludo Match */}
      {activeOnlineLudo && onlineRoom?.ludoState && (
        <div className="relative">
          {spectatorBannerNode}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
            </span>
            <button
              type="button"
              onClick={() => requestProtectedExit(handleLeaveOnlineRoom)}
              className={`hover:underline ${isChalk ? 'text-rose-300' : 'text-rose-600'}`}
            >
              {t.leaveRoom}
            </button>
          </div>

          <LudoBoard
            state={onlineRoom.ludoState}
            canAct={
              !isSpectator &&
              onlineRoom.ludoState.status === 'playing' &&
              onlineRoom.ludoState.players[onlineRoom.ludoState.currentPlayerIndex]?.id ===
                myPlayerId
            }
            onRollDice={(expectedMoveCount) =>
              transportRef.current?.rollLudoDice(expectedMoveCount)
            }
            onMoveToken={(tokenIndex, expectedMoveCount) =>
              transportRef.current?.moveLudoToken(tokenIndex, expectedMoveCount)
            }
            theme={theme}
            lang={lang}
            spectatorMode={isSpectator}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
          />

          <div className="mt-4 flex flex-wrap items-center gap-1 border-t pt-3 border-current/10">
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

          {commsBarNode}

          {onlineRoom.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(onlineRoom.ludoState, onlineRoom.seriesStats)}
              gameType="ludo"
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              isSpectator={isSpectator}
              spectatorQueued={Boolean(mySpectator?.wantsToPlayNext)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              tournamentWinnerId={onlineRoom.tournamentWinnerId}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onNewTournament={() => transportRef.current?.resetSeriesAndStart()}
              onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 3D: Active Online Snakes & Ladders Match */}
      {activeOnlineSnakes && onlineRoom?.snakesState && (
        <div className="relative">
          {spectatorBannerNode}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
            </span>
            <button
              type="button"
              onClick={() => requestProtectedExit(handleLeaveOnlineRoom)}
              className={`hover:underline ${isChalk ? 'text-rose-300' : 'text-rose-600'}`}
            >
              {t.leaveRoom}
            </button>
          </div>

          <ScoreBar
            state={genericToScoreView(onlineRoom.snakesState, onlineRoom.seriesStats)}
            gameType="snakes"
            compactMode
            hideTurnBar
            theme={theme}
            lang={lang}
            isOnline
            myPlayerId={myPlayerId ?? undefined}
            toastText={toastText}
            seriesStats={onlineRoom.seriesStats}
            seriesTargetWins={onlineRoom.settings.seriesTargetWins ?? null}
            roundNumber={onlineRoom.roundNumber}
          />

          <SnakesBoard
            state={onlineRoom.snakesState}
            canRoll={
              !isSpectator &&
              onlineRoom.snakesState.status === 'playing' &&
              onlineRoom.snakesState.players[onlineRoom.snakesState.currentPlayerIndex]?.id ===
                myPlayerId
            }
            onRollDice={(expectedMoveCount) =>
              transportRef.current?.rollSnakesDice(expectedMoveCount)
            }
            theme={theme}
            lang={lang}
            spectatorMode={isSpectator}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
          />

          <div className="mt-4 flex flex-wrap items-center gap-1 border-t pt-3 border-current/10">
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

          {commsBarNode}

          {onlineRoom.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(onlineRoom.snakesState, onlineRoom.seriesStats)}
              gameType="snakes"
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              isSpectator={isSpectator}
              spectatorQueued={Boolean(mySpectator?.wantsToPlayNext)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              tournamentWinnerId={onlineRoom.tournamentWinnerId}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onNewTournament={() => transportRef.current?.resetSeriesAndStart()}
              onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 3E: Active Online UNO Match */}
      {activeOnlineUno && onlineRoom?.unoState && (
        <div className="relative">
          {spectatorBannerNode}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
            </span>
            <button
              type="button"
              onClick={() => requestProtectedExit(handleLeaveOnlineRoom)}
              className={`hover:underline ${isChalk ? 'text-rose-300' : 'text-rose-600'}`}
            >
              {t.leaveRoom}
            </button>
          </div>

          <UnoBoard
            state={onlineRoom.unoState}
            viewerPlayerId={isSpectator ? null : myPlayerId}
            onAction={(act) =>
              transportRef.current?.unoAction(act, onlineRoom.unoState?.moveCount)
            }
            theme={theme}
            lang={lang}
            spectatorMode={isSpectator}
            roundNumber={onlineRoom.roundNumber}
            seriesStats={onlineRoom.seriesStats}
            seriesTargetWins={onlineRoom.settings.seriesTargetWins ?? null}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
            cardBackSkin={guestProfile.cosmetics?.equippedCardBack ?? 'classic'}
          />

          <div className="mt-4 flex flex-wrap items-center gap-1 border-t pt-3 border-current/10">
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

          {commsBarNode}

          {onlineRoom.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(onlineRoom.unoState, onlineRoom.seriesStats)}
              gameType="uno"
              endReasonText={`${t.unoPointsLabel}: +${onlineRoom.unoState.roundPoints}`}
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              isSpectator={isSpectator}
              spectatorQueued={Boolean(mySpectator?.wantsToPlayNext)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              tournamentWinnerId={onlineRoom.tournamentWinnerId}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onNewTournament={() => transportRef.current?.resetSeriesAndStart()}
              onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 3F: Active Online Rummy 51 Match */}
      {activeOnlineRummy51 && onlineRoom?.rummy51State && (
        <div className="relative">
          {spectatorBannerNode}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold opacity-80">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {t.roomCode}: <code className="font-mono text-sm">{onlineRoom.code}</code> •{' '}
              {t.roundLabel} #{onlineRoom.roundNumber}
            </span>
            <button
              type="button"
              onClick={() => requestProtectedExit(handleLeaveOnlineRoom)}
              className={`hover:underline ${isChalk ? 'text-rose-300' : 'text-rose-600'}`}
            >
              {t.leaveRoom}
            </button>
          </div>

          <Rummy51Board
            state={onlineRoom.rummy51State}
            viewerPlayerId={isSpectator ? null : myPlayerId}
            onAction={(act) =>
              transportRef.current?.rummy51Action(act, onlineRoom.rummy51State?.moveCount)
            }
            theme={theme}
            lang={lang}
            spectatorMode={isSpectator}
            roundNumber={onlineRoom.roundNumber}
            seriesStats={onlineRoom.seriesStats}
            seriesTargetWins={onlineRoom.settings.seriesTargetWins ?? null}
            turnDeadline={onlineRoom.turnDeadline}
            serverClockOffsetMs={clockOffsetMs}
            cardBackSkin={guestProfile.cosmetics?.equippedCardBack ?? 'classic'}
          />

          <div className="mt-4 flex flex-wrap items-center gap-1 border-t pt-3 border-current/10">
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

          {commsBarNode}

          {onlineRoom.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(onlineRoom.rummy51State, onlineRoom.seriesStats)}
              gameType="rummy51"
              endReasonText={onlineRoom.rummy51State.wasHand ? t.rummy51HandBonus : null}
              theme={theme}
              lang={lang}
              isOnline
              isHost={Boolean(myOnlinePlayer?.isHost)}
              isSpectator={isSpectator}
              spectatorQueued={Boolean(mySpectator?.wantsToPlayNext)}
              roundNumber={onlineRoom.roundNumber}
              seriesStats={onlineRoom.seriesStats}
              tournamentWinnerId={onlineRoom.tournamentWinnerId}
              rematchReadyCount={onlineRoom.players.filter((p) => p.rematchReady).length}
              connectedCount={onlineRoom.players.filter((p) => p.connected).length}
              hasRequestedRematch={Boolean(myOnlinePlayer?.rematchReady)}
              onRematch={() => transportRef.current?.requestRematch()}
              onNewTournament={() => transportRef.current?.resetSeriesAndStart()}
              onToggleSpectatorQueue={() => transportRef.current?.toggleSpectatorQueue()}
              onBackToLobby={() => transportRef.current?.returnToLobby()}
              onBackToMenu={handleLeaveOnlineRoom}
            />
          )}
        </div>
      )}

      {/* VIEW 4G: Active Local / AI Ludo Match */}
      {localLudoState && (
        <div>
          <LudoBoard
            state={localLudoState}
            canAct={
              localLudoState.status === 'playing' &&
              !localLudoState.players[localLudoState.currentPlayerIndex]?.isAI
            }
            onRollDice={(expectedMoveCount, expectedPlayerId) =>
              commitLocalLudoRoll(expectedMoveCount, expectedPlayerId)
            }
            onMoveToken={(tokenIndex, expectedMoveCount, expectedPlayerId) =>
              commitLocalLudoMove(tokenIndex, expectedMoveCount, expectedPlayerId)
            }
            theme={theme}
            lang={lang}
            aiThinking={isAIThinking}
          />

          {localLudoState.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(localLudoState, localSeriesStats)}
              gameType="ludo"
              theme={theme}
              lang={lang}
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
              tournamentWinnerId={localTournamentWinnerId}
              onRematch={handleLocalRematch}
              onNewTournament={handleLocalNewTournament}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}

      {/* VIEW 4D: Active Local / AI Snakes & Ladders Match */}
      {localSnakesState && (
        <div>
          <ScoreBar
            state={genericToScoreView(localSnakesState, localSeriesStats)}
            gameType="snakes"
            compactMode
            hideTurnBar
            theme={theme}
            lang={lang}
            myPlayerId={localSnakesState.players.some((p) => p.isAI) ? 'human' : undefined}
            isAIThinking={isAIThinking}
            toastText={toastText}
            seriesStats={localSeriesStats}
            seriesTargetWins={localSeriesTargetWins}
            roundNumber={localRoundNumber}
          />

          <SnakesBoard
            state={localSnakesState}
            canRoll={
              localSnakesState.status === 'playing' &&
              !localSnakesState.players[localSnakesState.currentPlayerIndex]?.isAI
            }
            onRollDice={(expectedMoveCount, expectedPlayerId) =>
              commitLocalSnakesRoll(expectedMoveCount, expectedPlayerId)
            }
            onAnimatingChange={setIsSnakesAnimating}
            theme={theme}
            lang={lang}
            aiThinking={isAIThinking}
          />

          {localSnakesState.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(localSnakesState, localSeriesStats)}
              gameType="snakes"
              theme={theme}
              lang={lang}
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
              tournamentWinnerId={localTournamentWinnerId}
              onRematch={handleLocalRematch}
              onNewTournament={handleLocalNewTournament}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}

      {/* VIEW 4E: Active Local / AI UNO Match */}
      {localUnoState && (
        <div className="flex-1 flex flex-col">
          <UnoBoard
            state={localUnoState}
            viewerPlayerId={
              localUnoState.players.some((p) => p.isAI)
                ? 'human'
                : localUnoState.players[localUnoState.currentPlayerIndex]?.id ?? null
            }
            isLocalPassAndPlay={!localUnoState.players.some((p) => p.isAI)}
            onAction={(act) =>
              commitLocalUnoAction(
                act,
                localUnoState.players.some((p) => p.isAI)
                  ? 'human'
                  : localUnoState.players[localUnoState.currentPlayerIndex]?.id,
                localUnoState.moveCount,
              )
            }
            theme={theme}
            lang={lang}
            aiThinking={isAIThinking}
            roundNumber={localRoundNumber}
            seriesStats={localSeriesStats}
            seriesTargetWins={localSeriesTargetWins}
            cardBackSkin={guestProfile.cosmetics?.equippedCardBack ?? 'classic'}
          />

          {localUnoState.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(localUnoState, localSeriesStats)}
              gameType="uno"
              endReasonText={`${t.unoPointsLabel}: +${localUnoState.roundPoints}`}
              theme={theme}
              lang={lang}
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
              tournamentWinnerId={localTournamentWinnerId}
              onRematch={handleLocalRematch}
              onNewTournament={handleLocalNewTournament}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}

      {/* VIEW 4F: Active Local / AI Rummy 51 Match */}
      {localRummy51State && (
        <div className="flex-1 flex flex-col">
          <Rummy51Board
            state={localRummy51State}
            viewerPlayerId={
              localRummy51State.players.some((p) => p.isAI)
                ? 'human'
                : localRummy51State.players[localRummy51State.currentPlayerIndex]?.id ?? null
            }
            isLocalPassAndPlay={!localRummy51State.players.some((p) => p.isAI)}
            onAction={(act) =>
              commitLocalRummy51Action(
                act,
                localRummy51State.players.some((p) => p.isAI)
                  ? 'human'
                  : localRummy51State.players[localRummy51State.currentPlayerIndex]?.id,
                localRummy51State.moveCount,
              )
            }
            theme={theme}
            lang={lang}
            aiThinking={isAIThinking}
            roundNumber={localRoundNumber}
            seriesStats={localSeriesStats}
            seriesTargetWins={localSeriesTargetWins}
            cardBackSkin={guestProfile.cosmetics?.equippedCardBack ?? 'classic'}
          />

          {localRummy51State.status === 'finished' && (
            <GameOverModal
              state={genericToGameOverView(localRummy51State, localSeriesStats)}
              gameType="rummy51"
              endReasonText={localRummy51State.wasHand ? t.rummy51HandBonus : null}
              theme={theme}
              lang={lang}
              roundNumber={localRoundNumber}
              seriesStats={localSeriesStats}
              tournamentWinnerId={localTournamentWinnerId}
              onRematch={handleLocalRematch}
              onNewTournament={handleLocalNewTournament}
              onBackToMenu={handleExitLocal}
            />
          )}
        </div>
      )}

      {/* First-Time Entry Onboarding Modal (asks for Name & Symbol once on fresh visit) */}
      {!guestProfile.name.trim() && (
        <WelcomeProfileModal
          initialColor={guestProfile.color}
          theme={theme}
          lang={lang}
          onComplete={(identity) => setGuestProfile(updateGuestIdentity(identity))}
        />
      )}

      {/* Global Modals: Profile/Stats, Quests/Shop, QuickMatch/Leaderboard & Exit Guard */}
      {profileOpen && (
        <ProfileModal
          profile={guestProfile}
          theme={theme}
          lang={lang}
          initialEditing={profileEditMode}
          onUpdateProfile={(patch) => setGuestProfile(updateGuestIdentity(patch))}
          onRestoreProfile={(restored) => setGuestProfile(restored)}
          onToggleLeaderboardOptIn={handleToggleLeaderboardOptIn}
          onClose={() => {
            setProfileOpen(false);
            setProfileEditMode(false);
          }}
        />
      )}

      {questsShopTab && (
        <QuestsShopModal
          profile={guestProfile}
          theme={theme}
          lang={lang}
          initialTab={questsShopTab}
          onClaimDailyLogin={() => {
            const res = claimDailyLoginReward();
            setGuestProfile(res.profile);
            if (res.coinsEarned > 0) playNotifyChime();
          }}
          onClaimQuest={(qid) => {
            const res = claimDailyQuestReward(qid);
            setGuestProfile(res.profile);
            if (res.coinsEarned > 0) playWinFanfare();
          }}
          onPurchaseOrEquip={(cat, id) => {
            const res = purchaseOrEquipCosmetic(cat, id);
            setGuestProfile(res.profile);
            if (res.ok) playNotifyChime();
            return { ok: res.ok, reason: res.reason };
          }}
          onClose={() => setQuestsShopTab(null)}
        />
      )}

      {leaderboardTab && (
        <LeaderboardModal
          profile={guestProfile}
          theme={theme}
          lang={lang}
          initialTab={leaderboardTab}
          initialGame={activeGame}
          serverConnected={serverConnected}
          publicRooms={publicRooms}
          quickMatchBusy={quickMatchBusy}
          onToggleLeaderboardOptIn={handleToggleLeaderboardOptIn}
          onQuickMatch={async (gameType) => {
            if (!transportRef.current || quickMatchBusy) return;
            setQuickMatchBusy(true);
            setErrorText(null);
            try {
              const name = guestProfile.name.trim() || (lang === 'ar' ? 'لاعب' : 'Player');
              const initial =
                gameType === 'chess'
                  ? '♔'
                  : gameType === 'xo'
                    ? 'X'
                    : guestProfile.initial.trim() || Array.from(name)[0] || '★';
              const res = await transportRef.current.quickMatch(
                gameType,
                {
                  guestId: guestProfile.guestId,
                  name,
                  initial,
                  color: guestProfile.color,
                },
                {
                  gameType,
                  boxRows: 4,
                  boxCols: 4,
                  variant: 'classic',
                  blitzSeconds: gameType === 'dots' || gameType === 'xo' ? 20 : null,
                  antiAfkSeconds: 20,
                  maxPlayers: gameType === 'chess' || gameType === 'xo' ? 2 : 4,
                  isPublic: true,
                },
              );
              if (res.ok && res.code && res.playerId && res.token && res.room) {
                setActiveGame(gameType);
                setMyPlayerId(res.playerId);
                setOnlineRoom(res.room);
                setShowHub(false);
                setLeaderboardTab(null);
                saveRoomSession({ code: res.code, playerId: res.playerId, token: res.token });
                const basePath = window.location.pathname || '/';
                window.history.replaceState({}, '', `${basePath}?room=${res.code}&game=${gameType}`);
                playNotifyChime();
              }
            } finally {
              setQuickMatchBusy(false);
            }
          }}
          onJoinPublicRoom={async (code, gameType) => {
            const name = guestProfile.name.trim() || (lang === 'ar' ? 'لاعب' : 'Player');
            const initial =
              gameType === 'chess'
                ? '♚'
                : gameType === 'xo'
                  ? 'O'
                  : guestProfile.initial.trim() || Array.from(name)[0] || '★';
            setActiveGame(gameType);
            setLeaderboardTab(null);
            setShowHub(false);
            await handleJoinOnlineRoom(code, {
              guestId: guestProfile.guestId,
              name,
              initial,
              color: guestProfile.color,
            });
          }}
          onClose={() => setLeaderboardTab(null)}
        />
      )}

      {friendsOpen && (
        <FriendsModal
          profile={guestProfile}
          theme={theme}
          lang={lang}
          activeRoom={
            onlineRoom
              ? { code: onlineRoom.code, gameType: normalizeGameType(onlineRoom.settings.gameType) }
              : null
          }
          incomingRequests={incomingFriendRequests}
          outgoingRequests={outgoingFriendRequests}
          socialPermissionDenied={socialPermissionDenied}
          onSendFriendRequest={async (code, hint) => {
            const res = await sendFriendRequest(guestProfile, code, hint);
            if (res.ok) playNotifyChime();
            return res;
          }}
          onAcceptRequest={async (req) => {
            const ok = await acceptFriendRequest(guestProfile, req);
            if (ok) playNotifyChime();
            return ok;
          }}
          onDeclineOrCancelRequest={(otherGid) =>
            declineOrCancelFriendRequest(guestProfile.guestId, otherGid)
          }
          onUnfriend={async (friendGid) => {
            const ok = await unfriendMutual(guestProfile.guestId, friendGid);
            setGuestProfile(removeFriendFromProfile(friendGid));
            return ok;
          }}
          onBlockPlayer={async (gid) => {
            await unfriendMutual(guestProfile.guestId, gid);
            setGuestProfile(blockPlayerInProfile(gid));
          }}
          onUnblockPlayer={(gid) => setGuestProfile(unblockPlayerInProfile(gid))}
          onInviteFriend={async (targetGid) => {
            if (!onlineRoom) return false;
            const ok = await sendDirectRoomInvite(
              targetGid,
              guestProfile,
              onlineRoom.code,
              normalizeGameType(onlineRoom.settings.gameType),
            );
            if (ok) playNotifyChime();
            return ok;
          }}
          onJoinFriendRoom={async (code, gameType) => {
            const name = guestProfile.name.trim() || (lang === 'ar' ? 'لاعب' : 'Player');
            const initial =
              gameType === 'chess'
                ? '♚'
                : gameType === 'xo'
                  ? 'O'
                  : guestProfile.initial.trim() || Array.from(name)[0] || '★';
            setActiveGame(gameType);
            setShowHub(false);
            await handleJoinOnlineRoom(code, {
              guestId: guestProfile.guestId,
              name,
              initial,
              color: guestProfile.color,
            });
          }}
          onClose={() => setFriendsOpen(false)}
        />
      )}

      {rulesModalTab && (
        <RulesModal
          gameType={activeGame}
          initialTab={rulesModalTab}
          theme={theme}
          lang={lang}
          onClose={() => setRulesModalTab(null)}
        />
      )}

      {pwaInstall.showGuideModal && (
        <InstallAppModal
          platform={pwaInstall.platform}
          theme={theme}
          lang={lang}
          onClose={() => pwaInstall.setShowGuideModal(false)}
        />
      )}

      {pendingExitAction && (
        <ConfirmExitModal
          theme={theme}
          lang={lang}
          onCancel={() => setPendingExitAction(null)}
          onConfirm={() => {
            const act = pendingExitAction;
            setPendingExitAction(null);
            act();
          }}
        />
      )}
      </Suspense>
    </NotebookShell>
  );
};

export default App;
