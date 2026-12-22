import { decryptSecret, encryptSecret, isMasked, maskSecret } from './secrets';

describe('secrets', () => {
  it('round-trips and never repeats ciphertext', () => {
    const a = encryptSecret('sk-test-1234');
    expect(a).not.toContain('sk-test');
    expect(encryptSecret('sk-test-1234')).not.toBe(a);
    expect(decryptSecret(a)).toBe('sk-test-1234');
  });

  it('reads values saved before encryption existed', () => {
    expect(decryptSecret('plain-old-key')).toBe('plain-old-key');
  });

  it('rejects tampered values', () => {
    const raw = encryptSecret('secret');
    expect(() => decryptSecret(raw.slice(0, -4) + 'AAAA')).toThrow();
  });

  it('masks all but the last four characters', () => {
    expect(maskSecret('sk-test-1234')).toBe('••••1234');
    expect(isMasked(maskSecret('sk-test-1234'))).toBe(true);
  });
});
