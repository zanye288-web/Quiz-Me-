import { structuredLogger } from './logger';
import { eventBus } from './eventBus';
import { featureFlagService } from './featureFlags';
import type { ReleaseVersion } from './types';

class ReleaseManager {
  private currentVersion: ReleaseVersion = {
    version: '1.11.0-phase11',
    releasedAt: new Date().toISOString(),
    changelog: [
      'Modular infrastructure under server/infra & /api/v1 versioning',
      'Centralized RBAC & Question Bank authorization lockdown',
      'Passkeys, RFC 6238 TOTP MFA, encrypted secrets, Trusted Devices & Recovery Center',
      'Phase 11 Administration, Content Moderation, Appeals, Incidents, Orgs & Audit Reporting',
    ],
    status: 'active',
    channel: 'production',
    rolloutPercentage: 100,
    paused: false,
    preflightPassed: true,
    flagSnapshot: featureFlagService.exportSnapshot(),
  };

  private history: ReleaseVersion[] = [
    this.currentVersion,
    {
      version: '1.5.0-phase1',
      releasedAt: new Date(Date.now() - 43_200_000).toISOString(),
      changelog: [
        'Modular infrastructure under server/infra & /api/v1 versioning',
        'System Status Dashboard & Account Security Center UI',
      ],
      status: 'deprecated',
      channel: 'production',
      rolloutPercentage: 100,
      paused: false,
      preflightPassed: true,
      flagSnapshot: featureFlagService.exportSnapshot(),
    },
    {
      version: '1.4.0-phase0',
      releasedAt: new Date(Date.now() - 86_400_000).toISOString(),
      changelog: ['Phase 0 full codebase inspection, 8 architectural & audit blueprints'],
      status: 'deprecated',
      channel: 'production',
      rolloutPercentage: 100,
      paused: false,
      preflightPassed: true,
      flagSnapshot: featureFlagService.exportSnapshot(),
    },
  ];

  getCurrentRelease(): ReleaseVersion {
    return this.currentVersion;
  }

  getReleaseHistory(): ReleaseVersion[] {
    return this.history;
  }

  registerRelease(
    version: string,
    changelog: string[],
    options?: {
      channel?: 'production' | 'staging' | 'canary';
      rolloutPercentage?: number;
      preflightPassed?: boolean;
    }
  ): ReleaseVersion {
    const channel = options?.channel || 'production';
    const rolloutPercentage =
      typeof options?.rolloutPercentage === 'number'
        ? Math.max(1, Math.min(100, Math.round(options.rolloutPercentage)))
        : channel === 'canary'
        ? 10
        : 100;

    const newRelease: ReleaseVersion = {
      version,
      releasedAt: new Date().toISOString(),
      changelog,
      status: 'active',
      channel,
      rolloutPercentage,
      paused: false,
      preflightPassed: options?.preflightPassed ?? true,
      flagSnapshot: featureFlagService.exportSnapshot(),
    };
    this.currentVersion.status = 'deprecated';
    this.history.unshift(newRelease);
    this.currentVersion = newRelease;
    structuredLogger.info(`New release registered: ${version}`, {
      changelogCount: changelog.length,
      channel,
      rolloutPercentage,
    });
    eventBus.publish('RELEASE_REGISTERED', { version, channel, rolloutPercentage });
    return newRelease;
  }

  promoteRelease(versionString: string, targetChannel: 'staging' | 'production', rolloutPercentage = 100): ReleaseVersion {
    const target = this.history.find((r) => r.version === versionString);
    if (!target) {
      throw new Error(`Release version ${versionString} not found in history`);
    }
    if (this.currentVersion.version !== target.version) {
      this.currentVersion.status = 'deprecated';
    }
    target.status = 'active';
    target.channel = targetChannel;
    target.rolloutPercentage = Math.max(1, Math.min(100, Math.round(rolloutPercentage)));
    target.paused = false;
    this.currentVersion = target;
    structuredLogger.info(`Release promoted: ${target.version} -> ${targetChannel} (${target.rolloutPercentage}%)`);
    eventBus.publish('RELEASE_PROMOTED', {
      version: target.version,
      channel: targetChannel,
      rolloutPercentage: target.rolloutPercentage,
    });
    return target;
  }

  togglePauseRelease(versionString: string, paused: boolean): ReleaseVersion {
    const target = this.history.find((r) => r.version === versionString);
    if (!target) {
      throw new Error(`Release version ${versionString} not found in history`);
    }
    target.paused = paused;
    structuredLogger.warn(`Release ${target.version} rollout ${paused ? 'paused' : 'resumed'}`);
    eventBus.publish('RELEASE_PAUSE_TOGGLED', { version: target.version, paused });
    return target;
  }

  rollbackTo(versionString: string): ReleaseVersion {
    const target = this.history.find((r) => r.version === versionString);
    if (!target) {
      throw new Error(`Release version ${versionString} not found in history`);
    }
    this.currentVersion.status = 'rolled_back';
    target.status = 'active';
    target.paused = false;
    this.currentVersion = target;

    if (target.flagSnapshot && target.flagSnapshot.length > 0) {
      featureFlagService.restoreSnapshot(target.flagSnapshot);
    }

    structuredLogger.warn(`System rolled back to version: ${target.version}`);
    eventBus.publish('RELEASE_ROLLED_BACK', { version: target.version });
    return target;
  }
}

export const releaseManager = new ReleaseManager();
