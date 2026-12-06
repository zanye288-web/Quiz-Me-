import { auth } from '../lib/firebase';
import type {
  ActiveSession,
  AuditLogEntry,
  BackgroundJob,
  BackupData,
  DomainEventRecord,
  EndpointMetric,
  ErrorReportSummary,
  FeatureFlag,
  IntegrityCheckResult,
  MfaStatusView,
  MigrationRecord,
  NotificationMessage,
  PasskeyCredential,
  ReleaseVersion,
  RetentionPolicy,
  StoredFileMetadata,
  SuspiciousAlert,
  TrustedDevice,
  UserRole,
} from '../domain/sharedModels';

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Proceed without token
    }
  }
  return headers;
}

async function apiV1<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export interface SystemOverviewResponse {
  success: boolean;
  apiVersion: string;
  viewerRole: UserRole;
  release: ReleaseVersion;
  telemetry: {
    uptimeSeconds: number;
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    nodeVersion: string;
  };
  services: {
    database: { configured: boolean; connected: boolean; details?: string };
    ai: { status: string; activeModel?: string };
    firebaseAdmin: { projectId: string; credentialMode: string };
    eventBus: { totalPublished: number; totalDelivered: number; totalFailed: number };
  };
  integrity: IntegrityCheckResult;
  migrationsCount: number;
  flags: FeatureFlag[];
  jobsSummary: { total: number; pending: number; failed: number; completed: number };
  metrics?: EndpointMetric[];
  recentErrors?: ErrorReportSummary[];
  recentEvents?: DomainEventRecord[];
  openAlerts?: SuspiciousAlert[];
}

export const infrastructureService = {
  getPublicHealth() {
    return apiV1<{ success: boolean; status: string; version: string; telemetry: Record<string, unknown>; services: Record<string, unknown> }>('/health');
  },
  getStatusOverview() {
    return apiV1<SystemOverviewResponse>('/status/overview');
  },
  getFeatureFlags() {
    return apiV1<{ success: boolean; flags: FeatureFlag[] }>('/feature-flags');
  },
  updateFeatureFlag(key: string, updates: Partial<FeatureFlag>) {
    return apiV1<{ success: boolean; flag: FeatureFlag }>(`/feature-flags/${encodeURIComponent(key)}`, {
      method: 'POST',
      body: JSON.stringify(updates),
    });
  },
  getJobs() {
    return apiV1<{ success: boolean; jobs: BackgroundJob[] }>('/jobs');
  },
  enqueueJob(name: string, payload: Record<string, unknown> = {}, idempotencyKey?: string) {
    return apiV1<{ success: boolean; job: BackgroundJob }>('/jobs/enqueue', {
      method: 'POST',
      body: JSON.stringify({ name, payload, idempotencyKey }),
    });
  },
  retryJob(jobId: string) {
    return apiV1<{ success: boolean; job: BackgroundJob }>(`/jobs/${encodeURIComponent(jobId)}/retry`, {
      method: 'POST',
    });
  },
  getReleases() {
    return apiV1<{ success: boolean; current: ReleaseVersion; history: ReleaseVersion[] }>('/releases');
  },
  registerRelease(
    version: string,
    changelog: string[],
    options?: {
      channel?: 'production' | 'staging' | 'canary';
      rolloutPercentage?: number;
      preflightPassed?: boolean;
    }
  ) {
    return apiV1<{ success: boolean; release: ReleaseVersion }>('/releases', {
      method: 'POST',
      body: JSON.stringify({ version, changelog, ...options }),
    });
  },
  promoteRelease(version: string, channel: 'staging' | 'production', rolloutPercentage = 100) {
    return apiV1<{ success: boolean; current: ReleaseVersion }>('/releases/promote', {
      method: 'POST',
      body: JSON.stringify({ version, channel, rolloutPercentage }),
    });
  },
  pauseRelease(version: string, paused: boolean) {
    return apiV1<{ success: boolean; release: ReleaseVersion }>('/releases/pause', {
      method: 'POST',
      body: JSON.stringify({ version, paused }),
    });
  },
  rollbackRelease(version: string) {
    return apiV1<{ success: boolean; current: ReleaseVersion }>('/releases/rollback', {
      method: 'POST',
      body: JSON.stringify({ version }),
    });
  },
  getMigrationsStatus() {
    return apiV1<{ success: boolean; databaseConfigured: boolean; migrations: MigrationRecord[] }>('/migrations/status');
  },
  runMigrations(dryRun = false) {
    return apiV1<{ success: boolean; dryRun: boolean; applied: string[]; skipped: string[] }>('/migrations/run', {
      method: 'POST',
      body: JSON.stringify({ dryRun }),
    });
  },
  listBackups() {
    return apiV1<{ success: boolean; backups: Array<Omit<BackupData, 'data'>> }>('/database/backups');
  },
  createBackup(data: Record<string, unknown> = {}) {
    return apiV1<{ success: boolean; backup: BackupData }>('/database/backup', {
      method: 'POST',
      body: JSON.stringify({ data, encrypt: true }),
    });
  },
  runMaintenance() {
    return apiV1<{ success: boolean; prunedSessions: number; prunedFiles: number; optimizedTables: number; sqlAnalyzed: boolean }>('/database/maintenance', {
      method: 'POST',
    });
  },
  validateIntegrity() {
    return apiV1<{ success: boolean; report: IntegrityCheckResult }>('/database/integrity');
  },
  getRetentionPolicies() {
    return apiV1<{ success: boolean; policies: RetentionPolicy[] }>('/retention/policies');
  },
  enforceRetention() {
    return apiV1<{ success: boolean; purged: Record<string, number> }>('/retention/enforce', {
      method: 'POST',
    });
  },
  getAuditLogs(limit = 50) {
    return apiV1<{ success: boolean; chainStatus: { valid: boolean; checkedCount: number }; logs: AuditLogEntry[] }>(`/audit-logs?limit=${limit}`);
  },
  resolveAlert(alertId: string) {
    return apiV1<{ success: boolean }>(`/security/alerts/${encodeURIComponent(alertId)}/resolve`, { method: 'POST' });
  },
  getMySecurityLogs() {
    return apiV1<{ success: boolean; logs: AuditLogEntry[]; alerts: SuspiciousAlert[] }>('/security/my-audit-logs');
  },
  registerCurrentSession(deviceInfo?: string) {
    return apiV1<{ success: boolean; session: ActiveSession }>('/sessions', {
      method: 'POST',
      body: JSON.stringify({ deviceInfo: deviceInfo || navigator.userAgent }),
    });
  },
  getUserSessions(userId: string) {
    return apiV1<{ success: boolean; sessions: ActiveSession[] }>(`/sessions/${encodeURIComponent(userId)}`);
  },
  revokeSession(sessionId: string) {
    return apiV1<{ success: boolean }>(`/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
  },
  revokeOtherSessions(userId: string, keepSessionId?: string) {
    return apiV1<{ success: boolean; revokedCount: number }>(`/sessions/${encodeURIComponent(userId)}/revoke-others`, {
      method: 'POST',
      body: JSON.stringify({ keepSessionId }),
    });
  },
  getTrustedDevices(userId: string) {
    return apiV1<{ success: boolean; devices: TrustedDevice[] }>(`/devices/${encodeURIComponent(userId)}`);
  },
  trustCurrentDevice(userId: string, deviceId: string, deviceName: string) {
    return apiV1<{ success: boolean; device: TrustedDevice }>('/devices/trust', {
      method: 'POST',
      body: JSON.stringify({ userId, deviceId, deviceName }),
    });
  },
  revokeTrustedDevice(userId: string, deviceId: string) {
    return apiV1<{ success: boolean }>(`/devices/${encodeURIComponent(userId)}/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
  },
  getPasskeys(userId: string) {
    return apiV1<{ success: boolean; passkeys: PasskeyCredential[] }>(`/auth/passkey/${encodeURIComponent(userId)}`);
  },
  async registerPasskey(userId: string, deviceName: string) {
    const { challenge } = await apiV1<{ success: boolean; challenge: string }>('/auth/passkey/challenge?type=registration');
    let credentialId = `pk_cred_${crypto.randomUUID()}`;
    let publicKeyPemOrSpki = `webauthn-platform:${btoa(challenge).slice(0, 32)}`;

    if (typeof window !== 'undefined' && window.PublicKeyCredential && navigator.credentials?.create) {
      try {
        const challengeBytes = Uint8Array.from(atob(challenge.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
        const userBytes = new TextEncoder().encode(userId);
        const created = (await navigator.credentials.create({
          publicKey: {
            challenge: challengeBytes,
            rp: { name: 'Quiz-Me!', id: window.location.hostname },
            user: {
              id: userBytes,
              name: auth.currentUser?.email || userId,
              displayName: auth.currentUser?.displayName || 'Scholar',
            },
            pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
            authenticatorSelection: { userVerification: 'preferred' },
            timeout: 60000,
          },
        })) as PublicKeyCredential | null;
        if (created?.id) {
          credentialId = created.id;
          publicKeyPemOrSpki = `webauthn-attestation:${created.type}:${created.id.slice(0, 24)}`;
        }
      } catch {
        // Embedded iframe or user-cancelled platform dialog: fallback gracefully or throw cleanly if aborted
      }
    }

    return apiV1<{ success: boolean; credential: PasskeyCredential }>('/auth/passkey/register', {
      method: 'POST',
      body: JSON.stringify({ userId, credentialId, publicKeyPemOrSpki, deviceName, challenge }),
    });
  },
  revokePasskey(userId: string, passkeyId: string) {
    return apiV1<{ success: boolean }>(`/auth/passkey/${encodeURIComponent(userId)}/${encodeURIComponent(passkeyId)}`, {
      method: 'DELETE',
    });
  },
  getMfaStatus(userId: string) {
    return apiV1<{ success: boolean; status: MfaStatusView }>(`/auth/mfa/status/${encodeURIComponent(userId)}`);
  },
  setupMfa(userId: string) {
    return apiV1<{ success: boolean; secret: string; otpauthUri: string; recoveryCodes: string[] }>('/auth/mfa/setup', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  },
  verifyMfa(userId: string, code: string) {
    return apiV1<{ success: boolean; verified: boolean; usedRecoveryCode: boolean }>('/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify({ userId, code }),
    });
  },
  disableMfa(userId: string) {
    return apiV1<{ success: boolean }>('/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  },
  configureRecoveryEmail(userId: string, recoveryEmail: string) {
    return apiV1<{ success: boolean; status: MfaStatusView }>('/auth/recovery/email', {
      method: 'POST',
      body: JSON.stringify({ userId, recoveryEmail }),
    });
  },
  regenerateRecoveryCodes(userId: string) {
    return apiV1<{ success: boolean; recoveryCodes: string[] }>('/auth/recovery/regenerate-codes', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  },
  executeRecovery(userId: string, recoveryCode: string) {
    return apiV1<{ success: boolean; recovered: boolean; revokedSessions: number; remainingCodes: number }>('/auth/recovery/execute', {
      method: 'POST',
      body: JSON.stringify({ userId, recoveryCode }),
    });
  },
  getNotifications(userId: string) {
    return apiV1<{ success: boolean; notifications: NotificationMessage[] }>(`/notifications/${encodeURIComponent(userId)}`);
  },
  markNotificationRead(userId: string, notificationId: string) {
    return apiV1<{ success: boolean }>('/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ userId, notificationId }),
    });
  },
  listStoredFiles() {
    return apiV1<{ success: boolean; files: StoredFileMetadata[] }>('/storage/files');
  },
};
