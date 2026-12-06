import { sha256Hex } from './cryptoUtils';
import { structuredLogger } from './logger';
import { eventBus } from './eventBus';
import type { AuditLogEntry, SuspiciousAlert } from './types';

class SecurityAuditService {
  private auditLogs: AuditLogEntry[] = [];
  private alerts: SuspiciousAlert[] = [];
  private failedAttemptBuckets: Map<string, number[]> = new Map();
  private lastEntryHash = 'GENESIS_QUIZME_AUDIT_CHAIN';

  log(entry: Omit<AuditLogEntry, 'id' | 'createdAt' | 'prevHash' | 'entryHash'>): AuditLogEntry {
    const id = `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = new Date().toISOString();
    const prevHash = this.lastEntryHash;
    const entryHash = sha256Hex(
      JSON.stringify({
        id,
        prevHash,
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        severity: entry.severity,
        createdAt,
      })
    );
    this.lastEntryHash = entryHash;

    const fullEntry: AuditLogEntry = {
      ...entry,
      id,
      prevHash,
      entryHash,
      createdAt,
    };
    this.auditLogs.unshift(fullEntry);
    if (this.auditLogs.length > 2000) {
      this.auditLogs.pop();
    }

    if (fullEntry.severity === 'critical' || fullEntry.severity === 'warn') {
      structuredLogger.warn(`Security Audit [${fullEntry.severity.toUpperCase()}]: ${fullEntry.action}`, {
        actorId: fullEntry.actorId,
        targetType: fullEntry.targetType,
        targetId: fullEntry.targetId,
      });
    } else {
      structuredLogger.info(`Security Audit: ${fullEntry.action}`, {
        actorId: fullEntry.actorId,
        targetType: fullEntry.targetType,
      });
    }

    return fullEntry;
  }

  getLogs(limit = 100, actorId?: string): AuditLogEntry[] {
    const filtered = actorId ? this.auditLogs.filter((l) => l.actorId === actorId) : this.auditLogs;
    return filtered.slice(0, limit);
  }

  getAlerts(userId?: string): SuspiciousAlert[] {
    return userId ? this.alerts.filter((a) => a.userId === userId) : this.alerts;
  }

  resolveAlert(alertId: string): boolean {
    const found = this.alerts.find((a) => a.id === alertId);
    if (!found) return false;
    found.resolved = true;
    return true;
  }

  verifyAuditChain(): { valid: boolean; checkedCount: number } {
    // Entries are stored newest-first; verify from oldest to newest
    const chronological = [...this.auditLogs].reverse();
    for (let i = 0; i < chronological.length; i++) {
      const current = chronological[i];
      const expectedPrev = i === 0 ? current.prevHash : chronological[i - 1].entryHash;
      if (current.prevHash !== expectedPrev) {
        return { valid: false, checkedCount: i + 1 };
      }
      const recomputed = sha256Hex(
        JSON.stringify({
          id: current.id,
          prevHash: current.prevHash,
          actorId: current.actorId,
          action: current.action,
          targetType: current.targetType,
          targetId: current.targetId,
          severity: current.severity,
          createdAt: current.createdAt,
        })
      );
      if (recomputed !== current.entryHash) {
        return { valid: false, checkedCount: i + 1 };
      }
    }
    return { valid: true, checkedCount: chronological.length };
  }

  recordSecurityFailure(userId: string, category: string, ipAddress = '127.0.0.1'): boolean {
    const bucketKey = `${userId}:${category}:${ipAddress}`;
    const now = Date.now();
    const recent = (this.failedAttemptBuckets.get(bucketKey) || []).filter((t) => now - t < 10 * 60_000);
    recent.push(now);
    this.failedAttemptBuckets.set(bucketKey, recent);

    if (recent.length >= 5) {
      return this.flagSuspiciousActivity(
        userId,
        `Repeated ${category} failures (${recent.length} attempts within 10 minutes)`,
        ipAddress,
        'critical'
      );
    }
    return false;
  }

  detectSuspiciousActivity(userId: string, ipAddress: string): boolean {
    const now = Date.now();
    const recentFromIp = this.auditLogs.filter(
      (log) => log.ipAddress === ipAddress && now - new Date(log.createdAt).getTime() < 15 * 60_000
    );
    if (recentFromIp.length > 50) {
      return this.flagSuspiciousActivity(
        userId,
        `High-frequency security event burst (${recentFromIp.length} events in 15 minutes)`,
        ipAddress,
        'critical'
      );
    }
    return false;
  }

  flagSuspiciousActivity(
    userId: string,
    reason: string,
    ipAddress?: string,
    severity: 'warn' | 'critical' = 'critical'
  ): boolean {
    const alert: SuspiciousAlert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: userId || 'anonymous',
      reason,
      severity,
      ipAddress,
      resolved: false,
      detectedAt: new Date().toISOString(),
    };
    this.alerts.unshift(alert);
    if (this.alerts.length > 200) this.alerts.pop();

    this.log({
      actorId: alert.userId,
      action: 'SUSPICIOUS_ACTIVITY_DETECTED',
      targetType: 'security',
      targetId: alert.id,
      ipAddress,
      severity,
      details: { reason },
    });

    eventBus.publish('SUSPICIOUS_ACTIVITY_ALERT', {
      alertId: alert.id,
      userId: alert.userId,
      reason,
      severity,
    });
    return true;
  }

  pruneOlderThanDays(days: number): number {
    const cutoffMs = Date.now() - days * 86_400_000;
    const before = this.auditLogs.length;
    this.auditLogs = this.auditLogs.filter((l) => new Date(l.createdAt).getTime() >= cutoffMs);
    return before - this.auditLogs.length;
  }
}

export const securityAudit = new SecurityAuditService();
