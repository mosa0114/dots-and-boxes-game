import type { Socket } from 'socket.io-client';
import type { ChessMoveInput, GameType, Move, XOMove } from '@dots/engine';
import type {
  PublicRoomState,
  ReactionEvent,
  RoomSettings,
  Rummy51PlayerAction,
  UnoPlayerAction,
} from './socket';
import {
  FirebaseRoomController,
  type JoinAck,
  type PlayerInput,
  type VoiceSignalPayload,
} from './firebaseRoom';
import { EdgeRoomController, resolveEdgeWorkerBaseUrl } from './edgeRoom';

export type TransportMode = 'socket' | 'firebase' | 'edge';

export function detectTransportMode(): TransportMode {
  const edgeUrl = resolveEdgeWorkerBaseUrl();
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('transport') === 'edge' && edgeUrl) return 'edge';
    if (params.get('transport') === 'firebase') return 'firebase';
  }
  if (import.meta.env.VITE_TRANSPORT === 'edge' && edgeUrl) {
    return 'edge';
  }
  if (
    import.meta.env.VITE_TRANSPORT === 'firebase' ||
    import.meta.env.VITE_TRANSPORT === 'cloud' ||
    import.meta.env.VITE_TRANSPORT === 'p2p'
  ) {
    return 'firebase';
  }
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
    return 'firebase';
  }
  return 'socket';
}

export interface RoomTransportHandlers {
  onConnectionChange: (connected: boolean) => void;
  onRoomState: (room: PublicRoomState) => void;
  onToast: (payload: { type: string }) => void;
  onReaction: (event: ReactionEvent) => void;
  onRoomClosed?: () => void;
  onVoiceSignal?: (payload: VoiceSignalPayload) => void;
  onVoicePeersChange?: (activePeerIds: string[]) => void;
}

export interface RoomTransport {
  mode: TransportMode;
  peekRoomGameType: (code: string) => Promise<GameType | null>;
  createRoom: (player: PlayerInput, settings: RoomSettings) => Promise<JoinAck>;
  quickMatch: (gameType: GameType, player: PlayerInput, settings: RoomSettings) => Promise<JoinAck>;
  joinRoom: (code: string, player: PlayerInput, token?: string) => Promise<JoinAck>;
  joinAsSpectator: (code: string, player: PlayerInput, token?: string) => Promise<JoinAck>;
  toggleSpectatorQueue: () => void;
  addBotPlayer: () => void;
  removePlayer: (targetPlayerId: string) => void;
  replacePlayerWithBot: (targetPlayerId: string) => void;
  skipCurrentTurn: () => void;
  updateProfile: (patch: PlayerInput) => void;
  updateSettings: (patch: Partial<RoomSettings>) => void;
  startGame: () => void;
  makeMove: (move: Move, expectedMoveCount?: number) => void;
  makeXOMove: (move: XOMove, expectedMoveCount?: number) => void;
  makeChessMove: (move: ChessMoveInput, expectedMoveCount?: number) => void;
  resignChess: () => void;
  offerChessDraw: () => void;
  respondChessDraw: (accept: boolean) => void;
  rollSnakesDice: (expectedMoveCount?: number) => void;
  rollLudoDice: (expectedMoveCount?: number) => void;
  moveLudoToken: (tokenIndex: number, expectedMoveCount?: number) => void;
  unoAction: (action: UnoPlayerAction, expectedMoveCount?: number) => void;
  rummy51Action: (action: Rummy51PlayerAction, expectedMoveCount?: number) => void;
  claimClockTimeout: () => void;
  resetSeriesAndStart: () => void;
  sendReaction: (emoji: string) => void;
  sendChat: (text: string) => void;
  setVoiceActive: (active: boolean) => void;
  sendVoiceSignal: (to: string, signal: Record<string, unknown>) => void;
  requestRematch: () => void;
  returnToLobby: () => void;
  leaveRoom: () => void;
  dispose: () => void;
}

export function createRoomTransport(
  mode: TransportMode,
  handlers: RoomTransportHandlers,
): RoomTransport {
  if (mode === 'edge') {
    const edgeUrl = resolveEdgeWorkerBaseUrl();
    if (edgeUrl) {
      const edge = new EdgeRoomController(edgeUrl, {
        onRoomState: handlers.onRoomState,
        onToast: handlers.onToast,
        onReaction: handlers.onReaction,
        onConnectionChange: handlers.onConnectionChange,
        onRoomClosed: handlers.onRoomClosed,
      });

      return {
        mode: 'edge',
        peekRoomGameType: (code) => edge.peekRoomGameType(code),
        createRoom: (player, settings) => edge.createRoom(player, settings),
        quickMatch: (gameType, player, settings) => edge.quickMatch(gameType, player, settings),
        joinRoom: (code, player, token) => edge.joinRoom(code, player, token),
        joinAsSpectator: async () => ({ ok: false, error: 'ROOM_FULL' }),
        toggleSpectatorQueue: () => {},
        addBotPlayer: () => {},
        removePlayer: () => {},
        replacePlayerWithBot: () => {},
        skipCurrentTurn: () => {},
        updateProfile: (patch) => edge.updateProfile(patch),
        updateSettings: (patch) => edge.updateSettings(patch),
        startGame: () => edge.startGame(),
        makeMove: (move) => edge.makeMove(move),
        makeXOMove: (move) => edge.makeXOMove(move),
        makeChessMove: (move) => edge.makeChessMove(move),
        resignChess: () => edge.resignChess(),
        offerChessDraw: () => edge.offerChessDraw(),
        respondChessDraw: (accept) => edge.respondChessDraw(accept),
        rollSnakesDice: () => edge.rollSnakesDice(),
        rollLudoDice: () => edge.rollLudoDice(),
        moveLudoToken: (tokenIndex) => edge.moveLudoToken(tokenIndex),
        unoAction: (action) => edge.unoAction(action),
        rummy51Action: (action) => edge.rummy51Action(action),
        claimClockTimeout: () => edge.claimClockTimeout(),
        resetSeriesAndStart: () => edge.resetSeriesAndStart(),
        sendReaction: (emoji) => edge.sendReaction(emoji),
        sendChat: (text) => edge.sendChat(text),
        setVoiceActive: () => {},
        sendVoiceSignal: () => {},
        requestRematch: () => edge.requestRematch(),
        returnToLobby: () => edge.returnToLobby(),
        leaveRoom: () => edge.leaveRoom(),
        dispose: () => edge.destroy(),
      };
    }
  }

  if (mode === 'firebase') {
    const fb = new FirebaseRoomController({
      onRoomState: handlers.onRoomState,
      onToast: handlers.onToast,
      onReaction: handlers.onReaction,
      onConnectionChange: handlers.onConnectionChange,
      onRoomClosed: handlers.onRoomClosed,
      onVoiceSignal: handlers.onVoiceSignal,
      onVoicePeersChange: handlers.onVoicePeersChange,
    });

    return {
      mode: 'firebase',
      peekRoomGameType: (code) => fb.peekRoomGameType(code),
      createRoom: (player, settings) => fb.createRoom(player, settings),
      quickMatch: (gameType, player, settings) => fb.quickMatch(gameType, player, settings),
      joinRoom: (code, player, token) => fb.joinRoom(code, player, token),
      joinAsSpectator: (code, player, token) => fb.joinAsSpectator(code, player, token),
      toggleSpectatorQueue: () => fb.toggleSpectatorQueue(),
      addBotPlayer: () => fb.addBotPlayer(),
      removePlayer: (id) => fb.removePlayer(id),
      replacePlayerWithBot: (id) => fb.replacePlayerWithBot(id),
      skipCurrentTurn: () => fb.skipCurrentTurn(),
      updateProfile: (patch) => fb.updateProfile(patch),
      updateSettings: (patch) => fb.updateSettings(patch),
      startGame: () => fb.startGame(),
      makeMove: (move, expectedMoveCount) => fb.makeMove(move, expectedMoveCount),
      makeXOMove: (move, expectedMoveCount) => fb.makeXOMove(move, expectedMoveCount),
      makeChessMove: (move, expectedMoveCount) => fb.makeChessMove(move, expectedMoveCount),
      resignChess: () => fb.resignChess(),
      offerChessDraw: () => fb.offerChessDraw(),
      respondChessDraw: (accept) => fb.respondChessDraw(accept),
      rollSnakesDice: (expectedMoveCount) => fb.rollSnakesDice(expectedMoveCount),
      rollLudoDice: (expectedMoveCount) => fb.rollLudoDice(expectedMoveCount),
      moveLudoToken: (tokenIndex, expectedMoveCount) =>
        fb.moveLudoToken(tokenIndex, expectedMoveCount),
      unoAction: (action, expectedMoveCount) => fb.unoAction(action, expectedMoveCount),
      rummy51Action: (action, expectedMoveCount) => fb.rummy51Action(action, expectedMoveCount),
      claimClockTimeout: () => fb.claimClockTimeout(),
      resetSeriesAndStart: () => fb.resetSeriesAndStart(),
      sendReaction: (emoji) => fb.sendReaction(emoji),
      sendChat: (text) => fb.sendChat(text),
      setVoiceActive: (active) => fb.setVoiceActive(active),
      sendVoiceSignal: (to, signal) => fb.sendVoiceSignal(to, signal),
      requestRematch: () => fb.requestRematch(),
      returnToLobby: () => fb.returnToLobby(),
      leaveRoom: () => fb.leaveRoom(),
      dispose: () => fb.destroy(),
    };
  }

  // Socket.IO transport (Node.js local/self-hosted room server; tree-shaken out of Firebase builds!)
  if (import.meta.env.VITE_TRANSPORT === 'firebase') {
    throw new Error('Socket transport disabled in Firebase build');
  }

  let disposed = false;
  let socketRef: Socket | null = null;
  const onConnect = () => handlers.onConnectionChange(true);
  const onDisconnect = () => handlers.onConnectionChange(false);
  const onVoiceSignal = (payload: VoiceSignalPayload) => handlers.onVoiceSignal?.(payload);

  const socketReady = import('./socketClient').then(({ getSocket }) => {
    if (disposed) return null;
    const s = getSocket();
    socketRef = s;
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('room:state', handlers.onRoomState);
    s.on('room:toast', handlers.onToast);
    s.on('room:reaction', handlers.onReaction);
    s.on('room:voice-signal', onVoiceSignal);
    if (s.connected) onConnect();
    return s;
  });

  const emit = (event: string, payload?: unknown) => {
    if (socketRef) {
      if (payload === undefined) socketRef.emit(event);
      else socketRef.emit(event, payload);
    } else {
      socketReady.then((s) => {
        if (!s) return;
        if (payload === undefined) s.emit(event);
        else s.emit(event, payload);
      });
    }
  };

  return {
    mode: 'socket',
    peekRoomGameType: async () => null,
    createRoom: async (player, settings) => {
      const s = socketRef ?? (await socketReady);
      if (!s) return { ok: false, error: 'CONNECTION_FAILED' };
      return new Promise<JoinAck>((resolve) => {
        s.emit('room:create', { player, settings }, (res: JoinAck) =>
          resolve(res ?? { ok: false, error: 'CONNECTION_FAILED' }),
        );
      });
    },
    quickMatch: async (gameType, player, settings) => {
      const s = socketRef ?? (await socketReady);
      if (!s) return { ok: false, error: 'CONNECTION_FAILED' };
      return new Promise<JoinAck>((resolve) => {
        s.emit('room:create', { player, settings: { ...settings, gameType, isPublic: true } }, (res: JoinAck) =>
          resolve(res ?? { ok: false, error: 'CONNECTION_FAILED' }),
        );
      });
    },
    joinRoom: async (code, player, token) => {
      const s = socketRef ?? (await socketReady);
      if (!s) return { ok: false, error: 'CONNECTION_FAILED' };
      return new Promise<JoinAck>((resolve) => {
        s.emit('room:join', { code, player, token }, (res: JoinAck) =>
          resolve(res ?? { ok: false, error: 'CONNECTION_FAILED' }),
        );
      });
    },
    joinAsSpectator: async (code, player, token) => {
      const s = socketRef ?? (await socketReady);
      if (!s) return { ok: false, error: 'CONNECTION_FAILED' };
      return new Promise<JoinAck>((resolve) => {
        s.emit('room:join-spectator', { code, player, token }, (res: JoinAck) =>
          resolve(res ?? { ok: false, error: 'CONNECTION_FAILED' }),
        );
      });
    },
    toggleSpectatorQueue: () => emit('room:spectator-queue'),
    addBotPlayer: () => emit('room:add-bot'),
    removePlayer: (targetPlayerId) => emit('room:remove-player', { targetPlayerId }),
    replacePlayerWithBot: (targetPlayerId) => emit('room:replace-with-bot', { targetPlayerId }),
    skipCurrentTurn: () => emit('room:skip-turn'),
    updateProfile: (patch) => emit('room:update-profile', patch),
    updateSettings: (patch) => emit('room:update-settings', patch),
    startGame: () => emit('room:start'),
    makeMove: (move) => emit('room:move', move),
    makeXOMove: (move) => emit('room:xo-move', move),
    makeChessMove: (move) => emit('room:chess-move', move),
    resignChess: () => emit('room:chess-resign'),
    offerChessDraw: () => emit('room:chess-draw-offer'),
    respondChessDraw: (accept) => emit('room:chess-draw-respond', { accept }),
    rollSnakesDice: () => emit('room:snakes-roll'),
    rollLudoDice: () => emit('room:ludo-roll'),
    moveLudoToken: (tokenIndex) => emit('room:ludo-move', { tokenIndex }),
    unoAction: (action) => emit('room:uno-action', action),
    rummy51Action: (action) => emit('room:rummy51-action', action),
    claimClockTimeout: () => emit('room:clock-timeout'),
    resetSeriesAndStart: () => emit('room:reset-series'),
    sendReaction: (emoji) => emit('room:reaction', { emoji }),
    sendChat: (text) => emit('room:chat', { text }),
    setVoiceActive: () => {},
    sendVoiceSignal: (to, signal) => emit('room:voice-signal', { to, signal }),
    requestRematch: () => emit('room:rematch'),
    returnToLobby: () => emit('room:back-to-lobby'),
    leaveRoom: () => emit('room:leave'),
    dispose: () => {
      disposed = true;
      if (socketRef) {
        socketRef.off('connect', onConnect);
        socketRef.off('disconnect', onDisconnect);
        socketRef.off('room:state', handlers.onRoomState);
        socketRef.off('room:toast', handlers.onToast);
        socketRef.off('room:reaction', handlers.onReaction);
        socketRef.off('room:voice-signal', onVoiceSignal);
      }
    },
  };
}
