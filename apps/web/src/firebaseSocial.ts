import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  get,
  set,
  remove,
  onValue,
  onDisconnect,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import { sanitizeDisplayText, type GameType } from '@dots/engine';
import type { GuestProfile } from './guestProfile';

const DEFAULT_FIREBASE_DB_URL = 'https://dots-and-boxes-2fcf8-default-rtdb.firebaseio.com';
const INVITE_TTL_MS = 5 * 60 * 1000; // 5 minutes

let cachedDb: Database | null = null;

function getSocialDb(): Database {
  if (cachedDb) return cachedDb;
  const databaseURL = import.meta.env.VITE_FIREBASE_DB_URL || DEFAULT_FIREBASE_DB_URL;
  const app: FirebaseApp =
    getApps().length > 0 ? getApps()[0] : initializeApp({ databaseURL });
  cachedDb = getDatabase(app, databaseURL);
  return cachedDb;
}

export interface PublicFriendProfile {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  online: boolean;
  inRoomCode?: string | null;
  inGameType?: GameType | null;
  updatedAt: number;
}

export interface DirectRoomInvite {
  id: string;
  fromGuestId: string;
  fromName: string;
  fromInitial: string;
  fromColor: string;
  roomCode: string;
  gameType: GameType;
  ts: number;
}

export function normalizeFriendCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (/^G-[A-F0-9]{6}$/.test(cleaned)) return cleaned;
  if (/^G[A-F0-9]{6}$/.test(cleaned)) return `G-${cleaned.slice(1)}`;
  if (/^[A-F0-9]{6}$/.test(cleaned)) return `G-${cleaned}`;
  return '';
}

/** Publishes the current player's lightweight presence card so added friends see online status */
export function publishMyPresence(
  profile: GuestProfile,
  activeRoom?: { code: string; gameType: GameType } | null,
): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const gid = normalizeFriendCode(profile.guestId);
  const cleanName = sanitizeDisplayText(profile.name, 18);
  if (!gid || !cleanName) return;

  try {
    const db = getSocialDb();
    const pRef = ref(db, `profiles/${gid}`);
    const payload: PublicFriendProfile = {
      guestId: gid,
      name: cleanName,
      initial: sanitizeDisplayText(profile.initial, 2) || Array.from(cleanName)[0] || '★',
      color: profile.color || '#2563EB',
      online: true,
      inRoomCode: activeRoom?.code ?? null,
      inGameType: activeRoom?.gameType ?? null,
      updatedAt: Date.now(),
    };
    onDisconnect(pRef)
      .set({ ...payload, online: false, inRoomCode: null, inGameType: null, updatedAt: Date.now() })
      .catch(() => {});
    set(pRef, payload).catch(() => {});
  } catch {
    // non-blocking
  }
}

export async function lookupFriendByCode(
  rawCode: string,
): Promise<PublicFriendProfile | null> {
  const gid = normalizeFriendCode(rawCode);
  if (!gid) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const db = getSocialDb();
    const snap = await get(ref(db, `profiles/${gid}`));
    const val = snap.val() as PublicFriendProfile | null;
    if (!val || !val.guestId || !val.name) return null;
    return val;
  } catch {
    return null;
  }
}

/** Subscribes to live presence status for up to 30 friends */
export function subscribeFriendsPresence(
  friendGuestIds: string[],
  onUpdate: (statusMap: Record<string, PublicFriendProfile>) => void,
): Unsubscribe {
  const ids = friendGuestIds.map(normalizeFriendCode).filter(Boolean).slice(0, 30);
  if (ids.length === 0) {
    onUpdate({});
    return () => {};
  }
  const map: Record<string, PublicFriendProfile> = {};
  const unsubs: Unsubscribe[] = [];
  try {
    const db = getSocialDb();
    for (const gid of ids) {
      const u = onValue(
        ref(db, `profiles/${gid}`),
        (snap) => {
          const v = snap.val() as PublicFriendProfile | null;
          if (v && v.guestId) {
            map[gid] = v;
            onUpdate({ ...map });
          }
        },
        () => {},
      );
      unsubs.push(u);
    }
  } catch {
    // ignore
  }
  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        // ignore
      }
    }
  };
}

export async function sendDirectRoomInvite(
  targetGuestId: string,
  fromProfile: GuestProfile,
  roomCode: string,
  gameType: GameType,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const target = normalizeFriendCode(targetGuestId);
  const fromGid = normalizeFriendCode(fromProfile.guestId);
  const cleanCode = roomCode.trim().toUpperCase();
  if (!target || !fromGid || !/^[A-Z0-9]{4,6}$/.test(cleanCode)) return false;

  const cleanName = sanitizeDisplayText(fromProfile.name, 18) || fromGid;
  const id = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const payload: DirectRoomInvite = {
    id,
    fromGuestId: fromGid,
    fromName: cleanName,
    fromInitial: sanitizeDisplayText(fromProfile.initial, 2) || Array.from(cleanName)[0] || '★',
    fromColor: fromProfile.color || '#2563EB',
    roomCode: cleanCode,
    gameType,
    ts: Date.now(),
  };

  try {
    const db = getSocialDb();
    await set(ref(db, `invites/${target}/${id}`), payload);
    return true;
  } catch {
    return false;
  }
}

export function subscribeIncomingInvites(
  myGuestId: string,
  onInvites: (invites: DirectRoomInvite[]) => void,
): Unsubscribe {
  const gid = normalizeFriendCode(myGuestId);
  if (!gid) return () => {};
  try {
    const db = getSocialDb();
    return onValue(
      ref(db, `invites/${gid}`),
      (snap) => {
        const raw = snap.val() as Record<string, DirectRoomInvite> | null;
        if (!raw || typeof raw !== 'object') {
          onInvites([]);
          return;
        }
        const now = Date.now();
        const fresh: DirectRoomInvite[] = [];
        for (const [key, inv] of Object.entries(raw)) {
          if (!inv || !inv.roomCode || now - (inv.ts || 0) > INVITE_TTL_MS) {
            remove(ref(db, `invites/${gid}/${key}`)).catch(() => {});
            continue;
          }
          fresh.push({ ...inv, id: inv.id || key });
        }
        fresh.sort((a, b) => b.ts - a.ts);
        onInvites(fresh);
      },
      () => onInvites([]),
    );
  } catch {
    return () => {};
  }
}

export async function dismissDirectInvite(myGuestId: string, inviteId: string): Promise<void> {
  const gid = normalizeFriendCode(myGuestId);
  if (!gid || !inviteId) return;
  try {
    const db = getSocialDb();
    await remove(ref(db, `invites/${gid}/${inviteId}`));
  } catch {
    // ignore
  }
}
