import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  createSignedToken,
  decryptBinary,
  encryptBinary,
  sha256Hex,
  verifySignedToken,
} from './cryptoUtils';
import { structuredLogger } from './logger';
import { securityAudit } from './securityAudit';
import type { StoredFileMetadata } from './types';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/json',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

class SecureFileStorageService {
  private readonly baseDir: string;
  private metadataStore: Map<string, StoredFileMetadata & { ivHex?: string; tagHex?: string; diskName: string }> =
    new Map();

  constructor() {
    this.baseDir = path.resolve(process.env.SECURE_STORAGE_DIR || '/tmp/quizme-secure-storage');
    try {
      fs.mkdirSync(this.baseDir, { recursive: true });
    } catch (err) {
      structuredLogger.error('Failed to initialize secure storage directory', err);
    }
  }

  private assertSafeFilename(name: string): string {
    const cleaned = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
    return cleaned || `file_${Date.now()}`;
  }

  storeFile(params: {
    ownerId: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
    encrypt?: boolean;
    ttlDays?: number;
  }): StoredFileMetadata {
    if (!ALLOWED_MIME_TYPES.has(params.mimeType)) {
      throw new Error(`Unsupported or unsafe file MIME type: ${params.mimeType}`);
    }
    if (params.buffer.length === 0 || params.buffer.length > MAX_FILE_BYTES) {
      throw new Error(`File size must be between 1 byte and ${MAX_FILE_BYTES} bytes.`);
    }

    // Validate PDF/PNG/JPEG magic headers when applicable
    if (params.mimeType === 'application/pdf' && params.buffer.subarray(0, 4).toString('utf8') !== '%PDF') {
      throw new Error('Invalid PDF header.');
    }

    const fileId = `file_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const safeName = this.assertSafeFilename(params.originalName);
    const sha256 = sha256Hex(params.buffer);
    const diskName = `${fileId}.bin`;
    const diskPath = path.join(this.baseDir, diskName);

    let ivHex: string | undefined;
    let tagHex: string | undefined;
    let payloadToWrite = params.buffer;
    const encrypt = params.encrypt !== false;

    if (encrypt) {
      const enc = encryptBinary(params.buffer);
      payloadToWrite = enc.encryptedBuffer;
      ivHex = enc.ivHex;
      tagHex = enc.tagHex;
    }

    fs.mkdirSync(this.baseDir, { recursive: true });
    fs.writeFileSync(diskPath, payloadToWrite);

    const now = new Date();
    const meta: StoredFileMetadata & { ivHex?: string; tagHex?: string; diskName: string } = {
      fileId,
      ownerId: params.ownerId,
      originalName: safeName,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256,
      encrypted: encrypt,
      expiresAt: params.ttlDays
        ? new Date(now.getTime() + params.ttlDays * 86_400_000).toISOString()
        : undefined,
      createdAt: now.toISOString(),
      ivHex,
      tagHex,
      diskName,
    };

    this.metadataStore.set(fileId, meta);
    securityAudit.log({
      actorId: params.ownerId,
      action: 'SECURE_FILE_STORED',
      targetType: 'storage',
      targetId: fileId,
      severity: 'info',
      details: { mimeType: params.mimeType, sizeBytes: params.buffer.length, encrypted: encrypt },
    });

    const { ivHex: _i, tagHex: _t, diskName: _d, ...publicMeta } = meta;
    return publicMeta;
  }

  createDownloadToken(fileId: string, requesterUid: string, isAdmin = false): string {
    const meta = this.metadataStore.get(fileId);
    if (!meta) throw new Error('File not found.');
    if (meta.ownerId !== requesterUid && !isAdmin) {
      throw new Error('Forbidden: file ownership mismatch.');
    }
    return createSignedToken(`${fileId}:${requesterUid}`, 300);
  }

  readFileWithVerification(
    fileId: string,
    requesterUid: string,
    token?: string,
    isAdmin = false
  ): { metadata: StoredFileMetadata; buffer: Buffer } {
    const meta = this.metadataStore.get(fileId);
    if (!meta) throw new Error('File not found.');
    if (meta.ownerId !== requesterUid && !isAdmin) {
      throw new Error('Forbidden: file ownership mismatch.');
    }
    if (token && !verifySignedToken(token, `${fileId}:${requesterUid}`)) {
      throw new Error('Invalid or expired signed file access token.');
    }

    const diskPath = path.resolve(this.baseDir, meta.diskName);
    if (!diskPath.startsWith(this.baseDir + path.sep)) {
      throw new Error('Path traversal blocked.');
    }
    const raw = fs.readFileSync(diskPath);
    const buffer =
      meta.encrypted && meta.ivHex && meta.tagHex
        ? decryptBinary(raw, meta.ivHex, meta.tagHex)
        : raw;

    const currentHash = sha256Hex(buffer);
    if (currentHash !== meta.sha256) {
      throw new Error('File integrity verification failed (SHA-256 mismatch).');
    }

    const { ivHex: _i, tagHex: _t, diskName: _d, ...publicMeta } = meta;
    return { metadata: publicMeta, buffer };
  }

  listFiles(ownerId?: string): StoredFileMetadata[] {
    const all = Array.from(this.metadataStore.values());
    const filtered = ownerId ? all.filter((f) => f.ownerId === ownerId) : all;
    return filtered.map(({ ivHex: _i, tagHex: _t, diskName: _d, ...rest }) => rest);
  }

  deleteFile(fileId: string, requesterUid: string, isAdmin = false): boolean {
    const meta = this.metadataStore.get(fileId);
    if (!meta) return false;
    if (meta.ownerId !== requesterUid && !isAdmin) {
      throw new Error('Forbidden: file ownership mismatch.');
    }
    const diskPath = path.resolve(this.baseDir, meta.diskName);
    if (!diskPath.startsWith(this.baseDir + path.sep)) {
      throw new Error('Path traversal blocked.');
    }
    if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    this.metadataStore.delete(fileId);
    securityAudit.log({
      actorId: requesterUid,
      action: 'SECURE_FILE_DELETED',
      targetType: 'storage',
      targetId: fileId,
      severity: 'info',
    });
    return true;
  }

  pruneExpiredFiles(defaultMaxDays = 30): number {
    const now = Date.now();
    const fallbackCutoff = now - defaultMaxDays * 86_400_000;
    let removed = 0;
    for (const [fileId, meta] of this.metadataStore.entries()) {
      const expired = meta.expiresAt
        ? new Date(meta.expiresAt).getTime() <= now
        : new Date(meta.createdAt).getTime() < fallbackCutoff;
      if (expired) {
        const diskPath = path.join(this.baseDir, meta.diskName);
        if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
        this.metadataStore.delete(fileId);
        removed += 1;
      }
    }
    return removed;
  }
}

export const fileStorage = new SecureFileStorageService();
