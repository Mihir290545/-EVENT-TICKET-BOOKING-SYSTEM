import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/utils/password.js';

describe('Password Hashing (Argon2id)', () => {
  it('hashes a password using Argon2id and never stores plaintext', async () => {
    const hash = await hashPassword('StrongPass2026!');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain('StrongPass2026!');
  });

  it('verifies matching passwords and rejects incorrect passwords', async () => {
    const hash = await hashPassword('StrongPass2026!');
    expect(await verifyPassword(hash, 'StrongPass2026!')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPass2026!')).toBe(false);
  });
});
