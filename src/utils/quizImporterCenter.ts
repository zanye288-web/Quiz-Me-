import JSZip from 'jszip';
import type { DifficultyType, PersonaType, Question, QuizResponse } from '../types/quiz';
import type {
  BatchImportJob,
  ImportFormatId,
  ImportedQuestionIssue,
  ImportValidationSummary,
} from '../types/customizationExport';
import { decodeHtmlEntities } from './documentSanitizerAndParser';

function computeBytesHash(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= b ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `fnv1a_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface ParsedImportBundle {
  success: boolean;
  detectedFormat: ImportFormatId | 'unknown';
  title: string;
  summary: string;
  difficulty: DifficultyType;
  questions: Question[];
  validation: ImportValidationSummary;
  errorMessage?: string;
  rawTextPreview?: string;
  sourceByteSize: number;
  contentHash: string;
}

export const SUPPORTED_IMPORT_EXTENSIONS = [
  'json',
  'txt',
  'md',
  'csv',
  'tsv',
  'xlsx',
  'docx',
  'doc',
  'pdf',
  'gift',
  'aiken',
  'xml',
] as const;

function stripTags(html: string): string {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanTitleFromFilename(fileName: string): string {
  const base = String(fileName || 'imported_quiz').replace(/\.[^/.]+$/, '');
  return base.replace(/[-_]+/g, ' ').trim() || 'Imported Quiz';
}

function makeDefaultQuestion(partial: Partial<Question> & { id: number; question: string }): Question {
  const opts =
    Array.isArray(partial.options) && partial.options.length > 0
      ? partial.options.map((o) => String(o).trim()).filter(Boolean)
      : null;
  const inferredType =
    partial.type ||
    (opts && opts.length > 0 ? 'multiple_choice' : 'fill_in_blank');

  return {
    id: partial.id,
    type: inferredType,
    question: partial.question.trim(),
    options: opts,
    correct_answer: String(partial.correct_answer ?? '').trim(),
    explanation: String(partial.explanation ?? '').trim(),
    gamified_feedback: partial.gamified_feedback || {
      success_quote: 'Verified mastery!',
      hint: 'Review the core concept behind this prompt.',
    },
    points: typeof partial.points === 'number' && partial.points > 0 ? partial.points : 10,
    bloom_level: partial.bloom_level || 'Understand',
    domain: partial.domain || 'Foundations',
    code_snippet: partial.code_snippet,
  };
}

/**
 * Validates imported questions strictly.
 * NEVER fabricates or guesses missing correct answers!
 */
export function validateImportedQuestions(questions: Question[]): ImportValidationSummary {
  const issues: ImportedQuestionIssue[] = [];
  const seenPrompts = new Map<string, number>();

  let duplicateCount = 0;
  let missingAnswerCount = 0;
  const errorIndices = new Set<number>();

  questions.forEach((q, idx) => {
    const prompt = String(q.question || '').trim();
    const answer = String(q.correct_answer || '').trim();
    const options = Array.isArray(q.options) ? q.options.map((o) => o.trim()).filter(Boolean) : [];

    if (!prompt) {
      errorIndices.add(idx);
      issues.push({
        questionIndex: idx,
        severity: 'error',
        code: 'empty_prompt',
        message: `Question ${idx + 1} has an empty question prompt.`,
      });
    } else {
      const normalizedKey = prompt.toLowerCase().replace(/\s+/g, ' ');
      if (seenPrompts.has(normalizedKey)) {
        duplicateCount += 1;
        issues.push({
          questionIndex: idx,
          severity: 'warning',
          code: 'duplicate_question',
          message: `Question ${idx + 1} duplicates Question ${seenPrompts.get(normalizedKey)! + 1}.`,
        });
      } else {
        seenPrompts.set(normalizedKey, idx);
      }
    }

    if (!answer) {
      errorIndices.add(idx);
      missingAnswerCount += 1;
      issues.push({
        questionIndex: idx,
        severity: 'error',
        code: 'missing_answer',
        message: `Question ${idx + 1} is missing a verified correct answer.`,
      });
    }

    if (q.type === 'multiple_choice' && options.length < 2) {
      issues.push({
        questionIndex: idx,
        severity: 'warning',
        code: 'missing_options',
        message: `Question ${idx + 1} is marked multiple-choice but has fewer than 2 answer options.`,
      });
    }

    if (
      q.type === 'multiple_choice' &&
      options.length >= 2 &&
      answer &&
      !options.some((o) => o.toLowerCase() === answer.toLowerCase())
    ) {
      issues.push({
        questionIndex: idx,
        severity: 'warning',
        code: 'formatting',
        message: `Question ${idx + 1} answer ("${answer}") does not match any of its listed choices.`,
      });
    }
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const validCount = Math.max(0, questions.length - errorIndices.size);

  return {
    totalDetected: questions.length,
    validCount,
    warningCount,
    errorCount,
    duplicateCount,
    missingAnswerCount,
    issues,
  };
}

export function deduplicateImportedQuestions(questions: Question[]): Question[] {
  const seen = new Set<string>();
  const unique: Question[] = [];
  for (const q of questions) {
    const key = q.question.trim().toLowerCase().replace(/\s+/g, ' ');
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    unique.push({ ...q, id: unique.length + 1 });
  }
  return unique;
}

export function generateImportErrorReportText(
  job: Pick<BatchImportJob, 'fileName' | 'detectedFormat' | 'detectedQuestionsCount'>,
  issues: ImportedQuestionIssue[]
): string {
  const lines: string[] = [
    'QUIZ ME! — QUIZ IMPORT VALIDATION REPORT',
    `File: ${job.fileName}`,
    `Detected Format: ${job.detectedFormat.toUpperCase()}`,
    `Questions Parsed: ${job.detectedQuestionsCount}`,
    `Total Issues: ${issues.length}`,
    '------------------------------------------------------------',
  ];

  if (issues.length === 0) {
    lines.push('No errors or warnings detected. Quiz is ready to import.');
  } else {
    issues.forEach((issue, idx) => {
      lines.push(
        `${idx + 1}. [${issue.severity.toUpperCase()}] (${issue.code}) Q${issue.questionIndex + 1}: ${issue.message}`
      );
    });
  }
  return lines.join('\n');
}

function resolveLetterOrIndexAnswer(rawAns: string, options: string[]): string {
  const ans = String(rawAns || '').trim();
  if (!ans || options.length === 0) return ans;

  // Match letter e.g. "B", "b", "Option B", "B."
  const letterMatch = ans.match(/^(?:option\s+)?([A-Fa-f])[\.\)]?$/i);
  if (letterMatch) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
    if (idx >= 0 && idx < options.length) {
      return options[idx];
    }
  }

  // Match 1-based index e.g. "2" (commonly used by Kahoot CSV)
  if (/^\d+$/.test(ans)) {
    const idx = parseInt(ans, 10) - 1;
    if (idx >= 0 && idx < options.length) {
      return options[idx];
    }
  }

  return ans;
}

// =====================================================================
// RFC4180 CSV & TSV PARSERS
// =====================================================================

function parseDelimitedRows(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function rowsToQuestions(
  rows: string[][],
  fileName: string
): {
  format: ImportFormatId;
  title: string;
  questions: Question[];
} {
  if (rows.length === 0) {
    return { format: 'csv', title: cleanTitleFromFilename(fileName), questions: [] };
  }

  const headersLower = rows[0].map((h) => h.toLowerCase().trim());

  // Check Kahoot CSV signature ("Question - max 120 characters" & "Answer 1" & "Correct answer(s)")
  const isKahoot =
    headersLower.some((h) => h.includes('answer 1')) &&
    headersLower.some((h) => h.includes('correct answer'));

  if (isKahoot) {
    const qCol = headersLower.findIndex((h) => h.includes('question'));
    const a1Col = headersLower.findIndex((h) => h.includes('answer 1'));
    const a2Col = headersLower.findIndex((h) => h.includes('answer 2'));
    const a3Col = headersLower.findIndex((h) => h.includes('answer 3'));
    const a4Col = headersLower.findIndex((h) => h.includes('answer 4'));
    const correctCol = headersLower.findIndex((h) => h.includes('correct answer'));

    const questions: Question[] = [];
    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      const prompt = (cells[qCol >= 0 ? qCol : 0] || '').trim();
      if (!prompt) continue;

      const options = [a1Col, a2Col, a3Col, a4Col]
        .filter((idx) => idx >= 0)
        .map((idx) => (cells[idx] || '').trim())
        .filter(Boolean);

      const rawCorrect = correctCol >= 0 ? (cells[correctCol] || '').trim() : '';
      // Kahoot uses 1-based indices (possibly comma-separated e.g. "2" or "1,3")
      const firstCorrectToken = rawCorrect.split(/[;,]/)[0]?.trim() || '';
      const resolvedAnswer = resolveLetterOrIndexAnswer(firstCorrectToken, options);

      questions.push(
        makeDefaultQuestion({
          id: questions.length + 1,
          question: prompt,
          type: options.length > 0 ? 'multiple_choice' : 'fill_in_blank',
          options,
          correct_answer: resolvedAnswer,
          explanation: '',
        })
      );
    }

    return {
      format: 'kahoot_csv',
      title: cleanTitleFromFilename(fileName),
      questions,
    };
  }

  // Generic header-mapped CSV / XLSX table
  const findCol = (patterns: RegExp[]) =>
    headersLower.findIndex((h) => patterns.some((p) => p.test(h)));

  const qCol = findCol([/^question$/, /^prompt$/, /^term$/, /^stem$/, /question\s*text/]);
  const ansCol = findCol([
    /^correct[\s_]*answer$/,
    /^answer$/,
    /^definition$/,
    /^key$/,
    /^solution$/,
  ]);
  const optsCol = findCol([/^options$/, /^choices$/]);
  const expCol = findCol([/^explanation$/, /^rationale$/, /^feedback$/, /^why$/]);
  const typeCol = findCol([/^type$/, /^format$/]);
  const ptsCol = findCol([/^points?$/, /^marks?$/, /^score$/]);
  const optACol = findCol([/^option[\s_]*a$/, /^choice[\s_]*a$/, /^a$/]);
  const optBCol = findCol([/^option[\s_]*b$/, /^choice[\s_]*b$/, /^b$/]);
  const optCCol = findCol([/^option[\s_]*c$/, /^choice[\s_]*c$/, /^c$/]);
  const optDCol = findCol([/^option[\s_]*d$/, /^choice[\s_]*d$/, /^d$/]);

  const hasRecognizedHeaders = qCol >= 0 || ansCol >= 0 || optsCol >= 0 || optACol >= 0;
  const startRow = hasRecognizedHeaders ? 1 : 0;
  const effQCol = qCol >= 0 ? qCol : 0;

  const questions: Question[] = [];
  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    const prompt = (row[effQCol] || '').trim();
    if (!prompt) continue;

    let options: string[] = [];
    if (optsCol >= 0 && row[optsCol]) {
      options = row[optsCol]
        .split(/\s*\|\s*|\s*;\s*|\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (optACol >= 0) {
      options = [optACol, optBCol, optCCol, optDCol]
        .filter((i) => i >= 0)
        .map((i) => (row[i] || '').trim())
        .filter(Boolean);
    }

    const rawAns =
      ansCol >= 0
        ? (row[ansCol] || '').trim()
        : !hasRecognizedHeaders && row.length >= 2
        ? (row[1] || '').trim()
        : '';

    const resolvedAns = resolveLetterOrIndexAnswer(rawAns, options);
    const explanation = expCol >= 0 ? (row[expCol] || '').trim() : '';
    const rawPts = ptsCol >= 0 ? Number(row[ptsCol]) : 10;
    const rawType = typeCol >= 0 ? (row[typeCol] || '').toLowerCase() : '';

    questions.push(
      makeDefaultQuestion({
        id: questions.length + 1,
        question: prompt,
        type:
          rawType.includes('open') || rawType.includes('theory')
            ? 'open_explanation'
            : rawType.includes('fill')
            ? 'fill_in_blank'
            : options.length > 0
            ? 'multiple_choice'
            : 'fill_in_blank',
        options: options.length > 0 ? options : null,
        correct_answer: resolvedAns,
        explanation,
        points: Number.isFinite(rawPts) && rawPts > 0 ? rawPts : 10,
      })
    );
  }

  return {
    format: 'csv',
    title: cleanTitleFromFilename(fileName),
    questions,
  };
}

function parseQuizletTsv(text: string, fileName: string): Question[] {
  const rows = parseDelimitedRows(text, '\t');
  const cleanRows = rows.filter((r) => r.length >= 2 && r[0].trim() && r[1].trim());
  if (cleanRows.length === 0) return [];

  // Skip optional header row ("Term\tDefinition")
  const firstLower = cleanRows[0].map((c) => c.toLowerCase());
  const dataRows =
    (firstLower[0] === 'term' && firstLower[1].startsWith('def')) ||
    (firstLower[0] === 'question' && firstLower[1] === 'answer')
      ? cleanRows.slice(1)
      : cleanRows;

  return dataRows.map((r, idx) =>
    makeDefaultQuestion({
      id: idx + 1,
      question: r[0].trim(),
      type: 'fill_in_blank',
      options: null,
      correct_answer: r[1].trim(),
      explanation: r[2] ? r[2].trim() : '',
    })
  );
}

// =====================================================================
// MOODLE GIFT PARSER
// =====================================================================

function parseGiftQuiz(text: string): Question[] {
  const questions: Question[] = [];
  // Strip GIFT comment lines
  const body = text
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n');

  const blocks = body
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of blocks) {
    if (block.startsWith('$CATEGORY:')) continue;

    // Optional ::Title::
    let working = block.replace(/^::[^:]*::\s*/g, '').trim();
    const braceStart = working.indexOf('{');
    const braceEnd = working.lastIndexOf('}');
    if (braceStart === -1 || braceEnd <= braceStart) {
      continue;
    }

    const stemBefore = working.slice(0, braceStart).trim();
    const stemAfter = working.slice(braceEnd + 1).trim();
    const prompt = stemAfter ? `${stemBefore} _____ ${stemAfter}`.trim() : stemBefore;
    const answerBlock = working.slice(braceStart + 1, braceEnd).trim();

    if (!prompt) continue;

    // True/False {T}, {TRUE}, {F}, {FALSE}
    if (/^(T|TRUE|F|FALSE)(?:#([^}]*))?$/i.test(answerBlock)) {
      const m = answerBlock.match(/^(T|TRUE|F|FALSE)(?:#([^}]*))?$/i)!;
      const isTrue = m[1].toUpperCase().startsWith('T');
      questions.push(
        makeDefaultQuestion({
          id: questions.length + 1,
          question: prompt,
          type: 'multiple_choice',
          options: ['True', 'False'],
          correct_answer: isTrue ? 'True' : 'False',
          explanation: m[2]?.trim() || '',
        })
      );
      continue;
    }

    // Choice / Short Answer tokens: split by = or ~
    const optionMatches = answerBlock.match(/([=~])([^=~]+)/g) || [];
    const options: string[] = [];
    let correctAnswer = '';
    const feedbackParts: string[] = [];

    for (const token of optionMatches) {
      const prefix = token[0];
      const rawItem = token.slice(1).trim();
      const [ansPart, fbPart] = rawItem.split('#');
      const cleanedOpt = (ansPart || '').replace(/^%-?\d+%?/g, '').trim();
      if (!cleanedOpt) continue;
      options.push(cleanedOpt);
      if (prefix === '=' && !correctAnswer) {
        correctAnswer = cleanedOpt;
      }
      if (fbPart && fbPart.trim()) {
        feedbackParts.push(fbPart.trim());
      }
    }

    const isShortAnswer = optionMatches.length > 0 && optionMatches.every((t) => t.startsWith('='));
    questions.push(
      makeDefaultQuestion({
        id: questions.length + 1,
        question: prompt,
        type: isShortAnswer ? 'fill_in_blank' : 'multiple_choice',
        options: isShortAnswer ? null : options,
        correct_answer: correctAnswer,
        explanation: feedbackParts.join(' '),
      })
    );
  }

  return questions;
}

// =====================================================================
// MOODLE AIKEN PARSER
// =====================================================================

function parseAikenQuiz(text: string): Question[] {
  const lines = text.split(/\r?\n/);
  const questions: Question[] = [];
  let currentPrompt: string[] = [];
  let currentOptions: Array<{ letter: string; text: string }> = [];
  let currentAnswer = '';

  const flush = () => {
    const prompt = currentPrompt.join(' ').trim();
    if (prompt && (currentOptions.length > 0 || currentAnswer)) {
      const opts = currentOptions.map((o) => o.text);
      const matchedOpt = currentOptions.find(
        (o) => o.letter.toUpperCase() === currentAnswer.toUpperCase()
      );
      questions.push(
        makeDefaultQuestion({
          id: questions.length + 1,
          question: prompt,
          type: opts.length > 0 ? 'multiple_choice' : 'fill_in_blank',
          options: opts.length > 0 ? opts : null,
          correct_answer: matchedOpt ? matchedOpt.text : currentAnswer.trim(),
        })
      );
    }
    currentPrompt = [];
    currentOptions = [];
    currentAnswer = '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const ansMatch = line.match(/^ANSWER\s*:\s*([A-Za-z0-9]+)\s*$/i);
    if (ansMatch) {
      currentAnswer = ansMatch[1].trim();
      flush();
      continue;
    }

    const optMatch = line.match(/^([A-Fa-f])[\.\)]\s+(.+)$/);
    if (optMatch && currentPrompt.length > 0) {
      currentOptions.push({ letter: optMatch[1].toUpperCase(), text: optMatch[2].trim() });
      continue;
    }

    if (currentOptions.length === 0) {
      currentPrompt.push(line);
    }
  }
  flush();

  return questions;
}

// =====================================================================
// IMS QTI XML PARSER (1.2 / 2.1)
// =====================================================================

function parseQtiXml(xml: string): { title: string; questions: Question[] } {
  const titleMatch =
    xml.match(/<assessmentItem[^>]*\btitle=["']([^"']+)["']/i) ||
    xml.match(/<assessmentTest[^>]*\btitle=["']([^"']+)["']/i) ||
    xml.match(/<assessment[^>]*\btitle=["']([^"']+)["']/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).trim() : 'QTI Assessment';

  const itemBlocks =
    xml.match(/<assessmentItem\b[\s\S]*?<\/assessmentItem>/gi) ||
    xml.match(/<item\b[\s\S]*?<\/item>/gi) ||
    [];

  const questions: Question[] = [];

  for (const block of itemBlocks) {
    // Correct identifier(s)
    const correctIds = new Set<string>();
    const qti2CorrectMatches = block.match(/<correctResponse\b[^>]*>[\s\S]*?<\/correctResponse>/gi) || [];
    for (const cm of qti2CorrectMatches) {
      const valMatches = cm.match(/<value\b[^>]*>([\s\S]*?)<\/value>/gi) || [];
      for (const vm of valMatches) {
        const inner = stripTags(vm);
        if (inner) correctIds.add(inner);
      }
    }
    const qti1VarEquals = block.match(/<varequal\b[^>]*>([\s\S]*?)<\/varequal>/gi) || [];
    for (const ve of qti1VarEquals) {
      const inner = stripTags(ve);
      if (inner) correctIds.add(inner);
    }

    // Question prompt
    const promptMatch =
      block.match(/<prompt\b[^>]*>([\s\S]*?)<\/prompt>/i) ||
      block.match(/<presentation\b[^>]*>[\s\S]*?<mattext\b[^>]*>([\s\S]*?)<\/mattext>/i) ||
      block.match(/<itemBody\b[^>]*>([\s\S]*?)(?:<choiceInteraction|<textEntryInteraction)/i);
    const prompt = promptMatch ? stripTags(promptMatch[1]) : '';
    if (!prompt) continue;

    // Choices
    const choiceMatches =
      block.match(/<simpleChoice\b[\s\S]*?<\/simpleChoice>/gi) ||
      block.match(/<response_label\b[\s\S]*?<\/response_label>/gi) ||
      [];

    const options: string[] = [];
    let resolvedAnswer = '';

    for (const ch of choiceMatches) {
      const idMatch = ch.match(/\b(?:identifier|ident)=["']([^"']+)["']/i);
      const idVal = idMatch ? idMatch[1].trim() : '';
      const choiceText = stripTags(ch);
      if (!choiceText) continue;
      options.push(choiceText);
      if (idVal && correctIds.has(idVal) && !resolvedAnswer) {
        resolvedAnswer = choiceText;
      }
    }

    // Text-entry QTI items without choices
    if (!resolvedAnswer && options.length === 0 && correctIds.size > 0) {
      resolvedAnswer = Array.from(correctIds)[0];
    }

    const fbMatch = block.match(/<modalFeedback\b[^>]*>([\s\S]*?)<\/modalFeedback>/i);
    const explanation = fbMatch ? stripTags(fbMatch[1]) : '';

    questions.push(
      makeDefaultQuestion({
        id: questions.length + 1,
        question: prompt,
        type: options.length > 0 ? 'multiple_choice' : 'fill_in_blank',
        options: options.length > 0 ? options : null,
        correct_answer: resolvedAnswer,
        explanation,
      })
    );
  }

  return { title, questions };
}

// =====================================================================
// TEXT / MARKDOWN / DOC / DOCX / PDF LINE PARSER
// =====================================================================

function parseStructuredLinesToQuiz(
  rawText: string,
  fileName: string,
  fallbackPersona: PersonaType
): { title: string; questions: Question[] } {
  const lines = rawText.split(/\r?\n/);
  const questions: Question[] = [];

  let title = cleanTitleFromFilename(fileName);
  let currentQuestionText = '';
  let currentOptions: Array<{ label: string; text: string }> = [];
  let currentAnswer = '';
  let currentExplanation = '';
  let currentHint = '';
  let currentPoints = 10;

  const flushQuestion = () => {
    if (currentQuestionText.trim()) {
      const opts = currentOptions.map((o) => o.text);
      let resolvedAnswer = currentAnswer.trim();

      if (resolvedAnswer && opts.length > 0) {
        // Resolve letter key match to option text
        const letterMatch = resolvedAnswer.match(/^(?:option\s+)?([A-Fa-f])[\.\)]?$/i);
        if (letterMatch) {
          const hit = currentOptions.find(
            (o) => o.label.toUpperCase() === letterMatch[1].toUpperCase()
          );
          if (hit) resolvedAnswer = hit.text;
          else {
            const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
            if (opts[idx]) resolvedAnswer = opts[idx];
          }
        }
      }

      // IMPORTANT: NEVER silently invent options[0] when resolvedAnswer is empty!
      questions.push(
        makeDefaultQuestion({
          id: questions.length + 1,
          type: opts.length > 0 ? 'multiple_choice' : 'fill_in_blank',
          question: currentQuestionText.trim(),
          options: opts.length > 0 ? opts : null,
          correct_answer: resolvedAnswer,
          explanation: currentExplanation.trim(),
          points: currentPoints,
          gamified_feedback: {
            success_quote: 'Verified mastery!',
            hint: currentHint.trim() || 'Review the core principle in the prompt.',
          },
        })
      );
    }

    currentQuestionText = '';
    currentOptions = [];
    currentAnswer = '';
    currentExplanation = '';
    currentHint = '';
    currentPoints = 10;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (i < 4 && /^#+\s+(.*)$/.test(line)) {
      title = line.replace(/^#+\s+/, '').trim();
      continue;
    }
    if (i < 4 && /^title[\:\s]+(.*)$/i.test(line)) {
      title = line.replace(/^title[\:\s]+/i, '').trim();
      continue;
    }

    // Question prefixes: "1.", "1)", "Q1:", "Q1.", "Question 1:", "Question 1 [2 pts]:"
    const qMatch = line.match(
      /^(?:Q\d+[\:\.\)]|Question\s*\d+(?:\s*\[[^\]]*\])?[\:\.]?|\d+[\.\)])\s*(.*)$/i
    );
    if (qMatch && qMatch[1].trim().length > 0) {
      flushQuestion();
      const ptsTag = line.match(/\[(\d+)\s*(?:pt|pts|mark|marks)\]/i);
      if (ptsTag) currentPoints = Number(ptsTag[1]) || 10;
      currentQuestionText = qMatch[1].trim();
      continue;
    }

    // Starred / marked correct option in plain text: "*B) Text" or "[x] A) Text" or "(A) Text"
    const starredOpt = line.match(/^(?:\*|✓|\[[xX]\])\s*([A-Fa-f])?[\.\)]?\s*(.+)$/);
    if (starredOpt && currentQuestionText) {
      const label = starredOpt[1]
        ? starredOpt[1].toUpperCase()
        : String.fromCharCode(65 + currentOptions.length);
      const optText = starredOpt[2].trim();
      currentOptions.push({ label, text: optText });
      if (!currentAnswer) currentAnswer = optText;
      continue;
    }

    const optMatch = line.match(/^(?:\(([A-Fa-f])\)|([A-Fa-f])[\.\)])\s+(.+)$/);
    if (optMatch && currentQuestionText) {
      const label = (optMatch[1] || optMatch[2]).toUpperCase();
      let optText = optMatch[3].trim();
      if (/\(correct\)|\[correct\]|✓$/i.test(optText)) {
        optText = optText.replace(/\s*(?:\(correct\)|\[correct\]|✓)\s*$/i, '').trim();
        if (!currentAnswer) currentAnswer = optText;
      }
      currentOptions.push({ label, text: optText });
      continue;
    }

    const ansMatch = line.match(
      /^(?:Answer|Correct(?:\s*Answer)?|Ans|Key)[\:\s\-]+(.*)$/i
    );
    if (ansMatch && currentQuestionText) {
      currentAnswer = ansMatch[1].trim();
      continue;
    }

    const expMatch = line.match(
      /^(?:Explanation|Rationale|Reason|Why|Feedback)[\:\s\-]+(.*)$/i
    );
    if (expMatch && currentQuestionText) {
      currentExplanation = expMatch[1].trim();
      continue;
    }

    const hintMatch = line.match(/^(?:Hint|Tip)[\:\s\-]+(.*)$/i);
    if (hintMatch && currentQuestionText) {
      currentHint = hintMatch[1].trim();
      continue;
    }

    if (currentQuestionText && currentOptions.length === 0 && !currentAnswer) {
      currentQuestionText += ' ' + line;
    }
  }

  flushQuestion();

  void fallbackPersona;
  return { title, questions };
}

function normalizeJsonQuestions(data: unknown, fileName: string): {
  title: string;
  summary: string;
  difficulty: DifficultyType;
  questions: Question[];
} {
  let questionsArray: any[] = [];
  let title = cleanTitleFromFilename(fileName);
  let summary = '';
  let difficulty: DifficultyType = 'Intermediate';

  if (Array.isArray(data)) {
    questionsArray = data;
  } else if (data && typeof data === 'object') {
    const obj = data as Record<string, any>;
    if (Array.isArray(obj.questions)) questionsArray = obj.questions;
    else if (Array.isArray(obj.items)) questionsArray = obj.items;
    else if (obj.quiz && Array.isArray(obj.quiz.questions)) questionsArray = obj.quiz.questions;
    else if (obj.data && Array.isArray(obj.data.questions)) questionsArray = obj.data.questions;

    if (obj.quiz_title) title = String(obj.quiz_title).trim();
    else if (obj.title) title = String(obj.title).trim();
    else if (obj.name) title = String(obj.name).trim();

    if (obj.summary) summary = String(obj.summary).trim();
    else if (obj.description) summary = String(obj.description).trim();

    if (['Beginner', 'Intermediate', 'Master'].includes(obj.difficulty)) {
      difficulty = obj.difficulty;
    }
  }

  const normalized: Question[] = [];
  questionsArray.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const prompt = String(raw.question ?? raw.prompt ?? raw.title ?? '').trim();
    const rawOptions = Array.isArray(raw.options)
      ? raw.options.map((o: any) => String(o).trim()).filter(Boolean)
      : Array.isArray(raw.choices)
      ? raw.choices.map((o: any) => String(o).trim()).filter(Boolean)
      : [];

    const rawAns = String(
      raw.correct_answer ?? raw.correctAnswer ?? raw.answer ?? raw.correct ?? ''
    ).trim();
    const resolvedAns = resolveLetterOrIndexAnswer(rawAns, rawOptions);

    normalized.push(
      makeDefaultQuestion({
        id: idx + 1,
        type: raw.type,
        question: prompt,
        options: rawOptions.length > 0 ? rawOptions : null,
        correct_answer: resolvedAns,
        explanation: String(raw.explanation ?? raw.rationale ?? raw.why ?? '').trim(),
        points: typeof raw.points === 'number' ? raw.points : 10,
        bloom_level: raw.bloom_level,
        domain: raw.domain,
        gamified_feedback: raw.gamified_feedback,
      })
    );
  });

  return { title, summary, difficulty, questions: normalized };
}

// =====================================================================
// BINARY DOCUMENT EXTRACTORS (XLSX, DOCX, DOC, PDF)
// =====================================================================

async function extractRowsFromXlsxBytes(bytes: Uint8Array): Promise<string[][]> {
  const zip = await JSZip.loadAsync(bytes);

  // 1. Load sharedStrings.xml if present
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = await ssFile.async('string');
    const siMatches = ssXml.match(/<si\b[\s\S]*?<\/si>/gi) || [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/gi) || [];
      const combined = tMatches
        .map((t) => decodeHtmlEntities(t.replace(/<[^>]+>/g, '')))
        .join('');
      sharedStrings.push(combined);
    }
  }

  // 2. Find first worksheet
  const sheetPath =
    Object.keys(zip.files)
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
      .sort()[0] || 'xl/worksheets/sheet1.xml';
  const sheetFile = zip.file(sheetPath);
  if (!sheetFile) return [];

  const sheetXml = await sheetFile.async('string');
  const rowMatches = sheetXml.match(/<row\b[\s\S]*?<\/row>/gi) || [];
  const rows: string[][] = [];

  for (const rowXml of rowMatches) {
    const cellMatches = rowXml.match(/<c\b[\s\S]*?<\/c>/gi) || [];
    const rowCells: string[] = [];

    for (const cellXml of cellMatches) {
      const refMatch = cellXml.match(/\br=["']([A-Z]+)\d+["']/i);
      const colLetters = refMatch ? refMatch[1].toUpperCase() : '';
      let colIdx = rowCells.length;
      if (colLetters) {
        colIdx = 0;
        for (let k = 0; k < colLetters.length; k++) {
          colIdx = colIdx * 26 + (colLetters.charCodeAt(k) - 64);
        }
        colIdx -= 1;
      }

      const typeMatch = cellXml.match(/\bt=["']([^"']+)["']/i);
      const cellType = typeMatch ? typeMatch[1] : '';
      let val = '';

      if (cellType === 'inlineStr') {
        const tMatch = cellXml.match(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/i);
        val = tMatch ? decodeHtmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = cellXml.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
        const rawV = vMatch ? vMatch[1].trim() : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawV, 10);
          val = Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else {
          val = decodeHtmlEntities(rawV);
        }
      }

      while (rowCells.length <= colIdx) rowCells.push('');
      rowCells[colIdx] = val.trim();
    }

    if (rowCells.some((c) => c.length > 0)) {
      rows.push(rowCells);
    }
  }

  return rows;
}

async function extractTextFromDocxBytes(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Missing word/document.xml inside DOCX archive.');
  }
  const docXml = await docFile.async('string');
  const paragraphs = docXml.match(/<w:p\b[\s\S]*?<\/w:p>/gi) || [];
  const lines = paragraphs.map((p) => {
    const tMatches = p.match(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/gi) || [];
    return tMatches
      .map((t) => decodeHtmlEntities(t.replace(/<[^>]+>/g, '')))
      .join('')
      .trim();
  });
  return lines.filter(Boolean).join('\n');
}

function extractTextFromLegacyDocBytes(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  // HTML-based .doc (Word HTML exports, including ExamWorksheetModal)
  if (/<html\b|<body\b|<w:document/i.test(utf8)) {
    return stripTags(utf8);
  }
  // RTF-based .doc
  if (utf8.trimStart().startsWith('{\\rtf')) {
    return utf8
      .replace(/\\par\b/g, '\n')
      .replace(/\\tab\b/g, '\t')
      .replace(/\\'[0-9a-f]{2}/gi, '')
      .replace(/\\[a-z]+-?\d* ?/gi, '')
      .replace(/[{}]/g, '')
      .trim();
  }
  // OLE binary Word .doc fallback: extract printable ASCII & UTF-16LE runs
  const runs = utf8.match(/[A-Za-z0-9\s.,?!:;'"()[\]/+-]{10,}/g) || [];
  return runs.join('\n').trim();
}

function extractPdfFallbackText(bytes: Uint8Array): string {
  const raw = new TextDecoder('latin1').decode(bytes);
  const lines: string[] = [];
  const literalRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = literalRegex.exec(raw)) !== null) {
    const decoded = m[1]
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\')
      .replace(/\\n/g, '\n');
    if (decoded.trim()) lines.push(decoded.trim());
  }
  return lines.join('\n');
}

async function extractTextFromPdfBytes(bytes: Uint8Array): Promise<string> {
  try {
    const pdfjsLib: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const getDocument = pdfjsLib.getDocument || pdfjsLib.default?.getDocument;
    if (!getDocument) {
      return extractPdfFallbackText(bytes);
    }

    const loadingTask = getDocument({
      data: new Uint8Array(bytes),
      useSystemFonts: true,
      isEvalSupported: false,
      disableFontFace: true,
      verbosity: 0,
    });
    const pdfDoc = await loadingTask.promise;
    const allPageLines: string[] = [];

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const items = (textContent.items || []) as Array<{ str?: string; transform?: number[] }>;
      // Group text items by approximate Y coordinate so lines stay intact
      let currentY: number | null = null;
      let lineBuf: string[] = [];
      for (const item of items) {
        const str = item.str || '';
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
        if (currentY !== null && y !== null && Math.abs(y - currentY) > 4) {
          const joined = lineBuf.join(' ').trim();
          if (joined) allPageLines.push(joined);
          lineBuf = [];
        }
        currentY = y;
        if (str.trim()) lineBuf.push(str.trim());
      }
      if (lineBuf.length > 0) {
        const joined = lineBuf.join(' ').trim();
        if (joined) allPageLines.push(joined);
      }
    }

    const result = allPageLines.join('\n').trim();
    return result || extractPdfFallbackText(bytes);
  } catch {
    return extractPdfFallbackText(bytes);
  }
}

// =====================================================================
// FORMAT DETECTION & MASTER IMPORT PARSER
// =====================================================================

export function detectImportFormat(fileName: string, textSample: string): ImportFormatId | 'unknown' {
  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
  const sample = (textSample || '').trim();

  if (ext === 'pdf' || sample.startsWith('%PDF-')) return 'pdf';
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'docx') return 'docx';
  if (ext === 'doc') return 'doc';
  if (ext === 'json' || sample.startsWith('{') || sample.startsWith('[')) return 'json';
  if (ext === 'xml' || /<(?:assessmentItem|questestinterop|assessmentTest)\b/i.test(sample)) {
    return 'qti_xml';
  }
  if (ext === 'gift' || (/::[^:]*::/.test(sample) && /\{[\s\S]*?[=~][\s\S]*?\}/.test(sample)) || (/\{[=~T][^\n}]*\}/.test(sample) && !/^ANSWER:/im.test(sample))) {
    return 'gift';
  }
  const hasNumberedQuestions = /^(?:\d+[\.\)]|Q\d+[\:\.\)]|Question\s*\d+)/im.test(sample);
  if (
    ext === 'aiken' ||
    (!hasNumberedQuestions && /^[A-F][\.\)]\s+.+/m.test(sample) && /^ANSWER:\s*[A-F]\s*$/m.test(sample))
  ) {
    return 'aiken';
  }
  if (ext === 'tsv' || (sample.includes('\t') && sample.split(/\r?\n/).filter((l) => l.includes('\t')).length >= 1)) {
    return 'quizlet_tsv';
  }
  if (ext === 'csv') {
    const firstLine = sample.split(/\r?\n/)[0]?.toLowerCase() || '';
    if (firstLine.includes('answer 1') && firstLine.includes('correct answer')) {
      return 'kahoot_csv';
    }
    return 'csv';
  }
  if (ext === 'txt' || ext === 'md' || sample.length > 0) return 'txt';
  return 'unknown';
}

export async function parseQuizImportInput(input: {
  fileName: string;
  bytes?: Uint8Array;
  text?: string;
  persona?: PersonaType;
}): Promise<ParsedImportBundle> {
  const persona: PersonaType = input.persona || 'Student';
  const fileName = input.fileName || 'imported_quiz.txt';
  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';

  const bytes =
    input.bytes || new TextEncoder().encode(String(input.text || ''));
  const textContent =
    typeof input.text === 'string'
      ? input.text
      : new TextDecoder('utf-8', { fatal: false }).decode(bytes);

  const hash = computeBytesHash(bytes);
  const detectedFormat = detectImportFormat(fileName, textContent.slice(0, 4000));

  try {
    let title = cleanTitleFromFilename(fileName);
    let summary = 'Imported assessment';
    let difficulty: DifficultyType = 'Intermediate';
    let questions: Question[] = [];
    let finalFormat: ImportFormatId | 'unknown' = detectedFormat;
    let rawTextPreview = '';

    if (ext === 'xlsx' || detectedFormat === 'xlsx') {
      finalFormat = 'xlsx';
      const rows = await extractRowsFromXlsxBytes(bytes);
      const parsed = rowsToQuestions(rows, fileName);
      title = parsed.title;
      questions = parsed.questions;
      rawTextPreview = rows.slice(0, 8).map((r) => r.join(' | ')).join('\n');
    } else if (ext === 'docx' || detectedFormat === 'docx') {
      finalFormat = 'docx';
      const extracted = await extractTextFromDocxBytes(bytes);
      rawTextPreview = extracted.slice(0, 1200);
      const parsed = parseStructuredLinesToQuiz(extracted, fileName, persona);
      title = parsed.title;
      questions = parsed.questions;
    } else if (ext === 'doc' || detectedFormat === 'doc') {
      finalFormat = 'doc';
      const extracted = extractTextFromLegacyDocBytes(bytes);
      rawTextPreview = extracted.slice(0, 1200);
      const parsed = parseStructuredLinesToQuiz(extracted, fileName, persona);
      title = parsed.title;
      questions = parsed.questions;
    } else if (ext === 'pdf' || detectedFormat === 'pdf') {
      finalFormat = 'pdf';
      const extracted = await extractTextFromPdfBytes(bytes);
      rawTextPreview = extracted.slice(0, 1200);
      const parsed = parseStructuredLinesToQuiz(extracted, fileName, persona);
      title = parsed.title;
      questions = parsed.questions;
    } else if (detectedFormat === 'json') {
      const parsedJson = JSON.parse(textContent);
      const norm = normalizeJsonQuestions(parsedJson, fileName);
      title = norm.title;
      summary = norm.summary || summary;
      difficulty = norm.difficulty;
      questions = norm.questions;
      rawTextPreview = textContent.slice(0, 1200);
    } else if (detectedFormat === 'qti_xml') {
      const parsedQti = parseQtiXml(textContent);
      title = parsedQti.title;
      questions = parsedQti.questions;
      rawTextPreview = textContent.slice(0, 1200);
    } else if (detectedFormat === 'gift') {
      questions = parseGiftQuiz(textContent);
      rawTextPreview = textContent.slice(0, 1200);
    } else if (detectedFormat === 'aiken') {
      questions = parseAikenQuiz(textContent);
      rawTextPreview = textContent.slice(0, 1200);
    } else if (detectedFormat === 'quizlet_tsv') {
      questions = parseQuizletTsv(textContent, fileName);
      rawTextPreview = textContent.slice(0, 1200);
    } else if (detectedFormat === 'kahoot_csv' || detectedFormat === 'csv') {
      const rows = parseDelimitedRows(textContent, ',');
      const parsed = rowsToQuestions(rows, fileName);
      finalFormat = parsed.format;
      title = parsed.title;
      questions = parsed.questions;
      rawTextPreview = textContent.slice(0, 1200);
    } else {
      finalFormat = 'txt';
      const parsed = parseStructuredLinesToQuiz(textContent, fileName, persona);
      title = parsed.title;
      questions = parsed.questions;
      rawTextPreview = textContent.slice(0, 1200);
    }

    if (questions.length === 0) {
      return {
        success: false,
        detectedFormat: finalFormat,
        title,
        summary,
        difficulty,
        questions: [],
        validation: validateImportedQuestions([]),
        errorMessage:
          'No quiz questions could be detected in this file. Check formatting or inspect the diagnostic guidelines.',
        rawTextPreview,
        sourceByteSize: bytes.byteLength,
        contentHash: hash,
      };
    }

    const validation = validateImportedQuestions(questions);
    return {
      success: true,
      detectedFormat: finalFormat,
      title,
      summary: summary || `Imported ${questions.length} questions (${finalFormat.toUpperCase()})`,
      difficulty,
      questions,
      validation,
      rawTextPreview,
      sourceByteSize: bytes.byteLength,
      contentHash: hash,
    };
  } catch (err: any) {
    return {
      success: false,
      detectedFormat,
      title: cleanTitleFromFilename(fileName),
      summary: '',
      difficulty: 'Intermediate',
      questions: [],
      validation: validateImportedQuestions([]),
      errorMessage: err?.message || 'Failed to parse file.',
      sourceByteSize: bytes.byteLength,
      contentHash: hash,
    };
  }
}

export function buildQuizResponseFromImport(
  bundle: {
    title: string;
    summary: string;
    difficulty: DifficultyType;
    questions: Question[];
    detectedFormat: string;
  },
  persona: PersonaType = 'Student'
): QuizResponse {
  return {
    app_name: 'Quiz Me!',
    persona,
    quiz_title: bundle.title.trim() || 'Imported Quiz',
    summary: bundle.summary.trim() || `Imported assessment (${bundle.questions.length} items)`,
    difficulty: bundle.difficulty || 'Intermediate',
    questions: bundle.questions.map((q, idx) => ({ ...q, id: idx + 1 })),
    study_guide: {
      key_takeaways: bundle.questions.slice(0, 5).map((q) => q.question),
      core_vocabulary: [],
      recommended_review: 'Review any items highlighted during verification.',
    },
    tags: ['imported', bundle.detectedFormat],
    created_at: new Date().toISOString(),
  };
}
