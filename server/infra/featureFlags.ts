import { structuredLogger } from './logger';
import { eventBus } from './eventBus';
import type { FeatureFlag, UserRole } from './types';

class FeatureFlagService {
  private flags: Map<string, FeatureFlag> = new Map([
    [
      'passkey_auth',
      {
        key: 'passkey_auth',
        name: 'Passkey Authentication',
        description: 'Enable WebAuthn passkey registration and sign-in assertions',
        enabled: true,
        rolloutPercentage: 100,
        updatedAt: new Date().toISOString(),
      },
    ],
    [
      'mfa_enforcement',
      {
        key: 'mfa_enforcement',
        name: 'Multi-Factor Authentication (TOTP)',
        description: 'Enable RFC 6238 TOTP setup and recovery codes in Account Security Center',
        enabled: true,
        rolloutPercentage: 100,
        updatedAt: new Date().toISOString(),
      },
    ],
    [
      'advanced_irt_adaptive',
      {
        key: 'advanced_irt_adaptive',
        name: 'Adaptive IRT/SM-2 Calibration',
        description: 'Item Response Theory & spaced-repetition adaptive difficulty tuning',
        enabled: true,
        rolloutPercentage: 100,
        updatedAt: new Date().toISOString(),
      },
    ],
    [
      'live_tournaments',
      {
        key: 'live_tournaments',
        name: 'Live Tournaments & Spectator Prep',
        description: 'Feature gate for upcoming Collaboration Engine tournaments',
        enabled: false,
        rolloutPercentage: 0,
        allowedRoles: ['teacher', 'org_admin', 'super_admin'],
        updatedAt: new Date().toISOString(),
      },
    ],
    [
      'automated_db_maintenance',
      {
        key: 'automated_db_maintenance',
        name: 'Automated DB Maintenance',
        description: 'Scheduled pruning and table optimization via background job queue',
        enabled: true,
        rolloutPercentage: 100,
        updatedAt: new Date().toISOString(),
      },
    ],
  ]);

  getAllFlags(): FeatureFlag[] {
    return Array.from(this.flags.values());
  }

  getFlag(key: string): FeatureFlag | undefined {
    return this.flags.get(key);
  }

  evaluate(key: string, userId?: string, userRole?: UserRole): boolean {
    const flag = this.flags.get(key);
    if (!flag || !flag.enabled) return false;
    if (flag.whitelistUsers && userId && flag.whitelistUsers.includes(userId)) {
      return true;
    }
    if (flag.allowedRoles && flag.allowedRoles.length > 0 && userRole && flag.allowedRoles.includes(userRole)) {
      return true;
    }
    if (flag.rolloutPercentage >= 100) return true;
    if (flag.rolloutPercentage <= 0) return false;
    if (!userId) return flag.rolloutPercentage >= 50;

    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = (hash << 5) - hash + userId.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % 100 < flag.rolloutPercentage;
  }

  setFlag(key: string, updates: Partial<FeatureFlag>): FeatureFlag {
    const existing = this.flags.get(key) || {
      key,
      name: key,
      description: '',
      enabled: false,
      rolloutPercentage: 0,
      updatedAt: new Date().toISOString(),
    };
    const updated: FeatureFlag = {
      ...existing,
      ...updates,
      key,
      updatedAt: new Date().toISOString(),
    };
    this.flags.set(key, updated);
    structuredLogger.info(`Feature flag updated: ${key}`, { enabled: updated.enabled, rolloutPercentage: updated.rolloutPercentage });
    eventBus.publish('FEATURE_FLAG_UPDATED', { key, enabled: updated.enabled });
    return updated;
  }

  exportSnapshot(): FeatureFlag[] {
    return this.getAllFlags().map((f) => ({ ...f }));
  }

  restoreSnapshot(snapshot: FeatureFlag[]): void {
    this.flags.clear();
    for (const flag of snapshot) {
      this.flags.set(flag.key, { ...flag, updatedAt: new Date().toISOString() });
    }
    structuredLogger.warn('Feature flags restored from release rollback snapshot', { count: snapshot.length });
  }
}

export const featureFlagService = new FeatureFlagService();
