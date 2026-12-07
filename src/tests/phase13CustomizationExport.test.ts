import JSZip from 'jszip';
import type { QuizResponse } from '../types/quiz';
import {
  DEFAULT_EXPORT_CONFIG,
  generateCsvExport,
  generateJsonExport,
  generatePrintableHtmlExport,
  generateQuizExportArtifact,
  generateTxtExport,
  validateQuizForExport,
  verifyGeneratedExportIntegrity,
} from '../utils/quizExportCenter';
import {
  detectFontFamilyNameFromBytes,
  extractFontExtension,
  validateFontBinarySignature,
} from '../utils/fontEngine';
import { idbDelete, idbGet, idbKeys, idbPut } from '../utils/idbStorage';
import {
  BUILT_IN_APPEARANCE_PRESETS,
  checkAppearanceContrast,
  DEFAULT_QUIZ_APPEARANCE,
  exportAppearancePresetJson,
  importAppearancePresetJson,
  resolveAppearanceClasses,
} from '../utils/quizAppearanceEngine';
import {
  BUILT_IN_QUIZ_TEMPLATES,
  DEFAULT_ANSWER_SHEET_CONFIG,
  decodeTemplateShareCode,
  duplicateQuizTemplate,
  encodeTemplateShareCode,
} from '../utils/quizTemplateStore';
import {
  generateAnswerSheetDocxBytes,
  generateAnswerSheetHtml,
  generateAnswerSheetPdfBytes,
  generateBatchQuizPrintHtml,
} from '../utils/answerSheetExporter';
import {
  deduplicateImportedQuestions,
  generateImportErrorReportText,
  parseQuizImportInput,
  validateImportedQuestions,
} from '../utils/quizImporterCenter';
import {
  checkOfflineContentUpdates,
  computePackageContentHash,
  deleteOfflineDownload,
  loadOfflineDownloads,
  loadOfflinePackPayload,
  refreshOfflineDownload,
  resolveOfflineQuizForPlay,
  startOfflineDownload,
  updateDownloadStatus,
} from '../utils/downloadManager';
import {
  buildPersonalWorkspaceExportBundle,
  createManagedFolder,
  deduplicateManagedFilesToTrash,
  deleteManagedFolder,
  emptyTrash,
  getStorageBreakdownReport,
  loadManagedFiles,
  loadManagedFolders,
  moveManagedFileToFolder,
  registerManagedFile,
  renameManagedFile,
  renameManagedFolder,
  restoreManagedFile,
  scanDuplicateManagedFiles,
  softDeleteManagedFile,
  syncManagedFilesFromWorkspaceStores,
} from '../utils/fileStorageManager';
import {
  createUndoRedoHistory,
  loadCustomShortcuts,
  loadFavoriteQuizIds,
  loadRecentQuizzes,
  pushUndoRedoState,
  recordRecentQuiz,
  redoState,
  resetCustomShortcuts,
  saveCustomShortcut,
  toggleFavoriteQuizId,
  undoState,
} from '../utils/qolWorkspaceState';

export async function runPhase13CustomizationExportTests(): Promise<{
  passed: number;
  failed: number;
}> {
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

  console.log('\n--- Running Phase 13 Customization, Exporting & QoL Tests ---');

  const sampleQuiz: QuizResponse = {
    app_name: 'Quiz Me!',
    quiz_title: 'Physical Chemistry & Algebra Check x^2 + H2O',
    summary: 'Diagnostic check covering thermodynamics and quadratic roots.',
    difficulty: 'Intermediate',
    persona: 'Teacher',
    subject: 'Chemistry & Mathematics',
    questions: [
      {
        id: 1,
        type: 'multiple_choice',
        question: 'Solve for x when x^2 = 25 and x > 0.',
        options: ['3', '5', '10', '25'],
        correct_answer: '5',
        explanation: 'The principal square root of 25 is 5.',
        domain: 'Foundations',
        points: 2,
        gamified_feedback: { success_quote: 'Sharp math!', hint: 'Take positive root.' },
      },
      {
        id: 2,
        type: 'multiple_choice',
        question: 'What is the chemical formula of water?',
        options: ['H2O', 'CO2', 'NaCl', 'O2'],
        correct_answer: 'H2O',
        explanation: 'Two hydrogen atoms bond covalently with one oxygen atom.',
        domain: 'Applied Logic',
        points: 1,
        gamified_feedback: { success_quote: 'Spot on!', hint: '2 H and 1 O.' },
      },
      {
        id: 3,
        type: 'open_explanation',
        question: 'Explain why ice floats on liquid H2O.',
        correct_answer: 'Hydrogen bonding creates an open hexagonal lattice with lower density.',
        explanation: 'Maximum density of liquid water occurs around 4 C.',
        domain: 'Analytical Reasoning',
        points: 4,
        gamified_feedback: { success_quote: 'Deep reasoning!', hint: 'Think density & H-bonds.' },
      },
    ],
  };

  // 1. Pre-export validation checks
  const validCheck = validateQuizForExport(sampleQuiz, DEFAULT_EXPORT_CONFIG);
  assert(validCheck.ready === true, 'Valid quiz passes pre-export validation');
  assert(validCheck.questionCount === 3, 'Pre-export validation counts all 3 questions');

  const emptyQuizCheck = validateQuizForExport(
    { ...sampleQuiz, questions: [] },
    DEFAULT_EXPORT_CONFIG
  );
  assert(emptyQuizCheck.ready === false && emptyQuizCheck.errors.length > 0, 'Empty quiz fails pre-export validation');

  const dupQuizCheck = validateQuizForExport(
    {
      ...sampleQuiz,
      questions: [
        sampleQuiz.questions[0],
        { ...sampleQuiz.questions[0], id: 99 },
      ],
    },
    DEFAULT_EXPORT_CONFIG
  );
  assert(
    dupQuizCheck.warnings.some((w) => w.toLowerCase().includes('duplicate')),
    'Pre-export validation warns about duplicate question prompts'
  );

  // 2. TXT & CSV & JSON & HTML exports with toggles
  const noAnsConfig = {
    ...DEFAULT_EXPORT_CONFIG,
    includeAnswers: false,
    includeExplanations: false,
    includeCoverPage: true,
    watermarkText: 'CONFIDENTIAL',
    numberingStyle: 'q_prefix' as const,
  };
  const txtOut = generateTxtExport(sampleQuiz, noAnsConfig);
  assert(txtOut.includes('Q1') && txtOut.includes('CONFIDENTIAL'), 'TXT export renders Q-prefix numbering and watermark');
  assert(!txtOut.includes('ANSWER KEY & SOLUTIONS'), 'TXT export omits answer key when includeAnswers=false');

  const csvOut = generateCsvExport(sampleQuiz, DEFAULT_EXPORT_CONFIG);
  assert(csvOut.includes('Correct Answer') && csvOut.includes('Explanation'), 'CSV includes Answer & Explanation columns');

  const jsonOut = generateJsonExport(sampleQuiz, noAnsConfig);
  const parsedJson = JSON.parse(jsonOut);
  assert(parsedJson.questions.length === 3 && parsedJson.questions[0].correct_answer === '', 'JSON omits answers when includeAnswers=false');

  const htmlOut = generatePrintableHtmlExport(sampleQuiz, {
    ...DEFAULT_EXPORT_CONFIG,
    bwMode: true,
    includeCoverPage: true,
    institutionName: 'St. Jude Academy',
  });
  assert(
    htmlOut.includes('St. Jude Academy') &&
      htmlOut.includes('grayscale(100%)') &&
      htmlOut.includes('cover-page'),
    'Printable HTML renders institution cover page and B&W grayscale style'
  );

  // 3. Binary & OOXML Artifact Generation + Integrity Verification for all 8 formats
  const formats = ['pdf', 'docx', 'pptx', 'xlsx', 'csv', 'txt', 'json', 'html'] as const;
  for (const fmt of formats) {
    const artifact = await generateQuizExportArtifact(sampleQuiz, fmt, {
      ...DEFAULT_EXPORT_CONFIG,
      pageSize: 'letter',
      orientation: 'landscape',
      includeCoverPage: true,
    });
    assert(artifact.validation.ready && Boolean(artifact.validation.fileIntegrity?.valid), `Export format ${fmt.toUpperCase()} generates valid verified artifact`);
  }

  // 4. Deep OOXML inspection of DOCX, XLSX, PPTX
  const docxArtifact = await generateQuizExportArtifact(sampleQuiz, 'docx', DEFAULT_EXPORT_CONFIG);
  const docxZip = await JSZip.loadAsync(docxArtifact.bytes);
  const docxDocXml = await docxZip.file('word/document.xml')?.async('string');
  assert(Boolean(docxDocXml && docxDocXml.includes('H') && docxDocXml.includes('Answer Key')), 'DOCX word/document.xml contains quiz & answer key XML');

  const xlsxArtifact = await generateQuizExportArtifact(sampleQuiz, 'xlsx', DEFAULT_EXPORT_CONFIG);
  const xlsxZip = await JSZip.loadAsync(xlsxArtifact.bytes);
  const xlsxShared = await xlsxZip.file('xl/sharedStrings.xml')?.async('string');
  const xlsxSheet1 = await xlsxZip.file('xl/worksheets/sheet1.xml')?.async('string');
  assert(
    Boolean(xlsxShared && xlsxShared.includes('Solve for x') && xlsxSheet1 && xlsxSheet1.includes('<row r="2">')),
    'XLSX sharedStrings.xml and sheet1.xml contain formatted question rows'
  );

  const pdfEmptyCheck = await verifyGeneratedExportIntegrity('pdf', new Uint8Array([1, 2, 3]));
  assert(pdfEmptyCheck.valid === false, 'Integrity verifier rejects invalid non-%PDF bytes');

  // 5. Custom Font Importer, SFNT family detection & IDB storage tests
  assert(extractFontExtension('ScholarMono.woff2') === 'woff2', 'Font extension parser detects .woff2');
  assert(extractFontExtension('malicious.exe') === null, 'Font extension parser rejects unsupported extensions');

  const validWoff2 = new Uint8Array(24);
  validWoff2.set([0x77, 0x4f, 0x46, 0x32], 0); // wOF2
  assert(validateFontBinarySignature(validWoff2, 'woff2').valid === true, 'Validates WOFF2 magic-byte signature');

  const bogusTtf = new Uint8Array(24);
  bogusTtf.set([0x4d, 0x5a, 0x90, 0x00], 0); // MZ PE executable header
  assert(validateFontBinarySignature(bogusTtf, 'ttf').valid === false, 'Rejects disguised executable posing as .ttf');

  // Construct minimal SFNT binary with embedded `name` table containing "Scholar Serif"
  const familyUtf16 = 'Scholar Serif';
  const nameStrBytes = new Uint8Array(familyUtf16.length * 2);
  for (let i = 0; i < familyUtf16.length; i++) {
    nameStrBytes[i * 2] = 0;
    nameStrBytes[i * 2 + 1] = familyUtf16.charCodeAt(i);
  }
  const tableDataOffset = 28;
  const headerAndRecords = 6 + 12; // name header + 1 record
  const totalSfntLen = tableDataOffset + headerAndRecords + nameStrBytes.length;
  const sfntBytes = new Uint8Array(totalSfntLen);
  const sfntView = new DataView(sfntBytes.buffer);
  sfntView.setUint32(0, 0x00010000, false); // TrueType
  sfntView.setUint16(4, 1, false); // numTables = 1
  sfntBytes.set([0x6e, 0x61, 0x6d, 0x65], 12); // 'name'
  sfntView.setUint32(20, tableDataOffset, false);
  sfntView.setUint32(24, headerAndRecords + nameStrBytes.length, false);
  sfntView.setUint16(tableDataOffset + 2, 1, false); // count = 1
  sfntView.setUint16(tableDataOffset + 4, headerAndRecords, false); // stringOffset relative to name table
  sfntView.setUint16(tableDataOffset + 6, 3, false); // platformID = 3 (Windows UTF-16BE)
  sfntView.setUint16(tableDataOffset + 12, 1, false); // nameID = 1 (Font Family)
  sfntView.setUint16(tableDataOffset + 14, nameStrBytes.length, false);
  sfntView.setUint16(tableDataOffset + 16, 0, false);
  sfntBytes.set(nameStrBytes, tableDataOffset + headerAndRecords);
  assert(
    detectFontFamilyNameFromBytes(sfntBytes, 'fallback_file.ttf') === 'Scholar Serif',
    'SFNT binary reader detects embedded Font Family name ("Scholar Serif")'
  );

  // IndexedDB fallback put/get/keys/delete in Node test environment
  await idbPut('fonts', 'test_font_1', 'data:font/woff2;base64,AAAA');
  const gotFont = await idbGet<string>('fonts', 'test_font_1');
  const fontKeys = await idbKeys('fonts');
  assert(
    gotFont === 'data:font/woff2;base64,AAAA' && fontKeys.includes('test_font_1'),
    'IDB storage stores and retrieves custom font payload safely'
  );
  await idbDelete('fonts', 'test_font_1');

  // 6. Advanced Quiz Appearance Customization tests
  const highContrastPass = checkAppearanceContrast(DEFAULT_QUIZ_APPEARANCE);
  assert(highContrastPass.aaPass === true && highContrastPass.questionRatio >= 4.5, 'Default quiz appearance passes WCAG AA contrast');

  const lowContrastFail = checkAppearanceContrast({
    ...DEFAULT_QUIZ_APPEARANCE,
    questionColorHex: '#d1d5db',
    surfaceBgHex: '#ffffff',
  });
  assert(lowContrastFail.aaPass === false && Boolean(lowContrastFail.warning), 'Flags low-contrast appearance combination below 4.5:1');

  const exportedPresetJson = exportAppearancePresetJson(BUILT_IN_APPEARANCE_PRESETS[1]);
  const reimportedPreset = importAppearancePresetJson(exportedPresetJson);
  assert(
    reimportedPreset.ok && Boolean(reimportedPreset.preset?.config.surfaceBgHex === '#faf8f3'),
    'Round-trips appearance preset JSON cleanly'
  );

  const resolvedPaper = resolveAppearanceClasses({
    ...DEFAULT_QUIZ_APPEARANCE,
    cornerStyle: 'sharp',
    choiceLayout: 'list',
    backgroundPattern: 'grid',
    useCustomColors: true,
    surfaceBgHex: '#faf8f3',
  });
  assert(
    resolvedPaper.cornerClass === 'rounded-md' &&
      resolvedPaper.choiceGridClass.includes('grid-cols-1') &&
      resolvedPaper.cardInlineStyle.backgroundColor === '#faf8f3',
    'Resolves custom corners, list layout, and surface background styling cleanly'
  );

  // 7. Quiz Templates & Share Codes tests
  assert(
    BUILT_IN_QUIZ_TEMPLATES.length === 4 &&
      BUILT_IN_QUIZ_TEMPLATES.some((t) => t.category === 'examination') &&
      BUILT_IN_QUIZ_TEMPLATES.some((t) => t.category === 'revision'),
    'Provides Examination, Classroom, Revision & Practice built-in templates'
  );

  const dupTpl = duplicateQuizTemplate(BUILT_IN_QUIZ_TEMPLATES[0]);
  assert(dupTpl.isBuiltIn === false && dupTpl.name.includes('(Copy)'), 'Duplicates template into editable custom preset');

  const shareCode = encodeTemplateShareCode(BUILT_IN_QUIZ_TEMPLATES[0]);
  assert(shareCode.startsWith('QMT1:'), 'Encodes template into compact QMT1 share code');
  const decodedTpl = decodeTemplateShareCode(shareCode);
  assert(
    decodedTpl.ok && decodedTpl.template?.answerSheetConfig.mode === 'combined',
    'Decodes QMT1 share code faithfully with full answer sheet and export settings'
  );

  // 8. Printing, Print Preview & Customizable Answer Sheets (Step 5)
  const bubbleHtml = generateAnswerSheetHtml(sampleQuiz, {
    ...DEFAULT_ANSWER_SHEET_CONFIG,
    mode: 'mcq_bubble',
    bubbleColumns: 2,
    includeSeparateMarkingGuide: true,
  });
  assert(
    bubbleHtml.includes('omr-bubble') && bubbleHtml.includes('Separate Marking Guide'),
    'Generates MCQ bubble OMR sheet with separate marking guide'
  );

  const boxHtml = generateAnswerSheetHtml(sampleQuiz, {
    ...DEFAULT_ANSWER_SHEET_CONFIG,
    mode: 'mcq_box',
  });
  assert(boxHtml.includes('omr-box'), 'Generates MCQ box layout answer sheet');

  const theoryLinedHtml = generateAnswerSheetHtml(sampleQuiz, {
    ...DEFAULT_ANSWER_SHEET_CONFIG,
    mode: 'theory_lined',
    theoryAnswerLines: 6,
  });
  assert(theoryLinedHtml.includes('theory-line'), 'Generates theory lined answer sheet');

  const theoryBoxedHtml = generateAnswerSheetHtml(sampleQuiz, {
    ...DEFAULT_ANSWER_SHEET_CONFIG,
    mode: 'theory_boxed',
  });
  assert(theoryBoxedHtml.includes('theory-box'), 'Generates theory boxed answer sheet');

  const combinedHtml = generateAnswerSheetHtml(sampleQuiz, {
    ...DEFAULT_ANSWER_SHEET_CONFIG,
    mode: 'combined',
  });
  assert(
    combinedHtml.includes('Section A — Objective Response Sheet') &&
      combinedHtml.includes('Section B — Structured'),
    'Generates combined objective + structured theory answer sheet'
  );

  const sheetPdfBytes = generateAnswerSheetPdfBytes(sampleQuiz, {
    ...DEFAULT_ANSWER_SHEET_CONFIG,
    mode: 'combined',
    includeSeparateMarkingGuide: true,
  });
  const sheetPdfSig = new TextDecoder().decode(sheetPdfBytes.slice(0, 5));
  assert(
    sheetPdfBytes.byteLength > 800 && sheetPdfSig === '%PDF-',
    'Generates valid %PDF- binary for Answer Sheet PDF export'
  );

  const sheetDocxBytes = await generateAnswerSheetDocxBytes(sampleQuiz, {
    ...DEFAULT_ANSWER_SHEET_CONFIG,
    mode: 'combined',
    includeSeparateMarkingGuide: true,
  });
  const sheetZip = await JSZip.loadAsync(sheetDocxBytes);
  const sheetDocXml = await sheetZip.file('word/document.xml')?.async('string');
  assert(
    Boolean(sheetDocXml && sheetDocXml.includes('Candidate Answer Sheet') && sheetDocXml.includes('Separate Marking Guide')),
    'Generates valid OOXML DOCX binary for Answer Sheet export'
  );

  const batchPrintHtml = generateBatchQuizPrintHtml(
    [sampleQuiz, { ...sampleQuiz, quiz_title: 'Second Batch Exam' }],
    DEFAULT_EXPORT_CONFIG,
    DEFAULT_ANSWER_SHEET_CONFIG,
    'questions_only'
  );
  assert(
    batchPrintHtml.includes('page-break-before:always') &&
      batchPrintHtml.includes('Second Batch Exam') &&
      !batchPrintHtml.includes('Verified Answer:'),
    'Generates multi-quiz batch printable HTML with page breaks and questions-only stripping'
  );

  // 9. Quiz Import Center & Validation Tests (Step 6)
  const kahootCsv = `Question - max 120 characters,Answer 1,Answer 2,Answer 3,Answer 4,Time limit,Correct answer(s)\n"What is the atomic number of Oxygen?",6,8,12,16,20,2`;
  const kahootRes = await parseQuizImportInput({ fileName: 'chem_kahoot.csv', text: kahootCsv });
  assert(
    kahootRes.success &&
      kahootRes.detectedFormat === 'kahoot_csv' &&
      kahootRes.questions[0]?.correct_answer === '8',
    'Parses Kahoot CSV and maps 1-based Correct answer(s) index to option text'
  );

  const quizletTsv = `Term\tDefinition\nMitosis\tCell division producing two identical daughter cells\nOsmosis\tDiffusion of water across a semipermeable membrane`;
  const quizletRes = await parseQuizImportInput({ fileName: 'bio_flash.tsv', text: quizletTsv });
  assert(
    quizletRes.success &&
      quizletRes.detectedFormat === 'quizlet_tsv' &&
      quizletRes.questions.length === 2 &&
      quizletRes.questions[0].correct_answer.includes('Cell division'),
    'Parses Quizlet TSV term-definition rows accurately'
  );

  const giftText = `::Kinetic Energy:: What is the kinetic energy formula? {=1/2 mv^2 ~mv ~mgh #KE depends on mass and velocity squared.}\n\n::Water Boil:: Water boils at 100 C at 1 atm. {T}`;
  const giftRes = await parseQuizImportInput({ fileName: 'physics.gift', text: giftText });
  assert(
    giftRes.success &&
      giftRes.detectedFormat === 'gift' &&
      giftRes.questions.length === 2 &&
      giftRes.questions[0].correct_answer === '1/2 mv^2' &&
      giftRes.questions[1].correct_answer === 'True',
    'Parses Moodle GIFT multiple-choice and True/False items accurately'
  );

  const aikenText = `Which blood cell carries oxygen?\nA. Platelet\nB. Red blood cell\nC. White blood cell\nD. Basophil\nANSWER: B`;
  const aikenRes = await parseQuizImportInput({ fileName: 'bio.aiken', text: aikenText });
  assert(
    aikenRes.success &&
      aikenRes.detectedFormat === 'aiken' &&
      aikenRes.questions[0].correct_answer === 'Red blood cell',
    'Parses Moodle Aiken format and maps ANSWER letter to full option'
  );

  const qtiXml = `<?xml version="1.0" encoding="UTF-8"?>
    <assessmentItem title="Algebra Check">
      <responseDeclaration identifier="RESPONSE"><correctResponse><value>choiceB</value></correctResponse></responseDeclaration>
      <itemBody><choiceInteraction><prompt>What is 7 * 6?</prompt><simpleChoice identifier="choiceA">36</simpleChoice><simpleChoice identifier="choiceB">42</simpleChoice></choiceInteraction></itemBody>
      <modalFeedback>7 multiplied by 6 equals 42.</modalFeedback>
    </assessmentItem>`;
  const qtiRes = await parseQuizImportInput({ fileName: 'qti_sample.xml', text: qtiXml });
  assert(
    qtiRes.success &&
      qtiRes.detectedFormat === 'qti_xml' &&
      qtiRes.questions[0].correct_answer === '42' &&
      qtiRes.questions[0].explanation.includes('42'),
    'Parses IMS QTI XML assessmentItem, choices, correctResponse identifier, and feedback'
  );

  // Round-trip XLSX & DOCX exports back through Quiz Import Center
  const rtXlsxArtifact = await generateQuizExportArtifact(sampleQuiz, 'xlsx', DEFAULT_EXPORT_CONFIG);
  const xlsxReimport = await parseQuizImportInput({ fileName: 'roundtrip.xlsx', bytes: rtXlsxArtifact.bytes });
  assert(
    xlsxReimport.success &&
      xlsxReimport.detectedFormat === 'xlsx' &&
      xlsxReimport.questions.length === 3 &&
      xlsxReimport.questions[0].correct_answer === '5',
    'Round-trips real OOXML XLSX workbook through JSZip importer accurately'
  );

  const rtDocxArtifact = await generateQuizExportArtifact(sampleQuiz, 'docx', DEFAULT_EXPORT_CONFIG);
  const docxReimport = await parseQuizImportInput({ fileName: 'roundtrip.docx', bytes: rtDocxArtifact.bytes });
  assert(
    docxReimport.success &&
      docxReimport.detectedFormat === 'docx' &&
      docxReimport.questions.length >= 2,
    'Round-trips real OOXML DOCX document through JSZip importer cleanly'
  );

  const rtPdfArtifact = await generateQuizExportArtifact(sampleQuiz, 'pdf', DEFAULT_EXPORT_CONFIG);
  const pdfReimport = await parseQuizImportInput({ fileName: 'roundtrip.pdf', bytes: rtPdfArtifact.bytes });
  assert(
    pdfReimport.success &&
      pdfReimport.detectedFormat === 'pdf' &&
      pdfReimport.questions.length >= 2,
    'Extracts and parses questions from exported %PDF- document via pdfjs-dist'
  );

  // CRITICAL: Missing answers must NEVER be guessed/invented silently
  const missingAnsTxt = `1. What is the boiling point of ethanol?\nA) 60 C\nB) 78.37 C\nC) 100 C\n\n2. What is the boiling point of ethanol?\nA) 60 C\nB) 78.37 C\nAnswer: B`;
  const missingRes = await parseQuizImportInput({ fileName: 'incomplete.txt', text: missingAnsTxt });
  assert(
    missingRes.success &&
      missingRes.questions[0].correct_answer === '' &&
      missingRes.validation.missingAnswerCount === 1 &&
      missingRes.validation.duplicateCount === 1 &&
      missingRes.validation.issues.some((i) => i.code === 'missing_answer'),
    'Never invents missing answers; flags missing_answer error and duplicate_question warning explicitly'
  );

  const deduped = deduplicateImportedQuestions(missingRes.questions);
  const dedupedVal = validateImportedQuestions(deduped);
  const errorReportTxt = generateImportErrorReportText(
    {
      fileName: 'incomplete.txt',
      detectedFormat: missingRes.detectedFormat,
      detectedQuestionsCount: missingRes.questions.length,
    },
    missingRes.validation.issues
  );
  assert(
    deduped.length === 1 &&
      dedupedVal.duplicateCount === 0 &&
      errorReportTxt.includes('missing_answer'),
    'Deduplicates imported questions and generates diagnostic error report text'
  );

  // 7. Offline Download Manager + Past Paper Support
  const g = globalThis as unknown as { localStorage?: Storage };
  const hadOriginalStorage = typeof g.localStorage !== 'undefined';
  const memStore = new Map<string, string>();
  if (!hadOriginalStorage) {
    g.localStorage = {
      get length() {
        return memStore.size;
      },
      clear: () => memStore.clear(),
      getItem: (k: string) => memStore.get(k) ?? null,
      key: (i: number) => Array.from(memStore.keys())[i] ?? null,
      removeItem: (k: string) => {
        memStore.delete(k);
      },
      setItem: (k: string, v: string) => {
        memStore.set(k, String(v));
      },
    };
  }

  try {
    // Save student-mode copy without answers/explanations
    const dlNoAnswers = await startOfflineDownload({
      sourceId: 'test_quiz_no_keys',
      kind: 'quiz',
      title: sampleQuiz.quiz_title,
      includeAnswers: false,
      includeExplanations: false,
      quiz: sampleQuiz,
    });
    const resolvedNoKeys = await resolveOfflineQuizForPlay(dlNoAnswers.record.id);
    assert(
      !dlNoAnswers.duplicate &&
        dlNoAnswers.record.status === 'completed' &&
        resolvedNoKeys !== null &&
        resolvedNoKeys.questions[0].correct_answer === '' &&
        resolvedNoKeys.questions[0].explanation === '',
      'Offline download strips answer keys and explanations when includeAnswers/includeExplanations are false'
    );

    // Duplicate prevention
    const dupDl = await startOfflineDownload({
      sourceId: 'test_quiz_no_keys',
      kind: 'quiz',
      title: sampleQuiz.quiz_title,
      includeAnswers: false,
      includeExplanations: false,
      quiz: sampleQuiz,
    });
    assert(
      dupDl.duplicate && dupDl.record.id === dlNoAnswers.record.id,
      'Prevents duplicate completed offline downloads with identical source, kind, and options'
    );

    // Pause -> Resume -> Cancel
    const paused = await updateDownloadStatus(dlNoAnswers.record.id, 'pause');
    const resumed = await updateDownloadStatus(dlNoAnswers.record.id, 'resume');
    const cancelled = await updateDownloadStatus(dlNoAnswers.record.id, 'cancel');
    assert(
      paused?.status === 'paused' &&
        resumed?.status === 'completed' &&
        cancelled?.status === 'cancelled',
      'Supports offline download pause, resume, and cancel transitions'
    );

    // Past paper offline save + contentHash update detection & refresh
    const ppSave = await startOfflineDownload({
      sourceId: 'waec-math-2024',
      kind: 'past_paper',
      title: 'WASSCE Math 2024',
      includeAnswers: true,
      includeExplanations: true,
      quiz: sampleQuiz,
    });
    const modifiedQuiz: QuizResponse = {
      ...sampleQuiz,
      quiz_title: 'Updated Mock v2',
    };
    const updatesChecked = checkOfflineContentUpdates([
      {
        sourceId: 'waec-math-2024',
        kind: 'past_paper',
        latestHash: computePackageContentHash({ quiz: modifiedQuiz }),
      },
    ]);
    const flagged = updatesChecked.find((r) => r.id === ppSave.record.id);
    const refreshed = await refreshOfflineDownload(ppSave.record.id, {
      title: 'WASSCE Math 2024 v2',
      quiz: modifiedQuiz,
    });
    const refreshedPayload = await loadOfflinePackPayload(ppSave.record.id);
    assert(
      ppSave.record.kind === 'past_paper' &&
        flagged?.hasUpdateAvailable === true &&
        flagged?.status === 'update_available' &&
        refreshed?.version === 2 &&
        refreshed?.hasUpdateAvailable === false &&
        refreshedPayload?.quiz?.quiz_title === 'Updated Mock v2',
      'Saves past papers offline, detects contentHash updates, and refreshes to version 2 cleanly'
    );

    await deleteOfflineDownload(dlNoAnswers.record.id);
    await deleteOfflineDownload(ppSave.record.id);
    assert(
      loadOfflineDownloads().every((d) => d.id !== ppSave.record.id),
      'Deletes offline download record and IndexedDB payload cleanly'
    );

    // 8. Personal File & Storage Manager + Workspace QoL
    const fld = createManagedFolder('WAEC Physics');
    renameManagedFolder(fld.id, 'WAEC Physics 2026');
    const f1 = registerManagedFile({
      name: 'Kinematics Pack',
      category: 'download',
      mimeType: 'application/json',
      sizeBytes: 2400,
      contentHash: 'hash_dup_1',
      folderId: fld.id,
    });
    const f2 = registerManagedFile({
      name: 'Kinematics Pack Copy',
      category: 'download',
      mimeType: 'application/json',
      sizeBytes: 2400,
      contentHash: 'hash_dup_1',
      folderId: fld.id,
    });
    renameManagedFile(f1.id, 'Kinematics Pack Renamed');

    const dupGroups = scanDuplicateManagedFiles();
    const dedupRes = deduplicateManagedFilesToTrash();
    assert(
      dupGroups.length === 1 &&
        dedupRes.movedCount === 1 &&
        dedupRes.reclaimedBytes === 2400,
      'Scans duplicate file hashes and soft-deletes older copies cleanly to Trash'
    );

    deleteManagedFolder(fld.id);
    const afterFolderDelete = loadManagedFiles().find((x) => x.id === f1.id || x.id === f2.id);
    assert(
      loadManagedFolders().every((x) => x.id !== fld.id) &&
        Boolean(afterFolderDelete) &&
        afterFolderDelete?.folderId === null,
      'Deleting a managed folder preserves contained files safely by moving them to Root'
    );

    softDeleteManagedFile(f1.id);
    restoreManagedFile(f1.id);
    const restoredFile = loadManagedFiles().find((x) => x.id === f1.id);
    const disposable = registerManagedFile({
      name: 'Disposable Export',
      category: 'export',
      mimeType: 'text/plain',
      sizeBytes: 320,
    });
    softDeleteManagedFile(disposable.id);
    const storageReport = await getStorageBreakdownReport();
    syncManagedFilesFromWorkspaceStores();
    const backupJson = buildPersonalWorkspaceExportBundle();
    const emptied = emptyTrash();
    assert(
      restoredFile?.trashedAt === null &&
        storageReport.activeCount >= 1 &&
        backupJson.includes('Quiz Me!') &&
        emptied >= 1,
      'Supports soft-delete Trash/Restore, Empty Trash, storage breakdown report, and workspace archive export'
    );

    // QoL Workspace State (recent, favorite, shortcuts, undo/redo)
    recordRecentQuiz(sampleQuiz, 'played');
    const favsAfterAdd = toggleFavoriteQuizId('preset_demo');
    const customSc = saveCustomShortcut('open_customization', 'Alt+Z');
    const resetSc = resetCustomShortcuts();
    let hist = createUndoRedoHistory(['q1']);
    hist = pushUndoRedoState(hist, ['q1', 'q2']);
    hist = pushUndoRedoState(hist, ['q1', 'q2', 'q3']);
    const afterUndo = undoState(hist);
    const afterRedo = redoState(afterUndo);
    assert(
      loadRecentQuizzes().length >= 1 &&
        loadFavoriteQuizIds().includes('preset_demo') &&
        favsAfterAdd.includes('preset_demo') &&
        customSc.some((s) => s.id === 'open_customization' && s.customKey === 'Alt+Z') &&
        resetSc.some((s) => s.id === 'open_customization' && s.customKey === 'Alt+X') &&
        loadCustomShortcuts().length >= 5 &&
        afterUndo.present.length === 2 &&
        afterRedo.present.length === 3,
      'Persists recent/favorite quizzes, custom keyboard shortcuts, and bounded undo/redo history cleanly'
    );

    moveManagedFileToFolder(f1.id, null);
  } finally {
    if (!hadOriginalStorage) {
      delete g.localStorage;
    }
  }

  return { passed, failed };
}
