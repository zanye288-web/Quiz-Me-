import crypto from 'crypto';

// Derive a deterministic 32-byte AES-256 key from env or per-process ephemeral key
const EPHEMERAL_FALLBACK_SEED = crypto.randomBytes(32).toString('hex');

function getMasterKey(): Buffer {
  const envKey = process.env.DATA_ENCRYPTION_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || EPHEMERAL_FALLBACK_SEED;
  return crypto.createHash('sha256').update(`quizme-master-key:${envKey}`).digest();
}

export function encryptSensitive(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitive(ciphertext: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format.');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getMasterKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function encryptBinary(data: Buffer): { encryptedBuffer: Buffer; ivHex: string; tagHex: string } {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encryptedBuffer = Buffer.concat([cipher.update(data), cipher.final()]);
  return {
    encryptedBuffer,
    ivHex: iv.toString('hex'),
    tagHex: cipher.getAuthTag().toString('hex'),
  };
}

export function decryptBinary(encryptedBuffer: Buffer, ivHex: string, tagHex: string): Buffer {
  const key = getMasterKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function hashSecretWithSalt(value: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyHashedSecret(value: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(value, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// ============================================================================
// RFC 6238 TOTP (Base32 Secret + HMAC-SHA1 6-digit codes)
// ============================================================================
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpToken(base32Secret: string, timestampMs = Date.now(), stepSeconds = 30): string {
  const secretBuffer = decodeBase32(base32Secret);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', secretBuffer).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpToken(
  base32Secret: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1
): boolean {
  const sanitized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(sanitized)) return false;

  const codeBuf = Buffer.from(sanitized, 'utf8');
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const expected = generateTotpToken(base32Secret, timestampMs + delta * 30_000);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (crypto.timingSafeEqual(codeBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}

export function createSignedToken(payload: string, ttlSeconds = 300): string {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = `${payload}.${expiresAt}`;
  const sig = crypto.createHmac('sha256', getMasterKey()).update(body).digest('hex');
  return `${body}.${sig}`;
}

export function verifySignedToken(token: string, expectedPayload: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [payload, expiresStr, sigHex] = parts;
  if (payload !== expectedPayload) return false;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || Math.floor(Date.now() / 1000) > expiresAt) return false;
  const expectedSig = crypto
    .createHmac('sha256', getMasterKey())
    .update(`${payload}.${expiresStr}`)
    .digest('hex');
  const sigBuf = Buffer.from(sigHex, 'hex');
  const expBuf = Buffer.from(expectedSig, 'hex');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
