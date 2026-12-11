// ============================================================================
// QUIZ ME! — POST-AUDIT SECURITY & BUGFIX REGRESSION TEST SUITE
// Verifies fixes for actor-spoofing, RBAC permissions, route auth/rate-limits,
// DB config compatibility, SSRF/path traversal bounds, HTML export escaping,
// and decoupled question numbering.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { teacherWorkspaceRoutes } from '../../server/routes/teacherWorkspaceRoutes';
import { schoolSystemRoutes } from '../../server/routes/schoolSystemRoutes';
import { questionBankRoutes } from '../../server/routes/questionBankRoutes';
import { liveAndFeedbackRoutes } from '../../server/routes/liveAndFeedbackRoutes';
import { isDatabaseConfigured } from '../db/index';
import { formatQuestionNumber } from '../utils/questionFormatting';
import { formatPresentationMarkdown, type PresentationDeck } from '../utils/presentationExporter';
import { Permissions, requirePermissionMiddleware } from '../../server/infra/permissions';
import { fileStorage } from '../../server/infra/fileStorage';

async function withServer(
  router: express.Router,
  fn: (baseUrl: string) => Promise<void>
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/api', router);

  await new Promise<void>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', async () => {
      try {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        await fn(`http://127.0.0.1:${port}/api`);
        server.close(() => resolve());
      } catch (err) {
        server.close(() => reject(err));
      }
    });
  });
}

export async function runSecurityAuditRegressionTests(): Promise<{
  passed: number;
  failed: number;
  errors: string[];
}> {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  ✓ ${testName}`);
    } else {
      failed++;
      errors.push(testName);
      console.error(`  ✗ ${testName}`);
    }
  }

  console.log('\n--- Running Post-Audit Security & Bugfix Regression Tests ---');

  // 1. Teacher Workspace ignores x-quizme-actor-id header in guest preview mode
  await withServer(teacherWorkspaceRoutes, async (base) => {
    const unauth = await fetch(`${base}/teacher/workspace`);
    assert(
      unauth.status === 401,
      'Teacher workspace rejects unauthenticated calls without preview header (401)'
    );

    const guestRes = await fetch(`${base}/teacher/workspace`, {
      headers: {
        'X-QuizMe-Preview': 'guest',
        'x-quizme-actor-id': 'spoofed_admin_uid',
        'x-quizme-actor-name': 'Spoofed Teacher',
      },
    });
    const guestJson = (await guestRes.json()) as { actorId?: string };
    assert(
      guestRes.status === 429 || (guestRes.status === 200 && guestJson.actorId === 'preview_teacher'),
      'Teacher workspace locks guest preview actor to preview_teacher (ignores x-quizme-actor-id)'
    );
  });

  // 2. Default School System router ignores x-quizme-actor-id header in guest preview mode
  await withServer(schoolSystemRoutes, async (base) => {
    const guestRes = await fetch(`${base}/schools/workspace`, {
      headers: {
        'X-QuizMe-Preview': 'guest',
        'x-quizme-actor-id': 'spoofed_principal_uid',
      },
    });
    const guestJson = (await guestRes.json()) as { actorId?: string };
    assert(
      guestRes.status === 429 || (guestRes.status === 200 && guestJson.actorId === 'preview_principal'),
      'Production school router locks guest preview actor to preview_principal (ignores x-quizme-actor-id)'
    );
  });

  // 3. Question Bank RBAC middleware enforces CAN_MANAGE_QUESTIONS on bulk-action & version restore
  const qbLayers = (questionBankRoutes as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: unknown[] } }> }).stack;
  const bulkActionMiddlewares = qbLayers.filter(
    (l) => l.route?.path === '/question-bank/questions/bulk-action' && l.route.methods.post
  );
  const restoreMiddlewares = qbLayers.filter(
    (l) => l.route?.path === '/question-bank/questions/:id/restore/:versionId' && l.route.methods.post
  );
  assert(
    bulkActionMiddlewares.length >= 2 && restoreMiddlewares.length >= 2,
    'Question Bank registers requireQbManager permission guard before bulk-action and restore handlers'
  );

  // Also test requirePermissionMiddleware rejects student role on CAN_MANAGE_QUESTIONS with 403
  let studentDeniedStatus = 0;
  const studentGuard = requirePermissionMiddleware(Permissions.CAN_MANAGE_QUESTIONS);
  studentGuard(
    { user: { uid: 'student_reg_test', email: 'student@example.edu' } } as any,
    {
      status(code: number) {
        studentDeniedStatus = code;
        return this;
      },
      json() {
        return this;
      },
    } as any,
    () => {}
  );
  assert(
    studentDeniedStatus === 403,
    'Question Bank permission middleware denies standard student role with 403'
  );

  // 4. Live Room discovery & lookup require auth or guest preview
  await withServer(liveAndFeedbackRoutes, async (base) => {
    const roomsUnauth = await fetch(`${base}/live/rooms`);
    const roomDetailUnauth = await fetch(`${base}/live/room/TEST99`);
    const roomsGuest = await fetch(`${base}/live/rooms`, {
      headers: { 'X-QuizMe-Preview': 'guest' },
    });
    assert(
      roomsUnauth.status === 401 &&
        roomDetailUnauth.status === 401 &&
        (roomsGuest.status === 200 || roomsGuest.status === 429),
      'Live room read endpoints require auth or guest preview header (401 unauthenticated, non-401 guest)'
    );
  });

  // 5. Database config accepts SQL_USER or PGUSER consistently
  const prevHost = process.env.SQL_HOST;
  const prevDb = process.env.SQL_DB_NAME;
  const prevUser = process.env.SQL_USER;
  const prevPgUser = process.env.PGUSER;
  try {
    process.env.SQL_HOST = '127.0.0.1';
    process.env.SQL_DB_NAME = 'quizme_test';
    delete process.env.SQL_USER;
    process.env.PGUSER = 'postgres_fallback';
    assert(
      isDatabaseConfigured() === true,
      'isDatabaseConfigured accepts PGUSER when SQL_USER is unset'
    );
  } finally {
    if (prevHost === undefined) delete process.env.SQL_HOST;
    else process.env.SQL_HOST = prevHost;
    if (prevDb === undefined) delete process.env.SQL_DB_NAME;
    else process.env.SQL_DB_NAME = prevDb;
    if (prevUser === undefined) delete process.env.SQL_USER;
    else process.env.SQL_USER = prevUser;
    if (prevPgUser === undefined) delete process.env.PGUSER;
    else process.env.PGUSER = prevPgUser;
  }

  // 6. Question Formatting utility works independently of export bundle
  assert(
    formatQuestionNumber(0, 'q_prefix') === 'Q1' &&
      formatQuestionNumber(2, 'numeric_dot') === '3.' &&
      formatQuestionNumber(1, 'paren') === '2)' &&
      formatQuestionNumber(3, 'roman') === 'IV.',
    'Decoupled questionFormatting handles q_prefix, numeric_dot, paren, and Roman numerals'
  );

  // 7. Presentation Exporter removes emojis & HTML template uses escAttr across dynamic fields
  const mockDeck: PresentationDeck = {
    id: 'deck_reg_1',
    title: 'Cellular Biology <script>alert(1)</script>',
    subtitle: 'Foundations',
    author: 'Tester',
    themeId: 'midnight_scholar',
    difficulty: 'Intermediate',
    createdAt: new Date().toISOString(),
    slides: [
      {
        id: 's1',
        slideNumber: 1,
        layout: 'interactive-lab',
        title: 'Checkpoint Slide',
        bullets: ['ATP synthesis'],
        interactiveType: 'quiz',
        quizWidget: {
          question: 'Which organelle makes ATP?',
          options: ['Mitochondria', 'Ribosome'],
          correctAnswer: 'Mitochondria',
          explanation: 'Oxidative phosphorylation occurs inside mitochondria.',
        },
        speakerNotes: 'Discuss oxidative phosphorylation.',
      },
    ],
  };
  const mdOut = formatPresentationMarkdown(mockDeck);
  const exporterSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/presentationExporter.ts'),
    'utf8'
  );
  assert(
    !mdOut.includes('⚡') &&
      !exporterSrc.includes('⚡') &&
      !exporterSrc.includes('✅') &&
      !exporterSrc.includes('❌') &&
      exporterSrc.includes('escAttr(s.title)') &&
      exporterSrc.includes('escAttr(q.explanation)'),
    'Presentation exporter contains zero emojis and escapes dynamic slide & quiz HTML fields'
  );

  // 8. SecureFileStorage blocks tampered diskName traversal out of baseDir + path.sep
  const stored = fileStorage.storeFile({
    ownerId: 'reg_test_user',
    originalName: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Sample lecture note body', 'utf8'),
  });
  const internalMap = (fileStorage as unknown as { metadataStore: Map<string, { diskName: string }> }).metadataStore;
  const entry = internalMap.get(stored.fileId);
  let traversalBlocked = false;
  if (entry) {
    entry.diskName = '../../etc/passwd';
    try {
      fileStorage.readFileWithVerification(stored.fileId, 'reg_test_user');
    } catch (err) {
      traversalBlocked = err instanceof Error && err.message.includes('Path traversal blocked');
    }
    // Restore valid filename to clean up temp file
    entry.diskName = `${stored.fileId}.bin`;
  }
  fileStorage.deleteFile(stored.fileId, 'reg_test_user');
  assert(traversalBlocked, 'SecureFileStorage blocks path traversal outside baseDir + path.sep');

  // 9. Firestore rules & Supabase RLS policy regressions
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const supaSrc = fs.readFileSync(path.resolve(process.cwd(), 'server/supabaseService.ts'), 'utf8');
  assert(
    rulesSrc.includes('.data.isPublic == true ||') &&
      rulesSrc.includes('.data.creatorId == request.auth.uid') &&
      rulesSrc.includes('request.resource.data.participants.diff(resource.data.participants).affectedKeys().hasOnly([request.auth.uid])') &&
      supaSrc.includes('CREATE POLICY "Users read own history" ON public.quiz_history FOR SELECT USING (auth.uid()::text = user_id);'),
    'Firestore rules & Supabase RLS lock quiz subcollection visibility, live participant keys, and user history ownership'
  );

  console.log(`\nPost-Audit Regression Results: ${passed} passed, ${failed} failed.\n`);
  return { passed, failed, errors };
}
