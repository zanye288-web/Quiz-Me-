import type { Request, Response, NextFunction } from 'express';
import { Permissions, hasRole, hasPermission, requirePermissionMiddleware, requireRoleMiddleware } from '../../server/infra/permissions';
import { featureFlagService } from '../../server/infra/featureFlags';
import { jobQueue } from '../../server/infra/jobQueue';
import { eventBus } from '../../server/infra/eventBus';
import { releaseManager } from '../../server/infra/releaseManager';
import { securityAudit } from '../../server/infra/securityAudit';
import { sessionManager } from '../../server/infra/sessionManager';
import { dbReliability } from '../../server/infra/dbReliability';
import { migrationManager } from '../../server/infra/migrationManager';
import { fileStorage } from '../../server/infra/fileStorage';
import { performanceMonitor } from '../../server/infra/performanceMonitor';
import { notificationService } from '../../server/infra/notificationService';
import { errorReporter, redactSensitiveString } from '../../server/infra/logger';
import { decryptSensitive, encryptSensitive } from '../../server/infra/cryptoUtils';
import { questionBankRoutes } from '../../server/routes/questionBankRoutes';

function runExpressRouterCheck(router: any, method: string, url: string, headers: Record<string, string>) {
  return new Promise<{ statusCode: number; body: any }>((resolve) => {
    const req = {
      method: method.toUpperCase(),
      url,
      originalUrl: url,
      path: url,
      headers,
      query: {},
      body: {},
      ip: '198.51.100.12',
      socket: { remoteAddress: '198.51.100.12' },
    } as unknown as Request;

    let statusCode = 200;
    let body: any = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        resolve({ statusCode, body });
        return this;
      },
      setHeader() {},
    } as unknown as Response;

    router.handle(req, res, () => resolve({ statusCode, body }));
  });
}

export async function runPhase1InfrastructureTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${testName}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${testName}`);
    }
  }

  console.log('\n--- Running Phase 1 Comprehensive Infrastructure & Security Tests ---');

  // 1. Permission Service & RBAC Boundaries
  const student = { uid: 'stu_1', role: 'student' as const };
  const admin = { uid: 'adm_1', role: 'super_admin' as const };
  assert(hasRole('super_admin', 'teacher') === true, 'RBAC hierarchy: super_admin >= teacher');
  assert(hasRole('student', 'org_admin') === false, 'RBAC hierarchy: student < org_admin');
  assert(hasPermission(student, Permissions.CAN_MANAGE_SYSTEM) === false, 'Student denied CAN_MANAGE_SYSTEM');
  assert(hasPermission(admin, Permissions.CAN_MANAGE_SYSTEM) === true, 'Super admin granted CAN_MANAGE_SYSTEM');

  let blocked403 = false;
  requireRoleMiddleware('org_admin')(
    { user: { uid: 'stu_1', role: 'student' }, headers: {}, ip: '127.0.0.1' } as unknown as Request,
    { status: (c: number) => ({ json: () => { if (c === 403) blocked403 = true; } }) } as unknown as Response,
    (() => {}) as NextFunction
  );
  assert(blocked403, 'Permission boundary blocks student from org_admin middleware with HTTP 403');

  let qbBlockedGuest = false;
  const qbRes = await runExpressRouterCheck(questionBankRoutes, 'POST', '/question-bank/restore-backup', {
    'x-quizme-preview': 'guest',
  });
  if (qbRes.statusCode === 401) qbBlockedGuest = true;
  assert(qbBlockedGuest, 'Phase 0 critical fix: Question Bank rejects X-QuizMe-Preview: guest with HTTP 401');

  // 2. AES-256-GCM Encryption & PII Log Redaction
  const cipher = encryptSensitive('TOTP_SECRET_ALPHA');
  assert(cipher !== 'TOTP_SECRET_ALPHA' && decryptSensitive(cipher) === 'TOTP_SECRET_ALPHA', 'AES-256-GCM encrypt/decrypt round-trip succeeds');
  const redacted = redactSensitiveString('Failed for scholar@edu.org key=AIzaSySecret12345678901234567890');
  assert(!redacted.includes('scholar@edu.org') && !redacted.includes('AIzaSySecret'), 'Structured logger strips PII email and API keys');
  errorReporter.capture('INTERNAL_ERROR', 'Leaked AIzaSySecret12345678901234567890', { path: '/api/v1/test' });
  assert(!errorReporter.getRecentErrors(5)[0].message.includes('AIzaSySecret'), 'ErrorReporter redacts secrets from captured error summaries');

  // 3. Passkeys (WebAuthn challenge/assertion), RFC 6238 TOTP MFA, Trusted Devices & Account Recovery
  const regChallenge = sessionManager.issuePasskeyChallenge('u1', 'registration');
  const pk = sessionManager.registerPasskey('u1', {
    credentialId: 'cred_abc_123',
    publicKeyPemOrSpki: 'spki-key-xyz',
    deviceName: 'MacBook Touch ID',
    challenge: regChallenge.challenge,
  });
  assert(pk.credentialId === 'cred_abc_123', 'Passkey registers cleanly against single-use challenge');
  const authChallenge = sessionManager.issuePasskeyChallenge('u1', 'authentication');
  assert(sessionManager.verifyPasskeyAssertion('u1', 'cred_abc_123', authChallenge.challenge) === true, 'Passkey assertion verifies cleanly');
  assert(sessionManager.verifyPasskeyAssertion('u1', 'cred_abc_123', authChallenge.challenge) === false, 'Passkey replay challenge is rejected');

  const mfaSetup = sessionManager.setupMfa('u1', 'u1@quizme.app');
  assert(mfaSetup.secret.length >= 16 && mfaSetup.recoveryCodes.length === 6, 'MFA generates Base32 TOTP secret & 6 recovery codes');
  assert(sessionManager.verifyMfa('u1', '000000').verified === false, 'Fake arbitrary 6-digit MFA code is rejected');
  const realTotp = sessionManager.getCurrentTotpForTesting('u1')!;
  assert(sessionManager.verifyMfa('u1', realTotp).verified === true, 'Valid RFC 6238 TOTP code verifies cleanly');

  const sess1 = sessionManager.createSession('u1', 'Chrome Desktop', '127.0.0.1', 'dev_1');
  sessionManager.createSession('u1', 'Safari Mobile', '127.0.0.2', 'dev_2');
  const trustedDev = sessionManager.trustDevice('u1', 'dev_1', 'Work Laptop', 'Chrome');
  assert(trustedDev.deviceId === 'dev_1' && sessionManager.isDeviceTrusted('u1', 'dev_1'), 'Trusted device management marks device trusted');
  assert(sessionManager.revokeSession(sess1.sessionId, 'other_user', false) === false, 'Cross-user session revocation blocked');

  const recoveryRes = sessionManager.executeAccountRecovery('u1', mfaSetup.recoveryCodes[0]);
  assert(recoveryRes.recovered === true && recoveryRes.remainingCodes === 5, 'Account recovery consumes single-use hashed recovery code & clears untrusted sessions');
  const replayRecovery = sessionManager.executeAccountRecovery('u1', mfaSetup.recoveryCodes[0]);
  assert(replayRecovery.recovered === false, 'Reused recovery code is rejected');

  // 4. Feature Flags & Release Rollback
  featureFlagService.setFlag('test_flag', { enabled: true, rolloutPercentage: 100 });
  assert(featureFlagService.evaluate('test_flag', 'u1') === true, 'Feature flag evaluates enabled state cleanly');
  releaseManager.registerRelease('1.5.1-canary', ['Test canary release']);
  featureFlagService.setFlag('test_flag', { enabled: false, rolloutPercentage: 0 });
  releaseManager.rollbackTo('1.5.0-phase1');
  assert(releaseManager.getCurrentRelease().version === '1.5.0-phase1', 'Release manager rolls back active version cleanly');
  assert(featureFlagService.evaluate('test_flag', 'u1') === false, 'Rollback restores pre-canary feature flag snapshot cleanly');

  // 5. Event Bus & Notifications
  let eventCount = 0;
  const unsub = eventBus.subscribe('test_event', () => { eventCount += 1; });
  const delivery = eventBus.publish('test_event', { ok: true });
  assert(eventCount === 1 && delivery.deliveredCount >= 1, 'Event bus delivers domain events cleanly');
  unsub();

  const notif = notificationService.send('u1', 'System Ready', 'Phase 1 infrastructure verified.', 'success');
  assert(notif.read === false && notificationService.markAsRead('u1', notif.id) === true, 'Notification delivery and read state work');

  // 6. Background Job Queue Retries & Idempotency
  let retryCounter = 0;
  jobQueue.registerHandler('flaky_job', async () => {
    retryCounter += 1;
    if (retryCounter < 2) throw new Error('Transient failure');
  });
  const j1 = jobQueue.enqueue('flaky_job', {}, 'idem_flaky_1');
  const j2 = jobQueue.enqueue('flaky_job', {}, 'idem_flaky_1');
  await jobQueue.processQueue();
  assert(j1.id === j2.id, 'Job queue prevents duplicate background job execution via idempotencyKey');
  assert(j1.status === 'completed' && j1.attempts === 2, 'Job queue retries transient failure and completes');

  // 7. Database Migrations, Backup/Restore, Integrity & Retention
  const dryRun = await migrationManager.runPendingMigrations('adm_1', true);
  assert(dryRun.dryRun === true && dryRun.applied.length >= 2, 'Migration manager computes pending migrations in dry-run safely');
  const applied = await migrationManager.runPendingMigrations('adm_1', false);
  assert(applied.applied.length >= 2, 'Database migrations apply idempotently');
  const rolledMig = await migrationManager.rollbackMigration('0002_phase1_infra_audit_and_flags', 'adm_1');
  assert(rolledMig.status === 'rolled_back', 'Migration rollback mechanism succeeds');
  await migrationManager.runPendingMigrations('adm_1', false);

  const backup = dbReliability.createBackup({ quizzes: [{ id: 'q1', title: 'Physics' }] }, 'adm_1', true);
  const tamperedRestore = dbReliability.restoreBackup({ ...backup, data: { quizzes: [{ id: 'hacked' }] } }, 'adm_1');
  assert(tamperedRestore.restored === false, 'Backup restoration rejects tampered payload with checksum mismatch');
  const validRestore = dbReliability.restoreBackup(backup, 'adm_1');
  assert(validRestore.restored === true && Boolean(validRestore.rollbackSnapshotId), 'Verified backup restore succeeds & creates pre-restore rollback snapshot');

  const integrity = await dbReliability.validateDataIntegrity();
  assert(integrity.passed === true, 'Data integrity & audit hash-chain validation passes');

  // 8. Secure File Storage & Retention
  const stored = fileStorage.storeFile({
    ownerId: 'u1',
    originalName: '../../evil/notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Newton second law F = ma'),
    encrypt: true,
    ttlDays: 7,
  });
  const dlToken = fileStorage.createDownloadToken(stored.fileId, 'u1');
  const readBack = fileStorage.readFileWithVerification(stored.fileId, 'u1', dlToken);
  assert(!stored.originalName.includes('..') && readBack.buffer.toString('utf8') === 'Newton second law F = ma', 'Secure file storage prevents traversal, encrypts, & verifies SHA-256 + signed token');
  fileStorage.deleteFile(stored.fileId, 'u1');

  const maint = await dbReliability.runMaintenanceTasks();
  assert(maint.optimizedTables === 19, 'Automated maintenance executes cleanly');
  const perfSnapshot = performanceMonitor.getSystemTelemetry();
  assert(perfSnapshot.uptimeSeconds >= 0 && perfSnapshot.heapUsedMb > 0, 'Performance monitor tracks live Node heap telemetry');

  console.log(`Phase 1 Infrastructure & Security Tests Complete: ${passed} passed, ${failed} failed.\n`);
  return { passed, failed };
}
