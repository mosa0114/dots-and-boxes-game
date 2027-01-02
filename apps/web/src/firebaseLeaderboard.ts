import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  get,
  set,
  remove,
  query,
  orderByChild,
  limitToLast,
  onValue,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import { INITIAL_ELO, sanitizeDisplayText, type GameType } from '@dots/engine';
import type { AvatarFrameId, GuestProfile } from './guestProfile';
import { getCachedAuthUid } from './firebaseAuth';

const DEFAULT_FIREBASE_DB_URL = 'https://dots-and-boxes-2fcf8-default-rtdb.firebaseio.com';
const PUBLIC_ROOM_STALE_MS = 15 * 60 * 1000; // 15 minutes

let cachedDb: Database | null = null;

function getDb(): Database {
  if (cachedDb) return cachedDb;
  const databaseURL = import.meta.env.VITE_FIREBASE_DB_URL || DEFAULT_FIREBASE_DB_URL;
  const app: FirebaseApp =
    getApps().length > 0 ? getApps()[0] : initializeApp({ databaseURL });
  cachedDb = getDatabase(app, databaseURL);
  return cachedDb;
}

/** ISO week key (e.g. "2027-W01") so weekly leaderboards roll over automatically */
export function getCurrentWeekKey(now = Date.now()): string {
  const d = new Date(now);
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diffDays = (target.getTime() - firstThursday.getTime()) / 86400000;
  const weekNo = 1 + Math.round(diffDays / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export interface LeaderboardEntry {
  guestId: string;
  ownerUid?: string | null;
  name: string;
  initial: string;
  color: string;
  frame?: AvatarFrameId;
  elo: number;
  wins: number;
  played: number;
  updatedAt: number;
}

export interface PublicRoomListing {
  code: string;
  gameType: GameType;
  hostName: string;
  hostInitial: string;
  hostColor: string;
  playerCount: number;
  maxPlayers: number;
  antiAfkSeconds: number | null;
  status: 'lobby' | 'playing';
  updatedAt: number;
}

function safeGuestKey(guestId: string): string {
  return guestId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'G-ANON';
}

const ALL_LEADERBOARD_GAMES: GameType[] = [
  'dots',
  'ludo',
  'xo',
  'chess',
  'snakes',
  'uno',
  'rummy51',
];

export async function submitLeaderboardScore(
  profile: GuestProfile,
  gameType: GameType,
): Promise<void> {
  if (!profile.showOnLeaderboard) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const cleanName = sanitizeDisplayText(profile.name, 18);
  if (!cleanName) return;

  const stats = profile.stats.perGame[gameType];
  if (!stats || stats.played <= 0) return;

  const entry: LeaderboardEntry = {
    guestId: profile.guestId,
    ownerUid: getCachedAuthUid(),
    name: cleanName,
    initial: sanitizeDisplayText(profile.initial, 2) || Array.from(cleanName)[0] || '★',
    color: profile.color || '#2563EB',
    frame: profile.cosmetics?.equippedFrame ?? 'none',
    elo: Number(stats.elo) || INITIAL_ELO,
    wins: Number(stats.wins) || 0,
    played: Number(stats.played) || 0,
    updatedAt: Date.now(),
  };

  try {
    const db = getDb();
    const key = safeGuestKey(profile.guestId);
    const weekKey = getCurrentWeekKey();
    await Promise.all([
      set(ref(db, `leaderboards/global/${gameType}/${key}`), entry),
      set(ref(db, `leaderboards/weekly/${weekKey}/${gameType}/${key}`), entry),
    ]);
  } catch {
    // Non-blocking: never disrupt gameplay if offline or restricted
  }
}

/** Publishes all played games immediately when the player opts IN to leaderboard visibility */
export async function syncAllLeaderboardScores(profile: GuestProfile): Promise<void> {
  if (!profile.showOnLeaderboard) return;
  await Promise.allSettled(
    ALL_LEADERBOARD_GAMES.map((g) => submitLeaderboardScore(profile, g)),
  );
}

/** Immediately removes the player's name/scores from all leaderboards when they opt OUT */
export async function removeLeaderboardEntries(guestId: string): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    const db = getDb();
    const key = safeGuestKey(guestId);
    const weekKey = getCurrentWeekKey();
    await Promise.allSettled(
      ALL_LEADERBOARD_GAMES.flatMap((g) => [
        remove(ref(db, `leaderboards/global/${g}/${key}`)),
        remove(ref(db, `leaderboards/weekly/${weekKey}/${g}/${key}`)),
      ]),
    );
  } catch {
    // non-blocking
  }
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  permissionDenied?: boolean;
}

export async function fetchLeaderboard(
  gameType: GameType,
  scope: 'weekly' | 'global',
  maxItems = 25,
): Promise<LeaderboardResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { entries: [] };
  try {
    const db = getDb();
    const path =
      scope === 'weekly'
        ? `leaderboards/weekly/${getCurrentWeekKey()}/${gameType}`
        : `leaderboards/global/${gameType}`;
    const q = query(ref(db, path), orderByChild('elo'), limitToLast(maxItems));
    const snap = await get(q);
    const raw = snap.val() as Record<string, LeaderboardEntry> | null;
    if (!raw || typeof raw !== 'object') return { entries: [] };

    const entries = Object.values(raw)
      .filter(
        (e): e is LeaderboardEntry =>
          Boolean(e && typeof e.name === 'string' && e.name.trim() && Number.isFinite(Number(e.elo))),
      )
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins || b.updatedAt - a.updatedAt)
      .slice(0, maxItems);
    return { entries };
  } catch (err) {
    const msg = String(err instanceof Error ? err.message : err).toLowerCase();
    return {
      entries: [],
      permissionDenied: msg.includes('permission_denied') || msg.includes('permission denied'),
    };
  }
}

function parsePublicRoomsMap(
  raw: Record<string, PublicRoomListing> | null,
  gameTypeFilter?: GameType,
): PublicRoomListing[] {
  if (!raw || typeof raw !== 'object') return [];
  const now = Date.now();
  return Object.values(raw)
    .filter((r): r is PublicRoomListing => {
      if (!r || !r.code || r.status !== 'lobby') return false;
      if (now - (r.updatedAt || 0) > PUBLIC_ROOM_STALE_MS) return false;
      if (r.playerCount <= 0 || r.playerCount >= r.maxPlayers) return false;
      if (gameTypeFilter && r.gameType !== gameTypeFilter) return false;
      return true;
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function fetchPublicRooms(gameType?: GameType): Promise<PublicRoomListing[]> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  try {
    const db = getDb();
    const snap = await get(
      query(ref(db, 'publicRooms'), orderByChild('updatedAt'), limitToLast(25)),
    );
    return parsePublicRoomsMap(snap.val() as Record<string, PublicRoomListing> | null, gameType);
  } catch {
    return [];
  }
}

export function subscribePublicRooms(
  onUpdate: (rooms: PublicRoomListing[]) => void,
): Unsubscribe {
  try {
    const db = getDb();
    const q = query(ref(db, 'publicRooms'), orderByChild('updatedAt'), limitToLast(25));
    return onValue(
      q,
      (snap) => {
        onUpdate(parsePublicRoomsMap(snap.val() as Record<string, PublicRoomListing> | null));
      },
      () => onUpdate([]),
    );
  } catch {
    return () => {};
  }
}
