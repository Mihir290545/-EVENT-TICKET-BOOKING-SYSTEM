import { beforeAll, describe, expect, it } from 'vitest';
import { setupTestEnv } from '../helpers/testEnv.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  signAccessToken,
  verifyAccessToken,
} from '../../src/utils/tokens.js';
import {
  generateSignedQrPayload,
  verifySignedQrPayload,
} from '../../src/utils/qrCrypto.js';

beforeAll(() => {
  setupTestEnv();
});

describe('Token & QR Cryptography Utilities', () => {
  it('signs and verifies JWT access tokens with user id and role', () => {
    const token = signAccessToken({ sub: 'user-123', role: 'USER' });
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe('user-123');
    expect(decoded.role).toBe('USER');
  });

  it('produces unique opaque tokens and deterministic SHA-256 hashes', () => {
    const t1 = generateOpaqueToken();
    const t2 = generateOpaqueToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(32);
    expect(hashOpaqueToken(t1)).toHaveLength(64);
    expect(hashOpaqueToken(t1)).toBe(hashOpaqueToken(t1));
  });

  it('creates signed opaque QR tokens without PII and rejects tampered tokens', () => {
    const { rawToken, tokenHash, ticketCode } = generateSignedQrPayload('evt-1', 'bkg-1');
    expect(ticketCode).toMatch(/^VYR-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(rawToken).not.toContain('@');
    expect(verifySignedQrPayload(rawToken)).toBe(true);
    expect(hashOpaqueToken(rawToken)).toBe(tokenHash);

    const tampered = `${rawToken.slice(0, -4)}ffff`;
    expect(verifySignedQrPayload(tampered)).toBe(false);
  });
});
