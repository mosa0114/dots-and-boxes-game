import { PEN_COLORS } from '@dots/engine';

export interface GuestStats {
  gamesPlayed: number;
  wins: number;
  draws: number;
  boxesClosed: number;
}

export interface GuestProfile {
  guestId: string;
  name: string;
  initial: string;
  color: string;
  stats: GuestStats;
  createdAt: number;
}

const PROFILE_STORAGE_KEY = 'dots_boxes_guest_account_v1';

function generateGuestId(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `G-${hex.slice(0, 6)}`;
}

function createFreshProfile(): GuestProfile {
  return {
    guestId: generateGuestId(),
    name: '',
    initial: '',
    color: PEN_COLORS[0].hex,
    stats: {
      gamesPlayed: 0,
      wins: 0,
      draws: 0,
      boxesClosed: 0,
    },
    createdAt: Date.now(),
  };
}

export function loadGuestProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) {
      const fresh = createFreshProfile();
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<GuestProfile>;
    const profile: GuestProfile = {
      guestId: typeof parsed.guestId === 'string' && parsed.guestId ? parsed.guestId : generateGuestId(),
      name: typeof parsed.name === 'string' ? parsed.name : '',
      initial: typeof parsed.initial === 'string' ? parsed.initial : '',
      color: typeof parsed.color === 'string' && parsed.color ? parsed.color : PEN_COLORS[0].hex,
      stats: {
        gamesPlayed: Number(parsed.stats?.gamesPlayed) || 0,
        wins: Number(parsed.stats?.wins) || 0,
        draws: Number(parsed.stats?.draws) || 0,
        boxesClosed: Number(parsed.stats?.boxesClosed) || 0,
      },
      createdAt: Number(parsed.createdAt) || Date.now(),
    };
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    return profile;
  } catch {
    return createFreshProfile();
  }
}

export function saveGuestProfile(profile: GuestProfile): GuestProfile {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
  return profile;
}

export function updateGuestIdentity(
  patch: Partial<Pick<GuestProfile, 'name' | 'initial' | 'color'>>,
): GuestProfile {
  const current = loadGuestProfile();
  const next: GuestProfile = {
    ...current,
    name: patch.name !== undefined ? patch.name.trim().slice(0, 18) : current.name,
    initial:
      patch.initial !== undefined
        ? Array.from(patch.initial.trim()).slice(0, 2).join('')
        : current.initial,
    color: patch.color !== undefined ? patch.color : current.color,
  };
  return saveGuestProfile(next);
}

export function recordGuestMatchResult(opts: {
  won: boolean;
  draw: boolean;
  boxesClosed: number;
}): GuestProfile {
  const current = loadGuestProfile();
  const next: GuestProfile = {
    ...current,
    stats: {
      gamesPlayed: current.stats.gamesPlayed + 1,
      wins: current.stats.wins + (opts.won ? 1 : 0),
      draws: current.stats.draws + (opts.draw ? 1 : 0),
      boxesClosed: current.stats.boxesClosed + Math.max(0, opts.boxesClosed),
    },
  };
  return saveGuestProfile(next);
}

export function clearGuestFields(): GuestProfile {
  const current = loadGuestProfile();
  const next: GuestProfile = {
    ...current,
    name: '',
    initial: '',
  };
  return saveGuestProfile(next);
}
