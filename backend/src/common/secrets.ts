import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto';

const PREFIX = 'enc:v1:';
const MASK = '••••';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 16) return secret;
  throw new Error(
    'JWT_SECRET is missing or shorter than 16 characters. Create one with: openssl rand -hex 32, then put JWT_SECRET=<that value> in .env or backend/.env.',
  );
}

const key = () =>
  createHash('sha256')
    .update(`pivotal-secrets:${process.env.ENCRYPTION_KEY || getJwtSecret()}`)
    .digest();

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return (
    PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
  );
}

/** Values without the prefix are pre-encryption rows and are returned as they are. */
export function decryptSecret(stored: string): string {
  if (!isEncrypted(stored)) return stored;
  const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([
    decipher.update(raw.subarray(28)),
    decipher.final(),
  ]).toString('utf8');
}

/** Empty when there is no key, or when it was encrypted with another secret. */
export const readKey = (stored?: string): string => {
  try {
    return decryptSecret(stored ?? '');
  } catch {
    return '';
  }
};

/** Four characters would give away most of a short key, so that one is hidden whole. */
export const maskSecret = (plain: string) =>
  MASK + (plain.length < 8 ? '' : plain.slice(-4));
export const isEncrypted = (value: string) => value.startsWith(PREFIX);
export const isMasked = (value: string) => value.startsWith(MASK);
