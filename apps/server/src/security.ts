import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

/**
 * Cryptographic password / room-PIN hashing using salted scrypt (OWASP-recommended KDF).
 * Format: scrypt$N$r$p$<saltHex>$<derivedKeyHex>
 */
export function hashPassword(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(secret, salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P })
    .toString('hex');
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

/** Verifies a password / room-PIN against a stored scrypt hash using constant-time comparison. */
export function verifyPassword(secret: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(secret, salt, KEY_LEN, { N, r, p });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** Constant-time string comparison via SHA-256 digests (immune to length/timing side-channels). */
export function timingSafeEqualStr(a?: string | null, b?: string | null): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || b.length === 0) {
    return false;
  }
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/** Parses ALLOWED_ORIGINS env var or returns strict default allowlist (never wildcard '*'). */
export function buildAllowedOrigins(envValue?: string): Set<string> {
  const defaults = [
    'https://mosa0114.github.io',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
  ];
  const extras = (envValue ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\/[^/\s]+$/i.test(s));
  return new Set([...defaults, ...extras]);
}

export function isAllowedOrigin(origin: string | undefined, allowlist: Set<string>): boolean {
  if (!origin) return true; // Same-origin / non-browser curl/health probes
  if (allowlist.has(origin)) return true;
  // Allow private LAN dev origins only outside production
  if (process.env.NODE_ENV !== 'production') {
    if (/^http:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(origin)) {
      return true;
    }
  }
  return false;
}
