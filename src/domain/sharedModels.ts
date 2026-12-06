import { z } from 'zod';

// ============================================================================
// SHARED DATA MODEL STANDARDS (Client + Server Canonical Contracts)
// ============================================================================

export const API_VERSION = '1.0' as const;

export const UserRoleSchema = z.enum([
  'student',
  'teacher',
  'moderator',
  'org_admin',
  'super_admin',
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const Permissions = {
  CAN_MANAGE_USERS: 'manage_users',
  CAN_MANAGE_QUESTIONS: 'manage_questions',
  CAN_GRADE_ASSIGNMENTS: 'grade_assignments',
  CAN_VIEW_ANALYTICS: 'view_analytics',
  CAN_MANAGE_SYSTEM: 'manage_system',
  CAN_EXECUTE_BACKUPS: 'execute_backups',
  CAN_MANAGE_FLAGS: 'manage_flags',
  CAN_VIEW_AUDIT_LOGS: 'view_audit_logs',
  CAN_MANAGE_STORAGE: 'manage_storage',
  CAN_MODERATE_CONTENT: 'moderate_content',
  CAN_REVIEW_APPEALS: 'review_appeals',
  CAN_MANAGE_INCIDENTS: 'manage_incidents',
  CAN_MANAGE_LOCALIZATION: 'manage_localization',
  CAN_MANAGE_RELEASES: 'manage_releases',
  CAN_MANAGE_SUPPORT: 'manage_support',
  CAN_MANAGE_ORGANIZATIONS: 'manage_organizations',
  CAN_REVIEW_EXTENSIONS: 'review_extensions',
  CAN_ADMINISTER_MARKETPLACE: 'administer_marketplace',
  CAN_MANAGE_ADMIN_TEMPLATES: 'manage_admin_templates',
  CAN_VIEW_OPERATIONAL_ANALYTICS: 'view_operational_analytics',
  CAN_EXPORT_AUDIT_REPORTS: 'export_audit_reports',
} as const;

export type PermissionKey = (typeof Permissions)[keyof typeof Permissions];

export interface AuthContextUser {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  role: UserRole;
  orgId?: string;
  assignedTemplateId?: string;
}

export const AuditSeveritySchema = z.enum(['info', 'warn', 'critical']);
export type AuditSeverity = z.infer<typeof AuditSeveritySchema>;

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId?: string;
  ipAddress?: string;
  userAgent?: string;
  severity: AuditSeverity;
  details?: Record<string, unknown>;
  prevHash?: string;
  entryHash?: string;
  createdAt: string;
}

export interface SuspiciousAlert {
  id: string;
  userId: string;
  reason: string;
  severity: 'warn' | 'critical';
  ipAddress?: string;
  resolved: boolean;
  detectedAt: string;
}

export const JobStatusSchema = z.enum([
  'pending',
  'running',
  'completed',
  'failed',
  'cancelled',
]);

export interface BackgroundJob {
  id: string;
  name: string;
  payload: Record<string, unknown>;
  status: z.infer<typeof JobStatusSchema>;
  attempts: number;
  maxAttempts: number;
  error?: string;
  idempotencyKey?: string;
  nextRunAt?: string;
  runAt: string;
  createdAt: string;
  updatedAt: string;
}

export const FeatureFlagUpdateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(400).optional(),
  enabled: z.boolean().optional(),
  rolloutPercentage: z.number().min(0).max(100).optional(),
  whitelistUsers: z.array(z.string().max(128)).max(200).optional(),
  allowedRoles: z.array(UserRoleSchema).optional(),
});

export interface FeatureFlag {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPercentage: number;
  whitelistUsers?: string[];
  allowedRoles?: UserRole[];
  rules?: Record<string, unknown>;
  updatedAt: string;
}

export interface ActiveSession {
  sessionId: string;
  userId: string;
  deviceId: string;
  deviceInfo: string;
  ipAddress: string;
  trusted: boolean;
  isCurrent?: boolean;
  lastActive: string;
  createdAt: string;
  expiresAt: string;
}

export interface TrustedDevice {
  deviceId: string;
  userId: string;
  deviceName: string;
  userAgent: string;
  trustedAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export interface PasskeyCredential {
  id: string;
  userId: string;
  credentialId: string;
  publicKeyPemOrSpki: string;
  deviceName: string;
  transports: string[];
  counter: number;
  createdAt: string;
  lastUsedAt?: string;
}

export interface MfaStatusView {
  enabled: boolean;
  verifiedAt?: string;
  remainingRecoveryCodes: number;
  recoveryEmail?: string | null;
}

export const BackupSchema = z.object({
  id: z.string().optional(),
  version: z.string(),
  timestamp: z.string(),
  checksum: z.string().length(64),
  encrypted: z.boolean().optional(),
  data: z.record(z.string(), z.unknown()),
});

export type BackupData = z.infer<typeof BackupSchema>;

export interface MigrationRecord {
  id: string;
  name: string;
  checksum: string;
  description: string;
  status: 'pending' | 'applied' | 'rolled_back';
  appliedAt?: string;
}

export interface IntegrityCheckResult {
  passed: boolean;
  checkedAt: string;
  checks: Array<{
    name: string;
    passed: boolean;
    details: string;
  }>;
}

export interface RetentionPolicy {
  domain: 'audit_logs' | 'sessions' | 'failed_jobs' | 'temp_files' | 'notifications' | 'backups';
  retentionDays: number;
  autoPrune: boolean;
  updatedAt: string;
}

export interface StoredFileMetadata {
  fileId: string;
  ownerId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  encrypted: boolean;
  expiresAt?: string;
  createdAt: string;
}

export interface ReleaseVersion {
  version: string;
  gitCommit?: string;
  releasedAt: string;
  changelog: string[];
  status: 'active' | 'rolled_back' | 'deprecated';
  channel?: 'production' | 'staging' | 'canary';
  rolloutPercentage?: number;
  paused?: boolean;
  preflightPassed?: boolean;
  flagSnapshot?: FeatureFlag[];
}

export interface NotificationMessage {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'alert';
  channel: 'in_app' | 'security' | 'system';
  read: boolean;
  createdAt: string;
}

export interface EndpointMetric {
  path: string;
  method: string;
  count: number;
  totalDurationMs: number;
  avgDurationMs: number;
  maxDurationMs: number;
  errorCount: number;
}

export interface ErrorReportSummary {
  id: string;
  code: string;
  message: string;
  path?: string;
  method?: string;
  requestId?: string;
  count: number;
  lastOccurredAt: string;
}

export interface DomainEventRecord {
  id: string;
  event: string;
  payloadKeys: string[];
  deliveredCount: number;
  failedCount: number;
  timestamp: string;
}
