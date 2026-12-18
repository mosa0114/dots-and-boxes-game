import type { Move } from '@dots/engine';
import { getSocket, type PublicRoomState, type ReactionEvent, type RoomSettings } from './socket';
import { FirebaseRoomController, type JoinAck, type PlayerInput } from './firebaseRoom';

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
}

export interface RoomTransport {
  mode: TransportMode;
  createRoom: (player: PlayerInput, settings: RoomSettings) => Promise<JoinAck>;
  joinRoom: (code: string, player: PlayerInput, token?: string) => Promise<JoinAck>;
  updateProfile: (patch: PlayerInput) => void;
  updateSettings: (patch: Partial<RoomSettings>) => void;
  startGame: () => void;
  makeMove: (move: Move, expectedMoveCount?: number) => void;
  sendReaction: (emoji: string) => void;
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
    });

    return {
      mode: 'firebase',
      createRoom: (player, settings) => fb.createRoom(player, settings),
      joinRoom: (code, player, token) => fb.joinRoom(code, player, token),
      updateProfile: (patch) => fb.updateProfile(patch),
      updateSettings: (patch) => fb.updateSettings(patch),
      startGame: () => fb.startGame(),
      makeMove: (move, expectedMoveCount) => fb.makeMove(move, expectedMoveCount),
      sendReaction: (emoji) => fb.sendReaction(emoji),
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

  socket.on('connect', onConnect);
  socket.on('disconnect', onDisconnect);
  socket.on('room:state', handlers.onRoomState);
  socket.on('room:toast', handlers.onToast);
  socket.on('room:reaction', handlers.onReaction);

  if (socket.connected) onConnect();

  return {
    mode: 'socket',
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
    updateProfile: (patch) => socket.emit('room:update-profile', patch),
    updateSettings: (patch) => socket.emit('room:update-settings', patch),
    startGame: () => socket.emit('room:start'),
    makeMove: (move) => socket.emit('room:move', move),
    sendReaction: (emoji) => socket.emit('room:reaction', { emoji }),
    requestRematch: () => socket.emit('room:rematch'),
    returnToLobby: () => socket.emit('room:back-to-lobby'),
    leaveRoom: () => socket.emit('room:leave'),
    dispose: () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', handlers.onRoomState);
      socket.off('room:toast', handlers.onToast);
      socket.off('room:reaction', handlers.onReaction);
    },
  };
}
