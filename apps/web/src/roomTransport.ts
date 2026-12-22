import type { ChessMoveInput, GameType, Move, XOMove } from '@dots/engine';
import {
  getSocket,
  type PublicRoomState,
  type ReactionEvent,
  type RoomSettings,
  type Rummy51PlayerAction,
  type UnoPlayerAction,
} from './socket';
import {
  FirebaseRoomController,
  type JoinAck,
  type PlayerInput,
  type VoiceSignalPayload,
} from './firebaseRoom';

export type TransportMode = 'socket' | 'firebase';

export function detectTransportMode(): TransportMode {
  if (
    import.meta.env.VITE_TRANSPORT === 'firebase' ||
    import.meta.env.VITE_TRANSPORT === 'cloud' ||
    import.meta.env.VITE_TRANSPORT === 'p2p'
  ) {
    return 'firebase';
  }
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('transport') === 'firebase') return 'firebase';
    if (window.location.hostname.endsWith('.github.io')) return 'firebase';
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
  joinRoom: (code: string, player: PlayerInput, token?: string) => Promise<JoinAck>;
  joinAsSpectator: (code: string, player: PlayerInput, token?: string) => Promise<JoinAck>;
  toggleSpectatorQueue: () => void;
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
      joinRoom: (code, player, token) => fb.joinRoom(code, player, token),
      joinAsSpectator: (code, player, token) => fb.joinAsSpectator(code, player, token),
      toggleSpectatorQueue: () => fb.toggleSpectatorQueue(),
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

  // Socket.IO transport (Node.js local/self-hosted room server)
  const socket = getSocket();

  const onConnect = () => handlers.onConnectionChange(true);
  const onDisconnect = () => handlers.onConnectionChange(false);

  const onVoiceSignal = (payload: VoiceSignalPayload) => handlers.onVoiceSignal?.(payload);

  socket.on('connect', onConnect);
  socket.on('disconnect', onDisconnect);
  socket.on('room:state', handlers.onRoomState);
  socket.on('room:toast', handlers.onToast);
  socket.on('room:reaction', handlers.onReaction);
  socket.on('room:voice-signal', onVoiceSignal);

  if (socket.connected) onConnect();

  return {
    mode: 'socket',
    peekRoomGameType: async () => null,
    createRoom: (player, settings) =>
      new Promise<JoinAck>((resolve) => {
        socket.emit('room:create', { player, settings }, (res: JoinAck) =>
          resolve(res ?? { ok: false, error: 'CONNECTION_FAILED' }),
        );
      }),
    joinRoom: (code, player, token) =>
      new Promise<JoinAck>((resolve) => {
        socket.emit('room:join', { code, player, token }, (res: JoinAck) =>
          resolve(res ?? { ok: false, error: 'CONNECTION_FAILED' }),
        );
      }),
    joinAsSpectator: (code, player, token) =>
      new Promise<JoinAck>((resolve) => {
        socket.emit('room:join-spectator', { code, player, token }, (res: JoinAck) =>
          resolve(res ?? { ok: false, error: 'CONNECTION_FAILED' }),
        );
      }),
    toggleSpectatorQueue: () => socket.emit('room:spectator-queue'),
    updateProfile: (patch) => socket.emit('room:update-profile', patch),
    updateSettings: (patch) => socket.emit('room:update-settings', patch),
    startGame: () => socket.emit('room:start'),
    makeMove: (move) => socket.emit('room:move', move),
    makeXOMove: (move) => socket.emit('room:xo-move', move),
    makeChessMove: (move) => socket.emit('room:chess-move', move),
    resignChess: () => socket.emit('room:chess-resign'),
    offerChessDraw: () => socket.emit('room:chess-draw-offer'),
    respondChessDraw: (accept) => socket.emit('room:chess-draw-respond', { accept }),
    rollSnakesDice: () => socket.emit('room:snakes-roll'),
    unoAction: (action) => socket.emit('room:uno-action', action),
    rummy51Action: (action) => socket.emit('room:rummy51-action', action),
    claimClockTimeout: () => socket.emit('room:clock-timeout'),
    resetSeriesAndStart: () => socket.emit('room:reset-series'),
    sendReaction: (emoji) => socket.emit('room:reaction', { emoji }),
    sendChat: (text) => socket.emit('room:chat', { text }),
    setVoiceActive: () => {},
    sendVoiceSignal: (to, signal) => socket.emit('room:voice-signal', { to, signal }),
    requestRematch: () => socket.emit('room:rematch'),
    returnToLobby: () => socket.emit('room:back-to-lobby'),
    leaveRoom: () => socket.emit('room:leave'),
    dispose: () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', handlers.onRoomState);
      socket.off('room:toast', handlers.onToast);
      socket.off('room:reaction', handlers.onReaction);
      socket.off('room:voice-signal', onVoiceSignal);
    },
  };
}
