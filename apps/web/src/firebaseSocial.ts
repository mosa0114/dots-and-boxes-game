import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  onDisconnect,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import { sanitizeDisplayText, type GameType } from '@dots/engine';
import type { FriendRecord, GuestProfile } from './guestProfile';
import { getCachedAuthUid } from './firebaseAuth';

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
  ownerUid?: string | null;
  name: string;
  initial: string;
  color: string;
  online: boolean;
  inRoomCode?: string | null;
  inGameType?: GameType | null;
  updatedAt: number;
}

export interface IncomingFriendRequest {
  fromGuestId: string;
  fromName: string;
  fromInitial: string;
  fromColor: string;
  ts: number;
}

export interface OutgoingFriendRequest {
  toGuestId: string;
  toName: string;
  toInitial: string;
  toColor: string;
  ts: number;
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

export type SendFriendRequestResult =
  | { ok: true; status: 'sent' | 'auto_accepted'; targetName: string }
  | {
      ok: false;
      error:
        | 'INVALID_CODE'
        | 'SELF_ADD'
        | 'ALREADY_FRIENDS'
        | 'ALREADY_SENT'
        | 'BLOCKED'
        | 'OFFLINE'
        | 'PERMISSION_DENIED'
        | 'FAILED';
    };

export function normalizeFriendCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (/^G-[A-Z0-9]{6,8}$/.test(cleaned)) return cleaned;
  if (/^G[A-Z0-9]{6,8}$/.test(cleaned)) return `G-${cleaned.slice(1)}`;
  if (/^[A-Z0-9]{6,8}$/.test(cleaned)) return `G-${cleaned}`;
  return '';
}

function isPermErr(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return msg.includes('permission_denied') || msg.includes('permission denied');
}

/** Publishes the current player's lightweight presence card so friends see online/in-room status */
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
      ownerUid: getCachedAuthUid(),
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

/* ───────────────────────────────────────────────────────────────────────────
 * Bidirectional Mutual Friend Request State Machine (Atomic Multi-Path Updates)
 * ─────────────────────────────────────────────────────────────────────────── */

export async function sendFriendRequest(
  myProfile: GuestProfile,
  rawTargetCode: string,
  targetHint?: { name?: string; initial?: string; color?: string },
): Promise<SendFriendRequestResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'OFFLINE' };
  }
  const me = normalizeFriendCode(myProfile.guestId);
  const target = normalizeFriendCode(rawTargetCode);
  if (!me || !target) return { ok: false, error: 'INVALID_CODE' };
  if (me === target) return { ok: false, error: 'SELF_ADD' };
  if (myProfile.blockedIds?.includes(target)) return { ok: false, error: 'BLOCKED' };
  if (myProfile.friends.some((f) => f.guestId === target)) {
    return { ok: false, error: 'ALREADY_FRIENDS' };
  }

  try {
    const db = getSocialDb();

    // 1. Check if already friends or already sent or if target already sent us a request (auto-accept!)
    const [existingFriendSnap, existingSentSnap, reverseReqSnap, targetProfileSnap] =
      await Promise.all([
        get(ref(db, `friends/${me}/${target}`)).catch(() => null),
        get(ref(db, `sentRequests/${me}/${target}`)).catch(() => null),
        get(ref(db, `friendRequests/${me}/${target}`)).catch(() => null),
        get(ref(db, `profiles/${target}`)).catch(() => null),
      ]);

    if (existingFriendSnap?.exists()) {
      return { ok: false, error: 'ALREADY_FRIENDS' };
    }

    const liveTarget = targetProfileSnap?.val() as PublicFriendProfile | null;
    const targetName =
      sanitizeDisplayText(liveTarget?.name || targetHint?.name || '', 18) || target;
    const targetInitial =
      sanitizeDisplayText(liveTarget?.initial || targetHint?.initial || '', 2) ||
      Array.from(targetName)[0] ||
      '★';
    const targetColor = liveTarget?.color || targetHint?.color || '#2563EB';

    // Mutual handshake shortcut: if target already requested us, accept atomically!
    if (reverseReqSnap?.exists()) {
      const rev = reverseReqSnap.val() as IncomingFriendRequest;
      const accepted = await acceptFriendRequest(myProfile, {
        fromGuestId: target,
        fromName: rev?.fromName || targetName,
        fromInitial: rev?.fromInitial || targetInitial,
        fromColor: rev?.fromColor || targetColor,
        ts: rev?.ts || Date.now(),
      });
      return accepted
        ? { ok: true, status: 'auto_accepted', targetName }
        : { ok: false, error: 'FAILED' };
    }

    if (existingSentSnap?.exists()) {
      return { ok: false, error: 'ALREADY_SENT' };
    }

    const myName = sanitizeDisplayText(myProfile.name, 18) || me;
    const myInitial = sanitizeDisplayText(myProfile.initial, 2) || Array.from(myName)[0] || '★';
    const myColor = myProfile.color || '#2563EB';
    const now = Date.now();

    const updates: Record<string, unknown> = {
      [`friendRequests/${target}/${me}`]: {
        fromGuestId: me,
        fromName: myName,
        fromInitial: myInitial,
        fromColor: myColor,
        ts: now,
      } satisfies IncomingFriendRequest,
      [`sentRequests/${me}/${target}`]: {
        toGuestId: target,
        toName: targetName,
        toInitial: targetInitial,
        toColor: targetColor,
        ts: now,
      } satisfies OutgoingFriendRequest,
    };

    await update(ref(db), updates);
    return { ok: true, status: 'sent', targetName };
  } catch (err) {
    return { ok: false, error: isPermErr(err) ? 'PERMISSION_DENIED' : 'FAILED' };
  }
}

export async function acceptFriendRequest(
  myProfile: GuestProfile,
  req: IncomingFriendRequest,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const me = normalizeFriendCode(myProfile.guestId);
  const sender = normalizeFriendCode(req.fromGuestId);
  if (!me || !sender || me === sender) return false;

  const myName = sanitizeDisplayText(myProfile.name, 18) || me;
  const myInitial = sanitizeDisplayText(myProfile.initial, 2) || Array.from(myName)[0] || '★';
  const myColor = myProfile.color || '#2563EB';
  const senderName = sanitizeDisplayText(req.fromName, 18) || sender;
  const senderInitial =
    sanitizeDisplayText(req.fromInitial, 2) || Array.from(senderName)[0] || '★';
  const senderColor = req.fromColor || '#2563EB';
  const now = Date.now();

  const updates: Record<string, unknown> = {
    // Clear pending requests in both directions
    [`friendRequests/${me}/${sender}`]: null,
    [`sentRequests/${sender}/${me}`]: null,
    [`friendRequests/${sender}/${me}`]: null,
    [`sentRequests/${me}/${sender}`]: null,
    // Create reciprocal mutual friendship edges atomically!
    [`friends/${me}/${sender}`]: {
      guestId: sender,
      name: senderName,
      initial: senderInitial,
      color: senderColor,
      since: now,
    },
    [`friends/${sender}/${me}`]: {
      guestId: me,
      name: myName,
      initial: myInitial,
      color: myColor,
      since: now,
    },
  };

  try {
    await update(ref(getSocialDb()), updates);
    return true;
  } catch {
    return false;
  }
}

export async function declineOrCancelFriendRequest(
  myGuestId: string,
  otherGuestId: string,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const me = normalizeFriendCode(myGuestId);
  const other = normalizeFriendCode(otherGuestId);
  if (!me || !other || me === other) return false;

  const updates: Record<string, unknown> = {
    [`friendRequests/${me}/${other}`]: null,
    [`sentRequests/${other}/${me}`]: null,
    [`friendRequests/${other}/${me}`]: null,
    [`sentRequests/${me}/${other}`]: null,
  };

  try {
    await update(ref(getSocialDb()), updates);
    return true;
  } catch {
    return false;
  }
}

export async function unfriendMutual(
  myGuestId: string,
  friendGuestId: string,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const me = normalizeFriendCode(myGuestId);
  const friend = normalizeFriendCode(friendGuestId);
  if (!me || !friend || me === friend) return false;

  const updates: Record<string, unknown> = {
    [`friends/${me}/${friend}`]: null,
    [`friends/${friend}/${me}`]: null,
    [`friendRequests/${me}/${friend}`]: null,
    [`sentRequests/${me}/${friend}`]: null,
    [`friendRequests/${friend}/${me}`]: null,
    [`sentRequests/${friend}/${me}`]: null,
  };

  try {
    await update(ref(getSocialDb()), updates);
    return true;
  } catch {
    return false;
  }
}

export interface SocialGraphSnapshot {
  friends: FriendRecord[];
  incoming: IncomingFriendRequest[];
  outgoing: OutgoingFriendRequest[];
  permissionDenied?: boolean;
}

/** Subscribes live to mutual friends + incoming requests + outgoing requests */
export function subscribeSocialGraph(
  myGuestId: string,
  blockedIds: string[],
  onChange: (snap: SocialGraphSnapshot) => void,
): Unsubscribe {
  const me = normalizeFriendCode(myGuestId);
  if (!me) return () => {};
  const blockedSet = new Set(blockedIds.map(normalizeFriendCode).filter(Boolean));

  let friends: FriendRecord[] = [];
  let incoming: IncomingFriendRequest[] = [];
  let outgoing: OutgoingFriendRequest[] = [];
  let permissionDenied = false;

  const emit = () => onChange({ friends, incoming, outgoing, permissionDenied });

  const db = getSocialDb();
  const u1 = onValue(
    ref(db, `friends/${me}`),
    (snap) => {
      const raw = snap.val() as Record<
        string,
        { guestId?: string; name?: string; initial?: string; color?: string; since?: number }
      > | null;
      if (!raw || typeof raw !== 'object') {
        friends = [];
      } else {
        friends = Object.entries(raw)
          .map(([k, v]) => {
            const gid = normalizeFriendCode(v?.guestId || k);
            if (!gid || blockedSet.has(gid)) return null;
            const name = sanitizeDisplayText(v?.name || '', 18) || gid;
            return {
              guestId: gid,
              name,
              initial: sanitizeDisplayText(v?.initial || '', 2) || Array.from(name)[0] || '★',
              color: v?.color && /^#[0-9A-Fa-f]{6}$/.test(v.color) ? v.color : '#2563EB',
              addedAt: Number(v?.since) || Date.now(),
            } satisfies FriendRecord;
          })
          .filter((x): x is FriendRecord => x !== null)
          .sort((a, b) => b.addedAt - a.addedAt);
      }
      permissionDenied = false;
      emit();
    },
    (err) => {
      if (isPermErr(err)) permissionDenied = true;
      emit();
    },
  );

  const u2 = onValue(
    ref(db, `friendRequests/${me}`),
    (snap) => {
      const raw = snap.val() as Record<string, IncomingFriendRequest> | null;
      if (!raw || typeof raw !== 'object') {
        incoming = [];
      } else {
        incoming = Object.entries(raw)
          .map(([k, v]) => {
            const gid = normalizeFriendCode(v?.fromGuestId || k);
            if (!gid || blockedSet.has(gid)) return null;
            const name = sanitizeDisplayText(v?.fromName || '', 18) || gid;
            return {
              fromGuestId: gid,
              fromName: name,
              fromInitial:
                sanitizeDisplayText(v?.fromInitial || '', 2) || Array.from(name)[0] || '★',
              fromColor:
                v?.fromColor && /^#[0-9A-Fa-f]{6}$/.test(v.fromColor) ? v.fromColor : '#2563EB',
              ts: Number(v?.ts) || Date.now(),
            } satisfies IncomingFriendRequest;
          })
          .filter((x): x is IncomingFriendRequest => x !== null)
          .sort((a, b) => b.ts - a.ts);
      }
      emit();
    },
    (err) => {
      if (isPermErr(err)) permissionDenied = true;
      emit();
    },
  );

  const u3 = onValue(
    ref(db, `sentRequests/${me}`),
    (snap) => {
      const raw = snap.val() as Record<string, OutgoingFriendRequest> | null;
      if (!raw || typeof raw !== 'object') {
        outgoing = [];
      } else {
        outgoing = Object.entries(raw)
          .map(([k, v]) => {
            const gid = normalizeFriendCode(v?.toGuestId || k);
            if (!gid || blockedSet.has(gid)) return null;
            const name = sanitizeDisplayText(v?.toName || '', 18) || gid;
            return {
              toGuestId: gid,
              toName: name,
              toInitial:
                sanitizeDisplayText(v?.toInitial || '', 2) || Array.from(name)[0] || '★',
              toColor:
                v?.toColor && /^#[0-9A-Fa-f]{6}$/.test(v.toColor) ? v.toColor : '#2563EB',
              ts: Number(v?.ts) || Date.now(),
            } satisfies OutgoingFriendRequest;
          })
          .filter((x): x is OutgoingFriendRequest => x !== null)
          .sort((a, b) => b.ts - a.ts);
      }
      emit();
    },
    () => {},
  );

  return () => {
    try {
      u1();
      u2();
      u3();
    } catch {
      // ignore
    }
  };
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
  blockedIds: string[],
  onInvites: (invites: DirectRoomInvite[]) => void,
): Unsubscribe {
  const gid = normalizeFriendCode(myGuestId);
  if (!gid) return () => {};
  const blockedSet = new Set(blockedIds.map(normalizeFriendCode).filter(Boolean));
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
          if (blockedSet.has(normalizeFriendCode(inv.fromGuestId || ''))) continue;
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
