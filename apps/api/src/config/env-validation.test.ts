import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  isValidBase64EncryptionKey,
  isValidProductionAccessTokenSecret,
} from './env-validation.js';

describe('isValidProductionAccessTokenSecret', () => {
  it('accepts a randomly generated 32-byte base64url secret', () => {
    const secret = randomBytes(32).toString('base64url');

    expect(isValidProductionAccessTokenSecret(secret)).toBe(true);
  });

  it('rejects a secret shorter than 32 decoded bytes', () => {
    const secret = randomBytes(31).toString('base64url');

    expect(isValidProductionAccessTokenSecret(secret)).toBe(false);
  });

  it('rejects a secret longer than 32 decoded bytes', () => {
    const secret = randomBytes(33).toString('base64url');

    expect(isValidProductionAccessTokenSecret(secret)).toBe(false);
  });

  it('rejects non-canonical base64url strings', () => {
    const secret = randomBytes(32).toString('base64url') + '=';

    expect(isValidProductionAccessTokenSecret(secret)).toBe(false);
  });

  it('rejects malformed strings', () => {
    expect(isValidProductionAccessTokenSecret('not-a-valid-secret!')).toBe(false);
  });
});

describe('isValidBase64EncryptionKey', () => {
  it('accepts a canonical Base64-encoded 32-byte key', () => {
    expect(isValidBase64EncryptionKey(randomBytes(32).toString('base64'))).toBe(true);
  });

  it('rejects keys with fewer than 32 decoded bytes', () => {
    expect(isValidBase64EncryptionKey(randomBytes(31).toString('base64'))).toBe(false);
  });

  it('rejects keys with more than 32 decoded bytes', () => {
    expect(isValidBase64EncryptionKey(randomBytes(33).toString('base64'))).toBe(false);
  });

  it('rejects malformed or non-canonical Base64 strings', () => {
    expect(isValidBase64EncryptionKey('not-valid-base64!')).toBe(false);
    expect(isValidBase64EncryptionKey(randomBytes(32).toString('base64url'))).toBe(false);
  });
});
