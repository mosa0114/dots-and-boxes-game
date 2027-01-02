import { describe, expect, it } from 'vitest';
import { normalizeFriendCode } from './firebaseSocial';
import { resolveEdgeWorkerBaseUrl } from './edgeRoom';
import { exportProfileBackupCode, importProfileBackupCode, loadGuestProfile } from './guestProfile';

describe('Web Core Security, Friend Codes & Profile Utilities', () => {
  it('normalizes both 6-char legacy and 8-char Base31 friend codes and rejects invalid inputs', () => {
    expect(normalizeFriendCode('g-a1b2c3d4')).toBe('G-A1B2C3D4');
    expect(normalizeFriendCode('A1B2C3D4')).toBe('G-A1B2C3D4');
    expect(normalizeFriendCode('G-A1B2C3')).toBe('G-A1B2C3');
    expect(normalizeFriendCode('  g9x7k2p4q ')).toBe('G-9X7K2P4Q');
    expect(normalizeFriendCode('G-123')).toBe('');
    expect(normalizeFriendCode('G-TOOLONG1234')).toBe('');
    expect(normalizeFriendCode('')).toBe('');
  });

  it('blocks untrusted ?edgeUrl= open redirects while allowing *.workers.dev and localhost', () => {
    expect(resolveEdgeWorkerBaseUrl('?edgeUrl=https://evil.example.com')).toBeNull();
    expect(resolveEdgeWorkerBaseUrl('?edgeUrl=javascript:alert(1)')).toBeNull();
    expect(resolveEdgeWorkerBaseUrl('?edgeUrl=http://attacker.com')).toBeNull();
    expect(resolveEdgeWorkerBaseUrl('?edgeUrl=https://dots-edge.mosa0114.workers.dev/')).toBe(
      'https://dots-edge.mosa0114.workers.dev',
    );
    expect(resolveEdgeWorkerBaseUrl('?edgeUrl=http://localhost:8787/')).toBe(
      'http://localhost:8787',
    );
  });

  it('generates 8-char Base31 guest IDs and round-trips profile backup codes', () => {
    const profile = loadGuestProfile();
    expect(profile.guestId).toMatch(/^G-[A-Z0-9]{6,8}$/);
    expect(profile.showOnLeaderboard).toBe(false);

    const backup = exportProfileBackupCode({ ...profile, name: 'موسى', initial: 'م', coins: 250 });
    expect(backup.startsWith('DBV1:')).toBe(true);

    const restored = importProfileBackupCode(backup);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.profile.name).toBe('موسى');
      expect(restored.profile.coins).toBe(250);
    }

    expect(importProfileBackupCode('INVALID_CODE').ok).toBe(false);
  });
});
