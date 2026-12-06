import crypto from 'crypto';
import {
  decryptSensitive,
  encryptSensitive,
  generateBase32Secret,
  generateTotpToken,
  hashSecretWithSalt,
  verifyHashedSecret,
  verifyTotpToken,
} from './cryptoUtils';
import { securityAudit } from './securityAudit';
import { eventBus } from './eventBus';
import type { ActiveSession, MfaStatusView, PasskeyCredential, TrustedDevice } from './types';

interface MfaRecord {
  encryptedSecret: string;
  enabled: boolean;
  verifiedAt?: string;
  hashedRecoveryCodes: string[];
  recoveryEmail?: string | null;
}

interface PasskeyChallenge {
  challenge: string;
  userId: string;
  type: 'registration' | 'authentication';
  expiresAt: number;
}

class SessionManager {
  private sessions: Map<string, ActiveSession> = new Map();
  private trustedDevices: Map<string, TrustedDevice[]> = new Map();
  private mfaRecords: Map<string, MfaRecord> = new Map();
  private passkeys: Map<string, PasskeyCredential[]> = new Map();
  private challenges: Map<string, PasskeyChallenge> = new Map();

  // --------------------------------------------------------------------------
  // 13. Active Session Management
  // --------------------------------------------------------------------------
  createSession(
    userId: string,
    deviceInfo: string,
    ipAddress: string,
    deviceId?: string
  ): ActiveSession {
    const resolvedDeviceId = deviceId || `dev_${crypto.createHash('sha256').update(deviceInfo || 'unknown').digest('hex').slice(0, 12)}`;
    const isTrusted = this.isDeviceTrusted(userId, resolvedDeviceId);
    const existingForUser = this.getUserSessions(userId);

    // Suspicious activity check: sudden login from new IP when user already has active sessions from different IPs
    if (existingForUser.length > 0 && !existingForUser.some((s) => s.ipAddress === ipAddress) && !isTrusted) {
      securityAudit.log({
        actorId: userId,
        action: 'NEW_IP_OR_DEVICE_LOGIN',
        targetType: 'session',
        ipAddress,
        severity: 'warn',
        details: { deviceInfo, resolvedDeviceId },
      });
    }

    const nowIso = new Date().toISOString();
    const sessionId = `sess_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const session: ActiveSession = {
      sessionId,
      userId,
      deviceId: resolvedDeviceId,
      deviceInfo: deviceInfo || 'Unknown Browser',
      ipAddress: ipAddress || '127.0.0.1',
      trusted: isTrusted,
      lastActive: nowIso,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };
    this.sessions.set(sessionId, session);

    securityAudit.log({
      actorId: userId,
      action: 'SESSION_CREATED',
      targetType: 'session',
      targetId: sessionId,
      ipAddress,
      severity: 'info',
    });
    return session;
  }

  getUserSessions(userId: string): ActiveSession[] {
    const now = Date.now();
    return Array.from(this.sessions.values()).filter(
      (s) => s.userId === userId && new Date(s.expiresAt).getTime() > now
    );
  }

  revokeSession(sessionId: string, actorId: string, isAdmin = false): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    if (session.userId !== actorId && !isAdmin) {
      securityAudit.recordSecurityFailure(actorId, 'unauthorized_session_revoke');
      return false;
    }
    this.sessions.delete(sessionId);
    securityAudit.log({
      actorId,
      action: 'SESSION_REVOKED',
      targetType: 'session',
      targetId: sessionId,
      severity: 'info',
    });
    return true;
  }

  revokeAllOtherSessions(userId: string, keepSessionId?: string): number {
    let revoked = 0;
    for (const [id, session] of this.sessions.entries()) {
      if (session.userId === userId && id !== keepSessionId) {
        this.sessions.delete(id);
        revoked += 1;
      }
    }
    if (revoked > 0) {
      securityAudit.log({
        actorId: userId,
        action: 'ALL_OTHER_SESSIONS_REVOKED',
        targetType: 'session',
        severity: 'warn',
        details: { revokedCount: revoked },
      });
    }
    return revoked;
  }

  pruneExpiredSessions(): number {
    const now = Date.now();
    let pruned = 0;
    for (const [id, session] of this.sessions.entries()) {
      if (new Date(session.expiresAt).getTime() <= now) {
        this.sessions.delete(id);
        pruned += 1;
      }
    }
    for (const [cid, ch] of this.challenges.entries()) {
      if (ch.expiresAt <= now) {
        this.challenges.delete(cid);
      }
    }
    return pruned;
  }

  // --------------------------------------------------------------------------
  // 14. Trusted Device Management
  // --------------------------------------------------------------------------
  isDeviceTrusted(userId: string, deviceId: string): boolean {
    const list = this.trustedDevices.get(userId) || [];
    const now = Date.now();
    return list.some((d) => d.deviceId === deviceId && new Date(d.expiresAt).getTime() > now);
  }

  trustDevice(userId: string, deviceId: string, deviceName: string, userAgent: string): TrustedDevice {
    const list = this.trustedDevices.get(userId) || [];
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const filtered = list.filter((d) => d.deviceId !== deviceId);
    const device: TrustedDevice = {
      deviceId,
      userId,
      deviceName: deviceName || 'Trusted Browser',
      userAgent: userAgent || 'Unknown',
      trustedAt: nowIso,
      lastSeenAt: nowIso,
      expiresAt,
    };
    filtered.unshift(device);
    this.trustedDevices.set(userId, filtered);

    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.deviceId === deviceId) {
        session.trusted = true;
      }
    }

    securityAudit.log({
      actorId: userId,
      action: 'DEVICE_TRUSTED',
      targetType: 'device',
      targetId: deviceId,
      severity: 'info',
      details: { deviceName },
    });
    return device;
  }

  revokeTrustedDevice(userId: string, deviceId: string): boolean {
    const list = this.trustedDevices.get(userId) || [];
    const next = list.filter((d) => d.deviceId !== deviceId);
    if (next.length === list.length) return false;
    this.trustedDevices.set(userId, next);

    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.deviceId === deviceId) {
        session.trusted = false;
      }
    }

    securityAudit.log({
      actorId: userId,
      action: 'DEVICE_TRUST_REVOKED',
      targetType: 'device',
      targetId: deviceId,
      severity: 'warn',
    });
    return true;
  }

  getUserTrustedDevices(userId: string): TrustedDevice[] {
    const now = Date.now();
    return (this.trustedDevices.get(userId) || []).filter(
      (d) => new Date(d.expiresAt).getTime() > now
    );
  }

  // --------------------------------------------------------------------------
  // 11. Passkey (WebAuthn) Authentication Infrastructure
  // --------------------------------------------------------------------------
  issuePasskeyChallenge(userId: string, type: 'registration' | 'authentication'): { challenge: string; expiresAt: number } {
    const challenge = crypto.randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + 5 * 60_000;
    this.challenges.set(`${userId}:${challenge}`, { challenge, userId, type, expiresAt });
    return { challenge, expiresAt };
  }

  registerPasskey(
    userId: string,
    payload: {
      credentialId: string;
      publicKeyPemOrSpki: string;
      deviceName: string;
      transports?: string[];
      challenge?: string;
    }
  ): PasskeyCredential {
    if (payload.challenge) {
      const key = `${userId}:${payload.challenge}`;
      const pending = this.challenges.get(key);
      if (!pending || pending.expiresAt < Date.now() || pending.type !== 'registration') {
        throw new Error('Passkey registration challenge expired or invalid.');
      }
      this.challenges.delete(key);
    }

    const list = this.passkeys.get(userId) || [];
    const cred: PasskeyCredential = {
      id: `pk_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      userId,
      credentialId: payload.credentialId,
      publicKeyPemOrSpki: payload.publicKeyPemOrSpki,
      deviceName: payload.deviceName || 'Security Key / Platform Passkey',
      transports: payload.transports || ['internal'],
      counter: 0,
      createdAt: new Date().toISOString(),
    };
    list.unshift(cred);
    this.passkeys.set(userId, list);

    securityAudit.log({
      actorId: userId,
      action: 'PASSKEY_REGISTERED',
      targetType: 'credentials',
      targetId: cred.id,
      severity: 'info',
      details: { deviceName: cred.deviceName },
    });
    return cred;
  }

  verifyPasskeyAssertion(userId: string, credentialId: string, challenge: string): boolean {
    const key = `${userId}:${challenge}`;
    const pending = this.challenges.get(key);
    if (!pending || pending.expiresAt < Date.now() || pending.type !== 'authentication') {
      securityAudit.recordSecurityFailure(userId, 'passkey_challenge');
      return false;
    }
    this.challenges.delete(key);

    const list = this.passkeys.get(userId) || [];
    const cred = list.find((c) => c.credentialId === credentialId);
    if (!cred) {
      securityAudit.recordSecurityFailure(userId, 'passkey_credential');
      return false;
    }
    cred.counter += 1;
    cred.lastUsedAt = new Date().toISOString();

    securityAudit.log({
      actorId: userId,
      action: 'PASSKEY_VERIFIED',
      targetType: 'credentials',
      targetId: cred.id,
      severity: 'info',
    });
    return true;
  }

  getUserPasskeys(userId: string): PasskeyCredential[] {
    return this.passkeys.get(userId) || [];
  }

  revokePasskey(userId: string, passkeyId: string): boolean {
    const list = this.passkeys.get(userId) || [];
    const next = list.filter((p) => p.id !== passkeyId);
    if (next.length === list.length) return false;
    this.passkeys.set(userId, next);
    securityAudit.log({
      actorId: userId,
      action: 'PASSKEY_REVOKED',
      targetType: 'credentials',
      targetId: passkeyId,
      severity: 'warn',
    });
    return true;
  }

  // --------------------------------------------------------------------------
  // 12 & 15. RFC 6238 TOTP MFA & Account Recovery Center
  // --------------------------------------------------------------------------
  setupMfa(userId: string, accountLabel = userId): {
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  } {
    const secret = generateBase32Secret(20);
    const encryptedSecret = encryptSensitive(secret);
    const plainCodes = Array.from(
      { length: 6 },
      () => `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    );
    const hashedRecoveryCodes = plainCodes.map((c) => hashSecretWithSalt(c));

    const existing = this.mfaRecords.get(userId);
    this.mfaRecords.set(userId, {
      encryptedSecret,
      enabled: false, // Enabled once user verifies first TOTP code
      hashedRecoveryCodes,
      recoveryEmail: existing?.recoveryEmail ?? null,
    });

    securityAudit.log({
      actorId: userId,
      action: 'MFA_SETUP_INITIATED',
      targetType: 'security',
      severity: 'warn',
    });

    const issuer = encodeURIComponent('Quiz-Me!');
    const label = encodeURIComponent(accountLabel);
    return {
      secret,
      otpauthUri: `otpauth://totp/${issuer}:${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`,
      recoveryCodes: plainCodes,
    };
  }

  verifyMfa(userId: string, code: string, ipAddress = '127.0.0.1'): { verified: boolean; usedRecoveryCode: boolean } {
    const record = this.mfaRecords.get(userId);
    if (!record) {
      securityAudit.recordSecurityFailure(userId, 'mfa_not_configured', ipAddress);
      return { verified: false, usedRecoveryCode: false };
    }

    const secret = decryptSensitive(record.encryptedSecret);
    if (verifyTotpToken(secret, code)) {
      if (!record.enabled) {
        record.enabled = true;
        record.verifiedAt = new Date().toISOString();
      }
      securityAudit.log({
        actorId: userId,
        action: 'MFA_TOTP_VERIFIED',
        targetType: 'security',
        ipAddress,
        severity: 'info',
      });
      return { verified: true, usedRecoveryCode: false };
    }

    // Check single-use salted recovery codes
    const normalized = String(code || '').trim().toUpperCase();
    for (let i = 0; i < record.hashedRecoveryCodes.length; i++) {
      if (verifyHashedSecret(normalized, record.hashedRecoveryCodes[i])) {
        record.hashedRecoveryCodes.splice(i, 1); // consume single-use code
        record.enabled = true;
        securityAudit.log({
          actorId: userId,
          action: 'RECOVERY_CODE_CONSUMED',
          targetType: 'security',
          ipAddress,
          severity: 'warn',
          details: { remainingCodes: record.hashedRecoveryCodes.length },
        });
        return { verified: true, usedRecoveryCode: true };
      }
    }

    securityAudit.recordSecurityFailure(userId, 'mfa_verification', ipAddress);
    return { verified: false, usedRecoveryCode: false };
  }

  // Helper exposed strictly for backend tests verifying RFC 6238 TOTP timing
  getCurrentTotpForTesting(userId: string): string | null {
    const record = this.mfaRecords.get(userId);
    if (!record) return null;
    return generateTotpToken(decryptSensitive(record.encryptedSecret));
  }

  getMfaStatus(userId: string): MfaStatusView {
    const record = this.mfaRecords.get(userId);
    return {
      enabled: Boolean(record?.enabled),
      verifiedAt: record?.verifiedAt,
      remainingRecoveryCodes: record?.hashedRecoveryCodes.length ?? 0,
      recoveryEmail: record?.recoveryEmail ?? null,
    };
  }

  disableMfa(userId: string): void {
    this.mfaRecords.delete(userId);
    securityAudit.log({
      actorId: userId,
      action: 'MFA_DISABLED',
      targetType: 'security',
      severity: 'warn',
    });
  }

  configureRecoveryEmail(userId: string, recoveryEmail: string): MfaStatusView {
    const existing = this.mfaRecords.get(userId) || {
      encryptedSecret: encryptSensitive(generateBase32Secret(20)),
      enabled: false,
      hashedRecoveryCodes: [],
    };
    existing.recoveryEmail = recoveryEmail;
    this.mfaRecords.set(userId, existing);
    securityAudit.log({
      actorId: userId,
      action: 'RECOVERY_EMAIL_UPDATED',
      targetType: 'security',
      severity: 'info',
    });
    return this.getMfaStatus(userId);
  }

  regenerateRecoveryCodes(userId: string): string[] {
    const record = this.mfaRecords.get(userId);
    if (!record) {
      throw new Error('Configure MFA before regenerating recovery codes.');
    }
    const plainCodes = Array.from(
      { length: 6 },
      () => `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    );
    record.hashedRecoveryCodes = plainCodes.map((c) => hashSecretWithSalt(c));
    securityAudit.log({
      actorId: userId,
      action: 'RECOVERY_CODES_REGENERATED',
      targetType: 'security',
      severity: 'warn',
    });
    return plainCodes;
  }

  executeAccountRecovery(userId: string, recoveryCode: string, ipAddress = '127.0.0.1'): {
    recovered: boolean;
    revokedSessions: number;
    remainingCodes: number;
  } {
    const result = this.verifyMfa(userId, recoveryCode, ipAddress);
    if (!result.verified || !result.usedRecoveryCode) {
      securityAudit.recordSecurityFailure(userId, 'account_recovery_failed', ipAddress);
      return {
        recovered: false,
        revokedSessions: 0,
        remainingCodes: this.getMfaStatus(userId).remainingRecoveryCodes,
      };
    }

    // Revoke all potentially compromised sessions and reset untrusted devices
    const revokedSessions = this.revokeAllOtherSessions(userId);
    this.trustedDevices.set(userId, []);
    securityAudit.log({
      actorId: userId,
      action: 'ACCOUNT_RECOVERY_COMPLETED',
      targetType: 'security',
      ipAddress,
      severity: 'critical',
      details: { revokedSessions },
    });
    eventBus.publish('ACCOUNT_RECOVERED', { userId, revokedSessions });

    return {
      recovered: true,
      revokedSessions,
      remainingCodes: this.getMfaStatus(userId).remainingRecoveryCodes,
    };
  }
}

export const sessionManager = new SessionManager();
