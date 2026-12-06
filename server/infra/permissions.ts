import type { Request, Response, NextFunction } from 'express';
import { Permissions, type AuthContextUser, type PermissionKey, type UserRole } from './types';
import { securityAudit } from './securityAudit';

export { Permissions };

const ROLE_HIERARCHY: Record<UserRole, number> = {
  student: 1,
  teacher: 2,
  moderator: 3,
  org_admin: 4,
  super_admin: 5,
};

export const ROLE_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  student: [Permissions.CAN_VIEW_ANALYTICS],
  teacher: [
    Permissions.CAN_MANAGE_QUESTIONS,
    Permissions.CAN_GRADE_ASSIGNMENTS,
    Permissions.CAN_VIEW_ANALYTICS,
    Permissions.CAN_MANAGE_STORAGE,
  ],
  moderator: [
    Permissions.CAN_MANAGE_QUESTIONS,
    Permissions.CAN_GRADE_ASSIGNMENTS,
    Permissions.CAN_VIEW_ANALYTICS,
    Permissions.CAN_VIEW_AUDIT_LOGS,
    Permissions.CAN_MODERATE_CONTENT,
    Permissions.CAN_REVIEW_APPEALS,
    Permissions.CAN_REVIEW_EXTENSIONS,
    Permissions.CAN_ADMINISTER_MARKETPLACE,
    Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
  ],
  org_admin: [
    Permissions.CAN_MANAGE_USERS,
    Permissions.CAN_MANAGE_QUESTIONS,
    Permissions.CAN_GRADE_ASSIGNMENTS,
    Permissions.CAN_VIEW_ANALYTICS,
    Permissions.CAN_EXECUTE_BACKUPS,
    Permissions.CAN_VIEW_AUDIT_LOGS,
    Permissions.CAN_MANAGE_STORAGE,
    Permissions.CAN_MANAGE_ORGANIZATIONS,
    Permissions.CAN_MANAGE_SUPPORT,
    Permissions.CAN_MODERATE_CONTENT,
    Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
    Permissions.CAN_EXPORT_AUDIT_REPORTS,
  ],
  super_admin: [
    Permissions.CAN_MANAGE_USERS,
    Permissions.CAN_MANAGE_QUESTIONS,
    Permissions.CAN_GRADE_ASSIGNMENTS,
    Permissions.CAN_VIEW_ANALYTICS,
    Permissions.CAN_MANAGE_SYSTEM,
    Permissions.CAN_EXECUTE_BACKUPS,
    Permissions.CAN_MANAGE_FLAGS,
    Permissions.CAN_VIEW_AUDIT_LOGS,
    Permissions.CAN_MANAGE_STORAGE,
    Permissions.CAN_MODERATE_CONTENT,
    Permissions.CAN_REVIEW_APPEALS,
    Permissions.CAN_MANAGE_INCIDENTS,
    Permissions.CAN_MANAGE_LOCALIZATION,
    Permissions.CAN_MANAGE_RELEASES,
    Permissions.CAN_MANAGE_SUPPORT,
    Permissions.CAN_MANAGE_ORGANIZATIONS,
    Permissions.CAN_REVIEW_EXTENSIONS,
    Permissions.CAN_ADMINISTER_MARKETPLACE,
    Permissions.CAN_MANAGE_ADMIN_TEMPLATES,
    Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
    Permissions.CAN_EXPORT_AUDIT_REPORTS,
  ],
};

// Runtime role & org & permission-template overrides (managed by authorized admins)
const dynamicRoleOverrides = new Map<string, UserRole>();
const dynamicOrgAssignments = new Map<string, string>();
const dynamicTemplateOverrides = new Map<string, { templateId: string; permissions: PermissionKey[]; orgScopedOnly: boolean }>();

function getBootstrapAdminEmails(): string[] {
  const configured = process.env.ADMIN_BOOTSTRAP_EMAILS || 'zanye288@gmail.com';
  return configured
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function setUserRoleOverride(uid: string, role: UserRole): void {
  dynamicRoleOverrides.set(uid, role);
}

export function clearUserRoleOverride(uid: string): void {
  dynamicRoleOverrides.delete(uid);
  dynamicTemplateOverrides.delete(uid);
  dynamicOrgAssignments.delete(uid);
}

export function setUserOrgAssignment(uid: string, orgId?: string): void {
  if (orgId && orgId.trim()) {
    dynamicOrgAssignments.set(uid, orgId.trim());
  } else {
    dynamicOrgAssignments.delete(uid);
  }
}

export function setUserTemplatePermissions(
  uid: string,
  templateId: string,
  permissions: PermissionKey[],
  orgScopedOnly = false
): void {
  dynamicTemplateOverrides.set(uid, {
    templateId,
    permissions: Array.from(new Set(permissions)),
    orgScopedOnly,
  });
}

export function getUserTemplateAssignment(uid: string) {
  return dynamicTemplateOverrides.get(uid);
}

export function resolveUserRole(rawUser: Record<string, unknown> | undefined): UserRole {
  if (!rawUser) return 'student';

  const uid = typeof rawUser.uid === 'string' ? rawUser.uid : '';
  if (uid && dynamicRoleOverrides.has(uid)) {
    return dynamicRoleOverrides.get(uid)!;
  }

  const claimRole = typeof rawUser.role === 'string' ? rawUser.role.toLowerCase() : '';
  if (claimRole === 'super_admin' || rawUser.admin === true) return 'super_admin';
  if (claimRole === 'org_admin') return 'org_admin';
  if (claimRole === 'moderator') return 'moderator';
  if (claimRole === 'teacher') return 'teacher';
  if (claimRole === 'admin') return 'super_admin';

  const email = typeof rawUser.email === 'string' ? rawUser.email.toLowerCase() : '';
  const emailVerified = rawUser.email_verified === true;
  if (email && emailVerified && getBootstrapAdminEmails().includes(email)) {
    return 'super_admin';
  }

  return 'student';
}

export function toAuthContextUser(req: Request): AuthContextUser | undefined {
  const raw = (req as Request & { user?: Record<string, unknown> }).user;
  if (!raw || typeof raw.uid !== 'string') return undefined;
  const tpl = dynamicTemplateOverrides.get(raw.uid);
  const orgId =
    dynamicOrgAssignments.get(raw.uid) ||
    (typeof raw.orgId === 'string' ? raw.orgId : undefined);

  return {
    uid: raw.uid,
    email: typeof raw.email === 'string' ? raw.email : null,
    displayName: typeof raw.name === 'string' ? raw.name : null,
    role: resolveUserRole(raw),
    orgId,
    assignedTemplateId: tpl?.templateId,
  };
}

export function hasRole(userRole: UserRole, requiredRole: UserRole): boolean {
  return (ROLE_HIERARCHY[userRole] || 0) >= (ROLE_HIERARCHY[requiredRole] || 99);
}

export function getEffectivePermissions(user: AuthContextUser | undefined): PermissionKey[] {
  if (!user || !user.role) return [];
  const base = ROLE_PERMISSIONS[user.role] || [];
  const tpl = dynamicTemplateOverrides.get(user.uid);
  if (!tpl) return [...base];
  // Combine role permissions or honor explicit template permissions cleanly without downgrading super_admin
  if (user.role === 'super_admin') {
    return Array.from(new Set([...base, ...tpl.permissions]));
  }
  return Array.from(new Set(tpl.permissions));
}

export function hasPermission(user: AuthContextUser | undefined, permission: PermissionKey | string): boolean {
  if (!user || !user.role) return false;
  if (user.role === 'super_admin') return true;
  const tpl = dynamicTemplateOverrides.get(user.uid);
  if (tpl) {
    return tpl.permissions.includes(permission as PermissionKey);
  }
  const permissions = ROLE_PERMISSIONS[user.role] || [];
  return permissions.includes(permission as PermissionKey);
}

export function isAuthorizedForOrganization(
  user: AuthContextUser | undefined,
  targetOrgId: string | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if (!targetOrgId) return false;
  return Boolean(user.orgId && user.orgId === targetOrgId);
}

export function maskEmailAddress(email?: string | null): string {
  if (!email || !email.includes('@')) return 'protected-account';
  const [local, domain] = email.split('@');
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function maskActorDisplay(uid: string, displayName?: string | null, email?: string | null): string {
  if (displayName && displayName.trim()) return displayName.trim().slice(0, 60);
  if (email && email.includes('@')) return maskEmailAddress(email);
  return `user_${uid.slice(0, 6)}`;
}

export function requireRoleMiddleware(minRole: UserRole) {
  return (req: Request, res: Response, next: NextFunction) => {
    const contextUser = toAuthContextUser(req);
    if (!contextUser) {
      return res.status(401).json({ success: false, code: 'AUTHENTICATION_ERROR', error: 'Authentication required' });
    }
    if (!hasRole(contextUser.role, minRole)) {
      securityAudit.recordSecurityFailure(contextUser.uid, 'unauthorized_role_access', req.ip || '127.0.0.1');
      securityAudit.log({
        actorId: contextUser.uid,
        action: 'PERMISSION_DENIED_ROLE',
        targetType: 'route',
        targetId: req.originalUrl || req.path,
        ipAddress: req.ip || req.socket?.remoteAddress,
        severity: 'warn',
        details: { actualRole: contextUser.role, requiredRole: minRole },
      });
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: `Insufficient permissions. Required role: ${minRole}`,
      });
    }
    (req as Request & { authContext?: AuthContextUser }).authContext = contextUser;
    next();
  };
}

export function requirePermissionMiddleware(permission: PermissionKey | string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const contextUser = toAuthContextUser(req);
    if (!contextUser) {
      return res.status(401).json({ success: false, code: 'AUTHENTICATION_ERROR', error: 'Authentication required' });
    }
    if (!hasPermission(contextUser, permission)) {
      securityAudit.recordSecurityFailure(contextUser.uid, 'unauthorized_permission_access', req.ip || '127.0.0.1');
      securityAudit.log({
        actorId: contextUser.uid,
        action: 'PERMISSION_DENIED',
        targetType: 'route',
        targetId: req.originalUrl || req.path,
        ipAddress: req.ip || req.socket?.remoteAddress,
        severity: 'warn',
        details: { actualRole: contextUser.role, requiredPermission: permission },
      });
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: `Missing required permission: ${permission}`,
      });
    }
    (req as Request & { authContext?: AuthContextUser }).authContext = contextUser;
    next();
  };
}
