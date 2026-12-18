import type { Move } from '@dots/engine';
import { getSocket, type PublicRoomState, type ReactionEvent, type RoomSettings } from './socket';
import { CloudRoomController, type JoinAck, type PlayerInput } from './cloudRoom';

export type TransportMode = 'socket' | 'cloud';

export function detectTransportMode(): TransportMode {
  if (import.meta.env.VITE_TRANSPORT === 'p2p' || import.meta.env.VITE_TRANSPORT === 'cloud') {
    return 'cloud';
  }
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('transport') === 'cloud' || params.get('transport') === 'p2p') return 'cloud';
    if (window.location.hostname.endsWith('.github.io')) return 'cloud';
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
  if (mode === 'cloud') {
    const cloud = new CloudRoomController({
      onRoomState: handlers.onRoomState,
      onToast: handlers.onToast,
      onReaction: handlers.onReaction,
      onConnectionChange: handlers.onConnectionChange,
      onRoomClosed: handlers.onRoomClosed,
    });

    handlers.onConnectionChange(true);

    return {
      mode: 'cloud',
      createRoom: (player, settings) => cloud.createRoom(player, settings),
      joinRoom: (code, player, token) => cloud.joinRoom(code, player, token),
      updateProfile: (patch) => cloud.updateProfile(patch),
      updateSettings: (patch) => cloud.updateSettings(patch),
      startGame: () => cloud.startGame(),
      makeMove: (move, expectedMoveCount) => cloud.makeMove(move, expectedMoveCount),
      sendReaction: (emoji) => cloud.sendReaction(emoji),
      requestRematch: () => cloud.requestRematch(),
      returnToLobby: () => cloud.returnToLobby(),
      leaveRoom: () => cloud.leaveRoom(),
      dispose: () => cloud.destroy(),
    };
  }

  // Socket.IO transport (Node.js room server)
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
