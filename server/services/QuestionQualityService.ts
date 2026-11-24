import { Type } from '@google/genai';
import {
  AcademicProfile,
  DifficultyTier,
  QuestionVerificationReport,
} from '../../src/types/academicProfile';
import { Question } from '../../src/types/quiz';
import {
  buildLevelSubjectInstructionBlock,
  normalizeDifficultyTier,
  runLocalQuestionSanityChecks,
  verifyEmbeddedSimpleMath,
} from '../../src/utils/academicCalibration';
import { executeCentralGeminiCall, safeParseJsonResponse } from './AIService';

export interface QAReportSummary {
  totalChecked: number;
  verifiedCount: number;
  repairedCount: number;
  rejectedCount: number;
  aiAuditRan: boolean;
  averageQaScore: number;
}

/**
 * Runs deterministic + AI cross-check Question Quality Assurance (QA) before questions reach learners.
 * - Verifies correctness, answer keys, unambiguous single correct option, explanation support, and level alignment.
 * - Uses independent math computation to repair or reject bad quantitative keys.
 */
export async function qaAndVerifyQuizQuestions(params: {
  questions: Question[];
  academicProfile?: Partial<AcademicProfile> | null;
  difficulty?: DifficultyTier | string;
  subject?: string;
  enableDeepAudit?: boolean;
}): Promise<{ questions: Question[]; summary: QAReportSummary }> {
  const relDiff = normalizeDifficultyTier(params.difficulty);
  const inputQuestions = Array.isArray(params.questions) ? [...params.questions] : [];

  let repairedCount = 0;
  let rejectedCount = 0;
  let aiAuditRan = false;

  // Step 1: Deterministic local verification & auto-repair on mathematical/structural keys
  const locallyChecked: Question[] = [];
  const itemsNeedingAudit: Array<{ idx: number; q: Question; reasons: string[] }> = [];

  for (let i = 0; i < inputQuestions.length; i++) {
    const q = { ...inputQuestions[i] };

    // Auto-repair mathematical discrepancy when deterministic solver knows the exact numerical value
    const mathCheck = verifyEmbeddedSimpleMath(q.question, q.correct_answer);
    if (mathCheck.checked && !mathCheck.valid && mathCheck.expectedValue) {
      if (Array.isArray(q.options) && q.options.length >= 2) {
        const hasExpectedOpt = q.options.some(
          (opt) => opt.trim().toLowerCase() === mathCheck.expectedValue!.toLowerCase()
        );
        if (hasExpectedOpt) {
          q.correct_answer = mathCheck.expectedValue;
          repairedCount++;
        } else {
          // Replace the old wrong key slot inside options with expectedValue
          const oldIdx = q.options.findIndex(
            (opt) => opt.trim().toLowerCase() === String(q.correct_answer).trim().toLowerCase()
          );
          if (oldIdx >= 0) {
            const updatedOpts = [...q.options];
            updatedOpts[oldIdx] = mathCheck.expectedValue;
            q.options = updatedOpts;
            q.correct_answer = mathCheck.expectedValue;
            repairedCount++;
          }
        }
      } else {
        q.correct_answer = mathCheck.expectedValue;
        repairedCount++;
      }
    }

    // Ensure True/False questions have clean ["True", "False"] options if missing
    if (q.question_style === 'true_false' && (!Array.isArray(q.options) || q.options.length !== 2)) {
      q.options = ['True', 'False'];
      const ansLower = String(q.correct_answer || '').trim().toLowerCase();
      q.correct_answer = ansLower.startsWith('f') ? 'False' : 'True';
      repairedCount++;
    }

    // Ensure MCQ correct_answer matches an option verbatim (fix minor casing/whitespace drift)
    if (Array.isArray(q.options) && q.options.length > 0 && q.correct_answer) {
      const exactIdx = q.options.findIndex(
        (opt) => opt.trim().toLowerCase() === String(q.correct_answer).trim().toLowerCase()
      );
      if (exactIdx >= 0) {
        q.correct_answer = q.options[exactIdx];
      }
    }

    const report: QuestionVerificationReport = runLocalQuestionSanityChecks(
      q,
      inputQuestions,
      params.academicProfile
    );
    q.verification = report;
    locallyChecked.push(q);

    const needsSemanticCheck =
      !report.verified ||
      q.question_style === 'mathematical' ||
      q.question_style === 'past_paper' ||
      q.question_style === 'critical_thinking';

    if (needsSemanticCheck) {
      itemsNeedingAudit.push({
        idx: locallyChecked.length - 1,
        q,
        reasons: report.warnings,
      });
    }
  }

  // Step 2: AI Semantic Cross-Check Pass (targeted only on flagged or high-risk items for zero wasted latency)
  if (
    params.enableDeepAudit !== false &&
    process.env.GEMINI_API_KEY &&
    itemsNeedingAudit.length > 0
  ) {
    const batchToAudit = itemsNeedingAudit.slice(0, 12);

    try {
      aiAuditRan = true;
      const calBlock = buildLevelSubjectInstructionBlock(
        params.academicProfile,
        relDiff,
        params.subject
      );

      const compactPayload = batchToAudit.map(({ idx, q }) => ({
        idx,
        style: q.question_style || q.type,
        question: q.question,
        options: q.options || undefined,
        correct_answer: q.correct_answer,
        explanation: q.explanation,
      }));

      const auditPrompt = `You are a Strict Academic Quality Assurance Auditor.
${calBlock}

Inspect each candidate question below and check:
1. Is the question factually accurate and free of fabricated facts?
2. Is correct_answer strictly verified? For multiple choice, could MORE than one option be defensible?
3. Does the explanation genuinely prove correct_answer?
4. Does it align with the target academic level and relative difficulty "${relDiff}"?

Questions JSON:
${JSON.stringify(compactPayload)}

Return JSON audits array. Only mark isValid=false if fatally flawed, ambiguous (multiple valid options), wrong key, or wildly mismatched academic stage. If correct_answer needs a minor fix or clarification, provide fixedCorrectAnswer.`;

      const res = await executeCentralGeminiCall({
        profile: 'instant',
        contents: [{ role: 'user', parts: [{ text: auditPrompt }] }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              audits: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    idx: { type: Type.INTEGER },
                    isValid: { type: Type.BOOLEAN },
                    issue: { type: Type.STRING },
                    fixedCorrectAnswer: { type: Type.STRING },
                    fixedExplanation: { type: Type.STRING },
                  },
                  required: ['idx', 'isValid'],
                },
              },
            },
            required: ['audits'],
          },
        },
      });

      const parsedAudit = safeParseJsonResponse<{
        audits?: Array<{
          idx: number;
          isValid: boolean;
          issue?: string;
          fixedCorrectAnswer?: string;
          fixedExplanation?: string;
        }>;
      }>(res.text, {});

      if (Array.isArray(parsedAudit.audits)) {
        for (const item of parsedAudit.audits) {
          const target = locallyChecked[item.idx];
          if (!target) continue;
          if (!item.isValid) {
            if (item.fixedCorrectAnswer && (!Array.isArray(target.options) || target.options.includes(item.fixedCorrectAnswer))) {
              target.correct_answer = item.fixedCorrectAnswer;
              if (item.fixedExplanation) {
                target.explanation = item.fixedExplanation;
              }
              target.verification = {
                verified: true,
                mathVerified: target.verification?.mathVerified,
                qaScore: 92,
                checksPassed: [
                  ...(target.verification?.checksPassed || []),
                  'AI QA cross-check repaired answer alignment',
                ],
                warnings: [],
              };
              repairedCount++;
            } else {
              target.verification = {
                verified: false,
                mathVerified: target.verification?.mathVerified,
                qaScore: 30,
                checksPassed: target.verification?.checksPassed || [],
                warnings: [
                  ...(target.verification?.warnings || []),
                  item.issue || 'Flagged during QA cross-check',
                ],
              };
            }
          } else {
            target.verification = {
              verified: true,
              mathVerified: target.verification?.mathVerified,
              qaScore: Math.max(95, target.verification?.qaScore || 95),
              checksPassed: [
                ...(target.verification?.checksPassed || []),
                'AI semantic & ambiguity QA verified',
              ],
              warnings: [],
            };
          }
        }
      }
    } catch (err) {
      console.warn('[QuestionQualityService] Semantic QA audit skipped cleanly:', (err as Error).message);
    }
  }

  // Drop clearly broken questions if we still have remaining valid questions; otherwise keep repaired ones
  const validOnly = locallyChecked.filter((q) => (q.verification?.qaScore ?? 100) >= 50);
  const finalQuestions =
    validOnly.length > 0 ? validOnly : locallyChecked.slice(0, Math.max(1, locallyChecked.length));
  rejectedCount = locallyChecked.length - finalQuestions.length;

  finalQuestions.forEach((q, idx) => {
    q.id = idx + 1;
  });

  const verifiedCount = finalQuestions.filter((q) => q.verification?.verified).length;
  const averageQaScore =
    finalQuestions.length > 0
      ? Math.round(
          finalQuestions.reduce((acc, q) => acc + (q.verification?.qaScore ?? 85), 0) /
            finalQuestions.length
        )
      : 0;

  return {
    questions: finalQuestions,
    summary: {
      totalChecked: locallyChecked.length,
      verifiedCount,
      repairedCount,
      rejectedCount,
      aiAuditRan,
      averageQaScore,
    },
  };
}
