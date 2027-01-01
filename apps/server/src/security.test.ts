import { describe, expect, it } from 'vitest';
import {
  buildAllowedOrigins,
  hashPassword,
  isAllowedOrigin,
  timingSafeEqualStr,
  verifyPassword,
} from './security.js';

describe('Server Cryptographic & CORS Security', () => {
  it('hashes and verifies secrets with unique per-call scrypt salts', () => {
    const h1 = hashPassword('StrongP@ss2027!');
    const h2 = hashPassword('StrongP@ss2027!');
    expect(h1).not.toBe(h2);
    expect(h1.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(verifyPassword('StrongP@ss2027!', h1)).toBe(true);
    expect(verifyPassword('WrongPassword', h1)).toBe(false);
    expect(verifyPassword('StrongP@ss2027!', 'invalid-hash')).toBe(false);
  });

  it('compares tokens/admin keys in constant time and rejects empty values', () => {
    expect(timingSafeEqualStr('abc-secret-123', 'abc-secret-123')).toBe(true);
    expect(timingSafeEqualStr('abc-secret-123', 'abc-secret-124')).toBe(false);
    expect(timingSafeEqualStr('', '')).toBe(false);
    expect(timingSafeEqualStr(undefined, 'abc')).toBe(false);
  });

  it('enforces strict CORS origin allowlist (blocks untrusted origins)', () => {
    const allowlist = buildAllowedOrigins('https://games.example.com');
    expect(isAllowedOrigin('https://mosa0114.github.io', allowlist)).toBe(true);
    expect(isAllowedOrigin('https://games.example.com', allowlist)).toBe(true);
    expect(isAllowedOrigin('https://evil-attacker.com', allowlist)).toBe(false);
  });
});
