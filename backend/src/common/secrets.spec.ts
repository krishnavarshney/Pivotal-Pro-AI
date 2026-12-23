import {
  decryptSecret,
  encryptSecret,
  getJwtSecret,
  isMasked,
  maskSecret,
} from './secrets';

const env = { ...process.env };
beforeEach(() => {
  delete process.env.NODE_ENV;
  process.env.JWT_SECRET = 'a-secret-for-these-tests';
});
afterAll(() => {
  process.env = env;
});

describe('getJwtSecret', () => {
  it('refuses a missing secret', () => {
    delete process.env.JWT_SECRET;
    expect(() => getJwtSecret()).toThrow('openssl rand -hex 32');
  });

  it('refuses a secret of 15 characters', () => {
    process.env.JWT_SECRET = 'x'.repeat(15);
    expect(() => getJwtSecret()).toThrow('openssl rand -hex 32');
  });

  it('returns a secret of 16 characters', () => {
    process.env.JWT_SECRET = 'x'.repeat(16);
    expect(getJwtSecret()).toBe('x'.repeat(16));
  });
});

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
    expect(maskSecret('12345678')).toBe('••••5678');
  });

  it('shows nothing of a short key', () => {
    expect(maskSecret('1234567')).toBe('••••');
    expect(isMasked(maskSecret('abc'))).toBe(true);
  });
});
