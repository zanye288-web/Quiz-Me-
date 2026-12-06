import crypto from 'crypto';
import type { Request, Response } from 'express';
import { dbReliability } from '../../server/infra/dbReliability';
import {
  dataIntegrationsEngine,
  sanitizeCsvCell,
} from '../../server/services/dataIntegrationsEngine';
import { dataIntegrationsRoutes } from '../../server/routes/v1/dataIntegrationsRoutes';

function callRouter(
  router: any,
  method: string,
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown> = {}
) {
  return new Promise<{ statusCode: number; body: any }>((resolve) => {
    const req = {
      method: method.toUpperCase(),
      url,
      originalUrl: url,
      path: url,
      headers,
      query: {},
      body,
      ip: '198.51.100.77',
      socket: { remoteAddress: '198.51.100.77' },
    } as unknown as Request;

    let statusCode = 200;
    let respBody: any = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        respBody = payload;
        resolve({ statusCode, body: respBody });
        return this;
      },
      setHeader() {},
    } as unknown as Response;

    router.handle(req, res, () => resolve({ statusCode, body: respBody }));
  });
}

export async function runPhase8DataIntegrationsTests(): Promise<{
  passed: number;
  failed: number;
}> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, label: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${label}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${label}`);
    }
  }

  console.log('\n--- Running Phase 8 Data Management & External Integrations Tests ---');

  const uid = `phase8_test_user_${Date.now()}`;

  // 1. Selective Synchronization & Conflict Resolution
  dataIntegrationsEngine.updateSelectiveSyncPreferences(uid, {
    enabledDomains: { flashcards: false } as any,
    conflictStrategy: 'smart_merge',
  });
  const syncRes1 = dataIntegrationsEngine.syncDomains(uid, {
    domains: [
      {
        domain: 'profile_stats',
        baseRevision: 1,
        updatedAt: new Date().toISOString(),
        itemCount: 1,
        summary: 'Local profile rev 1',
        payload: { xp: 240, badges: [{ id: 'b1' }] },
      },
      {
        domain: 'flashcards',
        baseRevision: 1,
        updatedAt: new Date().toISOString(),
        itemCount: 3,
        summary: 'Disabled flashcards',
        payload: { cards: [1, 2, 3] },
      },
    ],
  });
  assert(
    syncRes1.syncedDomains.includes('profile_stats') &&
      syncRes1.skippedDisabledDomains.includes('flashcards'),
    'Selective sync honors enabled domains and skips disabled domains'
  );

  // Move remote ahead, then test smart_merge array union
  dataIntegrationsEngine.syncDomains(uid, {
    domains: [
      {
        domain: 'profile_stats',
        baseRevision: 2,
        updatedAt: new Date().toISOString(),
        itemCount: 1,
        summary: 'Remote moved to rev 3',
        payload: { xp: 300, badges: [{ id: 'b1' }, { id: 'b2' }] },
      },
    ],
  });
  const mergeRes = dataIntegrationsEngine.syncDomains(uid, {
    domains: [
      {
        domain: 'profile_stats',
        baseRevision: 1,
        updatedAt: new Date().toISOString(),
        itemCount: 1,
        summary: 'Stale device adds b3',
        payload: { xp: 260, badges: [{ id: 'b3' }] },
      },
    ],
    strategyOverride: 'smart_merge',
  });
  const mergedBadges = (mergeRes.mergedPayloads.profile_stats?.badges as Array<{ id: string }>) || [];
  assert(
    mergedBadges.some((b) => b.id === 'b2') && mergedBadges.some((b) => b.id === 'b3'),
    'Smart merge preserves union of offline and remote array items'
  );

  const manualConflict = dataIntegrationsEngine.recordRemoteConflictForResolution(uid, {
    domain: 'quiz_history',
    localData: { note: 'local-version' },
    remoteData: { note: 'remote-version' },
    localSummary: 'Local summary',
    remoteSummary: 'Remote summary',
  });
  const resolved = dataIntegrationsEngine.resolveSyncConflict(
    uid,
    manualConflict.id,
    'keep_remote'
  );
  assert(
    resolved.conflict.resolved === true &&
      resolved.resolvedPayload.note === 'remote-version',
    'Manual conflict resolver applies keep_remote accurately'
  );

  // 2. Data Portability Exports (JSON, CSV formula safety, Markdown, Anki TSV, QTI XML)
  assert(
    sanitizeCsvCell('=CMD("calc")').includes("'=CMD"),
    'CSV export neutralizes spreadsheet formula injection'
  );
  const csvPkg = dataIntegrationsEngine.buildPortableExport(uid, {
    format: 'csv_history',
    domains: ['quiz_history'],
    bundleData: {
      history: [
        {
          id: 'h1',
          quizTitle: '=HYPERLINK("http://evil","Click")',
          date: '2026-10-01',
          score: 9,
          total: 10,
          percentage: 90,
        },
      ],
    },
  });
  assert(
    csvPkg.content.includes("'=HYPERLINK") && csvPkg.checksum.length === 64,
    'CSV history export escapes dangerous formulas and emits SHA-256 checksum'
  );

  const qtiPkg = dataIntegrationsEngine.buildPortableExport(uid, {
    format: 'qti_xml',
    domains: ['study_workspace'],
    bundleData: {
      questions: [
        {
          id: 'q<1>',
          question: '2 < 3 & 4 > 1?',
          correctAnswer: 'True',
          options: ['True', 'False'],
        },
      ],
    },
  });
  assert(
    qtiPkg.content.includes('&lt;1&gt;') && qtiPkg.content.includes('&amp;'),
    'QTI 2.1 XML export escapes XML entities safely'
  );

  // 3. Import Mapping Wizard (Validation, Sanitization, Deduplication)
  const rawCsv = [
    'card_q,card_a,deck',
    '"What is DNA?","Deoxyribonucleic acid<script>alert(1)</script>","Bio"',
    '"What is DNA?","Deoxyribonucleic acid","Bio"',
    '"","Missing front","Bio"',
    '"What is RNA?","Ribonucleic acid","Bio"',
  ].join('\n');

  const preview = dataIntegrationsEngine.previewMappedImport({
    entity: 'flashcards',
    rawInput: rawCsv,
    inputFormat: 'csv',
    mappings: [
      { sourceColumn: 'card_q', targetField: 'front' },
      { sourceColumn: 'card_a', targetField: 'back' },
      { sourceColumn: 'deck', targetField: 'tag' },
    ],
  });
  assert(
    preview.totalRows === 4 &&
      preview.validRows === 2 &&
      preview.duplicateRows === 1 &&
      preview.skippedRows === 2,
    'Import preview counts valid rows, duplicates, and invalid rows accurately'
  );
  const execImport = dataIntegrationsEngine.executeMappedImport(uid, {
    entity: 'flashcards',
    rawInput: rawCsv,
    inputFormat: 'csv',
    mappings: [
      { sourceColumn: 'card_q', targetField: 'front' },
      { sourceColumn: 'card_a', targetField: 'back' },
      { sourceColumn: 'deck', targetField: 'tag' },
    ],
  });
  assert(
    execImport.records.length === 2 && !String(execImport.records[0].back).includes('<script>'),
    'Import execution strips unsafe script tags from mapped fields'
  );

  // 4. Heterogeneous Adapter Capabilities, WebDAV SSRF, Connection & Revocation
  let unsupportedBlocked = false;
  try {
    dataIntegrationsEngine.assertAdapterSupports('ics_calendar', 'bidirectional_sync');
  } catch {
    unsupportedBlocked = true;
  }
  assert(
    unsupportedBlocked,
    'Adapter capability contract rejects unsupported operations on one-way ICS adapter'
  );

  let ssrfWebdavBlocked = false;
  try {
    dataIntegrationsEngine.connectIntegration(uid, {
      providerId: 'webdav_storage',
      accountLabel: 'Localhost Dav',
      grantedScopes: ['storage:write'],
      endpointUrl: 'http://127.0.0.1:8080/dav',
    });
  } catch {
    ssrfWebdavBlocked = true;
  }
  assert(ssrfWebdavBlocked, 'WebDAV adapter blocks loopback/private network URLs');

  const notionConn = dataIntegrationsEngine.connectIntegration(uid, {
    providerId: 'notion_export',
    accountLabel: 'Scholar Notion',
    grantedScopes: ['notes:export'],
  });
  const revokedConn = dataIntegrationsEngine.revokeIntegration(uid, notionConn.id);
  assert(
    revokedConn.status === 'revoked' && revokedConn.grantedScopes.length === 0,
    'Revoking integration clears scopes and sets status to revoked'
  );

  // 5. Universal ICS Calendar Generation
  const ics = dataIntegrationsEngine.generateStudyScheduleIcs([
    {
      title: 'Organic Chemistry, Ch 4; Review',
      startIso: '2026-11-15T14:00:00.000Z',
      durationMinutes: 45,
    },
  ]);
  assert(
    ics.includes('BEGIN:VCALENDAR') &&
      ics.includes('SUMMARY:Organic Chemistry\\, Ch 4\\; Review') &&
      ics.includes('END:VEVENT'),
    'ICS generator emits valid RFC 5545 event with escaped punctuation'
  );

  // 6. Browser Clipper SSRF & Content Sanitization
  let clipSsrfBlocked = false;
  try {
    await dataIntegrationsEngine.processBrowserClip(uid, {
      title: 'Local',
      sourceUrl: 'http://169.254.169.254/latest/meta-data/',
      rawContent: 'secret',
    });
  } catch {
    clipSsrfBlocked = true;
  }
  assert(clipSsrfBlocked, 'Browser Clipper rejects cloud metadata SSRF URLs');

  const clipOut = await dataIntegrationsEngine.processBrowserClip(uid, {
    title: 'Active Recall Study',
    sourceUrl: 'https://en.wikipedia.org/wiki/Testing_effect',
    rawContent: '<p>Testing yourself boosts long-term retention.</p><script>steal()</script>',
    tags: ['memory'],
  });
  assert(
    !clipOut.clip.cleanContent.includes('<script>') && clipOut.clip.wordCount >= 5,
    'Browser Clipper sanitizes HTML and computes word counts'
  );

  // 7. Public Learning API Key Authorization, Scopes, Rate Limit & Revocation
  const { apiKeyRecord, plaintextKey } = dataIntegrationsEngine.createApiKey(uid, {
    name: 'Test Key',
    scopes: ['read:notes'],
    rateLimitPerMinute: 5,
  });
  const okAuth = dataIntegrationsEngine.authenticateApiKey(plaintextKey, 'read:notes');
  const scopeDenied = dataIntegrationsEngine.authenticateApiKey(plaintextKey, 'write:clips');
  const rateCheck1 = await callRouter(
    dataIntegrationsRoutes,
    'GET',
    '/public/learning/clips',
    { 'x-api-key': plaintextKey }
  );
  // Consume remaining 3 requests out of 5/min quota, then verify 6th hits 429
  for (let i = 0; i < 3; i++) {
    await callRouter(dataIntegrationsRoutes, 'GET', '/public/learning/clips', {
      'x-api-key': plaintextKey,
    });
  }
  const rateCheckLimited = await callRouter(
    dataIntegrationsRoutes,
    'GET',
    '/public/learning/clips',
    { 'x-api-key': plaintextKey }
  );
  assert(
    okAuth.ok === true &&
      scopeDenied.ok === false &&
      scopeDenied.status === 403 &&
      rateCheck1.statusCode === 200 &&
      rateCheckLimited.statusCode === 429,
    'Learning API enforces scope (403), route execution (200), and rate limits (429)'
  );

  dataIntegrationsEngine.revokeApiKey(uid, apiKeyRecord.id);
  const afterRevoke = dataIntegrationsEngine.authenticateApiKey(plaintextKey, 'read:notes');
  assert(afterRevoke.ok === false && afterRevoke.status === 401, 'Revoked API key returns 401');

  // 8. Webhook SSRF Blocking, HMAC-SHA256 Signing & Retries
  let hookSsrfBlocked = false;
  try {
    dataIntegrationsEngine.createWebhookSubscription(uid, {
      name: 'Local SSRF Hook',
      targetUrl: 'http://localhost:3000/internal',
      events: ['quiz.completed'],
    });
  } catch {
    hookSsrfBlocked = true;
  }
  assert(hookSsrfBlocked, 'Webhook registration blocks localhost SSRF URLs');

  const { subscription, signingSecret } = dataIntegrationsEngine.createWebhookSubscription(uid, {
    name: 'Valid Hook',
    targetUrl: 'https://hooks.example.edu/quizme',
    events: ['quiz.completed'],
    maxRetries: 3,
  });

  let callAttempts = 0;
  let capturedSig = '';
  let capturedBody = '';
  const deliveryLogs = await dataIntegrationsEngine.dispatchWebhookEvent(
    uid,
    'quiz.completed',
    { score: 10 },
    {
      subscriptionIdFilter: subscription.id,
      retryDelaysMs: [0, 0, 0],
      transport: async (_url, init) => {
        callAttempts++;
        capturedSig = init.headers['X-QuizMe-Signature'];
        capturedBody = init.body;
        if (callAttempts < 2) {
          return { ok: false, status: 503, statusText: 'Service Unavailable' };
        }
        return { ok: true, status: 200, statusText: 'OK' };
      },
    }
  );
  const expectedSig = `sha256=${crypto
    .createHmac('sha256', signingSecret)
    .update(capturedBody)
    .digest('hex')}`;
  assert(
    callAttempts === 2 &&
      deliveryLogs.length === 2 &&
      deliveryLogs[0].status === 'retrying' &&
      deliveryLogs[1].status === 'delivered' &&
      capturedSig === expectedSig,
    'Webhook retries transient 503 failures and verifies HMAC-SHA256 signature'
  );

  // 9. Backup Snapshot Restore & Retention Policy Pruning
  const backupSnap = dataIntegrationsEngine.runScheduledBackup(uid, { customCount: 42 });
  const restored = dataIntegrationsEngine.restoreScheduledBackup(uid, backupSnap);
  const decrypted = dbReliability.decryptStoredBackup(backupSnap.id);
  assert(
    backupSnap.encrypted === true &&
      restored.restored === true &&
      (decrypted?.data as { clientData?: { customCount?: number } })?.clientData?.customCount === 42,
    'Encrypted scheduled backup restores intact after verification'
  );

  // Retention dry-run + purge with future clock offset
  dataIntegrationsEngine.updateRetentionRule(uid, 'webhook_logs', {
    retentionDays: 1,
    autoPrune: true,
  });
  const futureMs = Date.now() + 5 * 86_400_000;
  const retDry = dataIntegrationsEngine.applyRetentionPolicies(uid, {
    dryRun: true,
    nowMs: futureMs,
  });
  const retApply = dataIntegrationsEngine.applyRetentionPolicies(uid, {
    dryRun: false,
    nowMs: futureMs,
  });
  assert(
    retDry.results.some((r) => r.domain === 'webhook_logs' && r.eligibleCount >= 2) &&
      retApply.totalPurged >= 2,
    'Retention policy dry-run previews eligible rows and prunes expired logs'
  );

  // 10. Scheduled Learning Reports & Automation Builder
  const report = dataIntegrationsEngine.generateLearningReport(
    uid,
    {
      quizzesCompleted: 8,
      averageAccuracyPct: 86,
      totalXp: 920,
      streakDays: 5,
      focusTopics: ['Thermodynamics'],
    },
    'markdown'
  );
  assert(
    report.content.includes('Thermodynamics') && report.content.includes('86%'),
    'Learning report includes accuracy metrics and priority focus topics'
  );

  const autoLogs = await dataIntegrationsEngine.evaluateAutomationRules(uid, 'accuracy.below_threshold', {
    accuracyPct: 58,
  });
  assert(
    autoLogs.some((l) => l.status === 'executed' && l.matched === true),
    'Declarative automation rule executes when threshold condition matches'
  );

  // 11. Sandboxed Plugin SDK Permission Enforcement
  dataIntegrationsEngine.installExtension(uid, {
    id: 'ext_strict_test',
    name: 'Strict Permission Plugin',
    version: '1.0.0',
    author: 'Tester',
    description: 'Only has read:quiz_summary',
    category: 'analytics',
    permissions: ['read:quiz_summary', 'emit:study_tip'],
    hooks: ['onQuizComplete', 'onClipIngest'],
  });

  const allowedHook = dataIntegrationsEngine.executeSandboxedPluginHook(
    uid,
    'ext_strict_test',
    'onQuizComplete',
    { accuracyPct: 60, topic: 'Calculus' }
  );
  let deniedHookBlocked = false;
  try {
    dataIntegrationsEngine.executeSandboxedPluginHook(
      uid,
      'ext_strict_test',
      'onClipIngest',
      { title: 'Blocked', cleanContent: 'Text' }
    );
  } catch {
    deniedHookBlocked = true;
  }
  assert(
    allowedHook.ok === true && Boolean(allowedHook.tip) && deniedHookBlocked,
    'Sandboxed Plugin SDK executes authorized hook and denies unauthorized hook permission'
  );

  console.log(`Phase 8 Data Integrations Results: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
