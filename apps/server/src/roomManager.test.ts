import { describe, expect, it } from 'vitest';
import { RoomManager } from './roomManager.js';

describe('RoomManager', () => {
  it('creates a private room, lets a second device join, plays moves, and supports reconnect', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom(
      'sock-1',
      { name: 'علي', initial: 'ع', color: '#1D4ED8' },
      { boxRows: 2, boxCols: 2, blitzSeconds: 15, maxPlayers: 2 },
    );

    expect(room.code).toHaveLength(6);
    expect(room.players).toHaveLength(1);

    const joinRes = rm.joinRoom(room.code, 'sock-2', {
      name: 'محمد',
      initial: 'M',
      color: '#DC2626',
    });
    expect(joinRes.ok).toBe(true);
    if (!joinRes.ok) return;
    const p2 = joinRes.player;

    // Non-host cannot start
    expect(rm.startGame(room.code, p2.id).ok).toBe(false);

    // Host starts game
    const startRes = rm.startGame(room.code, p1.id);
    expect(startRes.ok).toBe(true);
    if (!startRes.ok) return;
    expect(startRes.room.status).toBe('playing');
    expect(startRes.room.turnDeadline).not.toBeNull();

    // p2 plays out of turn -> rejected
    expect(rm.makeMove(room.code, p2.id, { orientation: 'h', row: 0, col: 0 }).ok).toBe(false);

    // p1 plays valid move
    const m1 = rm.makeMove(room.code, p1.id, { orientation: 'h', row: 0, col: 0 });
    expect(m1.ok).toBe(true);

    // p2 disconnects and reconnects with saved token on a new socket
    rm.detachSocket('sock-2');
    expect(rm.getRoom(room.code)?.players[1].connected).toBe(false);

    const reconn = rm.joinRoom(room.code, 'sock-2-new', {}, p2.token);
    expect(reconn.ok).toBe(true);
    if (!reconn.ok) return;
    expect(reconn.reconnected).toBe(true);
    expect(rm.getRoom(room.code)?.players[1].connected).toBe(true);

    // Blitz timeout auto-plays a valid move for current player (p2)
    const timeoutRes = rm.applyBlitzTimeout(room.code);
    expect(timeoutRes.ok).toBe(true);
    expect(rm.getRoom(room.code)?.gameState?.moveCount).toBe(2);
  });

  it('triggers rematch when all connected players confirm', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom(
      's1',
      { name: 'A', initial: 'A' },
      { boxRows: 2, boxCols: 2 },
    );
    const join = rm.joinRoom(room.code, 's2', { name: 'B', initial: 'B' });
    if (!join.ok) throw new Error('join failed');
    const p2 = join.player;

    rm.startGame(room.code, p1.id);

    // Finish the 2x2 game via blitz timeouts
    for (let i = 0; i < 12; i++) {
      if (rm.getRoom(room.code)?.status === 'finished') break;
      rm.applyBlitzTimeout(room.code);
    }
    expect(rm.getRoom(room.code)?.status).toBe('finished');

    const r1 = rm.requestRematch(room.code, p1.id);
    expect(r1.ok && !r1.started).toBe(true);

    const r2 = rm.requestRematch(room.code, p2.id);
    expect(r2.ok && r2.started).toBe(true);
    expect(rm.getRoom(room.code)?.status).toBe('playing');
    expect(rm.getRoom(room.code)?.roundNumber).toBe(2);
  });

  it('prevents duplicate guestId seats, auto-disambiguates colliding initials/colors, and blocks conflicting lobby edits', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom('s1', {
      guestId: 'G-AAA111',
      name: 'علي',
      initial: 'ع',
      color: '#1D4ED8',
    });

    // Same guestId joining again reconnects instead of creating a duplicate player
    const dupJoin = rm.joinRoom(room.code, 's1-re', {
      guestId: 'G-AAA111',
      name: 'علي',
      initial: 'ع',
      color: '#1D4ED8',
    });
    expect(dupJoin.ok && dupJoin.reconnected).toBe(true);
    expect(rm.getRoom(room.code)?.players).toHaveLength(1);

    // Second player picks the EXACT same initial and color -> auto-disambiguated!
    const join2 = rm.joinRoom(room.code, 's2', {
      guestId: 'G-BBB222',
      name: 'عمر',
      initial: 'ع',
      color: '#1D4ED8',
    });
    expect(join2.ok).toBe(true);
    if (!join2.ok) return;
    expect(join2.player.initial).toBe('ع2');
    expect(join2.player.color).not.toBe('#1D4ED8');

    // Editing lobby profile to collide with player 1's initial or color is rejected
    expect(rm.updatePlayerProfile(room.code, join2.player.id, { initial: 'ع' }).ok).toBe(false);
    expect(rm.updatePlayerProfile(room.code, join2.player.id, { color: p1.color }).ok).toBe(false);
  });

  it('accumulates cumulative seriesStats across continuous rounds and stores chat messages', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom(
      's1',
      { name: 'موسى', initial: 'م' },
      { boxRows: 2, boxCols: 2 },
    );
    const join = rm.joinRoom(room.code, 's2', { name: 'علي', initial: 'ع' });
    if (!join.ok) throw new Error('join failed');
    const p2 = join.player;

    // Chat message
    const chatRes = rm.addChatMessage(room.code, p1.id, 'هلا باللعبة!');
    expect(chatRes.ok).toBe(true);
    expect(rm.getRoom(room.code)?.messages).toHaveLength(1);

    // Play 2 consecutive 2x2 matches (4 boxes per match = 8 cumulative boxes total)
    rm.startGame(room.code, p1.id);
    for (let i = 0; i < 16; i++) {
      if (rm.getRoom(room.code)?.status === 'finished') break;
      rm.applyBlitzTimeout(room.code);
    }
    rm.requestRematch(room.code, p1.id);
    rm.requestRematch(room.code, p2.id);
    for (let i = 0; i < 16; i++) {
      if (rm.getRoom(room.code)?.status === 'finished') break;
      rm.applyBlitzTimeout(room.code);
    }

    const stats = rm.getRoom(room.code)!.seriesStats;
    const totalBoxesAcrossBothRounds =
      (stats[p1.id]?.totalBoxes ?? 0) + (stats[p2.id]?.totalBoxes ?? 0);
    expect(totalBoxesAcrossBothRounds).toBe(8);
    expect(stats[p1.id].gamesPlayed).toBe(2);
    expect(stats[p2.id].gamesPlayed).toBe(2);
  });

  it('plays an online Chess match (Fool Mate checkmate, rematch color swap, and resignation)', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom(
      'c1',
      { name: 'موسى', initial: '♔', color: '#1D4ED8' },
      { gameType: 'chess', maxPlayers: 2 },
    );
    const join = rm.joinRoom(room.code, 'c2', { name: 'علي', initial: '♚', color: '#DC2626' });
    if (!join.ok) throw new Error('join failed');
    const p2 = join.player;

    expect(rm.startGame(room.code, p1.id).ok).toBe(true);
    expect(rm.getRoom(room.code)?.chessState?.players[0].id).toBe(p1.id);

    // Fool's Mate: 1. f3 e5 2. g4 Qh4#
    expect(rm.makeChessMove(room.code, p1.id, { from: 'f2', to: 'f3' }).ok).toBe(true);
    expect(rm.makeChessMove(room.code, p2.id, { from: 'e7', to: 'e5' }).ok).toBe(true);
    expect(rm.makeChessMove(room.code, p1.id, { from: 'g2', to: 'g4' }).ok).toBe(true);
    const mate = rm.makeChessMove(room.code, p2.id, { from: 'd8', to: 'h4' });
    expect(mate.ok).toBe(true);

    const afterR1 = rm.getRoom(room.code)!;
    expect(afterR1.status).toBe('finished');
    expect(afterR1.chessState?.endReason).toBe('checkmate');
    expect(afterR1.chessState?.winnerIds).toEqual([p2.id]);
    expect(afterR1.seriesStats[p2.id]?.wins).toBe(1);

    // Rematch swaps White & Black
    rm.requestRematch(room.code, p1.id);
    const rematch = rm.requestRematch(room.code, p2.id);
    expect(rematch.ok && rematch.started).toBe(true);
    const r2 = rm.getRoom(room.code)!;
    expect(r2.roundNumber).toBe(2);
    expect(r2.chessState?.players[0].id).toBe(p2.id); // p2 is now White!

    // p2 resigns -> p1 wins Round 2
    const resign = rm.resignChess(room.code, p2.id);
    expect(resign.ok).toBe(true);
    expect(rm.getRoom(room.code)?.chessState?.endReason).toBe('resign');
    expect(rm.getRoom(room.code)?.seriesStats[p1.id]?.wins).toBe(1);
    expect(rm.getRoom(room.code)?.seriesStats[p2.id]?.wins).toBe(1);
  });

  it('assigns clean Chess/X-O guest icons (no ♔2/X2) and guards >2-player game switches in lobby', () => {
    const rm = new RoomManager();
    const { room: chessRoom } = rm.createRoom(
      'ch1',
      { name: 'أحمد', initial: '♔' },
      { gameType: 'chess' },
    );
    const chJoin = rm.joinRoom(chessRoom.code, 'ch2', { name: 'سالم', initial: '♔' });
    expect(chJoin.ok).toBe(true);
    if (chJoin.ok) expect(chJoin.player.initial).toBe('♚');

    const { room: dotsRoom, player: host } = rm.createRoom(
      'd1',
      { name: 'P1', initial: 'A' },
      { gameType: 'dots', maxPlayers: 3 },
    );
    rm.joinRoom(dotsRoom.code, 'd2', { name: 'P2', initial: 'B' });
    rm.joinRoom(dotsRoom.code, 'd3', { name: 'P3', initial: 'C' });

    // Switching to Chess or X-O with 3 players seated must be blocked
    expect(rm.updateSettings(dotsRoom.code, host.id, { gameType: 'chess' }).ok).toBe(false);
    expect(rm.updateSettings(dotsRoom.code, host.id, { gameType: 'xo' }).ok).toBe(false);
  });

  it('supports Spectator join on full room, winner-stays rotation on rematch, and Best-of-3 tournament winner', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom(
      'sp1',
      { name: 'موسى', initial: '♔' },
      { gameType: 'chess', seriesTargetWins: 2 },
    );
    const j2 = rm.joinRoom(room.code, 'sp2', { name: 'علي', initial: '♚' });
    if (!j2.ok) throw new Error('p2 join failed');
    const p2 = j2.player;

    // 3rd user cannot join as player (ROOM_FULL), so joins as Spectator!
    expect(rm.joinRoom(room.code, 'sp3', { name: 'سارة' }).ok).toBe(false);
    const spJoin = rm.joinAsSpectator(room.code, 'sp3', { name: 'سارة' });
    expect(spJoin.ok).toBe(true);
    if (!spJoin.ok) return;
    const spec = spJoin.spectator;

    // Spectator can chat and queue for next round
    expect(rm.addChatMessage(room.code, spec.id, 'بالتوفيق!').ok).toBe(true);
    expect(rm.toggleSpectatorQueue(room.code, spec.id).ok).toBe(true);

    // Match 1: p2 resigns -> p1 wins (1/2)
    rm.startGame(room.code, p1.id);
    rm.resignChess(room.code, p2.id);
    expect(rm.serializeRoom(room).tournamentWinnerId).toBeNull();

    // Rematch -> Winner (p1) stays, loser (p2) rotates to spectator, queued spectator (sara) enters!
    rm.requestRematch(room.code, p1.id);
    const rem = rm.requestRematch(room.code, p2.id);
    expect(rem.ok && rem.started).toBe(true);
    expect(room.players.some((p) => p.id === p1.id)).toBe(true);
    expect(room.players.some((p) => p.id === spec.id)).toBe(true);
    expect(room.spectators.some((s) => s.id === p2.id)).toBe(true);

    // Match 2: spec resigns -> p1 reaches 2 wins -> lifts Best-of-3 trophy!
    rm.resignChess(room.code, spec.id);
    expect(rm.serializeRoom(room).tournamentWinnerId).toBe(p1.id);
  });

  it('hosts online Snakes & Ladders, UNO, and Rummy 51 rooms cleanly', () => {
    const rm = new RoomManager();
    // 1. Snakes
    const { room: sRoom, player: sp1 } = rm.createRoom('sn1', { name: 'موسى' }, { gameType: 'snakes', maxPlayers: 4 });
    rm.joinRoom(sRoom.code, 'sn2', { name: 'علي' });
    expect(rm.startGame(sRoom.code, sp1.id).ok).toBe(true);
    expect(rm.rollSnakes(sRoom.code, sp1.id).ok).toBe(true);
    expect(rm.getRoom(sRoom.code)?.snakesState?.moveCount).toBe(1);

    // 2. UNO
    const { room: uRoom, player: up1 } = rm.createRoom('un1', { name: 'موسى' }, { gameType: 'uno', maxPlayers: 4 });
    rm.joinRoom(uRoom.code, 'un2', { name: 'علي' });
    expect(rm.startGame(uRoom.code, up1.id).ok).toBe(true);
    expect(rm.applyUnoAction(uRoom.code, up1.id, { type: 'draw' }).ok).toBe(true);

    // 3. Rummy 51
    const { room: rRoom, player: rp1 } = rm.createRoom('rm1', { name: 'موسى' }, { gameType: 'rummy51', maxPlayers: 4 });
    rm.joinRoom(rRoom.code, 'rm2', { name: 'علي' });
    expect(rm.startGame(rRoom.code, rp1.id).ok).toBe(true);
    const firstCardId = rm.getRoom(rRoom.code)!.rummy51State!.hands[rp1.id][0].id;
    expect(rm.applyRummy51Action(rRoom.code, rp1.id, { type: 'discard', cardId: firstCardId }).ok).toBe(true);
  });

  it('enforces anti-cheat State Projection (zero secret card leakage) and sanitizes XSS in chat', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom('sec1', { name: 'موسى' }, { gameType: 'uno' });
    const j2 = rm.joinRoom(room.code, 'sec2', { name: 'علي' });
    if (!j2.ok) throw new Error('join failed');
    const p2 = j2.player;

    rm.startGame(room.code, p1.id);

    // Projected view for p1 MUST expose p1's cards and mask p2's cards + drawPile!
    const p1View = rm.serializeRoom(room, p1.id);
    expect(p1View.unoState!.hands[p1.id].every((c) => !c.id.startsWith('hidden_'))).toBe(true);
    expect(p1View.unoState!.hands[p2.id].every((c) => c.id.startsWith('hidden_'))).toBe(true);
    expect(p1View.unoState!.drawPile.every((c) => c.id.startsWith('hidden_deck_'))).toBe(true);

    // Out-of-turn action by p2 is rejected by authoritative engine
    expect(rm.applyUnoAction(room.code, p2.id, { type: 'draw' }).ok).toBe(false);

    // Chat XSS tags are stripped cleanly
    const chat = rm.addChatMessage(room.code, p1.id, '<img src=x onerror=alert(1)>مرحبا');
    expect(chat.ok).toBe(true);
    if (chat.ok) expect(chat.message.text).not.toContain('<');
  });

  it('prevents 3-4 player mid-match ghost-turn deadlocks when a player leaves (while spectator leave keeps game live)', () => {
    const rm = new RoomManager();
    const { room, player: p1 } = rm.createRoom('g1', { name: 'P1' }, { gameType: 'uno', maxPlayers: 3 });
    const j2 = rm.joinRoom(room.code, 'g2', { name: 'P2' });
    const j3 = rm.joinRoom(room.code, 'g3', { name: 'P3' });
    if (!j2.ok || !j3.ok) throw new Error('join failed');
    const sp = rm.joinAsSpectator(room.code, 'gs', { name: 'Spec' });
    if (!sp.ok) throw new Error('spec join failed');

    expect(rm.startGame(room.code, p1.id).ok).toBe(true);
    expect(room.status).toBe('playing');

    // Spectator leaving must NOT interrupt the active 3-player match
    rm.leaveRoom(room.code, sp.spectator.id);
    expect(room.status).toBe('playing');
    expect(room.unoState).not.toBeNull();

    // Active player leaving a 3-player match converts their seat to an AI Bot so the remaining 2 humans keep playing!
    rm.leaveRoom(room.code, j3.player.id);
    expect(room.status).toBe('playing');
    expect(room.players.length).toBe(3);
    expect(room.players.some((p) => p.id === j3.player.id && p.isBot)).toBe(true);
    expect(room.unoState).not.toBeNull();

    // In a 2-player match, active player leaving returns cleanly to lobby
    const { room: r2, player: a1 } = rm.createRoom('g2a', { name: 'A1' }, { gameType: 'dots', maxPlayers: 2 });
    const a2 = rm.joinRoom(r2.code, 'g2b', { name: 'A2' });
    if (!a2.ok) throw new Error('join failed');
    rm.startGame(r2.code, a1.id);
    rm.leaveRoom(r2.code, a2.player.id);
    expect(r2.status).toBe('lobby');
    expect(r2.gameState).toBeNull();
  });

  it('hosts online Ludo rooms, Lobby AI Bot seats, and mid-match Offline Rescue cleanly', () => {
    const rm = new RoomManager();
    const { room, player: host } = rm.createRoom(
      'ld1',
      { name: 'موسى' },
      { gameType: 'ludo', maxPlayers: 4, ludoQuickMode: true },
    );
    const botRes = rm.addBotPlayer(room.code, host.id);
    expect(botRes.ok).toBe(true);
    const j2 = rm.joinRoom(room.code, 'ld2', { name: 'علي' });
    if (!j2.ok) throw new Error('join failed');

    expect(room.players.length).toBe(3);
    expect(rm.startGame(room.code, host.id).ok).toBe(true);
    expect(room.ludoState).not.toBeNull();
    expect(room.ludoState?.quickMode).toBe(true);

    // Host rolls dice
    const roll = rm.rollLudo(room.code, host.id);
    expect(roll.ok).toBe(true);
    expect(room.ludoState!.moveCount).toBeGreaterThanOrEqual(1);

    // Mid-match rescue: host replaces disconnected/idle player with AI bot & skips turn
    const rep = rm.replacePlayerWithBot(room.code, host.id, j2.player.id);
    expect(rep.ok).toBe(true);
    expect(room.players.find((p) => p.id === j2.player.id)?.isBot).toBe(true);
    expect(rm.skipCurrentTurn(room.code, host.id).ok).toBe(true);
  });
});
