import { describe, expect, it } from 'vitest';
import { fingerprint } from './share';

describe('short link ids', () => {
  it('match the database check (first 10 hex digits of SHA-256)', async () => {
    // Same value Postgres gives for left(encode(sha256('abc'), 'hex'), 10).
    expect(await fingerprint('abc')).toBe('ba7816bf8f');
  });
});
