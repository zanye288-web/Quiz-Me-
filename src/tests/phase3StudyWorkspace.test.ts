import type { Request, Response } from 'express';
import {
  addDocumentAnnotation,
  addDocumentHighlight,
  addMaterialBookmark,
  createNotebook,
  createStudyCollection,
  createStudyMaterial,
  discardDraftRecovery,
  getBacklinksForMaterial,
  loadStudyWorkspaceState,
  mergeStudyWorkspaceStates,
  recoverDraftToMaterial,
  removeDocumentHighlight,
  removeMaterialBookmark,
  restoreMaterialVersion,
  saveDraftRecoveryBuffer,
  saveStudyWorkspaceState,
  STUDY_WORKSPACE_DRAFTS_KEY,
  STUDY_WORKSPACE_STORAGE_KEY,
  toggleAnnotationResolved,
  toggleMaterialInCollection,
  updateReadingProgress,
  updateStudyMaterial,
} from '../services/studyWorkspaceEngine';
import {
  computeSourceComparisonDiff,
  evaluateSafeMathExpression,
  extractTablesFromContent,
  extractWikiLinks,
  isValidPublicAttributionUrl,
  markdownToRichBlocks,
  validateAndSanitizeUploadedDocument,
} from '../utils/documentSanitizerAndParser';
import { studyWorkspaceRoutes } from '../../server/routes/v1/studyWorkspaceRoutes';
import type { StudyMaterialType } from '../types/studyWorkspace';

function installMemoryStorageIfMissing(): () => void {
  const g = globalThis as unknown as { localStorage?: Storage };
  if (typeof g.localStorage !== 'undefined') {
    return () => {};
  }
  const map = new Map<string, string>();
  g.localStorage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
  return () => {
    delete g.localStorage;
  };
}

function invokeRouter(
  method: 'GET' | 'POST' | 'PUT',
  url: string,
  body: Record<string, unknown> = {},
  headers: Record<string, string> = {}
) {
  return new Promise<{ statusCode: number; body: any }>((resolve) => {
    const req = {
      method,
      url,
      originalUrl: `/api/v1${url}`,
      path: url,
      headers,
      query: {},
      body,
      ip: '203.0.113.45',
      socket: { remoteAddress: '203.0.113.45' },
      app: { get: () => false },
    } as unknown as Request;

    let statusCode = 200;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        resolve({ statusCode, body: payload });
        return this;
      },
      setHeader() {},
    } as unknown as Response;

    (studyWorkspaceRoutes as any).handle(req, res, (err?: unknown) => {
      if (err) {
        resolve({ statusCode: 400, body: { error: String(err) } });
      } else {
        resolve({ statusCode, body: null });
      }
    });
  });
}

export async function runPhase3StudyWorkspaceTests(): Promise<{ passed: number; failed: number }> {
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

  console.log('\n--- Running Phase 3 Notes, Documents & Study Workspace Tests ---');
  const cleanupStorage = installMemoryStorageIfMissing();

  try {
    localStorage.removeItem(STUDY_WORKSPACE_STORAGE_KEY);
    localStorage.removeItem(STUDY_WORKSPACE_DRAFTS_KEY);

    // 1. Unified Material Management Across All 8 Content Types + Collection Workflow
    let ws = loadStudyWorkspaceState();
    const nbRes = createNotebook(ws, {
      title: 'Organic Chemistry & Calculus Pack',
      subject: 'STEM Honors',
    });
    ws = nbRes.state;

    const allEightTypes: StudyMaterialType[] = [
      'note',
      'document',
      'diagram',
      'table',
      'formula_collection',
      'reading_material',
      'concept_map',
      'timeline',
    ];

    const createdIds: string[] = [];
    for (const matType of allEightTypes) {
      const created = createStudyMaterial(ws, {
        type: matType,
        title: `Test ${matType}`,
        subject: 'STEM Honors',
        notebookId: nbRes.notebook.id,
        contentMarkdown: `# ${matType}\n\nVerified content for ${matType}.`,
      });
      ws = created.state;
      createdIds.push(created.material.id);
    }

    const colRes = createStudyCollection(ws, {
      title: 'Midterm Complete Study Pack',
      subject: 'STEM Honors',
      materialIds: createdIds,
    });
    ws = colRes.state;
    saveStudyWorkspaceState(ws);

    const reloaded = loadStudyWorkspaceState();
    const reloadedCol = reloaded.collections.find((c) => c.id === colRes.collection.id);
    assert(
      Boolean(reloadedCol) && createdIds.every((id) => reloadedCol!.materialIds.includes(id)),
      'Create and persist complete study collection spanning all 8 content types'
    );

    ws = toggleMaterialInCollection(reloaded, colRes.collection.id, createdIds[0]);
    assert(
      !ws.collections.find((c) => c.id === colRes.collection.id)!.materialIds.includes(createdIds[0]),
      'Toggle material membership inside a Study Collection'
    );

    // 2. Editing, Autosaving, Crash-Recovery Draft Interruption & Reopening
    const noteId = createdIds[0];
    ws = updateStudyMaterial(
      ws,
      noteId,
      { contentMarkdown: '# Revised Note\n\nFirst stable paragraph.' },
      { createVersion: true, versionReason: 'manual', changeNote: 'Stable v2' }
    );
    ws = saveDraftRecoveryBuffer(ws, {
      materialId: noteId,
      title: 'Recovered Note Title',
      contentMarkdown: '# Revised Note\n\nInterrupted unsaved paragraph before reload.',
      blocks: markdownToRichBlocks('# Revised Note\n\nInterrupted unsaved paragraph before reload.').blocks,
      baseVersionNumber: 2,
    });

    const afterCrashReload = loadStudyWorkspaceState();
    assert(
      Boolean(afterCrashReload.activeDrafts[noteId]) &&
        afterCrashReload.activeDrafts[noteId].contentMarkdown.includes('Interrupted unsaved paragraph'),
      'Crash-recovery draft buffer persists across simulated reload before commit'
    );

    const recoveredState = recoverDraftToMaterial(afterCrashReload, noteId);
    const recoveredMat = recoveredState.materials.find((m) => m.id === noteId);
    assert(
      recoveredMat?.title === 'Recovered Note Title' &&
        recoveredMat.contentMarkdown.includes('Interrupted unsaved paragraph') &&
        !recoveredState.activeDrafts[noteId],
      'Recover draft buffer cleanly applies interrupted edits and clears pending draft'
    );
    ws = discardDraftRecovery(recoveredState, noteId);

    // 3. Version History & Safe Restoration (Pre-Restore Backup Guarantee)
    ws = updateStudyMaterial(
      ws,
      noteId,
      { contentMarkdown: '# Revised Note v3\n\nLatest experimental edits.' },
      { createVersion: true, versionReason: 'manual', changeNote: 'Latest v3' }
    );
    const noteVersions = ws.versions.filter((v) => v.materialId === noteId);
    const oldestVersion = noteVersions[noteVersions.length - 1];
    const restoreRes = restoreMaterialVersion(ws, noteId, oldestVersion.id);
    ws = restoreRes.state;
    const restoredMat = ws.materials.find((m) => m.id === noteId)!;
    const preRestoreSnap = ws.versions.find(
      (v) => v.materialId === noteId && v.reason === 'pre_restore'
    );
    assert(
      restoreRes.restored &&
        restoredMat.contentMarkdown === oldestVersion.contentMarkdown &&
        Boolean(preRestoreSnap) &&
        preRestoreSnap!.contentMarkdown.includes('Latest experimental edits'),
      'Safe version restoration reverts content while preserving pre_restore safety snapshot'
    );

    // 4. Untrusted Document Validation, XSS Stripping, Attribution & Formatting Preservation
    const blockedExe = validateAndSanitizeUploadedDocument({
      filename: 'payload.exe',
      rawContent: 'MZ...',
      byteSize: 128,
    });
    assert(!blockedExe.safe, 'Reject dangerous executable upload extension (.exe)');

    const blockedBinary = validateAndSanitizeUploadedDocument({
      filename: 'notes.txt',
      rawContent: 'Hello\u0000World',
      byteSize: 20,
    });
    assert(!blockedBinary.safe, 'Reject text upload containing binary NUL bytes');

    const blockedSize = validateAndSanitizeUploadedDocument({
      filename: 'huge.md',
      rawContent: 'a',
      byteSize: 3 * 1024 * 1024,
    });
    assert(!blockedSize.safe, 'Reject document exceeding 2 MB upload limit');

    const sanitizedHtml = validateAndSanitizeUploadedDocument({
      filename: 'lecture_reading.html',
      rawContent: `
        <html><head><script>alert('xss')</script><style>body{display:none}</style></head>
        <body>
          <h1>Cellular Respiration</h1>
          <p onclick="steal()">ATP is produced via <strong>oxidative phosphorylation</strong>.</p>
          <a href="javascript:alert(1)">Bad Link</a>
          <a href="https://openstax.org/biology">OpenStax Reference</a>
          <ul><li>Glycolysis</li><li>Krebs Cycle</li></ul>
          <table><tr><th>Stage</th><th>ATP</th></tr><tr><td>Glycolysis</td><td>2</td></tr></table>
          <iframe src="https://evil.example"></iframe>
        </body></html>
      `,
      author: 'OpenStax Biology',
      sourceUrl: 'https://openstax.org/books/biology-2e',
    });

    assert(
      sanitizedHtml.safe &&
        !sanitizedHtml.sanitizedMarkdown.includes('<script') &&
        !sanitizedHtml.sanitizedMarkdown.includes('<iframe') &&
        !sanitizedHtml.sanitizedMarkdown.includes('javascript:') &&
        sanitizedHtml.sanitizedMarkdown.includes('# Cellular Respiration') &&
        sanitizedHtml.sanitizedMarkdown.includes('**oxidative phosphorylation**') &&
        sanitizedHtml.sanitizedMarkdown.includes('[OpenStax Reference](https://openstax.org/biology)') &&
        sanitizedHtml.extractedTables.length === 1 &&
        sanitizedHtml.attribution.author === 'OpenStax Biology' &&
        sanitizedHtml.attribution.sourceUrl === 'https://openstax.org/books/biology-2e',
      'Sanitize HTML XSS/scripts/iframes while preserving headings, lists, bold, safe links, tables & attribution'
    );

    assert(
      isValidPublicAttributionUrl('https://mit.edu/course') &&
        !isValidPublicAttributionUrl('http://127.0.0.1:8080/secret') &&
        !isValidPublicAttributionUrl('http://169.254.169.254/latest/meta-data') &&
        !isValidPublicAttributionUrl('javascript:alert(1)'),
      'Attribution URL validator permits public HTTPS and blocks localhost/metadata/javascript URIs'
    );

    // 5. Highlights, Margin Annotations, Bookmarks, Reading Progress & Bidirectional Note Linking
    const docId = createdIds[5];
    const hlRes = addDocumentHighlight(ws, {
      materialId: docId,
      excerpt: 'ATP is produced via oxidative phosphorylation',
      startOffset: 0,
      endOffset: 44,
      color: 'amber',
      label: 'Exam Focus',
    });
    ws = hlRes.state;

    const annRes = addDocumentAnnotation(ws, {
      materialId: docId,
      anchorText: 'oxidative phosphorylation',
      comment: 'Check chemiosmotic gradient steps.',
      category: 'exam_tip',
    });
    ws = toggleAnnotationResolved(annRes.state, annRes.annotation.id);

    const bmkRes = addMaterialBookmark(ws, {
      materialId: docId,
      label: 'Krebs Cycle Entry',
      scrollPercent: 64,
      sectionId: 'sec_2',
    });
    ws = bmkRes.state;
    ws = updateReadingProgress(ws, docId, { progressPercent: 64, scrollRatio: 0.64 });
    saveStudyWorkspaceState(ws);

    const persistedStudyMeta = loadStudyWorkspaceState();
    assert(
      persistedStudyMeta.highlights.some((h) => h.id === hlRes.highlight.id) &&
        persistedStudyMeta.annotations.some((a) => a.id === annRes.annotation.id && a.resolved) &&
        persistedStudyMeta.bookmarks.some((b) => b.id === bmkRes.bookmark.id && b.scrollPercent === 64) &&
        persistedStudyMeta.readingProgress[docId]?.progressPercent === 64,
      'Persist highlights, resolved annotations, scroll bookmarks, and reading progress across reload'
    );

    ws = removeDocumentHighlight(persistedStudyMeta, hlRes.highlight.id);
    ws = removeMaterialBookmark(ws, bmkRes.bookmark.id);

    // Note linking & backlinks
    const linkTarget = ws.materials.find((m) => m.id === createdIds[4])!;
    ws = updateStudyMaterial(ws, noteId, {
      contentMarkdown: `# Linked Note\n\nSee [[${linkTarget.title}]] for equations.`,
    });
    const backlinks = getBacklinksForMaterial(ws, linkTarget.id);
    assert(
      extractWikiLinks(`[[${linkTarget.title}|Alias]]`).includes(linkTarget.title) &&
        backlinks.some((b) => b.id === noteId),
      'Bidirectional [[wiki-link]] resolution and incoming backlink discovery'
    );

    // 6. Document Table Extraction Accuracy (Markdown, CSV RFC 4180, TSV, Aligned Text, No False Positives)
    const mdTables = extractTablesFromContent(
      '| Element | Atomic No | Symbol |\n|---|---|---|\n| Hydrogen | 1 | H |\n| Helium | 2 | He |',
      'markdown'
    );
    assert(
      mdTables.length === 1 &&
        mdTables[0].headers.length === 3 &&
        mdTables[0].rows[1][2] === 'He',
      'Extract Markdown pipe tables accurately'
    );

    const csvTables = extractTablesFromContent(
      'City,Population,Note\n"Lagos, NG",15400000,"Coastal ""hub"""\nTokyo,13960000,Capital',
      'csv'
    );
    assert(
      csvTables.length === 1 &&
        csvTables[0].rows[0][0] === 'Lagos, NG' &&
        csvTables[0].rows[0][2] === 'Coastal "hub"',
      'Extract RFC 4180 CSV with quoted commas and escaped quotes accurately'
    );

    const tsvTables = extractTablesFromContent('Trial\tMass\tTemp\n1\t12.4\t298\n2\t15.1\t310', 'tsv');
    assert(tsvTables.length === 1 && tsvTables[0].rows[1][1] === '15.1', 'Extract TSV tables accurately');

    const alignedTables = extractTablesFromContent(
      'Metric        Value     Unit\nVelocity      12.5      m/s\nAcceleration  9.81      m/s^2',
      'aligned_text'
    );
    assert(
      alignedTables.length === 1 && alignedTables[0].headers[0] === 'Metric' && alignedTables[0].rows.length === 2,
      'Extract whitespace-aligned columnar tables accurately'
    );

    const proseFalsePositive = extractTablesFromContent(
      'This is a regular essay paragraph without columns.\nAnother plain sentence here.',
      'auto'
    );
    assert(proseFalsePositive.length === 0, 'Avoid false-positive table extraction on plain prose');

    // 7. Safe Mathematical Whiteboard Evaluator & Source Comparison Diff
    const math1 = evaluateSafeMathExpression('2 + 3 * 4^2');
    const math2 = evaluateSafeMathExpression('sqrt(144) + round(pi)');
    const mathUnsafe = evaluateSafeMathExpression('process.exit(1)');
    assert(
      math1.ok && math1.value === 50 && math2.ok && math2.value === 15 && !mathUnsafe.ok,
      'Safe recursive-descent mathematical evaluator computes expressions and blocks arbitrary code'
    );

    const diff = computeSourceComparisonDiff(
      'Mitochondria generate ATP through oxidative phosphorylation.\n\nOnly eukaryotes contain membrane-bound mitochondria.',
      'Mitochondria generate ATP through oxidative phosphorylation.\n\nProkaryotes lack membrane-bound organelles.'
    );
    assert(
      diff.similarityPercent > 20 &&
        diff.similarityPercent < 95 &&
        diff.sharedKeywords.includes('mitochondria'),
      'Source Comparison Diff calculates similarity overlap and shared key terms accurately'
    );

    // 8. Cloud Sync Merge Preservation
    const merged = mergeStudyWorkspaceStates(ws, loadStudyWorkspaceState());
    assert(merged.materials.length >= ws.materials.length, 'Workspace merge preserves all materials non-destructively');

    // 9. Backend Express Routes Verification
    const parseResp = await invokeRouter(
      'POST',
      '/study-workspace/parse-document',
      {
        filename: 'bio_upload.md',
        rawContent: '# Enzyme Kinetics\n\n| Substrate | Rate |\n|---|---|\n| 1 mM | 0.4 |',
        author: 'Lab Manual',
      },
      { 'x-quizme-preview': 'guest' }
    );
    assert(
      parseResp.statusCode === 200 &&
        parseResp.body?.success === true &&
        parseResp.body?.document?.extractedTables?.length === 1,
      'POST /api/v1/study-workspace/parse-document sanitizes and extracts embedded tables'
    );

    const unauthStateResp = await invokeRouter('GET', '/study-workspace/state', {}, {});
    assert(
      unauthStateResp.statusCode === 401,
      'GET /api/v1/study-workspace/state enforces strict authentication (401 when unauthenticated)'
    );
  } finally {
    cleanupStorage();
  }

  console.log(`Phase 3 Study Workspace Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
