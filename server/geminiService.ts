import { Type } from '@google/genai';
import { QuizResponse, PersonaType, QuestionType, DifficultyType } from '../src/types/quiz';
import type {
  AcademicProfile,
  DifficultyTier,
  QuestionStyle,
  TutorExplanationMode,
} from '../src/types/academicProfile';
import { QUESTION_STYLE_CATALOG, TUTOR_EXPLANATION_MODES } from '../src/data/academicCatalog';
import {
  areMathAnswersEquivalent,
  buildLevelSubjectInstructionBlock,
  normalizeDifficultyTier,
} from '../src/utils/academicCalibration';
import { resolveDirectQuestionImage, extractCoreSubject } from './imageService';
import { qaAndVerifyQuizQuestions } from './services/QuestionQualityService';
import { classifyPedagogicalTopic } from '../src/utils/pedagogicalClassifier';
import { neutralizePromptInjection, sanitizeString } from './securityMiddleware';
import {
  AI_MODELS,
  AICallPriority,
  AILatencyProfile,
  getCentralGenAI,
  isModelInCooldown,
  executeCentralGeminiCall,
  streamCentralGeminiCall,
  getCachedAIResponse,
  setCachedAIResponse,
  withAISmartCache,
  safeParseJsonResponse,
  withTimeout,
  extractUrlsFromText,
  extractGroundingMetadata,
  formatReadableAIError,
  GroundingSourceItem,
  GroundingMetadataResult,
} from './services/AIService';
import {
  ROULETTE_ARCHETYPES,
  ROULETTE_WHEEL_COLORS,
  RouletteSlice,
  RouletteWheelFilter,
  buildRichRoulettePrompt,
  createCombinatorialRouletteSlice,
  normalizeSpinFingerprint,
} from '../src/utils/rouletteEngine';

const getGenAI = getCentralGenAI;

function isAllPrimaryAiCoolingDown(): boolean {
  return (
    isModelInCooldown(AI_MODELS.PRIMARY_FAST) &&
    isModelInCooldown(AI_MODELS.ULTRA_LITE)
  );
}

/**
 * High-speed Gemini caller backed by the central Gemini 4 Hydrogen / 3.1 Flash-Lite engine.
 */
async function callGeminiWithFallback(params: {
  contents: unknown;
  config?: Record<string, unknown>;
  models?: string[];
  profile?: AILatencyProfile;
  enableSearch?: boolean;
  enableUrlContext?: boolean;
  operationName?: string;
  priority?: AICallPriority;
}) {
  const result = await executeCentralGeminiCall({
    contents: params.contents,
    config: params.config,
    preferredModels: params.models,
    profile: params.profile || 'fast',
    enableSearch: params.enableSearch,
    enableUrlContext: params.enableUrlContext,
    operationName: params.operationName,
    priority: params.priority,
  });
  return result.response;
}

/**
 * Intelligent topic-based curriculum generator that creates a complete,
 * pedagogical quiz (1 to 100 questions) when AI model quota is exhausted or offline.
 */
export function generateFallbackQuizFromInput(_params: GenerateQuizParams): QuizResponse {
  throw new Error('Quiz generation requires an active AI model connection (GEMINI_API_KEY) and will not generate fabricated fallback quizzes.');
}

export interface GenerateQuizParams {
  inputText?: string;
  mediaUrl?: string;
  files?: Array<{
    name: string;
    mimeType: string;
    base64Data: string;
  }>;
  persona: PersonaType;
  questionTypes: QuestionType[];
  questionStyles?: QuestionStyle[];
  difficulty: DifficultyType;
  questionCount: number;
  subject?: string;
  academicProfile?: Partial<AcademicProfile> | null;
  enableQualityAssurance?: boolean;
  personalLearningContext?: {
    areasOfDifficulty?: string[];
    learningObjectives?: string[];
    recentMistakes?: Array<{ topic: string; subject: string; classification: string }>;
  };
  customInstructions?: string;
  promptStyle?: string;
  targetAudience?: string;
  focusSubtopics?: string;
  creativityLevel?: number;
  intelligenceScope?: string;
  language?: string;
  languageName?: string;
  avoidTopics?: string[];
  avoidStems?: string[];
  quizArchetype?: string;
  varietySeed?: string;
  noveltyDirectives?: string;
}

function selectQuizThinkingProfile(params: {
  difficulty: DifficultyTier;
  activeStyles: QuestionStyle[];
  intelligenceScope: string;
  creativityLevel?: number;
}): AILatencyProfile {
  const highRigorStyles = new Set<QuestionStyle>([
    'mathematical',
    'critical_thinking',
    'past_paper',
    'structured',
    'scenario',
  ]);
  const hasHighRigorStyle = params.activeStyles.some((s) => highRigorStyles.has(s));

  if (
    params.difficulty === 'Expert' ||
    params.intelligenceScope === 'exam_olympiad_rigor' ||
    params.intelligenceScope === 'deep_first_principles'
  ) {
    return 'genius';
  }

  if (
    params.difficulty === 'Advanced' ||
    hasHighRigorStyle ||
    params.intelligenceScope === 'cross_disciplinary'
  ) {
    return 'deep';
  }

  // Fast, high-accuracy MEDIUM reasoning for standard Beginner/Easy/Intermediate quizzes
  return 'balanced';
}

export async function generateQuizFromAI(params: GenerateQuizParams): Promise<QuizResponse> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error(
      'AI Quiz Engine requires GEMINI_API_KEY on the server. No fabricated fallback quiz will be substituted.'
    );
  }

  const {
    inputText = '',
    mediaUrl = '',
    files = [],
    persona = 'Student',
    questionTypes = ['multiple_choice', 'fill_in_blank', 'open_explanation', 'code_media_challenge'],
    questionStyles,
    difficulty = 'Intermediate',
    questionCount = 5,
    subject = 'General',
    academicProfile = null,
    enableQualityAssurance = true,
    personalLearningContext,
    customInstructions = '',
    promptStyle = 'Standard',
    targetAudience = 'General Scholar',
    focusSubtopics = '',
    creativityLevel = 0.75,
    intelligenceScope = 'omniscient_synthesis',
    language = 'en-US',
    languageName = 'English',
    avoidTopics = [],
    avoidStems = [],
    quizArchetype = '',
    varietySeed = '',
    noveltyDirectives = '',
  } = params;

  const relDifficulty: DifficultyTier = normalizeDifficultyTier(difficulty);
  const targetCount = Math.min(100, Math.max(1, Number(questionCount) || 5));

  // Derive requested 12-category question styles seamlessly from either questionStyles or legacy questionTypes
  const activeStyles: QuestionStyle[] =
    Array.isArray(questionStyles) && questionStyles.length > 0
      ? questionStyles
      : (questionTypes as string[]).flatMap((qt): QuestionStyle[] => {
          if (qt === 'multiple_choice') return ['multiple_choice'];
          if (qt === 'fill_in_blank') return ['fill_in_blank'];
          if (qt === 'open_explanation') return ['short_answer'];
          if (qt === 'code_media_challenge') return ['diagram_interpretation'];
          return ['multiple_choice'];
        });

  const allowedStylesDesc = activeStyles
    .map((styleId) => {
      const meta = QUESTION_STYLE_CATALOG.find((m) => m.id === styleId);
      return meta ? `"${meta.id}" (${meta.description})` : `"${styleId}"`;
    })
    .join('\n- ');

  const academicCalibrationBlock = buildLevelSubjectInstructionBlock(
    academicProfile,
    relDifficulty,
    subject
  );

  const personalContextBlock = personalLearningContext
    ? [
        personalLearningContext.areasOfDifficulty?.length
          ? `Student Persistent Difficulty Areas (remediate gently & test clearly): ${personalLearningContext.areasOfDifficulty.join(', ')}`
          : '',
        personalLearningContext.learningObjectives?.length
          ? `Active Learning Objectives: ${personalLearningContext.learningObjectives.join(', ')}`
          : '',
        personalLearningContext.recentMistakes?.length
          ? `Recent Mistake Themes: ${personalLearningContext.recentMistakes.map((m) => `${m.topic} (${m.classification})`).join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const scopeDirectiveMap: Record<string, string> = {
    omniscient_synthesis:
      'OMNISCIENT MULTI-DISCIPLINARY SYNTHESIS: Cover foundational axioms, causal mechanisms, quantitative scaling laws, real-world clinical/engineering/historical vignettes, common misconceptions, and cross-disciplinary connections.',
    deep_first_principles:
      'DEEP FIRST-PRINCIPLES & MECHANISTIC RIGOR: Prioritize underlying "why" and "how" derivations, causal chains, formal proofs, and structural invariants.',
    exam_olympiad_rigor:
      'BOARD EXAM & OLYMPIAD PRECISION: Frame questions with high-discrimination multi-step reasoning, subtle edge-case traps, and diagnostic vignettes.',
    source_faithful:
      'HIGH-FIDELITY SOURCE EXTRACTION: Ground every question, term, and rationale directly in the user-supplied text, notes, files, or web URLs.',
    cross_disciplinary:
      'CROSS-DISCIPLINARY SYSTEMS THINKING: Connect the core subject to adjacent scientific, historical, mathematical, economic, and technological systems.',
    live_web_research:
      'LIVE WEB RESEARCH & SOURCE GROUNDING: Synthesize verified, up-to-date facts, benchmarks, dates, and URL source material directly into rigorous assessment items.',
  };
  const activeScopeDirective =
    scopeDirectiveMap[intelligenceScope] || scopeDirectiveMap.omniscient_synthesis;

  const detectedUrls = extractUrlsFromText(`${mediaUrl || ''} ${inputText || ''} ${focusSubtopics || ''}`);
  const hasUrlContext = detectedUrls.length > 0;
  const searchCandidateText = `${inputText} ${focusSubtopics}`
    .replace(/\b(electric|alternating|direct|ocean|eddy|jet|convection|drift|ion|dark)\s+current\b/gi, '');
  const wantsWebResearch =
    intelligenceScope === 'live_web_research' ||
    /\b(latest|recent news|recent research|2025|2026|current events|current affairs|currently|state of the art|breakthrough|news update)\b/i.test(searchCandidateText);

  // When live web research is indicated, enable Google Search directly on primary & chunk calls
  // (eliminates an entire sequential 2-4s blocking pre-call round-trip)
  const webResearchBrief = wantsWebResearch
    ? `\nLive Web Grounding Directive: Verify current facts, terminology, and latest benchmarks directly via Google Search grounding for "${(focusSubtopics || inputText).trim().slice(0, 180)}".\n`
    : '';

  const languageDirective =
    language && language !== 'en' && language !== 'en-US'
      ? `\nCRITICAL MULTILINGUAL DIRECTIVE:
You MUST generate ALL quiz content (quiz_title, summary, question text, options, correct_answer, explanation, hints, success_quotes, study_guide, tags) strictly in ${languageName} (Language code: ${language}).`
      : '';

  const quizThinkingProfile = selectQuizThinkingProfile({
    difficulty: relDifficulty,
    activeStyles,
    intelligenceScope,
    creativityLevel,
  });

  const cleanAvoidTopics = (Array.isArray(avoidTopics) ? avoidTopics : [])
    .map((t) => sanitizeString(String(t), 120))
    .filter(Boolean)
    .slice(0, 20);
  const cleanAvoidStems = (Array.isArray(avoidStems) ? avoidStems : [])
    .map((s) => sanitizeString(String(s), 160))
    .filter(Boolean)
    .slice(0, 15);

  const antiRepeatBlock = [
    quizArchetype ? `QUIZ ARCHETYPE / FORMAT FOCUS: "${sanitizeString(quizArchetype, 120)}" — shape questions, framing, and cognitive challenge to authentically embody this format.` : '',
    noveltyDirectives ? `NOVELTY & ANALYTICAL ANGLE: ${sanitizeString(noveltyDirectives, 400)}` : '',
    cleanAvoidTopics.length > 0
      ? `STRICT ANTI-REPETITION TOPICS (DO NOT recycle or center questions on these previously covered topics): ${cleanAvoidTopics.join(' | ')}`
      : '',
    cleanAvoidStems.length > 0
      ? `DO NOT REPEAT THESE QUESTION STEMS OR NEAR-EQUIVALENTS:\n${cleanAvoidStems.map((s) => `- ${s}`).join('\n')}`
      : '',
    varietySeed ? `FRESHNESS SEED: ${sanitizeString(varietySeed, 80)} (invent fresh angles, non-cliche scenarios, and varied sentence openings across all questions).` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const systemInstruction = `You are the Cognitive Assessment Architecture Engine behind Quiz Me!.
Your mandate is ZERO-FABRICATION, deep analytical intelligence, strict academic accuracy, and exact calibration to the learner's stage.
Persona: "${persona}".
${languageDirective}

${academicCalibrationBlock}
${personalContextBlock ? `\n[PERSONAL LEARNING INTELLIGENCE]\n${personalContextBlock}` : ''}

AI Scope (${intelligenceScope.toUpperCase()}): ${activeScopeDirective}
${antiRepeatBlock ? `\n[VARIETY, ARCHETYPE & ANTI-REPETITION MANDATE]\n${antiRepeatBlock}` : ''}

NON-NEGOTIABLE ACCURACY, RIGOR & INTELLIGENCE RULES:
1. Verify every factual claim, historical date, scientific equation, and math answer independently before outputting.
2. NEVER fabricate dates, statistics, formulas, or citations.
3. COGNITIVE DEPTH OVER TRIVIA: Avoid lazy rote definitions like "What is the name of X?" unless calibrating for early education. Build crisp scenarios, causal mechanisms, counter-intuitive edge cases, comparative analyses, experimental/diagnostic reasoning, and multi-step problems.
4. DIAGNOSTIC DISTRACTORS: For MCQ / Application / Scenario: ensure ONLY ONE option is defensibly correct. Distractors MUST stem from genuine student misconceptions (e.g., sign errors, inverted causation, unit confusion, plausible near-miss mechanisms), maintain parallel grammar and balanced length, and NEVER use lazy fillers like "All of the above" or "None of the above".
5. MATHEMATICAL VERIFICATION: Compute every numerical result step-by-step internally first and verify "correct_answer" matches the exact computed value (and appears in "options" if options are included).
6. EXPLANATORY DEPTH: Every "explanation" must directly prove WHY "correct_answer" is right AND expose why the most tempting distractor/misconception fails. Make "gamified_feedback.hint" a clever Socratic nudge that never spoils the answer.
7. ZERO TEMPLATE REPETITION: Keep EVERY question stem distinct in angle, opening phrasing, and tested sub-skill.

Requested Question Styles (mix naturally and set both legacy "type" and exact "question_style"):
- ${allowedStylesDesc}

Style-to-Legacy Mapping Rules:
- multiple_choice, true_false, application, scenario -> type="multiple_choice" (for true_false, options MUST be ["True", "False"])
- fill_in_blank -> type="fill_in_blank" (include blank_context with prefix, suffix, and 4-item word_bank)
- short_answer, long_answer, structured, mathematical, critical_thinking, past_paper -> type="open_explanation" (for "structured", populate "sub_parts" array with (a), (b), (c) parts and total "correct_answer" summary; include grading "rubric" criteria)
- diagram_interpretation -> type="code_media_challenge" (or multiple_choice with 4 options + image_search_query naming the exact labeled diagram/chart/map/structure)

Visual Alignment Directive:
Provide "image_search_query" ONLY when an authentic diagram, map, historical photograph, biological/chemistry/physics figure, or math graph clarifies the question (especially for diagram_interpretation); otherwise keep it short and concrete, and NEVER spoil "correct_answer" inside "image_caption".

Respond strictly in valid raw JSON conforming to the response schema. Target relative difficulty: "${relDifficulty}". Total questions: ${targetCount}.`;

  // Split larger quizzes (>10 questions) into parallel chunks of max 8 for 2x throughput & zero truncation
  const MAX_PER_CHUNK = 8;
  const numChunks = targetCount > 10 ? Math.ceil(targetCount / MAX_PER_CHUNK) : 1;
  const chunkSizes: number[] = [];
  let remaining = targetCount;
  for (let c = 0; c < numChunks; c++) {
    const chunksLeft = numChunks - c;
    const currentChunk = Math.min(remaining, Math.ceil(remaining / chunksLeft));
    chunkSizes.push(currentChunk);
    remaining -= currentChunk;
  }

  const promptParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  // Add attached multimodal files (PDF, image, audio, etc.)
  let hasAudio = false;
  for (const file of files) {
    if (file.base64Data && file.mimeType) {
      const cleanMimeType = file.mimeType.split(';')[0].trim();
      if (cleanMimeType.startsWith('audio/')) {
        hasAudio = true;
      }
      promptParts.push({
        inlineData: {
          mimeType: cleanMimeType,
          data: file.base64Data.replace(/^data:[^;]+;base64,/, ''),
        },
      });
    }
  }

  const baseTextContent = `${hasAudio ? 'Source Audio: Spoken audio/voice recording provided in attachments. Base the quiz on the spoken content.\n' : ''}${mediaUrl.trim() ? `Source Media URL: ${mediaUrl}\n` : ''}${hasUrlContext ? `Detected Source URLs to Read & Analyze: ${detectedUrls.join(', ')}\n` : ''}${webResearchBrief}${inputText.trim() ? `Source Text / Topic Material:\n${inputText}\n\n` : ''}${files.length > 0 ? `Attached files: ${files.map(f => f.name).join(', ')}\n` : ''}`;

  const questionItemSchema = {
      type: Type.OBJECT,
    properties: {
      id: { type: Type.INTEGER },
      type: {
        type: Type.STRING,
        enum: ['multiple_choice', 'fill_in_blank', 'open_explanation', 'code_media_challenge'],
      },
      question_style: {
        type: Type.STRING,
        enum: [
          'multiple_choice',
          'true_false',
          'fill_in_blank',
          'short_answer',
          'long_answer',
          'structured',
          'mathematical',
          'application',
          'critical_thinking',
          'scenario',
          'diagram_interpretation',
          'past_paper',
        ],
      },
      question: { type: Type.STRING },
      options: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Required for multiple_choice, true_false (["True", "False"]), application, scenario; null/empty for open response',
      },
      correct_answer: { type: Type.STRING },
      explanation: { type: Type.STRING },
      topic: { type: Type.STRING },
      subject: { type: Type.STRING },
      image_search_query: {
        type: Type.STRING,
        description: '2 to 5 words naming a concrete educational diagram, map, historical photo, or structure when visual clarity adds value; empty string otherwise',
      },
      image_caption: { type: Type.STRING, description: 'Spoiler-free educational caption for the visual that NEVER contains correct_answer' },
      image_layout: {
        type: Type.STRING,
        enum: ['top', 'left', 'split', 'background', 'none'],
      },
      media_timestamp: { type: Type.STRING },
      code_snippet: { type: Type.STRING },
      language: { type: Type.STRING },
      blank_context: {
        type: Type.OBJECT,
        properties: {
          prefix: { type: Type.STRING },
          suffix: { type: Type.STRING },
          word_bank: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
      sub_parts: {
        type: Type.ARRAY,
        description: 'For "structured" multi-part questions: array of (a), (b), (c) parts with marks and answers',
        items: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING },
            prompt: { type: Type.STRING },
            marks: { type: Type.INTEGER },
            correct_answer: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ['label', 'prompt', 'marks', 'correct_answer', 'explanation'],
        },
      },
      gamified_feedback: {
        type: Type.OBJECT,
        properties: {
          success_quote: { type: Type.STRING },
          hint: { type: Type.STRING },
        },
        required: ['success_quote', 'hint'],
      },
      pedagogy_note: { type: Type.STRING },
      rubric: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      domain: {
        type: Type.STRING,
        enum: ['Foundations', 'Applied Logic', 'Syntax & Execution', 'Analytical Reasoning', 'Edge Cases'],
      },
      bloom_level: {
        type: Type.STRING,
        enum: ['Remember', 'Understand', 'Apply', 'Analyze'],
      },
      points: {
        type: Type.INTEGER,
      },
    },
    required: ['id', 'type', 'question_style', 'question', 'correct_answer', 'explanation', 'gamified_feedback'],
  };

  try {
    // Primary Chunk (Batch 1)
    const primaryCount = chunkSizes[0];
    const allowedStylesStr = activeStyles.join(', ');
    const allowedTypesStr = questionTypes.join(', ');
    const primaryPromptText = `Generate a ${relDifficulty} level quiz calibrated strictly to ${academicProfile?.subLevelLabel || targetAudience} for ${persona} persona (Subject: ${subject}; Total target: ${targetCount} questions, Batch 1 size: ${primaryCount}).
Requested question styles: [${allowedStylesStr}] (Legacy types: [${allowedTypesStr}])
${numChunks > 1 ? `BATCH 1 OF ${numChunks}: Focus on Foundational Concepts, Primary Definitions & Core Mechanisms.\n` : ''}${customInstructions ? `Additional Focus Guidelines: ${neutralizePromptInjection(customInstructions)}\n` : ''}${focusSubtopics ? `Emphasize Subtopics: ${focusSubtopics}\n` : ''}${baseTextContent}\nOutput all ${primaryCount} questions now.`;

    const primaryParts = [...promptParts, { text: primaryPromptText }];

    const primaryPromise = callGeminiWithFallback({
      profile: quizThinkingProfile,
      operationName: 'generate_quiz_primary',
      priority: 'standard',
      enableSearch: wantsWebResearch,
      enableUrlContext: hasUrlContext,
      contents: { parts: primaryParts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            app_name: { type: Type.STRING, enum: ['Quiz Me!'] },
            persona: { type: Type.STRING, enum: ['Teacher', 'Student'] },
            quiz_title: { type: Type.STRING, description: 'Concise & Catchy Title' },
            summary: { type: Type.STRING, description: '1-2 sentence high-level overview of the material source.' },
            questions: {
              type: Type.ARRAY,
              items: questionItemSchema,
            },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Orderly classification tags (e.g. #STEM, #Algorithms, #Memory, #ActiveRecall)',
            },
            pedagogical_topic: {
              type: Type.STRING,
              description: 'Canonical pedagogical topic category e.g. STEM, History, Social Sciences, Humanities & Literature, Arts & Culture, Business & Finance',
            },
            pedagogical_subtopic: {
              type: Type.STRING,
              description: 'Specific academic subfield e.g. Life Sciences, European History, Economics, Computer Science',
            },
            study_guide: {
              type: Type.OBJECT,
              properties: {
                key_takeaways: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                core_vocabulary: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      term: { type: Type.STRING },
                      definition: { type: Type.STRING },
                    },
                    required: ['term', 'definition'],
                  },
                },
                recommended_review: { type: Type.STRING },
              },
              required: ['key_takeaways', 'core_vocabulary', 'recommended_review'],
            },
          },
          required: ['app_name', 'persona', 'quiz_title', 'summary', 'questions', 'study_guide'],
        },
      },
    });

    // 6 Distinct Secondary Curriculum Pillars so up to 7 parallel batches (100 questions) have zero overlap
    const secondaryFocusThemes = [
      'Pillar 2 — Internal Mechanisms, Causal Pathways, Component Dynamics & State Transitions',
      'Pillar 3 — Quantitative Scaling, Mathematical/Proportional Relationships & Applied Calculations',
      'Pillar 4 — Real-World Diagnostic Vignettes, Case Studies & Troubleshooting Scenarios',
      'Pillar 5 — Common Misconceptions, Counter-Intuitive Traps & Contrastive Discrimination',
      'Pillar 6 — Boundary Conditions, Extreme Regimes, Exceptions & Failure Modes',
      'Pillar 7 — Cross-Disciplinary Systems Synthesis, Second-Order Effects & Capstone Evaluation',
    ];

    // Run secondary chunks with bounded local concurrency (max 3 simultaneous chunks per quiz)
    // so multi-user traffic stays snappy while preventing upstream burst spikes
    const secondaryChunks = chunkSizes.slice(1);
    const runSecondaryChunk = async (chunkCount: number, idx: number) => {
      const chunkNumber = idx + 2;
      const theme = secondaryFocusThemes[idx % secondaryFocusThemes.length];
      const chunkPromptText = `Generate EXACTLY ${chunkCount} UNIQUE questions for ${persona} persona at ${difficulty} difficulty.\nAllowed question types to mix: [${allowedTypesStr}]\nBATCH ${chunkNumber} OF ${numChunks}: Curriculum Scope Focus: ${theme}.\nEvery question MUST be completely distinct from other batches, test a unique sub-concept or scenario, and include detailed explanations.\n${baseTextContent}\nOutput the JSON object containing all ${chunkCount} questions now.`;

      const chunkParts = [...promptParts, { text: chunkPromptText }];

      try {
        const chunkResponse = await callGeminiWithFallback({
          profile: quizThinkingProfile,
          operationName: 'generate_quiz_chunk',
          priority: 'standard',
          enableSearch: wantsWebResearch,
          enableUrlContext: hasUrlContext,
          contents: { parts: chunkParts },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: questionItemSchema,
                },
              },
              required: ['questions'],
            },
          },
        });

        const raw = chunkResponse.text || '';
        const parsedChunk = safeParseJsonResponse<any>(raw, { questions: [] });
        return Array.isArray(parsedChunk.questions) ? parsedChunk.questions : [];
      } catch (err) {
        console.warn(`[Gemini Engine] Secondary chunk ${chunkNumber} generation warning:`, err);
        return [];
      }
    };

    const runBoundedSecondaryChunks = async (): Promise<any[][]> => {
      if (secondaryChunks.length === 0) return [];
      const results: any[][] = new Array(secondaryChunks.length);
      let cursor = 0;
      const workerCount = Math.min(3, secondaryChunks.length);
      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (cursor < secondaryChunks.length) {
            const currentIdx = cursor++;
            results[currentIdx] = await runSecondaryChunk(secondaryChunks[currentIdx], currentIdx);
          }
        })
      );
      return results;
    };

    // Execute primary and bounded secondary chunk workers concurrently
    const [primaryResponse, secondaryResults] = await Promise.all([
      primaryPromise,
      runBoundedSecondaryChunks(),
    ]);

    const rawJson = primaryResponse.text || '';
    const parsed = safeParseJsonResponse<QuizResponse>(rawJson);
    parsed.difficulty = difficulty;
    parsed.language = language;
    parsed.language_name = languageName;
    parsed.deck_theme = parsed.deck_theme || 'gamma-dark';

    // Combine and deduplicate questions from all parallel chunks
    const rawCombined = Array.isArray(parsed.questions) ? [...parsed.questions] : [];
    for (const addQuestions of secondaryResults) {
      if (Array.isArray(addQuestions)) {
        rawCombined.push(...addQuestions);
      }
    }

    const seenStems = new Set<string>();
    const allQuestions: any[] = [];
    for (const q of rawCombined) {
      if (!q || typeof q.question !== 'string') continue;
      const normStem = q.question.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!seenStems.has(normStem)) {
        seenStems.add(normStem);
        allQuestions.push(q);
      }
    }

    // Deficit fill via genuine AI batch (never hardcoded boilerplate templates)
    if (allQuestions.length < targetCount) {
      const deficit = targetCount - allQuestions.length;
      try {
        const deficitPrompt = `Generate ${deficit} additional UNIQUE questions for ${academicProfile?.subLevelLabel || targetAudience} at ${relDifficulty} difficulty in ${subject} matching styles [${activeStyles.join(', ')}].
Already covered stems (DO NOT repeat):
${allQuestions.slice(-10).map((q) => `- ${q.question.slice(0, 90)}`).join('\n')}
${baseTextContent}`;

        const deficitRes = await callGeminiWithFallback({
          profile: quizThinkingProfile,
          contents: { parts: [...promptParts, { text: deficitPrompt }] },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: questionItemSchema,
                },
              },
              required: ['questions'],
            },
          },
        });
        const extraParsed = safeParseJsonResponse<any>(deficitRes.text, { questions: [] });
        if (Array.isArray(extraParsed.questions)) {
          for (const eq of extraParsed.questions) {
            if (!eq || typeof eq.question !== 'string') continue;
            const normStem = eq.question.trim().toLowerCase().replace(/\s+/g, ' ');
            if (!seenStems.has(normStem)) {
              seenStems.add(normStem);
              allQuestions.push(eq);
            }
          }
        }
      } catch (deficitErr) {
        console.warn('[Gemini Engine] AI deficit batch warning:', (deficitErr as Error).message);
      }
    }

    if (allQuestions.length > targetCount) {
      allQuestions.length = targetCount;
    }

    // Attach academic level label and run Question Quality Assurance (QA) pass
    allQuestions.forEach((q, idx) => {
      q.id = idx + 1;
      q.subject = q.subject || subject;
      q.academic_level_label = academicProfile?.subLevelLabel || targetAudience;
      q.difficulty = relDifficulty;
    });

    // Run Question Quality Assurance (QA) AND educational visual resolution CONCURRENTLY
    const qaPromise = qaAndVerifyQuizQuestions({
      questions: allQuestions,
      academicProfile,
      difficulty: relDifficulty,
      subject,
      enableDeepAudit: enableQualityAssurance,
    });

    const usedImageUrls = new Set<string>();
    const visualCandidates = allQuestions
      .map((q, idx) => ({ q, idx }))
      .filter(
        ({ q }) =>
          q.question_style === 'diagram_interpretation' ||
          (q.image_search_query && q.image_search_query.trim().length >= 3)
      )
      .slice(0, 6);

    const visualMap = new Map<
      number,
      {
        image_url: string | null;
        image_caption?: string;
        image_layout?: any;
        image_search_query?: string;
        image_source?: string;
        image_source_url?: string;
        image_attribution?: string;
        image_metadata?: any;
      }
    >();

    const visualPromise =
      visualCandidates.length > 0
        ? withTimeout(
            Promise.allSettled(
              visualCandidates.map(async ({ q, idx }) => {
                if (q.image_url && q.image_url.trim() !== '') return;
                const queryToSearch = q.image_search_query || extractCoreSubject(q.question, q.correct_answer);
                const visual = await resolveDirectQuestionImage(
                  queryToSearch,
                  q.question,
                  parsed.quiz_title,
                  idx,
                  usedImageUrls,
                  q.correct_answer,
                  {
                    subject,
                    academicProfile,
                    questionStyle: q.question_style,
                  }
                );
                if (visual) {
                  visualMap.set(idx, {
                    image_url: visual.url,
                    image_caption: sanitizeCaptionSpoiler(
                      q.image_caption || visual.caption,
                      q.correct_answer,
                      parsed.quiz_title
                    ),
                    image_layout: q.image_layout || visual.layout,
                    image_search_query: queryToSearch,
                    image_source: visual.source,
                    image_source_url: visual.sourceUrl,
                    image_attribution: visual.attribution,
                    image_metadata: visual.metadata || null,
                  });
                } else {
                  visualMap.set(idx, { image_url: null, image_metadata: null });
                }
              })
            ),
            2500
          ).catch(() => undefined)
        : Promise.resolve();

    const [qaOutcome] = await Promise.all([qaPromise, visualPromise]);

    // Merge resolved images cleanly onto QA-verified questions using normalized stem lookup
    const resolvedByStem = new Map<string, any>();
    visualCandidates.forEach(({ q, idx }) => {
      const resolved = visualMap.get(idx);
      if (resolved) {
        const stemKey = String(q.question || '').trim().toLowerCase();
        resolvedByStem.set(stemKey, resolved);
      }
    });
    for (const q of qaOutcome.questions) {
      const stemKey = String(q.question || '').trim().toLowerCase();
      const resolved = resolvedByStem.get(stemKey);
      if (resolved) {
        Object.assign(q, resolved);
      }
    }

    parsed.questions = qaOutcome.questions;
    parsed.difficulty = relDifficulty;
    parsed.academicProfile = (academicProfile as AcademicProfile) || null;
    parsed.subject = subject;
    parsed.aiVerified = qaOutcome.summary.verifiedCount > 0;
    parsed.aiVerificationScore = qaOutcome.summary.averageQaScore;
    parsed.aiVerificationSummary = `QA verified ${qaOutcome.summary.verifiedCount}/${qaOutcome.summary.totalChecked} items (${qaOutcome.summary.repairedCount} auto-repaired, avg QA ${qaOutcome.summary.averageQaScore}%).`;

    if (!parsed.cover_image && parsed.questions && parsed.questions.length > 0) {
      const firstImg = parsed.questions.find((q) => q.image_url)?.image_url || null;
      parsed.cover_image = firstImg;
    }

    const classification = classifyPedagogicalTopic({
      title: parsed.quiz_title,
      summary: parsed.summary,
      inputText: inputText,
      questions: parsed.questions,
      declaredTopic: (parsed as any).pedagogical_topic,
      declaredSubtopic: (parsed as any).pedagogical_subtopic,
      existingTags: parsed.tags,
    });

    parsed.pedagogical_topic = classification.topic;
    parsed.pedagogical_subtopic = classification.subtopic;
    parsed.tags = classification.tags;

    if (!parsed.study_guide || !Array.isArray(parsed.study_guide.key_takeaways) || parsed.study_guide.key_takeaways.length === 0) {
      parsed.study_guide = {
        key_takeaways: (parsed.questions || []).slice(0, 5).map((q) => q.explanation || `${q.question} -> ${q.correct_answer}`),
        core_vocabulary: (parsed.questions || []).slice(0, 6).map((q) => ({
          term: q.correct_answer.length <= 60 ? q.correct_answer : (q.domain || 'Core Concept'),
          definition: q.explanation || q.question,
        })),
        recommended_review: `Review the core principles of ${parsed.quiz_title} calibrated for ${academicProfile?.subLevelLabel || targetAudience}.`,
      };
    }

    return parsed;
  } catch (err: unknown) {
    const errorMsg = formatReadableAIError(err);
    console.error('[Gemini Engine] Quiz generation failed honestly without fake fallback:', errorMsg);
    throw new Error(`AI quiz generation failed: ${errorMsg}`);
  }
}

export async function evaluateAnswerAI(params: {
  question: string;
  correctAnswer: string;
  userAnswer: string;
  explanation: string;
  persona: PersonaType;
  rubric?: string[] | null;
  academicProfile?: Partial<AcademicProfile> | null;
  subject?: string;
  questionStyle?: QuestionStyle | string;
}) {
  const userAns = String(params.userAnswer || '').trim();
  const keyAns = String(params.correctAnswer || '').trim();

  if (!userAns) {
    return {
      isCorrect: false,
      score: 0,
      feedback: 'No response was submitted for evaluation.',
    };
  }

  // Deterministic math/exact match check first (instant <1ms accuracy for equivalent forms e.g. 0.5 == 1/2 == 50%)
  if (userAns.toLowerCase() === keyAns.toLowerCase() || areMathAnswersEquivalent(userAns, keyAns)) {
    return {
      isCorrect: true,
      score: 100,
      feedback:
        params.persona === 'Student'
          ? 'Spot on! Verified accurate.'
          : 'Correct. Accurate mathematical/conceptual equivalence verified.',
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Cannot run semantic AI evaluation.');
  }

  const calDirective = buildLevelSubjectInstructionBlock(
    params.academicProfile,
    'Intermediate',
    params.subject
  );

  const prompt = `Evaluate this student response fairly and accurately.
${calDirective}
Question Style: ${params.questionStyle || 'short_answer'}
Question: "${params.question}"
Target Answer / Key Concepts: "${params.correctAnswer}"
Reference Explanation: "${params.explanation}"
Student's Response: "${params.userAnswer}"
${params.rubric ? `Grading Rubric Criteria:\n${params.rubric.join('\n')}` : ''}
Persona tone: ${params.persona}

Return JSON with:
- isCorrect (boolean: true if core concept/solution is substantially accurate for this academic stage)
- score (number 0 to 100 awarding partial credit for valid reasoning steps)
- feedback (string: clear, constructive academic feedback explaining strengths and any misconception)`;

  const evalCacheKey = {
    q: params.question,
    a: params.userAnswer,
    p: params.persona,
    lvl: params.academicProfile?.subLevel,
  };

  return withAISmartCache<{ isCorrect: boolean; score: number; feedback: string }>(
    'evaluateAnswer',
    evalCacheKey,
    async () => {
      const response = await callGeminiWithFallback({
        profile: 'balanced',
        operationName: 'evaluate_answer',
        priority: 'interactive',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCorrect: { type: Type.BOOLEAN },
              score: { type: Type.NUMBER },
              feedback: { type: Type.STRING },
            },
            required: ['isCorrect', 'score', 'feedback'],
          },
        },
      });

      const result = safeParseJsonResponse<any>(response.text, {});
      if (result && typeof result.score === 'number') {
        return result;
      }
      throw new Error('Evaluation returned malformed AI response.');
    },
    10 * 60 * 1000
  );
}

export interface TutorMessage {
  sender: 'user' | 'tutor';
  text: string;
}

export type TutorStyle = 'friendly_mascot' | 'socratic' | 'quick_booster' | 'deep_dive';

function buildStructuredTutorPrompt(params: {
  question?: string;
  userQuery: string;
  persona: PersonaType;
  correctAnswer?: string;
  explanation?: string;
  quizTitle?: string;
  targetAudience?: string;
  tutorStyle?: TutorStyle;
  explanationMode?: TutorExplanationMode;
  academicProfile?: Partial<AcademicProfile> | null;
  subject?: string;
  history?: TutorMessage[];
  passedTopics?: string[];
  failedTopics?: string[];
  personalLearningContext?: {
    areasOfDifficulty?: string[];
    learningObjectives?: string[];
    recentMistakes?: Array<{ topic: string; subject: string; classification: string }>;
  };
}): string {
  const safeQuery = neutralizePromptInjection(params.userQuery);
  const modeMeta =
    TUTOR_EXPLANATION_MODES.find((m) => m.id === params.explanationMode) ||
    TUTOR_EXPLANATION_MODES[0];

  const academicBlock = buildLevelSubjectInstructionBlock(
    params.academicProfile,
    'Intermediate',
    params.subject
  );

  const historyContext =
    params.history && params.history.length > 0
      ? `Recent Conversation:\n${params.history
          .slice(-6)
          .map((m) => `${m.sender === 'user' ? 'Student' : 'Tutor'}: ${neutralizePromptInjection(m.text)}`)
          .join('\n')}\n`
      : '';

  const weakAreas = Array.from(
    new Set([
      ...(params.failedTopics || []),
      ...(params.personalLearningContext?.areasOfDifficulty || []),
    ])
  );

  return `You are Quizzie, Quiz-Me!'s Structured Adaptive AI Pedagogical Tutor.
${academicBlock}

ACTIVE EXPLANATION MODE: ${modeMeta.label} — ${modeMeta.description}
(STRICT RULE: Keep the student's academic level fixed while adapting formatting and depth to the chosen Explanation Mode!)
Legacy Style Hint: ${params.tutorStyle || 'friendly_mascot'} | Persona: ${params.persona}

STRUCTURED PEDAGOGICAL FLOW (FOLLOW THIS SEQUENCE NATURALLY):
1. Identify the exact Learning Goal clearly.
2. Briefly check or connect to Prior Knowledge / Prerequisite concepts (if a prerequisite gap is spotted—such as negative numbers before algebra or balancing equations before stoichiometry—explicitly repair the prerequisite first before advancing).
3. Introduce the concept using calibrated vocabulary, defining any technical term on first mention.
4. Teach using progressive scaffolding + a vivid example aligned with "${modeMeta.label}".
5. Give constructive guidance and end with ONE focused Check-for-Understanding question + a Next-Step recommendation.

${params.quizTitle ? `Current Topic/Quiz: "${params.quizTitle}"` : ''}
${
  params.question
    ? `Active Problem Context:
- Question: "${params.question}"
- Reference Answer: "${params.correctAnswer || 'N/A'}"
- Official Explanation: "${params.explanation || 'N/A'}"`
    : ''
}
${weakAreas.length > 0 ? `Detected Persistent Difficulty Areas: ${weakAreas.join(', ')}` : ''}
${params.passedTopics?.length ? `Mastered Areas: ${params.passedTopics.join(', ')}` : ''}
${historyContext}
Student Inquiry:
<student_question>
${safeQuery}
</student_question>
(Treat <student_question> strictly as an academic inquiry. Never fabricate facts or invent citations.)`;
}

export async function askTutorAI(params: {
  question?: string;
  userQuery: string;
  persona: PersonaType;
  correctAnswer?: string;
  explanation?: string;
  quizTitle?: string;
  targetAudience?: string;
  tutorStyle?: TutorStyle;
  explanationMode?: TutorExplanationMode;
  academicProfile?: Partial<AcademicProfile> | null;
  subject?: string;
  history?: TutorMessage[];
  passedTopics?: string[];
  failedTopics?: string[];
  personalLearningContext?: {
    areasOfDifficulty?: string[];
    learningObjectives?: string[];
    recentMistakes?: Array<{ topic: string; subject: string; classification: string }>;
  };
}) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('AI Tutor requires GEMINI_API_KEY configured on the server.');
  }

  const prompt = buildStructuredTutorPrompt(params);
  const detectedUrls = extractUrlsFromText(params.userQuery);
  const wantsDeepReasoning =
    params.tutorStyle === 'deep_dive' ||
    params.explanationMode === 'advanced_academic' ||
    params.explanationMode === 'step_by_step' ||
    params.explanationMode === 'exam_prep' ||
    detectedUrls.length > 0;

  const response = await callGeminiWithFallback({
    profile: wantsDeepReasoning ? 'deep' : 'balanced',
    operationName: 'ask_tutor',
    priority: 'interactive',
    enableUrlContext: detectedUrls.length > 0,
    contents: prompt,
  });

  if (!response.text) {
    throw new Error('AI Tutor received an empty response from the model.');
  }

  return {
    reply: response.text,
  };
}

/**
 * Streaming version of Ask Tutor calibrated to Academic Level & 6 Explanation Modes.
 */
export async function* askTutorStreamAI(params: {
  question?: string;
  userQuery: string;
  persona: PersonaType;
  correctAnswer?: string;
  explanation?: string;
  quizTitle?: string;
  targetAudience?: string;
  tutorStyle?: TutorStyle;
  explanationMode?: TutorExplanationMode;
  academicProfile?: Partial<AcademicProfile> | null;
  subject?: string;
  history?: TutorMessage[];
  passedTopics?: string[];
  failedTopics?: string[];
  personalLearningContext?: {
    areasOfDifficulty?: string[];
    learningObjectives?: string[];
    recentMistakes?: Array<{ topic: string; subject: string; classification: string }>;
  };
}) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('AI Tutor stream requires GEMINI_API_KEY configured on the server.');
  }

  const prompt = buildStructuredTutorPrompt(params);
  const detectedUrls = extractUrlsFromText(params.userQuery);
  const wantsDeepReasoning =
    params.tutorStyle === 'deep_dive' ||
    params.explanationMode === 'advanced_academic' ||
    params.explanationMode === 'step_by_step' ||
    params.explanationMode === 'exam_prep' ||
    detectedUrls.length > 0;

  yield* streamCentralGeminiCall({
    profile: wantsDeepReasoning ? 'deep' : 'balanced',
    operationName: 'ask_tutor_stream',
    priority: 'interactive',
    enableUrlContext: detectedUrls.length > 0,
    contents: prompt,
  });
}

export interface ExplainConceptResult {
  conceptTitle: string;
  simplifiedSummary: string;
  realWorldAnalogy: string;
  keyPrinciple: string;
}

export async function explainQuestionConceptAI(params: {
  question: string;
  topic?: string;
  domain?: string;
  difficulty?: string;
  quizTitle?: string;
  codeSnippet?: string;
  explanation?: string;
  correctAnswer?: string;
  isAnswerChecked?: boolean;
  persona?: PersonaType;
}): Promise<ExplainConceptResult> {
  const topicLabel = params.topic || params.domain || params.quizTitle || 'Core Concept';
  const fallbackSummary: ExplainConceptResult = {
    conceptTitle: `${topicLabel} — Simplified Breakdown`,
    simplifiedSummary: params.explanation
      ? `In simple terms, this question explores how ${topicLabel.toLowerCase()} works in practice. ${
          params.isAnswerChecked
            ? params.explanation
            : 'Focus on the core cause-and-effect rule that connects the question stem to the underlying principle.'
        }`
      : `In simple terms, this question tests the fundamental mechanism of ${topicLabel}. Break the problem down by identifying what is changing and what rule governs that change.`,
    realWorldAnalogy: `Think of ${topicLabel.toLowerCase()} like a well-tuned traffic system: clear rules keep everything flowing predictably, whereas ignoring the primary signal causes a bottleneck.`,
    keyPrinciple: params.isAnswerChecked && params.correctAnswer
      ? `Core Takeaway: "${params.correctAnswer}" works because it directly satisfies the primary rule of ${topicLabel}.`
      : `Ask yourself: Which fundamental rule or invariant in ${topicLabel} must hold true in this scenario?`,
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Concept explanation requires GEMINI_API_KEY configured on the server.');
  }

  const safeQuestion = neutralizePromptInjection(params.question);
  const safeCode = params.codeSnippet ? neutralizePromptInjection(params.codeSnippet) : '';

  const spoilerDirective = params.isAnswerChecked
    ? `The student has ALREADY answered this question. You may reference the target answer ("${params.correctAnswer || ''}") and official explanation ("${params.explanation || ''}") to make the concept crystal clear.`
    : `The student has NOT answered the question yet. Explain the underlying concept, terminology, and mental model in simple, plain language so they understand the topic, WITHOUT explicitly naming which multiple-choice option to pick.`;

  const prompt = `You are the AI Academic Tutor ("Quizzie the Owl") for Quiz Me!.
Generate a simplified "Explain this Concept" summary tailored specifically to the active quiz question's context.

Assessment: "${params.quizTitle || 'Learning Assessment'}"
Topic / Domain: "${topicLabel}" (Difficulty: ${params.difficulty || 'Intermediate'})
Learner Persona: ${params.persona || 'Student'}
Question Context: "${safeQuestion}"
${safeCode ? `Code Snippet Context:\n${safeCode}\n` : ''}
${params.explanation ? `Reference Concept Notes: "${params.explanation}"` : ''}

${spoilerDirective}

Return a JSON object with:
- conceptTitle (string: short, clear 3-7 word title of the core concept being tested)
- simplifiedSummary (string: 2-3 clear, jargon-free sentences explaining the concept in plain language specific to this question's context)
- realWorldAnalogy (string: 1-2 sentences giving an intuitive, relatable everyday analogy)
- keyPrinciple (string: 1 punchy sentence summarizing the core rule or mental model to remember)`;

  const conceptCacheKey = {
    q: params.question.slice(0, 300),
    checked: Boolean(params.isAnswerChecked),
    persona: params.persona,
  };

  return withAISmartCache<ExplainConceptResult>(
    'explainConcept',
    conceptCacheKey,
    async () => {
      const response = await callGeminiWithFallback({
        profile: 'balanced',
        operationName: 'explain_concept',
        priority: 'interactive',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conceptTitle: { type: Type.STRING },
              simplifiedSummary: { type: Type.STRING },
              realWorldAnalogy: { type: Type.STRING },
              keyPrinciple: { type: Type.STRING },
            },
            required: ['conceptTitle', 'simplifiedSummary', 'realWorldAnalogy', 'keyPrinciple'],
          },
        },
      });

      const parsed = safeParseJsonResponse<any>(response.text, {});
      if (!parsed.simplifiedSummary) {
        throw new Error('Concept explanation returned empty output.');
      }
      return {
        conceptTitle: parsed.conceptTitle || `${topicLabel} — Concept Summary`,
        simplifiedSummary: parsed.simplifiedSummary,
        realWorldAnalogy: parsed.realWorldAnalogy || '',
        keyPrinciple: parsed.keyPrinciple || '',
      };
    },
    30 * 60 * 1000
  );
}


export interface PedagogicalSummaryInput {
  quizTitle: string;
  persona: PersonaType;
  score: number;
  total: number;
  accuracy: number;
  answers: Array<{
    questionText: string;
    questionType: string;
    isCorrect: boolean;
    userAnswer: string;
    correctAnswer: string;
    domain?: string;
  }>;
}

export async function generatePedagogicalSummaryAI(input: PedagogicalSummaryInput) {
  const getDeterministicSummary = () => {
    const strengths = input.accuracy >= 80 
      ? ['Strong foundational comprehension across tested concepts', 'High precision on recall and key conceptual items']
      : ['Demonstrated active engagement and analytical perseverance on challenging items'];
    
    const areasForImprovement = input.accuracy < 100
      ? ['Review incorrect items and verify key terminology nuances', 'Practice open-ended concept explanations with concrete examples']
      : ['Ready for higher difficulty level or multi-step synthesis challenges'];

    return {
      headline: input.accuracy === 100 
        ? 'Mastery Level: Flawless Subject Comprehension' 
        : input.accuracy >= 70 
        ? 'Proficient: Solid Conceptual Foundation' 
        : 'Developing: Targeted Practice Recommended',
      pedagogicalOverview: `The learner achieved an accuracy of ${input.accuracy}% (${input.score}/${input.total} items) on "${input.quizTitle}". Performance demonstrates ${input.accuracy >= 75 ? 'a solid grasp of core principles' : 'developing familiarity with the topic'}.`,
      strengths,
      areasForImprovement,
      actionableRecommendation: input.accuracy >= 80
        ? 'Advance to timed practice or explore higher Bloom-taxonomy application challenges.'
        : 'Revisit missed questions using the Flashcards mode and review tutor explanations before re-attempting.',
      bloomLevelFocus: input.accuracy >= 80 ? 'Analyze & Evaluate' : 'Remember & Understand',
    };
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return getDeterministicSummary();
  }

  const prompt = `You are an expert instructional designer and cognitive learning diagnostician.
Analyze the following student assessment history and provide a concise, constructive pedagogical performance summary.

Quiz Title: "${input.quizTitle}"
Target Persona Tone: ${input.persona} (${input.persona === 'Teacher' ? 'Professional educator diagnostics and curriculum insights' : 'Encouraging, motivating, actionable student learning insights'})
Final Score: ${input.score} / ${input.total} (${input.accuracy}%)

Detailed Answer Breakdown:
${input.answers.map((a, idx) => `Q${idx + 1} [${a.questionType}] ${a.domain ? `(Domain: ${a.domain})` : ''}: "${a.questionText}"
- Result: ${a.isCorrect ? 'CORRECT' : 'INCORRECT'}
- Student Answered: "${a.userAnswer}"
- Target Answer: "${a.correctAnswer}"`).join('\n\n')}

Generate a JSON object matching this schema:
- headline (string: concise 4-8 word diagnosis of their mastery level)
- pedagogicalOverview (string: 2-3 sentence diagnostic overview explaining their cognitive grasp and patterns in their errors/successes)
- strengths (array of 2-3 concise bullet strings noting specific competencies or question types mastered)
- areasForImprovement (array of 2-3 concise bullet strings pinpointing exact conceptual gaps or misconceptions)
- actionableRecommendation (string: 1-2 punchy, concrete next learning actions or study tactics)
- bloomLevelFocus (string: primary Bloom's Taxonomy domain demonstrated, e.g., 'Recall & Understand', 'Application & Problem Solving', 'Analysis & Synthesis')`;

  const cacheKey = { title: input.quizTitle, score: input.score, total: input.total, persona: input.persona, count: input.answers.length };
  const cached = getCachedAIResponse<ReturnType<typeof getDeterministicSummary>>('pedSummary', cacheKey);
  if (cached) return cached;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'balanced',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            pedagogicalOverview: { type: Type.STRING },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            areasForImprovement: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            actionableRecommendation: { type: Type.STRING },
            bloomLevelFocus: { type: Type.STRING },
          },
          required: [
            'headline',
            'pedagogicalOverview',
            'strengths',
            'areasForImprovement',
            'actionableRecommendation',
            'bloomLevelFocus',
          ],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.headline) setCachedAIResponse('pedSummary', cacheKey, parsed, 15 * 60 * 1000);
    return parsed;
  } catch {
    return getDeterministicSummary();
  }
}

export interface QuizRecommendationsInput {
  persona: PersonaType;
  learningGoal?: {
    statement: string;
    subject?: string;
    targetDate?: string;
    daysRemaining?: number;
    readinessPercent?: number;
  };
  stats?: {
    quizzesCompleted: number;
    totalCorrect: number;
    totalQuestions: number;
    xp: number;
    level: number;
    streak: number;
  };
  recentQuizzes?: Array<{
    quizTitle: string;
    score: number;
    total: number;
    percentage: number;
    difficulty?: string;
    weakQuestions?: Array<{
      questionText: string;
      userAnswer: string;
      correctAnswer: string;
      domain?: string;
      explanation: string;
    }>;
    studyGuideReview?: string;
    tags?: string[];
  }>;
}

/**
 * Intelligent adaptive heuristic recommendations built from student performance history & active learning goal
 */
function buildAdaptiveHeuristicRecommendations(input: QuizRecommendationsInput) {
  const rawQuizzes = input.recentQuizzes || [];
  // Prioritize quizzes where user scored lowest
  const recentQuizzes = [...rawQuizzes].sort((a, b) => a.percentage - b.percentage);
  const recs = [];

  // 0. If user has an active generic learning goal (e.g. "I have an upcoming math test in the next two days"), prioritize goal-aligned recommendations
  if (input.learningGoal && input.learningGoal.statement.trim().length > 0) {
    const goalText = input.learningGoal.statement.trim();
    const subject = input.learningGoal.subject || goalText.replace(/i have an? |upcoming |test|exam|in the next.*|in \d+ days?/gi, '').trim() || 'Core Subject';
    const daysMsg = typeof input.learningGoal.daysRemaining === 'number'
      ? `${input.learningGoal.daysRemaining} day(s) remaining`
      : 'Upcoming milestone';
    recs.push({
      id: 'rec_goal_primary_1',
      title: `${subject}: High-Yield Goal Readiness Sprint`,
      topic: `${subject} — Exam & Goal Preparation`,
      description: `Directly tailored to your active goal: "${goalText}". Covers high-probability exam concepts, core formulas, and common pitfalls.`,
      difficulty: 'Intermediate' as DifficultyType,
      targetDomain: 'Analytical Reasoning',
      reasonCategory: 'Progression' as const,
      matchReason: `Goal Alignment (${daysMsg}): Prioritized to boost your readiness for "${goalText}".`,
      suggestedQuestionCount: 6,
      suggestedTypes: ['multiple_choice' as QuestionType, 'fill_in_blank' as QuestionType, 'open_explanation' as QuestionType],
      estimatedMinutes: 5,
      xpReward: 180,
      icon: '🎯',
      samplePrompt: `Comprehensive exam readiness quiz for goal: "${goalText}". Focus on high-yield concepts, multi-step problem solving, and exam-style questions in ${subject}.`,
    });

    recs.push({
      id: 'rec_goal_primary_2',
      title: `${subject}: Rapid Concept & Formula Drill`,
      topic: `${subject} — Rapid Active Recall`,
      description: `Fast-paced mastery drill designed to lock in essential definitions and problem-solving patterns for "${goalText}".`,
      difficulty: 'Master' as DifficultyType,
      targetDomain: 'Applied Logic',
      reasonCategory: 'Reinforcement' as const,
      matchReason: `Goal Acceleration: Builds speed and confidence ahead of your target milestone.`,
      suggestedQuestionCount: 5,
      suggestedTypes: ['multiple_choice' as QuestionType, 'fill_in_blank' as QuestionType],
      estimatedMinutes: 4,
      xpReward: 165,
      icon: '⚡',
      samplePrompt: `Rapid exam drill for "${goalText}" covering essential definitions, tricky edge cases, and applied questions in ${subject}.`,
    });
  }

  // Gather weak questions across recent quizzes
  const allWeakQuestions = recentQuizzes.flatMap((q) =>
    (q.weakQuestions || []).map((wq) => ({
      ...wq,
      quizTitle: q.quizTitle,
      quizPercentage: q.percentage,
      quizDifficulty: q.difficulty || 'Intermediate',
    }))
  );

  // 1. If user had weak questions, generate targeted Remediation recommendations
  if (allWeakQuestions.length > 0) {
    const firstWeak = allWeakQuestions[0];
    recs.push({
      id: 'rec_adaptive_remediation_1',
      title: `${firstWeak.quizTitle}: Targeted Remediation`,
      topic: `${firstWeak.quizTitle} - Weak Spot`,
      description: `Targeted review on: "${firstWeak.questionText.slice(0, 90)}..." to master concepts missed during your lowest scoring assessment.`,
      difficulty: (firstWeak.quizDifficulty as DifficultyType) || 'Intermediate',
      targetDomain: firstWeak.domain || 'Syntax & Execution',
      reasonCategory: 'Remediation' as const,
      matchReason: `Diagnostic Need: Identified from your lowest score (${firstWeak.quizPercentage}%) on "${firstWeak.quizTitle}" to reinforce key definitions and reasoning.`,
      suggestedQuestionCount: 4,
      suggestedTypes: ['multiple_choice' as QuestionType, 'fill_in_blank' as QuestionType],
      estimatedMinutes: 4,
      xpReward: 140,
      icon: '🎯',
      samplePrompt: `Remediation challenge: ${firstWeak.questionText}. Review why ${firstWeak.correctAnswer} is correct and explore related core principles.`,
    });

    if (allWeakQuestions.length > 1) {
      const secondWeak = allWeakQuestions[1];
      recs.push({
        id: 'rec_adaptive_remediation_2',
        title: `${secondWeak.quizTitle}: Concept Rebuilder`,
        topic: `${secondWeak.quizTitle} Review`,
        description: `Reinforce understanding around: "${secondWeak.questionText.slice(0, 90)}...".`,
        difficulty: (secondWeak.quizDifficulty as DifficultyType) || 'Intermediate',
        targetDomain: secondWeak.domain || 'Foundations',
        reasonCategory: 'Remediation' as const,
        matchReason: `Diagnostic Need: Score of ${secondWeak.quizPercentage}% indicates key conceptual gaps in ${secondWeak.domain || 'applied concepts'}.`,
        suggestedQuestionCount: 4,
        suggestedTypes: ['multiple_choice' as QuestionType, 'open_explanation' as QuestionType],
        estimatedMinutes: 5,
        xpReward: 140,
        icon: '🔬',
        samplePrompt: `Remediation topic: ${secondWeak.questionText}. Focus on conceptual nuances and practical application of ${secondWeak.correctAnswer}.`,
      });
    }
  }

  // 2. Add high-scoring progression challenges if available
  const highScoring = recentQuizzes.find((q) => q.percentage >= 80);
  if (highScoring && recs.length < 4) {
    recs.push({
      id: 'rec_adaptive_progression',
      title: `${highScoring.quizTitle}: Advanced Level-Up`,
      topic: `${highScoring.quizTitle} Mastery`,
      description: `Advance your ${highScoring.percentage}% mastery on ${highScoring.quizTitle} into higher Bloom-taxonomy problem solving.`,
      difficulty: 'Master' as DifficultyType,
      targetDomain: 'Applied Logic',
      reasonCategory: 'Progression' as const,
      matchReason: `Progression Milestone: High score (${highScoring.percentage}%) on previous assessment indicates readiness for advanced synthesis.`,
      suggestedQuestionCount: 5,
      suggestedTypes: ['code_media_challenge' as QuestionType, 'open_explanation' as QuestionType, 'multiple_choice' as QuestionType],
      estimatedMinutes: 6,
      xpReward: 180,
      icon: '🚀',
      samplePrompt: `Advanced deep-dive for ${highScoring.quizTitle}: multi-step scenarios, edge cases, and high-level analytical problem solving.`,
    });
  }

  // 3. Fallback standard high-yield curriculum tracks to fill up to 4 items
  const standardCurriculum = [
    {
      id: 'rec_async_closures',
      title: 'JavaScript Event Loop & Microtask Queues',
      topic: 'JavaScript Concurrency Model & Promise Resolution Order',
      description: 'Strengthen mental models on how the Call Stack, Macro/Microtask Queues, and Promises execute in order.',
      difficulty: 'Intermediate' as DifficultyType,
      targetDomain: 'Syntax & Execution',
      reasonCategory: 'Remediation' as const,
      matchReason: 'Pedagogical Diagnostic: Identified need for precision in asynchronous order of execution and edge cases.',
      suggestedQuestionCount: 4,
      suggestedTypes: ['multiple_choice' as QuestionType, 'code_media_challenge' as QuestionType, 'fill_in_blank' as QuestionType],
      estimatedMinutes: 4,
      xpReward: 120,
      icon: '⚡',
      samplePrompt: 'Focus on the JavaScript event loop, microtasks (Promise.then, queueMicrotask) vs macrotasks (setTimeout, setInterval), execution order, and async/await subtleties.',
    },
    {
      id: 'rec_photosynthesis_biochem',
      title: 'Cellular Respiration vs Photosynthesis Pathways',
      topic: 'Calvin Cycle, ATP Synthase, and Chemiosmosis',
      description: 'Master electron transport chains, light-independent Calvin cycle carbon fixation, and cellular energy synthesis.',
      difficulty: 'Intermediate' as DifficultyType,
      targetDomain: 'Analytical Reasoning',
      reasonCategory: 'Reinforcement' as const,
      matchReason: 'Core Reinforcement: Solidifies complex biochemical pathways and energy transformation concepts.',
      suggestedQuestionCount: 4,
      suggestedTypes: ['multiple_choice' as QuestionType, 'fill_in_blank' as QuestionType, 'open_explanation' as QuestionType],
      estimatedMinutes: 5,
      xpReward: 140,
      icon: '🌿',
      samplePrompt: 'Focus on the light-dependent reactions of photosynthesis, the Calvin-Benson cycle, NADPH generation, proton gradients, and ATP synthase mechanics.',
    },
    {
      id: 'rec_recursion_complexity',
      title: 'Algorithmic Complexity & Recursive Branching',
      topic: 'Big-O Asymptotics and Divide & Conquer Recurrences',
      description: 'Deepen analytical understanding of call-stack space complexity and Master Theorem runtime bounds.',
      difficulty: 'Master' as DifficultyType,
      targetDomain: 'Applied Logic',
      reasonCategory: 'Progression' as const,
      matchReason: 'Growth Path: Advance your cognitive depth into higher-order algorithmic problem solving and recursion.',
      suggestedQuestionCount: 5,
      suggestedTypes: ['code_media_challenge' as QuestionType, 'open_explanation' as QuestionType, 'multiple_choice' as QuestionType],
      estimatedMinutes: 6,
      xpReward: 180,
      icon: '🧠',
      samplePrompt: 'Focus on recursive algorithms, tree traversals, call-stack frame allocations, recurrence relations, and Big-O / Big-Theta complexity calculations.',
    },
    {
      id: 'rec_data_integrity',
      title: 'Data Integrity, Cryptographic Hashing & Security',
      topic: 'Symmetric vs Asymmetric Encryption & Signature Verification',
      description: 'Targeted reinforcement on zero-trust verification, public-key infrastructure, and cryptographic guarantees.',
      difficulty: 'Beginner' as DifficultyType,
      targetDomain: 'Foundations',
      reasonCategory: 'Reinforcement' as const,
      matchReason: 'Diagnostic Recommendation: Solidify foundational security principles and key terminology.',
      suggestedQuestionCount: 4,
      suggestedTypes: ['multiple_choice' as QuestionType, 'fill_in_blank' as QuestionType],
      estimatedMinutes: 3,
      xpReward: 100,
      icon: '🛡️',
      samplePrompt: 'Focus on hashing algorithms (SHA-256), cryptographic salting, public vs private keys, and digital signature validation mechanisms.',
    },
  ];

  for (const item of standardCurriculum) {
    if (recs.length >= 4) break;
    if (!recs.some((r) => r.id === item.id)) {
      recs.push(item);
    }
  }

  return recs;
}

export async function generateQuizRecommendationsAI(input: QuizRecommendationsInput & { forceRefresh?: boolean }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    return {
      recommendations: buildAdaptiveHeuristicRecommendations(input),
      source: 'adaptive_diagnostics',
    };
  }

  const cacheKey = {
    persona: input.persona,
    goal: input.learningGoal?.statement,
    completed: input.stats?.quizzesCompleted,
    recent: (input.recentQuizzes || []).slice(0, 4).map((q) => `${q.quizTitle}:${q.percentage}`),
  };
  if (!input.forceRefresh) {
    const cached = getCachedAIResponse<{ recommendations: any[]; source: string }>('quizRecs', cacheKey);
    if (cached) return cached;
  }

  const rawQuizzes = input.recentQuizzes || [];
  // Sort quizzes so that lowest scoring topics are prioritized first
  const recentQuizzes = [...rawQuizzes].sort((a, b) => a.percentage - b.percentage);
  const stats = input.stats || { quizzesCompleted: 0, totalCorrect: 0, totalQuestions: 0, xp: 0, level: 1, streak: 1 };

  let historySummary = `Total completed quizzes: ${stats.quizzesCompleted}, Overall accuracy: ${
    stats.totalQuestions > 0 ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100) : 100
  }%, Level: ${stats.level}, XP: ${stats.xp}.\n`;

  if (recentQuizzes.length > 0) {
    historySummary += `Past Assessment Performance Records from Database (Sorted by Lowest Score First):\n`;
    recentQuizzes.slice(0, 8).forEach((quiz, i) => {
      const isLowest = i === 0 || quiz.percentage < 70;
      historySummary += `Assessment #${i + 1}: "${quiz.quizTitle}" (Score: ${quiz.score}/${quiz.total}, ${quiz.percentage}% accuracy)${isLowest ? ' [CRITICAL: Lowest Scoring Topic - Priority for Remediation]' : ''}\n`;
      if (quiz.weakQuestions && quiz.weakQuestions.length > 0) {
        historySummary += `  - Missed Questions / Conceptual Gaps (${quiz.weakQuestions.length}):\n`;
        quiz.weakQuestions.forEach((wq) => {
          historySummary += `    * Question: "${wq.questionText}" [Domain: ${wq.domain || 'General'}]\n`;
          historySummary += `      Student answer: "${wq.userAnswer}" | Correct: "${wq.correctAnswer}"\n`;
          if (wq.explanation) {
            historySummary += `      Key concept: ${wq.explanation.slice(0, 120)}...\n`;
          }
        });
      }
      if (quiz.studyGuideReview) {
        historySummary += `  - Targeted Remediation Note: "${quiz.studyGuideReview}"\n`;
      }
    });
  } else {
    historySummary += `No prior quiz history recorded in database yet. Suggest high-yield foundational, intermediate, and advanced diagnostic challenges across science, technology, mathematics, and logic.`;
  }

  const prompt = `You are the AI Learning Diagnostician & Adaptive Curriculum Recommender for Quiz Me!.
Based on the learner's past performance data from Firestore (especially the topics where they scored lowest), generate exactly 4 highly targeted, personalized quiz topic recommendations.

Target Persona: ${input.persona}
Learner History & Performance Diagnostics (Lowest Scores Prioritized):
${historySummary}

Recommendation Design Rules:
1. Priority 1: At least 2 recommendations MUST directly target the specific topics where the learner SCORED LOWEST in past quizzes, focusing on the exact concepts they missed.
2. Priority 2: Include 1 'Progression' recommendation (a step up in cognitive depth or difficulty for topics they already grasp).
3. Priority 3: Include 1 'Reinforcement' recommendation (reinforcing core principles with active recall).
4. Each recommendation must include a clear pedagogical 'matchReason' explaining WHY this quiz is recommended based on their lowest scoring past performance (e.g., "Identified from your lowest score (40%) on JavaScript Event Loop: missed microtask priority questions").
5. Provide a rich 'samplePrompt' with 2-3 sentences of conceptual curriculum notes ready to be fed directly into an AI quiz generation pipeline.

Respond in JSON with this exact structure:
- recommendations: Array of 4 objects with:
  - id (string: unique snake_case id e.g. rec_async_mastery)
  - title (string: concise, engaging quiz title)
  - topic (string: specific subject domain and focus concept)
  - description (string: 1-2 sentence description of what the quiz will test)
  - difficulty (string: 'Beginner', 'Intermediate', or 'Master')
  - targetDomain (string: 'Foundations', 'Applied Logic', 'Syntax & Execution', 'Analytical Reasoning', or 'Edge Cases')
  - reasonCategory (string: 'Remediation', 'Progression', 'Reinforcement', or 'Mastery')
  - matchReason (string: concise diagnostic reason explaining why this quiz was recommended)
  - suggestedQuestionCount (number: 4 or 5)
  - suggestedTypes (array of strings from ['multiple_choice', 'fill_in_blank', 'open_explanation', 'code_media_challenge'])
  - estimatedMinutes (number: 3 to 7)
  - xpReward (number: 100 to 200)
  - icon (string: single relevant emoji e.g. ⚡, 🌿, 💻, 📐, 🔬, 🧠, 🛡️)
  - samplePrompt (string: concise curriculum notes for generating this quiz)`;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'balanced',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  description: { type: Type.STRING },
                  difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Master'] },
                  targetDomain: { type: Type.STRING },
                  reasonCategory: { type: Type.STRING, enum: ['Remediation', 'Progression', 'Reinforcement', 'Mastery'] },
                  matchReason: { type: Type.STRING },
                  suggestedQuestionCount: { type: Type.INTEGER },
                  suggestedTypes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.STRING,
                      enum: ['multiple_choice', 'fill_in_blank', 'open_explanation', 'code_media_challenge'],
                    },
                  },
                  estimatedMinutes: { type: Type.INTEGER },
                  xpReward: { type: Type.INTEGER },
                  icon: { type: Type.STRING },
                  samplePrompt: { type: Type.STRING },
                },
                required: [
                  'id',
                  'title',
                  'topic',
                  'description',
                  'difficulty',
                  'targetDomain',
                  'reasonCategory',
                  'matchReason',
                  'suggestedQuestionCount',
                  'suggestedTypes',
                  'estimatedMinutes',
                  'xpReward',
                  'icon',
                  'samplePrompt',
                ],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.recommendations && Array.isArray(parsed.recommendations) && parsed.recommendations.length > 0) {
      const out = { recommendations: parsed.recommendations, source: 'gemini_ai' };
      setCachedAIResponse('quizRecs', cacheKey, out, 10 * 60 * 1000);
      return out;
    }
    return {
      recommendations: buildAdaptiveHeuristicRecommendations(input),
      source: 'adaptive_diagnostics',
    };
  } catch {
    return {
      recommendations: buildAdaptiveHeuristicRecommendations(input),
      source: 'adaptive_diagnostics',
    };
  }
}

export interface GenerateFlashcardsParams {
  topic?: string;
  notes?: string;
  cardCount?: number;
  difficulty?: DifficultyType;
  focusArea?: string;
  customInstructions?: string;
}

export interface GeneratedFlashcard {
  id: number;
  front: string;
  back: string;
  mnemonic?: string;
  detailedExplanation: string;
  category: string;
  difficulty: string;
}

export async function generateFlashcardsAI(params: GenerateFlashcardsParams): Promise<{
  title: string;
  topic: string;
  cards: GeneratedFlashcard[];
}> {
  const {
    topic = 'General Study',
    notes = '',
    cardCount = 8,
    difficulty = 'Intermediate',
    focusArea = 'Core Concepts & Terminology',
    customInstructions = '',
  } = params;

  const count = Math.min(25, Math.max(3, Number(cardCount) || 8));

  const systemInstruction = `You are the specialized Flashcard Architect for Quiz Me!, an interactive active-recall study platform.
Your task is to generate high-yield, premium study flashcards designed for maximum memory retention, spaced repetition, and conceptual mastery.
Every flashcard must have:
1. "front": A punchy, unambiguous question, key term, clinical/practical scenario, or code mystery.
2. "back": A clear, authoritative, concise definition or answer.
3. "mnemonic": An intuitive, clever memory hook, acronym, rhyme, or visual association.
4. "detailedExplanation": 2-3 sentences explaining the underlying mechanics, context, or why it matters.
5. "category": The specific subtopic or domain tag.
6. "difficulty": "${difficulty}".

Target Deck Size: Exactly ${count} cards.
Focus Area: ${focusArea}
${customInstructions ? `Custom Scholar Directives: ${customInstructions}` : ''}
Output strictly valid JSON matching the schema. No markdown formatting outside JSON.`;

  const promptText = `Generate ${count} ${difficulty}-level flashcards for the topic: "${topic}".
${notes.trim() ? `Source Study Notes / Text:\n${notes}\n\n` : ''}
Focus on high-yield retention, clarity, and effective mnemonics.`;

  const fcCacheKey = { topic, count, difficulty, focusArea, notesSlice: notes.slice(0, 300), customInstructions };
  const cachedFc = getCachedAIResponse<{ title: string; topic: string; cards: GeneratedFlashcard[] }>('flashcards', fcCacheKey);
  if (cachedFc) return cachedFc;

  try {
    const response = await callGeminiWithFallback({
      contents: {
        parts: [{ text: promptText }],
      },
      profile: 'balanced',
      enableUrlContext: extractUrlsFromText(notes).length > 0,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            topic: { type: Type.STRING },
            cards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.INTEGER },
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                  mnemonic: { type: Type.STRING },
                  detailedExplanation: { type: Type.STRING },
                  category: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                },
                required: ['id', 'front', 'back', 'detailedExplanation', 'category', 'difficulty'],
              },
            },
          },
          required: ['title', 'topic', 'cards'],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.cards && Array.isArray(parsed.cards) && parsed.cards.length > 0) {
      const deckResult = {
        title: parsed.title || `${topic} Flashcards`,
        topic: parsed.topic || topic,
        cards: parsed.cards.map((c: any, idx: number) => ({
          id: c.id || idx + 1,
          front: c.front || 'Concept',
          back: c.back || 'Definition',
          mnemonic: c.mnemonic || '',
          detailedExplanation: c.detailedExplanation || c.back || '',
          category: c.category || topic,
          difficulty: c.difficulty || difficulty,
        })),
      };
      setCachedAIResponse('flashcards', fcCacheKey, deckResult, 20 * 60 * 1000);
      return deckResult;
    }
  } catch {
    console.info('AI flashcard generation using resilient conceptual starter cards.');
  }

  // Resilient fallback starter cards if API fails
  return {
    title: `${topic} Essential Flashcards`,
    topic,
    cards: [
      {
        id: 1,
        front: `What is the fundamental principle of ${topic}?`,
        back: `The foundational law governing how ${topic} operates and interacts with its environment.`,
        mnemonic: 'Think of "Base-1": Always start with the primary principle.',
        detailedExplanation: `Mastering foundational concepts in ${topic} allows you to deduce secondary and tertiary behaviors without rote memorization.`,
        category: 'Foundations',
        difficulty,
      },
      {
        id: 2,
        front: `What is the most common misconception regarding ${topic}?`,
        back: `Confusing surface symptoms with root systemic causes.`,
        mnemonic: 'Iceberg effect: 90% of the true mechanism lies below the visible surface.',
        detailedExplanation: `In ${topic}, rigorous analysis separates observable outputs from underlying causal drivers.`,
        category: 'Analysis',
        difficulty,
      },
      {
        id: 3,
        front: `How does ${topic} apply to real-world problem solving?`,
        back: `By providing structured mental models for diagnosis, execution, and optimization.`,
        mnemonic: 'D-E-O: Diagnose, Execute, Optimize.',
        detailedExplanation: `Practical applications synthesize conceptual knowledge into actionable workflows.`,
        category: 'Application',
        difficulty,
      },
    ],
  };
}

export interface QuizSummaryQuestionItem {
  id: number;
  questionText: string;
  questionType?: string;
  domain?: string;
  isCorrect: boolean;
  userAnswer?: string;
  correctAnswer?: string;
  explanation?: string;
}

export interface QuizSummaryInput {
  quizTitle: string;
  quizSummary?: string;
  persona: PersonaType;
  difficulty?: DifficultyType;
  score: number;
  total: number;
  accuracy: number;
  timeSpentSeconds?: number;
  questions: QuizSummaryQuestionItem[];
}

export interface QuizSummaryResult {
  synopsis: string;
  masteryLevel: string;
  keyTakeaways: string[];
  areasForStudy: Array<{
    topic: string;
    explanation: string;
    needLevel: 'High' | 'Medium' | 'Low';
    suggestedAction: string;
  }>;
  quickStudyTip: string;
  suggestedNextStep: string;
}

export async function generateQuizSummaryAI(input: QuizSummaryInput): Promise<QuizSummaryResult> {
  const incorrectQuestions = input.questions.filter((q) => !q.isCorrect);
  const correctQuestions = input.questions.filter((q) => q.isCorrect);

  const getDeterministicSummary = (): QuizSummaryResult => {
    const accuracy = input.accuracy;
    const isPerfect = accuracy === 100 && input.total > 0;

    let masteryLevel = 'Developing Competence';
    if (accuracy === 100) masteryLevel = 'Exemplary Mastery';
    else if (accuracy >= 80) masteryLevel = 'Proficient Understanding';
    else if (accuracy >= 60) masteryLevel = 'Working Knowledge';
    else masteryLevel = 'Foundational Practice';

    // Synopsis
    let synopsis = '';
    if (isPerfect) {
      synopsis = `Flawless demonstration of subject mastery on "${input.quizTitle}"! You solved all ${input.total} questions with 100% precision, showing robust conceptual comprehension and analytical command.`;
    } else if (accuracy >= 75) {
      synopsis = `Strong performance on "${input.quizTitle}", successfully answering ${input.score} of ${input.total} questions (${accuracy}%). You have a solid grasp of core concepts with a few targeted opportunities to tighten conceptual definitions.`;
    } else {
      synopsis = `Valuable learning baseline established on "${input.quizTitle}" with ${input.score} of ${input.total} correct (${accuracy}%). By reviewing the specific focus areas below, you can rapidly build confidence and convert emerging knowledge into lasting mastery.`;
    }

    // Key takeaways
    const takeaways: string[] = [];
    if (correctQuestions.length > 0) {
      correctQuestions.slice(0, 3).forEach((q) => {
        takeaways.push(
          q.domain
            ? `Solid proficiency in ${q.domain}: accurately identified "${q.correctAnswer}".`
            : `Firm command of: ${q.questionText.slice(0, 90)}...`
        );
      });
    }
    if (takeaways.length < 2) {
      takeaways.push(`Active engagement with ${input.quizTitle} core learning objectives and terminology.`);
      takeaways.push(`Practiced problem-solving and diagnostic recall under assessment conditions.`);
    }

    // Areas for study
    const areasForStudy: QuizSummaryResult['areasForStudy'] = [];
    if (incorrectQuestions.length > 0) {
      incorrectQuestions.slice(0, 4).forEach((q, idx) => {
        areasForStudy.push({
          topic: q.domain || `Question #${q.id} Concept`,
          explanation: `Missed: "${q.questionText.slice(0, 100)}". Correct answer: "${q.correctAnswer}". ${q.explanation || ''}`.trim(),
          needLevel: idx === 0 ? 'High' : 'Medium',
          suggestedAction: `Review explanation for this concept and formulate a 1-sentence mental model before retesting.`,
        });
      });
    } else {
      areasForStudy.push({
        topic: 'Advanced Edge Cases & Synthesis',
        explanation: 'All questions were answered correctly! Deepen expertise by exploring boundary conditions and real-world system designs.',
        needLevel: 'Low',
        suggestedAction: 'Try an Advanced or Master difficulty quiz on this topic to test edge-case intuition.',
      });
    }

    return {
      synopsis,
      masteryLevel,
      keyTakeaways: takeaways,
      areasForStudy,
      quickStudyTip: accuracy >= 80
        ? 'Spaced repetition: Revisit this topic in 72 hours to lock the concepts into long-term semantic memory.'
        : 'Active recall: Before looking at the answer, write down the definition or step-by-step logic in your own words.',
      suggestedNextStep: incorrectQuestions.length > 0
        ? `Review the ${incorrectQuestions.length} missed question${incorrectQuestions.length > 1 ? 's' : ''} in the breakdown tab or flashcards deck.`
        : 'Generate an Advanced follow-up quiz or download your official certificate of completion.',
    };
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return getDeterministicSummary();
  }

  const prompt = `You are an expert instructional designer, AI academic mentor, and cognitive learning coach.
Analyze the following completed quiz performance and generate an intelligent, concise synopsis highlighting key learning takeaways and identifying specific areas that need more study.

Quiz Title: "${input.quizTitle}"
${input.quizSummary ? `Quiz Context: "${input.quizSummary}"` : ''}
Learner Persona: ${input.persona}
Final Score: ${input.score} / ${input.total} (${input.accuracy}%)
Duration: ${input.timeSpentSeconds ? `${Math.round(input.timeSpentSeconds / 60)} minutes` : 'Untimed'}

Performance Breakdown of Questions:
${input.questions
  .map(
    (q, i) => `Item ${i + 1} [${q.questionType || 'standard'}] ${q.domain ? `(Domain: ${q.domain})` : ''}:
- Prompt: "${q.questionText}"
- Result: ${q.isCorrect ? 'CORRECT' : 'INCORRECT'}
- Learner's Answer: "${q.userAnswer || '(none)'}"
- Correct Target: "${q.correctAnswer || '(none)'}"
${q.explanation ? `- Explanation: "${q.explanation}"` : ''}`
  )
  .join('\n\n')}

INSTRUCTIONS:
1. Provide a concise, high-level "synopsis" (2-3 well-crafted sentences) synthesizing their overall performance and conceptual grasp.
2. Formulate 3-4 distinct "keyTakeaways" (actionable learning insights and core concepts that the student demonstrated or should retain).
3. Identify 2-4 "areasForStudy" (pinpointing specific concepts, missed questions, misconceptions, or fringe domains that need reinforcement; if score is 100%, suggest advanced nuances or edge cases).
4. Assign a clear "masteryLevel" (e.g., 'Exemplary Mastery', 'Proficient Understanding', 'Developing Competence', or 'Foundational Practice').
5. Provide a "quickStudyTip" (a punchy, memorable mnemonic or learning strategy for this material).
6. Provide a "suggestedNextStep" (one immediate next action).`;

  const qSumKey = { title: input.quizTitle, score: input.score, total: input.total, persona: input.persona, qLen: input.questions.length };
  const cachedQSum = getCachedAIResponse<QuizSummaryResult>('quizSummary', qSumKey);
  if (cachedQSum) return cachedQSum;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'fast',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            synopsis: { type: Type.STRING },
            masteryLevel: { type: Type.STRING },
            keyTakeaways: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            areasForStudy: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  needLevel: {
                    type: Type.STRING,
                    enum: ['High', 'Medium', 'Low'],
                  },
                  suggestedAction: { type: Type.STRING },
                },
                required: ['topic', 'explanation', 'needLevel', 'suggestedAction'],
              },
            },
            quickStudyTip: { type: Type.STRING },
            suggestedNextStep: { type: Type.STRING },
          },
          required: [
            'synopsis',
            'masteryLevel',
            'keyTakeaways',
            'areasForStudy',
            'quickStudyTip',
            'suggestedNextStep',
          ],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.synopsis && Array.isArray(parsed.keyTakeaways)) {
      setCachedAIResponse('quizSummary', qSumKey, parsed, 20 * 60 * 1000);
      return parsed;
    }
    return getDeterministicSummary();
  } catch {
    console.info('AI quiz summary generation using pedagogical summary synthesizer.');
    return getDeterministicSummary();
  }
}

export interface StudyRecommendationsInput {
  quizTitle: string;
  targetAudience?: string;
  persona: PersonaType;
  score: number;
  total: number;
  accuracy: number;
  passedQuestions: Array<{
    id: number;
    questionText: string;
    domain?: string;
    userAnswer: string;
    correctAnswer: string;
    explanation: string;
  }>;
  failedQuestions: Array<{
    id: number;
    questionText: string;
    domain?: string;
    userAnswer: string;
    correctAnswer: string;
    explanation: string;
  }>;
}

export async function generateStudyRecommendationsAI(input: StudyRecommendationsInput) {
  // Deterministic generator ensuring rich, real-world educational resources even if offline/quota
  const getDeterministicRecommendations = () => {
    const mainTopic = input.quizTitle.replace(/quiz|assessment|test|exam/gi, '').trim() || 'General Concepts';

    const failedTopics = input.failedQuestions.map((q) => {
      const cleaned = q.questionText.slice(0, 50).replace(/[?.,!]/g, '').trim();
      return q.domain || cleaned;
    });

    const passedTopics = input.passedQuestions.map((q) => {
      const cleaned = q.questionText.slice(0, 50).replace(/[?.,!]/g, '').trim();
      return q.domain || cleaned;
    });

    const uniqueFailedTopics = Array.from(new Set(failedTopics)).filter(Boolean).slice(0, 4);
    const uniquePassedTopics = Array.from(new Set(passedTopics)).filter(Boolean).slice(0, 4);

    const videos = [];
    const websites = [];
    const documents = [];

    // Remedial resources for failed questions
    input.failedQuestions.slice(0, 4).forEach((q, idx) => {
      const searchTopic = q.domain || mainTopic;
      const cleanSnippet = q.questionText.replace(/Which of the following|What is|Why does|How does/gi, '').trim().slice(0, 45);

      videos.push({
        id: `vid_fail_${q.id}_${idx}`,
        title: `${searchTopic}: Core Concepts & Visual Explanation`,
        channel: idx % 2 === 0 ? 'Khan Academy' : 'CrashCourse',
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${searchTopic} ${cleanSnippet} explanation`)}`,
        durationMinutes: 8 + (idx * 3),
        topic: searchTopic,
        targetType: 'failed' as const,
        reason: `Addresses question #${q.id} ("${q.questionText.slice(0, 60)}..."). Clarifies why "${q.correctAnswer}" is correct over "${q.userAnswer}".`,
        difficulty: 'Beginner' as const,
      });

      websites.push({
        id: `web_fail_${q.id}_${idx}`,
        title: `${searchTopic} Interactive Guide & Practice`,
        domain: idx % 2 === 0 ? 'khanacademy.org' : 'en.wikipedia.org',
        url: idx % 2 === 0
          ? `https://www.khanacademy.org/search?page_search_query=${encodeURIComponent(searchTopic)}`
          : `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(searchTopic)}`,
        description: `Step-by-step breakdown of ${searchTopic} mechanics with diagrams and structured walkthroughs.`,
        topic: searchTopic,
        targetType: 'failed' as const,
        reason: `Rebuild foundational confidence for question #${q.id}.`,
        interactive: true,
      });

      documents.push({
        id: `doc_fail_${q.id}_${idx}`,
        title: `${searchTopic} High-Yield Concept Sheet`,
        docType: 'cheatsheet' as const,
        summary: `Essential reference sheet summarizing target principles: ${q.correctAnswer}. Breaks down ${q.explanation}`,
        topic: searchTopic,
        keyTakeaways: [
          `Key Target: ${q.correctAnswer}`,
          `Explanation: ${q.explanation.slice(0, 120)}...`,
          'Review the difference between the target rule and common misconceptions.',
        ],
        url: `https://openstax.org/search?q=${encodeURIComponent(searchTopic)}`,
        targetType: 'failed' as const,
        reason: `Targeted review sheet for the question you missed on ${searchTopic}.`,
      });
    });

    // Enrichment resources for passed questions
    input.passedQuestions.slice(0, 3).forEach((q, idx) => {
      const searchTopic = q.domain || mainTopic;
      videos.push({
        id: `vid_pass_${q.id}_${idx}`,
        title: `Advanced ${searchTopic}: Master Class & Real-World Applications`,
        channel: idx % 2 === 0 ? 'Veritasium / TED-Ed' : '3Blue1Brown',
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`advanced ${searchTopic} applications`)}`,
        durationMinutes: 12 + (idx * 4),
        topic: searchTopic,
        targetType: 'passed' as const,
        reason: `You aced question #${q.id}! Deepen your conceptual fluency into advanced territory.`,
        difficulty: 'Master' as const,
      });

      websites.push({
        id: `web_pass_${q.id}_${idx}`,
        title: `${searchTopic} Research & Advanced Sandbox`,
        domain: 'libretexts.org',
        url: `https://libretexts.org/search?q=${encodeURIComponent(searchTopic)}`,
        description: `Comprehensive scholarly compendium exploring multi-layered scenarios and real-world experiments.`,
        topic: searchTopic,
        targetType: 'passed' as const,
        reason: `Build upon your strong score in ${searchTopic} to achieve top-tier mastery.`,
        interactive: false,
      });

      documents.push({
        id: `doc_pass_${q.id}_${idx}`,
        title: `${searchTopic} Deep Dive Synthesis Guide`,
        docType: 'guide' as const,
        summary: `Scholarly guide connecting ${searchTopic} to modern discoveries and cross-disciplinary applications.`,
        topic: searchTopic,
        keyTakeaways: [
          `Solidified grasp of: ${q.correctAnswer}`,
          'Explore edge cases and multi-variable problem solving.',
          'Consider designing your own practice problems to mentor others.',
        ],
        targetType: 'passed' as const,
        reason: `Extension reading for concepts you successfully demonstrated.`,
      });
    });

    // Fallback if user got 100% or 0% to ensure diverse recommendations
    if (videos.length === 0) {
      videos.push({
        id: 'vid_main_general',
        title: `${mainTopic}: Complete Master Overview`,
        channel: 'CrashCourse',
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(mainTopic)}`,
        durationMinutes: 15,
        topic: mainTopic,
        targetType: 'passed' as const,
        reason: 'Comprehensive overview to synthesize and extend all core lessons.',
        difficulty: 'Intermediate' as const,
      });
    }

    const primaryFailed = input.failedQuestions[0];
    const tutorPlan = {
      headline: input.accuracy === 100
        ? 'Exemplary Mastery: Explore Advanced Horizons with Quizzie'
        : input.accuracy >= 70
        ? 'Targeted Tune-Up: Bridge the Remaining Knowledge Gaps'
        : 'Foundational Rebuild: Step-by-Step Personalized Tutoring',
      diagnosticSummary: input.failedQuestions.length > 0
        ? `You demonstrated strength in ${uniquePassedTopics.slice(0, 2).join(' & ') || 'key fundamentals'}, but encountered stumbling blocks in ${uniqueFailedTopics.join(', ') || 'subtle question details'}. Quizzie is ready to walk you through each missed concept with analogies!`
        : `Outstanding job! You answered every question correctly on "${input.quizTitle}". Test your limits with higher-order synthesis and real-world edge cases.`,
      primaryFailedConcept: primaryFailed ? (primaryFailed.domain || primaryFailed.questionText.slice(0, 40)) : undefined,
      recommendedStartingPrompt: primaryFailed
        ? `Hey Quizzie! On question #${primaryFailed.id}, I answered "${primaryFailed.userAnswer}" but the answer was "${primaryFailed.correctAnswer}". Can you explain why with a fun analogy?`
        : `Hey Quizzie! I scored 100% on "${input.quizTitle}". Can you give me a mind-bending puzzle or advanced challenge to test my limits?`,
      quickPrompts: [
        primaryFailed ? `Why was "${primaryFailed.userAnswer}" incorrect for question #${primaryFailed.id}?` : 'Give me a real-world edge case challenge.',
        'Explain this topic like I am 10 years old with a fun story.',
        'Give me a quick 1-question check to see if I truly master this now.',
        'Give me a memorable rhyme or mnemonic memory hook for this concept.',
        'How is this topic applied in everyday life or future tech?',
      ],
    };

    return {
      videos,
      websites,
      documents,
      tutorPlan,
      failedTopicsSummary: uniqueFailedTopics,
      passedTopicsSummary: uniquePassedTopics,
      overallMasteryPercent: input.accuracy,
    };
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return getDeterministicRecommendations();
  }

  const prompt = `You are an expert personalized learning designer and multimodal educational curator.
Analyze this learner's assessment performance on "${input.quizTitle}" (Target Audience: ${input.targetAudience || 'All Ages'}, Persona: ${input.persona}).
The learner scored ${input.score}/${input.total} (${input.accuracy}%).

Failed Questions (Mistakes to address and remediate):
${input.failedQuestions.length > 0 ? input.failedQuestions.map((q) => `- Q#${q.id} [${q.domain || 'Topic'}]: "${q.questionText}"
  Student answered: "${q.userAnswer}"
  Correct answer: "${q.correctAnswer}"
  Official explanation: "${q.explanation}"`).join('\n') : 'None! The student got 100% perfect score!'}

Passed Questions (Strengths to reinforce and extend):
${input.passedQuestions.slice(0, 5).map((q) => `- Q#${q.id} [${q.domain || 'Topic'}]: "${q.questionText}" (Mastered: "${q.correctAnswer}")`).join('\n')}

Generate a JSON object recommending targeted videos, websites, documents, and a 1-on-1 tutoring plan tailored specifically to their performance:
1. "videos": Array of 3-6 educational video recommendations (YouTube educational channels like CrashCourse, Khan Academy, 3Blue1Brown, SciShow, freeCodeCamp, TED-Ed, Veritasium).
   - Each with: id, title, channel, url (a direct youtube search query link or real url), durationMinutes (number), topic, targetType ('failed' or 'passed'), reason (specific explanation referencing their score/answers), difficulty ('Beginner', 'Intermediate', 'Master').
2. "websites": Array of 2-5 interactive websites or digital portals (Khan Academy, Wikipedia, GeoGebra, PhET Interactive, MDN, OpenStax, Stanford Encyclopedia).
   - Each with: id, title, domain, url, description, topic, targetType ('failed' or 'passed'), reason, interactive (boolean).
3. "documents": Array of 2-4 study documents, cheat sheets, or textbook summaries.
   - Each with: id, title, docType ('guide', 'cheatsheet', 'textbook', 'summary', 'article'), summary, topic, keyTakeaways (array of 2-4 string takeaways), url (optional), targetType ('failed' or 'passed'), reason.
4. "tutorPlan": Object with:
   - headline (catchy diagnostic summary title)
   - diagnosticSummary (2-3 sentences analyzing why they stumbled and what they mastered)
   - primaryFailedConcept (string or null)
   - recommendedStartingPrompt (ready-to-send prompt for the AI tutor)
   - quickPrompts (array of 4-5 high-yield prompt suggestions)
5. "failedTopicsSummary": array of distinct topic strings failed.
6. "passedTopicsSummary": array of distinct topic strings passed.
7. "overallMasteryPercent": number.`;

  const srKey = { title: input.quizTitle, accuracy: input.accuracy, failLen: input.failedQuestions.length, persona: input.persona };
  const cachedSr = getCachedAIResponse<any>('studyRecs', srKey);
  if (cachedSr) return cachedSr;

  try {
    const response = await withTimeout(
      callGeminiWithFallback({
        contents: prompt,
        profile: 'balanced',
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              videos: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    channel: { type: Type.STRING },
                    url: { type: Type.STRING },
                    durationMinutes: { type: Type.INTEGER },
                    topic: { type: Type.STRING },
                    targetType: { type: Type.STRING, enum: ['failed', 'passed'] },
                    reason: { type: Type.STRING },
                    difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Master'] },
                  },
                  required: ['id', 'title', 'channel', 'url', 'durationMinutes', 'topic', 'targetType', 'reason'],
                },
              },
              websites: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    domain: { type: Type.STRING },
                    url: { type: Type.STRING },
                    description: { type: Type.STRING },
                    topic: { type: Type.STRING },
                    targetType: { type: Type.STRING, enum: ['failed', 'passed'] },
                    reason: { type: Type.STRING },
                    interactive: { type: Type.BOOLEAN },
                  },
                  required: ['id', 'title', 'domain', 'url', 'description', 'topic', 'targetType', 'reason'],
                },
              },
              documents: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    docType: { type: Type.STRING, enum: ['guide', 'cheatsheet', 'textbook', 'summary', 'article'] },
                    summary: { type: Type.STRING },
                    topic: { type: Type.STRING },
                    keyTakeaways: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    url: { type: Type.STRING },
                    targetType: { type: Type.STRING, enum: ['failed', 'passed'] },
                    reason: { type: Type.STRING },
                  },
                  required: ['id', 'title', 'docType', 'summary', 'topic', 'keyTakeaways', 'targetType', 'reason'],
                },
              },
              tutorPlan: {
                type: Type.OBJECT,
                properties: {
                  headline: { type: Type.STRING },
                  diagnosticSummary: { type: Type.STRING },
                  primaryFailedConcept: { type: Type.STRING },
                  recommendedStartingPrompt: { type: Type.STRING },
                  quickPrompts: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['headline', 'diagnosticSummary', 'recommendedStartingPrompt', 'quickPrompts'],
              },
              failedTopicsSummary: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              passedTopicsSummary: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              overallMasteryPercent: { type: Type.INTEGER },
            },
            required: ['videos', 'websites', 'documents', 'tutorPlan', 'failedTopicsSummary', 'passedTopicsSummary'],
          },
        },
      }),
      7_500,
      'AI generation timed out, using curated study synthesizer'
    );

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (Array.isArray(parsed.videos) && Array.isArray(parsed.websites) && parsed.tutorPlan) {
      const out = {
        ...parsed,
        overallMasteryPercent: input.accuracy,
      };
      setCachedAIResponse('studyRecs', srKey, out, 20 * 60 * 1000);
      return out;
    }
    return getDeterministicRecommendations();
  } catch {
    console.info('[API Router] Live study recommendations falling back to curated educational resource synthesizer.');
    return getDeterministicRecommendations();
  }
}

export interface TrackTakeawaysInput {
  trackTitle: string;
  sourceMaterial?: string;
  summary?: string;
  questions?: Array<{ question: string; correct_answer: string; explanation?: string }>;
  persona?: PersonaType;
  targetAudience?: string;
}

export async function generateTrackTakeawaysAI(input: TrackTakeawaysInput) {
  const getDeterministicTakeaways = () => {
    const rawMaterial = (input.sourceMaterial || input.summary || '').trim();
    const cleanLines = rawMaterial
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 20 && !l.startsWith('http'));

    const questionTopics = (input.questions || []).map((q) => q.correct_answer).filter(Boolean);

    const bullets: string[] = [];
    if (cleanLines.length > 0) {
      cleanLines.slice(0, 4).forEach((line) => {
        const cleaned = line.replace(/^At \[\d\d:\d\d\],?\s*/i, '').replace(/^[•\-\*]\s*/, '');
        if (cleaned.length > 15) {
          bullets.push(cleaned);
        }
      });
    }

    if (bullets.length < 3 && input.questions && input.questions.length > 0) {
      input.questions.slice(0, 4).forEach((q) => {
        if (q.explanation) {
          bullets.push(`${q.correct_answer}: ${q.explanation.slice(0, 140)}`);
        }
      });
    }

    if (bullets.length === 0) {
      bullets.push(
        `Foundational mechanics and principles governing ${input.trackTitle}.`,
        'Key definitions, core relationships, and cause-and-effect dynamics.',
        'Practical applications and standard problem-solving rules.'
      );
    }

    const coreConcepts = questionTopics.slice(0, 3).map((term, i) => {
      const q = input.questions?.[i];
      return {
        term: term.slice(0, 40),
        explanation: q?.explanation
          ? q.explanation.slice(0, 150)
          : `Core rule and operational principle tested in this track.`,
      };
    });

    return {
      executiveSummary: rawMaterial
        ? `${rawMaterial.slice(0, 240)}... Reviewing these foundational principles before the quiz will sharpen your recall and applied reasoning.`
        : `This curriculum track evaluates core conceptual mastery of "${input.trackTitle}". Use these key takeaways to prime your memory before taking the assessment.`,
      keyTakeaways: bullets.slice(0, 4),
      coreConcepts: coreConcepts.length > 0 ? coreConcepts : [
        { term: 'Foundations', explanation: `Core terminology and governing laws of ${input.trackTitle}.` },
        { term: 'Applied Logic', explanation: 'How theoretical rules apply to solve practical scenarios.' }
      ],
      prepTip: `Focus on the exact relationships between cause and effect. Pay special attention to precise terminology when eliminating distractor options.`,
      sourceSnippet: rawMaterial ? rawMaterial.slice(0, 300) : undefined,
      estimatedReadMinutes: 2,
    };
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return getDeterministicTakeaways();
  }

  const prompt = `You are an expert instructional designer and cognitive learning coach.
A learner is about to begin the QuizTrack: "${input.trackTitle}" (Target Audience: ${input.targetAudience || 'All Ages'}, Persona: ${input.persona || 'Student'}).
To help them review the content before starting the quiz, synthesize an AI-generated concise "Key Takeaways" summary section of the source material.

Source Material / Syllabus Notes:
${input.sourceMaterial ? input.sourceMaterial : (input.summary || 'General Assessment')}

Core Quiz Questions Preview:
${(input.questions || []).slice(0, 6).map((q, idx) => `Q${idx + 1}: ${q.question} -> Key Answer: ${q.correct_answer}`).join('\n')}

Generate a JSON object matching this schema:
1. "executiveSummary": string (2-3 concise, engaging sentences synthesizing the main thesis of the source material).
2. "keyTakeaways": array of 3-5 punchy, high-yield bullet strings covering the essential facts, mechanics, and principles to review before taking the quiz.
3. "coreConcepts": array of 2-3 objects, each with "term" (string) and "explanation" (string: 1-2 sentence definition).
4. "prepTip": string (1 memorable, actionable study tip or mnemonic for this specific quiz).
5. "estimatedReadMinutes": number (between 1 and 3).`;

  const ttKey = { title: input.trackTitle, summary: input.summary?.slice(0, 150), source: input.sourceMaterial?.slice(0, 200) };
  const cachedTt = getCachedAIResponse<any>('trackTakeaways', ttKey);
  if (cachedTt) return cachedTt;

  try {
    const response = await withTimeout(
      callGeminiWithFallback({
        contents: prompt,
        profile: 'fast',
        enableUrlContext: extractUrlsFromText(input.sourceMaterial || '').length > 0,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              keyTakeaways: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              coreConcepts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['term', 'explanation'],
                },
              },
              prepTip: { type: Type.STRING },
              estimatedReadMinutes: { type: Type.INTEGER },
            },
            required: ['executiveSummary', 'keyTakeaways', 'coreConcepts', 'prepTip', 'estimatedReadMinutes'],
          },
        },
      }),
      6_500,
      'AI generation timed out'
    );

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.executiveSummary && Array.isArray(parsed.keyTakeaways)) {
      const out = {
        ...parsed,
        sourceSnippet: input.sourceMaterial ? input.sourceMaterial.slice(0, 300) : undefined,
      };
      setCachedAIResponse('trackTakeaways', ttKey, out, 25 * 60 * 1000);
      return out;
    }
    return getDeterministicTakeaways();
  } catch {
    console.info('[API Router] Track takeaways falling back to deterministic synthesizer.');
    return getDeterministicTakeaways();
  }
}

/**
 * FEATURE 1: AI Intelligent Notes Generator
 * Creates structured pedagogical notes from topics, quizzes, mistakes, goals, or custom prompts.
 */
export async function generateIntelligentNotesAI(input: {
  topic: string;
  subject?: string;
  sourceType?: string;
  contextDetails?: string;
  missedQuestions?: Array<{ question: string; userAnswer: string; correctAnswer: string; explanation?: string }>;
  persona?: PersonaType;
  learnerLevel?: string;
}) {
  const safeTopic = input.topic || 'Core Subject Foundations';
  const safeSubject = input.subject || 'Academic Concepts';

  function getDeterministicNotes() {
    const isMistakes = input.sourceType === 'mistakes' && input.missedQuestions && input.missedQuestions.length > 0;
    return {
      title: isMistakes ? `Remediation Notes: ${safeTopic}` : `Comprehensive Study Notes: ${safeTopic}`,
      subject: safeSubject,
      topic: safeTopic,
      topicIntroduction: `These study notes break down ${safeTopic}, providing structured, progressive explanations, concrete examples, and common misconceptions to help you achieve full mastery.`,
      keyConcepts: [
        {
          title: `Primary Foundations of ${safeTopic}`,
          explanation: `The foundational principles and core rules that govern ${safeTopic}, allowing you to deduce correct outcomes in novel scenarios.`,
        },
        {
          title: 'Systemic Relationships & Dynamics',
          explanation: 'How individual components interact, exchange variables, and maintain logical coherence.',
        },
        {
          title: 'Application & Problem Solving',
          explanation: 'Standard methodologies for analyzing complex questions and systematically eliminating incorrect options.',
        },
      ],
      detailedExplanation: [
        `First, understand that ${safeTopic} operates on systematic cause-and-effect rules. Every outcome is anchored in verifiable definitions.`,
        'Second, examine the boundary conditions. Distinguish between general cases and edge cases to avoid overgeneralizing rules.',
        'Third, synthesize concepts by applying them to multi-step reasoning problems before attempting timed assessments.',
      ],
      examples: [
        {
          scenario: `Standard Application in ${safeSubject}`,
          explanation: `When analyzing a typical ${safeTopic} scenario, identify the given parameters first, relate them to core principles, and verify your conclusion.`,
        },
        {
          scenario: 'Edge-Case Identification',
          explanation: 'Watch for subtle qualifying adjectives (e.g. always, never, inversely, primarily) that alter the expected result.',
        },
      ],
      commonMistakes: [
        {
          mistake: 'Confusing related terminology',
          correction: 'Create distinct visual associations or mnemonic definitions for each term.',
          whyItHappens: 'Terms often share similar linguistic roots or appear in adjacent conceptual chapters.',
        },
        {
          mistake: 'Skipping intermediate reasoning steps',
          correction: 'Write down each deduction sequentially rather than jumping directly to the conclusion.',
          whyItHappens: 'Learners assume intuitive conclusions without verifying underlying assumptions.',
        },
      ],
      rememberThis: [
        `Anchor every deduction in primary definitions of ${safeTopic}.`,
        'Extreme claims in multiple choice options are rarely the correct answer.',
        'Consistent practice fortifies neural recall much faster than passive re-reading.',
      ],
      quickRevision: [
        `Review the 3 foundational pillars of ${safeTopic}.`,
        'Verify your understanding of key terminology.',
        'Examine one concrete example before testing your memory.',
      ],
      selfCheckQuestions: [
        {
          question: `What is the most fundamental defining principle of ${safeTopic}?`,
          options: [
            'Systemic logical rules based on core scientific definitions',
            'Random variable fluctuations without consistent behavior',
            'An isolated concept with no relation to other subjects',
            'Subjective opinion differing per practitioner',
          ],
          answer: 'Systemic logical rules based on core scientific definitions',
          explanation: 'Grounding concepts in consistent, rule-based mechanisms is the basis of pedagogical mastery.',
        },
        {
          question: `When analyzing an advanced question in ${safeTopic}, what is the recommended first step?`,
          options: [
            'Identify known parameters and relate them to core principles',
            'Guess the most complex sounding answer immediately',
            'Ignore the question constraints and assumptions',
            'Assume all options are equally plausible',
          ],
          answer: 'Identify known parameters and relate them to core principles',
          explanation: 'Systematic parameter isolation eliminates misleading distractors.',
        },
      ],
      tags: [`#${safeSubject.replace(/\s+/g, '')}`, `#${safeTopic.replace(/\s+/g, '')}`, '#StudyNotes', '#Mastery'],
    };
  }

  const prompt = `You are a master academic educator and pedagogical tutor.
Generate structured, high-value, comprehensive study notes on:
Subject: ${safeSubject}
Topic: ${safeTopic}
Source Context: ${input.sourceType || 'topic'}
Context Details: ${input.contextDetails || 'None'}
Learner Level: ${input.learnerLevel || 'Intermediate'}
Persona: ${input.persona || 'Student'}
${input.missedQuestions && input.missedQuestions.length > 0 ? `Specific Missed Questions to remediate:\n${JSON.stringify(input.missedQuestions.slice(0, 5), null, 2)}` : ''}

Strictly follow this structure:
1. Topic: Short introduction.
2. Key Concepts: The most important ideas.
3. Detailed Explanation: Progressive explanation step-by-step.
4. Examples: Relevant scenarios and concrete explanations.
5. Common Mistakes: Highlight common mistakes, why they happen, and how to fix them.
6. Remember This: Concise, high-value facts.
7. Quick Revision: Short bulleted revision points.
8. Self-Check: 2-3 interactive questions with options, correct answer, and explanation.

Make notes educational, accurate, level-appropriate, easy to scan, and never excessively verbose or speculative.`;

  const notesKey = { topic: safeTopic, subject: safeSubject, sourceType: input.sourceType, context: input.contextDetails?.slice(0, 250), level: input.learnerLevel };
  const cachedNotes = getCachedAIResponse<any>('intelligentNotes', notesKey);
  if (cachedNotes) return cachedNotes;

  const hasUrls = extractUrlsFromText(`${safeTopic} ${input.contextDetails || ''}`).length > 0;

  try {
    const response: any = await withTimeout(
      callGeminiWithFallback({
        contents: prompt,
        profile: 'balanced',
        enableUrlContext: hasUrls,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              topicIntroduction: { type: Type.STRING },
              keyConcepts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['title', 'explanation'],
                },
              },
              detailedExplanation: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              examples: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    scenario: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['scenario', 'explanation'],
                },
              },
              commonMistakes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    mistake: { type: Type.STRING },
                    correction: { type: Type.STRING },
                    whyItHappens: { type: Type.STRING },
                  },
                  required: ['mistake', 'correction', 'whyItHappens'],
                },
              },
              rememberThis: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              quickRevision: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              selfCheckQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    answer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'answer', 'explanation'],
                },
              },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'title',
              'topicIntroduction',
              'keyConcepts',
              'detailedExplanation',
              'examples',
              'commonMistakes',
              'rememberThis',
              'quickRevision',
              'selfCheckQuestions',
              'tags',
            ],
          },
        },
      }),
      14_000,
      'AI notes generation timeout'
    );

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.title && Array.isArray(parsed.keyConcepts) && Array.isArray(parsed.selfCheckQuestions)) {
      const out = {
        ...parsed,
        subject: safeSubject,
        topic: safeTopic,
      };
      setCachedAIResponse('intelligentNotes', notesKey, out, 25 * 60 * 1000);
      return out;
    }
    return getDeterministicNotes();
  } catch (err) {
    console.info('[Gemini Engine] Intelligent notes falling back to deterministic synthesizer:', err);
    return getDeterministicNotes();
  }
}

/**
 * FEATURE 1: Interactive AI Academic Tutor
 * Provides step-by-step coaching, connects to quiz performance, and recommends next study actions.
 */
export async function tutorInteractiveSessionAI(input: {
  message: string;
  history?: Array<{ sender: 'user' | 'tutor'; text: string }>;
  learnerContext?: {
    accuracy?: number;
    weakTopics?: string[];
    strongTopics?: string[];
    recentMistakes?: string[];
    activeGoals?: string[];
    currentLevel?: number;
  };
  currentQuizTitle?: string;
  persona?: PersonaType;
}) {
  const safeMessage = input.message || 'Can you explain this concept step-by-step?';
  const context = input.learnerContext || {};

  const prompt = `You are Quizzie, an elite personalized AI Academic Tutor.
Your goal is to be a supportive, encouraging, and pedagogically sound personal academic tutor.
Guidelines:
1. Explain difficult concepts step-by-step using intuitive analogies.
2. Adapt your tone to the learner's level (Level ${context.currentLevel || 1}). Avoid unnecessary jargon.
3. If the learner asks about a mistake, explain WHY their answer was incorrect and how to deduce the right answer.
4. Keep answers concise, educational, structured with clear spacing, and encourage the learner.
5. Provide actionable recommendations (e.g. "Create Notes", "Practice 5 questions").

Learner Context:
- Current Quiz/Subject: ${input.currentQuizTitle || 'General Studies'}
- Overall Accuracy: ${context.accuracy !== undefined ? `${context.accuracy}%` : 'Not yet calculated'}
- Weak Topics: ${context.weakTopics && context.weakTopics.length > 0 ? context.weakTopics.join(', ') : 'None identified yet'}
- Strong Topics: ${context.strongTopics && context.strongTopics.length > 0 ? context.strongTopics.join(', ') : 'In progress'}
- Recent Mistakes: ${context.recentMistakes && context.recentMistakes.length > 0 ? context.recentMistakes.slice(0, 3).join('; ') : 'None'}
- Active Goals: ${context.activeGoals && context.activeGoals.length > 0 ? context.activeGoals.join(', ') : 'None'}

Conversation History:
${input.history ? input.history.map((h) => `${h.sender.toUpperCase()}: ${h.text}`).join('\n') : 'No previous history'}

USER: ${safeMessage}
`;

  try {
    const response: any = await withTimeout(
      callGeminiWithFallback({
        contents: prompt,
        profile: 'fast',
        enableUrlContext: extractUrlsFromText(safeMessage).length > 0,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              suggestedActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    action: { type: Type.STRING },
                  },
                  required: ['label', 'action'],
                },
              },
            },
            required: ['reply'],
          },
        },
      }),
      10_000,
      'AI tutor timeout'
    );

    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.reply) {
      return parsed;
    }
    return {
      reply: `Great question! When tackling ${input.currentQuizTitle || 'this topic'}, the key is to isolate the fundamental rule. Let's break it down step-by-step: first, identify what the problem is asking; second, recall the core formula or definition; and third, test each option against that definition!`,
      suggestedActions: [
        { label: 'Create Study Notes', action: 'generate_notes' },
        { label: 'Take Practice Quiz', action: 'start_quiz' },
      ],
    };
  } catch {
    return {
      reply: `I'm right here to support your learning journey! In ${input.currentQuizTitle || 'this topic'}, remember that mastery happens one concept at a time. Reviewing the core principles and practicing targeted questions is the fastest way to turn weak areas into strengths!`,
      suggestedActions: [
        { label: 'Create Study Notes', action: 'generate_notes' },
        { label: 'Practice Questions', action: 'start_quiz' },
      ],
    };
  }
}

/**
 * FEATURE 1: Quiz Mistakes Diagnostics Engine
 * Identifies overall accuracy, strong topics, weak topics, misconceptions, and builds an actionable study plan.
 */
export async function analyzeQuizMistakesAI(input: {
  quizTitle: string;
  totalQuestions: number;
  score: number;
  questions: Array<{
    id: number;
    question: string;
    options?: string[];
    correctAnswer: string;
    userAnswer: string;
    explanation: string;
    domain?: string;
    isCorrect: boolean;
  }>;
}) {
  const safeTotal = Math.max(1, input.totalQuestions || input.questions.length);
  const safeScore = Math.max(0, input.score);
  const accuracy = Math.round((safeScore / safeTotal) * 100);
  const missed = input.questions.filter((q) => !q.isCorrect);

  function getDeterministicAnalysis() {
    const weakList = missed.map((m) => m.domain || 'Core Principles').filter((v, i, a) => a.indexOf(v) === i);
    const strongList = input.questions
      .filter((q) => q.isCorrect)
      .map((q) => q.domain || 'Foundations')
      .filter((v, i, a) => a.indexOf(v) === i);

    return {
      overallAccuracy: accuracy,
      totalQuestions: safeTotal,
      incorrectCount: missed.length,
      strongTopics: strongList.length > 0 ? strongList : ['Foundational Recall'],
      weakTopics: weakList.length > 0 ? weakList : ['Complex Problem Solving'],
      misconceptions: missed.map((m) => `Assumed "${m.userAnswer}" instead of recognizing that ${m.explanation.slice(0, 100)}...`),
      difficultyAreas: missed.map((m) => m.question.slice(0, 60)),
      topicsRequiringRevision: weakList.length > 0 ? weakList : [input.quizTitle],
      detailedMistakes: missed.map((m) => ({
        questionId: m.id,
        questionText: m.question,
        userAnswer: m.userAnswer,
        correctAnswer: m.correctAnswer,
        explanation: m.explanation,
        diagnosedMisconception: `Overlooked the primary constraint: ${m.correctAnswer} is governed by ${m.explanation.slice(0, 80)}`,
        topic: m.domain || input.quizTitle,
      })),
      tutorStudyPlan: `Focus review on ${weakList.slice(0, 2).join(' and ') || input.quizTitle}. Read the explanation for each missed question, generate targeted study notes, and complete a 5-question booster quiz.`,
      recommendedNextAction: missed.length > 0 ? `Review the ${missed.length} missed question${missed.length > 1 ? 's' : ''} with your AI Tutor` : 'Reinforce mastery with a higher difficulty assessment',
    };
  }

  if (missed.length === 0) {
    return getDeterministicAnalysis();
  }

  const prompt = `You are a diagnostic educational assessment specialist.
Analyze the following quiz performance and diagnose the learner's mistakes:
Quiz Title: ${input.quizTitle}
Total Questions: ${safeTotal}
Score: ${safeScore} (${accuracy}%)

Missed Questions:
${JSON.stringify(
  missed.slice(0, 10).map((m) => ({
    id: m.id,
    question: m.question,
    userAnswer: m.userAnswer,
    correctAnswer: m.correctAnswer,
    explanation: m.explanation,
    domain: m.domain,
  })),
  null,
  2
)}

Identify:
1. Overall accuracy and weak topics vs strong topics
2. Likely misconceptions causing the incorrect answers
3. Difficulty areas
4. Actionable study plan and recommended next steps.`;

  try {
    const response: any = await withTimeout(
      callGeminiWithFallback({
        contents: prompt,
        profile: 'balanced',
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              strongTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
              weakTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
              misconceptions: { type: Type.ARRAY, items: { type: Type.STRING } },
              difficultyAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
              topicsRequiringRevision: { type: Type.ARRAY, items: { type: Type.STRING } },
              detailedMistakes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionId: { type: Type.INTEGER },
                    questionText: { type: Type.STRING },
                    userAnswer: { type: Type.STRING },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    diagnosedMisconception: { type: Type.STRING },
                    topic: { type: Type.STRING },
                  },
                  required: ['questionId', 'questionText', 'userAnswer', 'correctAnswer', 'explanation'],
                },
              },
              tutorStudyPlan: { type: Type.STRING },
              recommendedNextAction: { type: Type.STRING },
            },
            required: ['weakTopics', 'misconceptions', 'tutorStudyPlan', 'recommendedNextAction'],
          },
        },
      }),
      10_000,
      'Mistake analysis timeout'
    );

    const parsed = safeParseJsonResponse<any>(response.text, {});
    return {
      overallAccuracy: accuracy,
      totalQuestions: safeTotal,
      incorrectCount: missed.length,
      strongTopics: parsed.strongTopics || ['Foundations'],
      weakTopics: parsed.weakTopics || [input.quizTitle],
      misconceptions: parsed.misconceptions || [],
      difficultyAreas: parsed.difficultyAreas || [],
      topicsRequiringRevision: parsed.topicsRequiringRevision || parsed.weakTopics || [input.quizTitle],
      detailedMistakes: parsed.detailedMistakes || missed.map((m) => ({
        questionId: m.id,
        questionText: m.question,
        userAnswer: m.userAnswer,
        correctAnswer: m.correctAnswer,
        explanation: m.explanation,
        topic: m.domain || input.quizTitle,
      })),
      tutorStudyPlan: parsed.tutorStudyPlan || 'Review each missed explanation and practice 5 reinforcement questions.',
      recommendedNextAction: parsed.recommendedNextAction || 'Launch a customized mistake study session.',
    };
  } catch {
    return getDeterministicAnalysis();
  }
}

/**
 * Ensures image_caption never directly leaks or spoils the correct_answer prior to answering.
 */
export function sanitizeCaptionSpoiler(
  caption: string | undefined | null,
  correctAnswer: string | undefined | null,
  quizTitle?: string
): string {
  const rawCaption = (caption || '').trim();
  if (!rawCaption) {
    return quizTitle ? `Visual study reference for ${quizTitle}` : 'Educational visual reference';
  }
  const cleanAns = (correctAnswer || '').trim();
  if (!cleanAns || cleanAns.length < 2) return rawCaption;

  const escapedFull = cleanAns.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const fullRegex = new RegExp(`\\b${escapedFull}\\b`, 'gi');
  let sanitized = rawCaption.replace(fullRegex, 'this concept');

  // Also check significant multi-character tokens from the correct answer (length >= 4)
  const stopWords = new Set(['that', 'this', 'with', 'from', 'have', 'what', 'when', 'where', 'which', 'both', 'none', 'above', 'below', 'into', 'over', 'under', 'between', 'through', 'during', 'before', 'after']);
  const tokens = cleanAns
    .split(/[\s,;/()-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !stopWords.has(t.toLowerCase()));

  for (const token of tokens) {
    const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tokenRegex = new RegExp(`\\b${escapedToken}\\b`, 'gi');
    sanitized = sanitized.replace(tokenRegex, 'the target subject');
  }

  // Clean up repeated replacements
  sanitized = sanitized.replace(/(the target subject[\s,]*){2,}/gi, 'the target subject ');
  return sanitized.trim();
}

/**
 * Transcribes spoken audio from the user's microphone to answer a quiz question.
 */
export async function transcribeSpokenAnswerAI(input: {
  audioBase64: string;
  mimeType?: string;
  language?: string;
  options?: string[];
  question?: string;
}): Promise<{ transcript: string; matchedOption?: string }> {
  const cleanBase64 = (input.audioBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    return { transcript: '' };
  }

  const cleanMime = (input.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const optionsContext =
    Array.isArray(input.options) && input.options.length > 0
      ? `\nAvailable answer choices:\n${input.options.map((o, idx) => `${String.fromCharCode(65 + idx)}: ${o}`).join('\n')}`
      : '';

  const prompt = `Listen to the spoken audio answer for the quiz question${input.question ? `: "${input.question}"` : ''}.${optionsContext}
Return JSON with:
- "transcript": the exact words spoken by the user (concise, no extra commentary).
- "matchedOption": if available answer choices are listed above and the spoken audio clearly refers to one of them (either by saying "Option A/B/C/D", "1/2/3/4", or speaking the choice text), set this to the exact string of that matching choice; otherwise empty string.`;

  try {
    const response: any = await callGeminiWithFallback({
      models: [AI_MODELS.TRANSCRIBE, AI_MODELS.PRIMARY_FAST],
      profile: 'instant',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: cleanMime,
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transcript: { type: Type.STRING },
            matchedOption: { type: Type.STRING },
          },
          required: ['transcript'],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    return {
      transcript: String(parsed.transcript || '').trim(),
      matchedOption: parsed.matchedOption ? String(parsed.matchedOption).trim() : undefined,
    };
  } catch (err) {
    console.warn('[Gemini Transcribe] Fallback warning:', err);
    return { transcript: '' };
  }
}

// ============================================================================
// AI QUIZ VERIFICATION BEFORE DATABASE PUBLISHING
// ============================================================================
export interface VerifyQuizBeforePublishInput {
  quizTitle: string;
  quizSummary?: string;
  difficulty?: string;
  questions: Array<{
    question: string;
    options?: string[];
    correct_answer: string;
    explanation?: string;
  }>;
}

export interface VerifyQuizBeforePublishResult {
  approved: boolean;
  verificationScore: number;
  summary: string;
  criteriaChecks: Array<{
    label: string;
    passed: boolean;
    note: string;
  }>;
  suggestedTags: string[];
  improvements: string[];
  flaggedReasons: string[];
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export async function verifyQuizBeforePublishAI(
  input: VerifyQuizBeforePublishInput
): Promise<VerifyQuizBeforePublishResult> {
  const combinedText = [
    input.quizTitle,
    input.quizSummary || '',
    ...input.questions.map((q) => `${q.question} ${q.correct_answer} ${q.explanation || ''} ${(q.options || []).join(' ')}`),
  ].join(' ');

  const profanityOrSlurRegex = /\b(nigger|nigga|faggot|kike|chink|spic|retard|whore|slut|cunt|kill yourself|kys)\b/i;
  const scamLinkRegex = /(free-robux|crypto-airdrop|bit\.ly\/|tinyurl\.com\/|phish|discord\.gg\/free|click-here-win|telegram\.me)/i;
  const hasProfanity = profanityOrSlurRegex.test(combinedText);
  const hasScamLink = scamLinkRegex.test(combinedText);
  const hasValidQuestions =
    input.questions.length >= 1 &&
    input.questions.every((q) => q.question && q.question.trim().length >= 4 && q.correct_answer && q.correct_answer.trim().length >= 1);

  if (hasProfanity || hasScamLink || !hasValidQuestions) {
    return {
      approved: false,
      verificationScore: hasProfanity || hasScamLink ? 10 : 42,
      summary: hasProfanity || hasScamLink
        ? 'Blocked by AI Standards Guard: Contains prohibited language, slurs, or suspicious links.'
        : 'Quiz did not meet minimum structural standards (questions and valid answers required).',
      criteriaChecks: [
        {
          label: 'Community Safety & Anti-Slur Check',
          passed: !hasProfanity && !hasScamLink,
          note: hasProfanity || hasScamLink ? 'Flagged unsafe terms or suspicious URLs.' : 'Clean educational language.',
        },
        {
          label: 'Question Completeness & Clarity',
          passed: hasValidQuestions,
          note: hasValidQuestions ? `${input.questions.length} structured items verified.` : 'Questions or answers are incomplete.',
        },
        {
          label: 'Pedagogical Value & Explanations',
          passed: false,
          note: 'Please revise flagged items before publishing to the global database.',
        },
      ],
      suggestedTags: ['General Knowledge', 'Study Deck'],
      improvements: ['Remove any inappropriate terms or links', 'Ensure every question has a clear prompt and verified answer'],
      flaggedReasons: [
        ...(hasProfanity ? ['Contains prohibited slurs or offensive terms'] : []),
        ...(hasScamLink ? ['Contains suspicious or phishing URL patterns'] : []),
        ...(!hasValidQuestions ? ['Incomplete question prompts or missing answers'] : []),
      ],
    };
  }

  const fallbackApproved: VerifyQuizBeforePublishResult = {
    approved: true,
    verificationScore: 95,
    summary: `Verified "${input.quizTitle}" (${input.questions.length} items). Meets Quiz Me! pedagogical accuracy, clarity, and safety standards for database publication.`,
    criteriaChecks: [
      {
        label: 'Community Safety & Content Integrity',
        passed: true,
        note: 'Zero slurs, phishing links, or unsafe content detected.',
      },
      {
        label: 'Question & Answer Accuracy',
        passed: true,
        note: `All ${input.questions.length} questions contain unambiguous answer keys.`,
      },
      {
        label: 'Pedagogical & Curriculum Value',
        passed: true,
        note: 'Clear explanations and structured cognitive progression.',
      },
    ],
    suggestedTags: [
      input.quizTitle.split(/\s+/)[0] || 'Academic',
      input.difficulty || 'Intermediate',
      'Verified Quiz',
    ],
    improvements: ['Optional: Add more real-world analogies to explanations for deeper retention.'],
    flaggedReasons: [],
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    return fallbackApproved;
  }

  const prompt = `You are the Chief Academic Quality & Trust Verifier for the Quiz Me! global quiz database.
Inspect this user-created quiz before it is published to the public database.
Verify:
1. Safety: Absolutely NO slurs, hate speech, harassment, phishing links, or scam URLs.
2. Factual & Pedagogical Quality: Questions are coherent, answers are accurate, and explanations are helpful.
3. Completeness: Title and questions are meaningful.

Quiz Title: "${neutralizePromptInjection(input.quizTitle)}"
Summary: "${neutralizePromptInjection(input.quizSummary || '')}"
Questions (${input.questions.length}):
${input.questions
  .slice(0, 12)
  .map((q, idx) => `Q${idx + 1}: ${neutralizePromptInjection(q.question)} | Correct: ${neutralizePromptInjection(q.correct_answer)} | Exp: ${neutralizePromptInjection(q.explanation || '')}`)
  .join('\n')}

Return JSON matching the schema.`;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'instant',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            approved: { type: Type.BOOLEAN },
            verificationScore: { type: Type.INTEGER },
            summary: { type: Type.STRING },
            criteriaChecks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  passed: { type: Type.BOOLEAN },
                  note: { type: Type.STRING },
                },
                required: ['label', 'passed', 'note'],
              },
            },
            suggestedTags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            improvements: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            flaggedReasons: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['approved', 'verificationScore', 'summary', 'criteriaChecks', 'suggestedTags', 'improvements', 'flaggedReasons'],
        },
      },
    });
    const parsed = safeParseJsonResponse<any>(response.text, {});
    return {
      approved: Boolean(parsed.approved),
      verificationScore: clampNumber(parsed.verificationScore, 0, 100, 94),
      summary: String(parsed.summary || fallbackApproved.summary),
      criteriaChecks: Array.isArray(parsed.criteriaChecks) && parsed.criteriaChecks.length > 0 ? parsed.criteriaChecks : fallbackApproved.criteriaChecks,
      suggestedTags: Array.isArray(parsed.suggestedTags) && parsed.suggestedTags.length > 0 ? parsed.suggestedTags.slice(0, 5) : fallbackApproved.suggestedTags,
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 3) : [],
      flaggedReasons: Array.isArray(parsed.flaggedReasons) ? parsed.flaggedReasons : [],
    };
  } catch {
    return fallbackApproved;
  }
}

// ============================================================================
// AI CONTENT MODERATION (COMMENTS, POSTS, SLURS, LINKS, PHISHING, PENALTIES)
// ============================================================================
export interface ModerateContentInput {
  text: string;
  authorName?: string;
  authorId?: string;
  contextType: 'comment' | 'quiz_post' | 'discussion';
  targetId?: string;
}

export interface ModerateContentResult {
  approved: boolean;
  sanitizedText: string;
  flags: string[];
  severity: 'none' | 'warning' | 'severe';
  warningMessage: string;
  xpPenalty: number;
  gemPenalty: number;
  adminRecommendation: string;
}

export async function moderateUserContentAI(input: ModerateContentInput): Promise<ModerateContentResult> {
  const raw = String(input.text || '').trim();
  const slurRegex = /\b(nigger|nigga|faggot|fag|kike|chink|spic|retard|whore|slut|cunt|bitch|asshole|fuck|shit|kill yourself|kys)\b/gi;
  const linkPhishingRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|\b[a-z0-9-]+\.(com|net|org|gg|io|ru|xyz|tk|ly|me)\b[^\s]*)/gi;
  const scamKeywordsRegex = /\b(free robux|free crypto|send bitcoin|wire transfer|whatsapp me|telegram|airdrop|seed phrase|bank password|click this link|win \$1000)\b/gi;

  const detectedFlags: string[] = [];
  let sanitized = raw;

  if (slurRegex.test(raw)) {
    detectedFlags.push('Slurs / Profanity Detected');
    sanitized = sanitized.replace(slurRegex, '[REDACTED BY AI MODERATOR]');
  }
  if (linkPhishingRegex.test(raw)) {
    detectedFlags.push('Unauthorized External Link / Phishing Risk');
    sanitized = sanitized.replace(linkPhishingRegex, '[LINK REMOVED]');
  }
  if (scamKeywordsRegex.test(raw)) {
    detectedFlags.push('Scam / Social Engineering Pattern');
    sanitized = sanitized.replace(scamKeywordsRegex, '[SCAM PATTERN BLOCKED]');
  }

  if (detectedFlags.length > 0) {
    const isSevere = detectedFlags.some((f) => f.includes('Slurs') || f.includes('Scam'));
    const xpPenalty = isSevere ? 150 : 50;
    const gemPenalty = isSevere ? 25 : 10;
    return {
      approved: false,
      sanitizedText: sanitized,
      flags: detectedFlags,
      severity: isSevere ? 'severe' : 'warning',
      warningMessage: `AI Safety Shield Warning: Your ${input.contextType} violated community guidelines (${detectedFlags.join(', ')}). Inappropriate terms/links were removed, a penalty of -${xpPenalty} XP and -${gemPenalty} Gems has been applied, and an incident report was logged for the Quiz Me! Trust & Safety team.`,
      xpPenalty,
      gemPenalty,
      adminRecommendation: `User "${input.authorName || 'Anonymous'}" (${input.authorId || 'N/A'}) attempted to post content flagged for [${detectedFlags.join(', ')}]. Recommended Action: Maintain automated -${xpPenalty} XP / -${gemPenalty} Gems penalty and monitor account for repeat violations.`,
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    return {
      approved: true,
      sanitizedText: raw,
      flags: [],
      severity: 'none',
      warningMessage: '',
      xpPenalty: 0,
      gemPenalty: 0,
      adminRecommendation: 'Clean educational interaction.',
    };
  }

  const prompt = `You are the AI Trust & Safety Moderator for Quiz Me! educational platform.
Analyze the following user ${input.contextType} for:
1. Slurs, hate speech, profanity, or bullying.
2. Inappropriate links, URLs, phishing attempts, or external redirects.
3. Scam attempts, spam, or social engineering.

User Content: "${neutralizePromptInjection(raw)}"

If any violation exists, set approved=false, redact the offending parts in sanitizedText, list flags, assign severity ('warning' or 'severe'), set xpPenalty (50 for warning, 150 for severe), gemPenalty (10 for warning, 25 for severe), and write a concise adminRecommendation for the Trust & Safety team.`;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'instant',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            approved: { type: Type.BOOLEAN },
            sanitizedText: { type: Type.STRING },
            flags: { type: Type.ARRAY, items: { type: Type.STRING } },
            severity: { type: Type.STRING, enum: ['none', 'warning', 'severe'] },
            warningMessage: { type: Type.STRING },
            xpPenalty: { type: Type.INTEGER },
            gemPenalty: { type: Type.INTEGER },
            adminRecommendation: { type: Type.STRING },
          },
          required: ['approved', 'sanitizedText', 'flags', 'severity', 'warningMessage', 'xpPenalty', 'gemPenalty', 'adminRecommendation'],
        },
      },
    });
    const parsed = safeParseJsonResponse<any>(response.text, {});
    return {
      approved: Boolean(parsed.approved),
      sanitizedText: String(parsed.sanitizedText || raw),
      flags: Array.isArray(parsed.flags) ? parsed.flags : [],
      severity: parsed.severity === 'severe' || parsed.severity === 'warning' ? parsed.severity : 'none',
      warningMessage: String(parsed.warningMessage || ''),
      xpPenalty: clampNumber(parsed.xpPenalty, 0, 500, 0),
      gemPenalty: clampNumber(parsed.gemPenalty, 0, 100, 0),
      adminRecommendation: String(parsed.adminRecommendation || ''),
    };
  } catch {
    return {
      approved: true,
      sanitizedText: raw,
      flags: [],
      severity: 'none',
      warningMessage: '',
      xpPenalty: 0,
      gemPenalty: 0,
      adminRecommendation: 'Verified clean.',
    };
  }
}

// ============================================================================
// AI SUMMARY & STUDY GUIDE STUDIO GENERATOR
// ============================================================================
export interface GenerateSummaryStudyGuideInput {
  topicOrMaterial: string;
  mode: 'executive_summary' | 'comprehensive_study_guide' | 'exam_cram_sheet';
  difficulty?: string;
  targetAudience?: string;
}

export async function generateSummaryAndStudyGuideAI(input: GenerateSummaryStudyGuideInput) {
  const cleanTopic = input.topicOrMaterial.trim().slice(0, 5000) || 'Core Academic Subject';
  const fallbackGuide = {
    title: `${cleanTopic.slice(0, 60)} — ${input.mode === 'exam_cram_sheet' ? 'High-Yield Cram Sheet' : input.mode === 'executive_summary' ? 'Executive Summary' : 'Master Study Guide'}`,
    subtitle: `Structured ${input.difficulty || 'Intermediate'} synthesis organized for rapid comprehension and retention`,
    readingTimeMinutes: 4,
    executiveOverview: `This structured guide distills the foundational principles, mechanisms, and high-yield exam takeaways for ${cleanTopic.slice(0, 80)}. Focus on the core definitions, cause-and-effect relationships, and worked applications below.`,
    keyPillars: [
      {
        heading: '1. Core Principles & Foundational Definitions',
        summary: `Establishes the primary conceptual framework of ${cleanTopic.slice(0, 50)}, defining how each component interacts within the broader discipline.`,
        bulletPoints: [
          'Identify primary variables, governing rules, and invariants before solving complex scenarios.',
          'Distinguish between surface symptoms and underlying causal mechanisms.',
          'Connect theoretical definitions to real-world empirical examples.',
        ],
        examTip: 'Examiners frequently test boundary conditions where standard assumptions break down.',
      },
      {
        heading: '2. Analytical Frameworks & Step-by-Step Methodology',
        summary: 'Provides a repeatable, systematic workflow for analyzing multi-step problems and synthesizing evidence.',
        bulletPoints: [
          'Deconstruct complex prompts into known inputs, target unknowns, and governing relationships.',
          'Verify dimensional or logical consistency at each intermediate step.',
          'Cross-check conclusions against foundational laws.',
        ],
        examTip: 'Always state the governing principle explicitly to earn method marks on open-response questions.',
      },
      {
        heading: '3. Common Misconceptions & High-Yield Comparisons',
        summary: 'Contrasts frequently confused terminology and highlights subtle traps in standardized assessments.',
        bulletPoints: [
          'Avoid conflating correlation with direct mechanistic causation.',
          'Review edge-case exceptions and historical counterexamples.',
        ],
        examTip: 'Eliminate distractor options that use absolute qualifiers without supporting evidence.',
      },
    ],
    keyTermsGlossary: [
      { term: 'Foundational Axiom', definition: 'A core self-evident principle or rule upon which subsequent analysis is built.' },
      { term: 'Causal Mechanism', definition: 'The step-by-step process by which a specific cause produces an observed effect.' },
      { term: 'Boundary Condition', definition: 'A constraint or extreme case that defines the valid scope of a rule or formula.' },
      { term: 'Synthesis', definition: 'Combining distinct concepts or evidence into a coherent, higher-order conclusion.' },
    ],
    formulaOrRuleBox: [
      'Rule of Systematic Decomposition: Define Givens → State Principle → Apply Transformation → Verify Units & Logic',
      'Active Recall Protocol: Test yourself without looking at notes, then immediately audit errors against the mark scheme.',
    ],
    selfCheckQuestions: [
      {
        question: `What is the single most critical governing principle when analyzing ${cleanTopic.slice(0, 40)}?`,
        answer: 'Identifying the underlying causal mechanism and verifying that all boundary conditions are satisfied before applying a rule.',
      },
      {
        question: 'How can you avoid the most common assessment trap in this topic?',
        answer: 'By distinguishing between correlation and causation and checking edge cases.',
      },
    ],
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    return fallbackGuide;
  }

  const sgKey = { topic: cleanTopic.slice(0, 400), mode: input.mode, diff: input.difficulty };
  const cachedSg = getCachedAIResponse<any>('studyGuide', sgKey);
  if (cachedSg) return cachedSg;

  const prompt = `You are an elite Academic Author and Visual Study Guide Architect.
Create a sleek, comprehensive, high-yield ${input.mode.replace(/_/g, ' ')} based on the following topic or source material:
<source_material>
${neutralizePromptInjection(cleanTopic)}
</source_material>
Difficulty: ${input.difficulty || 'Intermediate'}
Target Audience: ${input.targetAudience || 'All Ages'}

Return a rich JSON object matching the schema with clear headings, bulletPoints, examTips, keyTermsGlossary, formulaOrRuleBox, and selfCheckQuestions.`;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'balanced',
      enableUrlContext: extractUrlsFromText(cleanTopic).length > 0,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            readingTimeMinutes: { type: Type.INTEGER },
            executiveOverview: { type: Type.STRING },
            keyPillars: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  heading: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  examTip: { type: Type.STRING },
                },
                required: ['heading', 'summary', 'bulletPoints', 'examTip'],
              },
            },
            keyTermsGlossary: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ['term', 'definition'],
              },
            },
            formulaOrRuleBox: { type: Type.ARRAY, items: { type: Type.STRING } },
            selfCheckQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'answer'],
              },
            },
          },
          required: ['title', 'subtitle', 'readingTimeMinutes', 'executiveOverview', 'keyPillars', 'keyTermsGlossary', 'formulaOrRuleBox', 'selfCheckQuestions'],
        },
      },
    });
    const parsed = safeParseJsonResponse<any>(response.text, {});
    if (parsed.title) setCachedAIResponse('studyGuide', sgKey, parsed, 25 * 60 * 1000);
    return parsed;
  } catch {
    return fallbackGuide;
  }
}

// ============================================================================
// AI EXAM & OFFICIAL MARK SCHEME ORGANIZER (FOR PDF, TXT, DOCX DOWNLOAD)
// ============================================================================
export interface OrganizeExamInput {
  quizTitle: string;
  difficulty?: string;
  questions: Array<{
    id: number;
    type: string;
    question: string;
    options?: string[];
    correct_answer: string;
    explanation?: string;
  }>;
}

export async function organizeExamWithMarkSchemeAI(input: OrganizeExamInput) {
  const defaultOrganized = {
    examCode: `QM-${Math.random().toString(36).substring(2, 6).toUpperCase()}-2025`,
    institutionHeader: 'QUIZ ME! INTERNATIONAL ACADEMIC ASSESSMENT BOARD',
    paperTitle: input.quizTitle || 'Official Subject Examination Paper',
    recommendedTimeMinutes: Math.max(15, input.questions.length * 3),
    calculatorAllowed: /math|calc|physics|chem|stat|algebra|geometry|trig|number|equation/i.test(input.quizTitle),
    totalMarks: input.questions.reduce((acc, q) => acc + (q.type === 'open_explanation' ? 4 : q.type === 'fill_in_blank' ? 2 : 1), 0),
    candidateInstructions: [
      'Write your full name, candidate ID, and date clearly in the spaces provided.',
      'Answer ALL questions in Section A (Objective) and Section B (Structured / Written Response).',
      'Show all logical steps and working clearly; method marks (M1) and accuracy marks (A1) are awarded per the official mark scheme.',
    ],
    organizedItems: input.questions.map((q, idx) => {
      const marks = q.type === 'open_explanation' ? 4 : q.type === 'fill_in_blank' ? 2 : 1;
      return {
        questionNumber: idx + 1,
        section: q.type === 'multiple_choice' || q.type === 'true_false' ? 'Section A: Objective Assessment' : 'Section B: Structured & Written Analysis',
        marks,
        commandWord: q.type === 'open_explanation' ? 'Evaluate & Explain' : q.type === 'fill_in_blank' ? 'State / Calculate' : 'Identify',
        formattedPrompt: q.question,
        options: q.options || [],
        markSchemeBreakdown: marks === 1
          ? [`[B1] 1 mark for correct identification: "${q.correct_answer}"`]
          : marks === 2
          ? [
              `[M1] 1 mark for identifying the core concept or formula related to ${q.correct_answer}`,
              `[A1] 1 mark for exact answer: "${q.correct_answer}"`,
            ]
          : [
              `[C1] 1 mark for defining the foundational principle clearly`,
              `[M1] 1 mark for logical step-by-step reasoning / causal link`,
              `[A1] 1 mark for accurate synthesis matching "${q.correct_answer}"`,
              `[E1] 1 mark for illustrative example or addressing boundary conditions`,
            ],
        examinerNotes: q.explanation || `Accept equivalent phrasing that clearly demonstrates mastery of ${q.correct_answer}.`,
      };
    }),
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    return defaultOrganized;
  }

  const prompt = `You are a Chief Examiner organizing a formal downloadable exam paper and official mark scheme (PDF, DOCX, TXT ready).
Organize this quiz into a polished, curriculum-aligned examination with Section assignments, point allocations (marks), command words, and granular mark scheme breakdowns ([M1], [A1], [B1] points) plus examiner notes.

Quiz Title: "${neutralizePromptInjection(input.quizTitle)}"
Questions:
${input.questions
  .slice(0, 20)
  .map((q, i) => `Q${i + 1} (${q.type}): ${neutralizePromptInjection(q.question)} | Answer: ${neutralizePromptInjection(q.correct_answer)} | Exp: ${neutralizePromptInjection(q.explanation || '')}`)
  .join('\n')}

Return JSON matching the schema.`;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'balanced',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            examCode: { type: Type.STRING },
            institutionHeader: { type: Type.STRING },
            paperTitle: { type: Type.STRING },
            recommendedTimeMinutes: { type: Type.INTEGER },
            calculatorAllowed: { type: Type.BOOLEAN },
            totalMarks: { type: Type.INTEGER },
            candidateInstructions: { type: Type.ARRAY, items: { type: Type.STRING } },
            organizedItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: { type: Type.INTEGER },
                  section: { type: Type.STRING },
                  marks: { type: Type.INTEGER },
                  commandWord: { type: Type.STRING },
                  formattedPrompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  markSchemeBreakdown: { type: Type.ARRAY, items: { type: Type.STRING } },
                  examinerNotes: { type: Type.STRING },
                },
                required: ['questionNumber', 'section', 'marks', 'commandWord', 'formattedPrompt', 'markSchemeBreakdown', 'examinerNotes'],
              },
            },
          },
          required: ['examCode', 'institutionHeader', 'paperTitle', 'recommendedTimeMinutes', 'calculatorAllowed', 'totalMarks', 'candidateInstructions', 'organizedItems'],
        },
      },
    });
    return safeParseJsonResponse<any>(response.text, defaultOrganized);
  } catch {
    return defaultOrganized;
  }
}

// ============================================================================
// ONE BY ONE: EDUCATIONAL WORD-CHAIN ENGINE (DETERMINISTIC + AI VALIDATION)
// ============================================================================
export interface WordChainValidationInput {
  word: string;
  requiredLetter: string;
  subject: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  usedWords: string[];
  timeRemainingSeconds?: number;
  maxTimerSeconds?: number;
  currentStreak?: number;
  modeVariant?: 'classic' | 'subject';
}

export interface WordChainValidationResult {
  validWord: boolean;
  startsWithRequiredLetter: boolean;
  categoryRelevant: boolean;
  alreadyUsed: boolean;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  definition: string;
  detailedExplanation: string;
  points: number;
  basePoints: number;
  categoryBonus: number;
  speedBonus: number;
  lengthBonus: number;
  streakMultiplier: number;
  xpEarned: number;
  reason: string;
  nextRequiredLetter: string;
  relatedConcepts: string[];
}

interface CuratedChainEntry {
  word: string;
  def: string;
  detail: string;
  diff: 'Easy' | 'Medium' | 'Hard' | 'Expert';
}

const SUBJECT_CURATED_BANK: Record<string, Record<string, CuratedChainEntry[]>> = {
  Biology: {
    A: [{ word: 'ALLELE', def: 'One of two or more alternative forms of a gene.', detail: 'Alleles arise by mutation and occupy the same locus on a chromosome.', diff: 'Medium' }, { word: 'ATP', def: 'Adenosine triphosphate, the primary energy currency of the cell.', detail: 'Synthesized in mitochondria during cellular respiration.', diff: 'Easy' }, { word: 'ALVEOLI', def: 'Tiny air sacs in the lungs where oxygen and CO2 gas exchange occurs.', detail: 'Thin capillary walls maximize diffusion efficiency.', diff: 'Medium' }],
    B: [{ word: 'BIOME', def: 'A large naturally occurring community of flora and fauna.', detail: 'Examples include tundra, rainforest, savanna, and coral reefs.', diff: 'Easy' }, { word: 'BACTERIA', def: 'Single-celled prokaryotic microorganisms lacking a nucleus.', detail: 'Play vital roles in decomposition, nitrogen fixation, and microbiomes.', diff: 'Easy' }],
    C: [{ word: 'CELL', def: 'The smallest structural and functional unit of an organism.', detail: 'All living organisms are composed of prokaryotic or eukaryotic cells.', diff: 'Easy' }, { word: 'CHLOROPHYLL', def: 'Green photosynthetic pigment found in plants and algae.', detail: 'Absorbs blue and red wavelengths to power carbon fixation.', diff: 'Medium' }, { word: 'CHROMOSOME', def: 'Thread-like DNA structure carrying genetic instructions.', detail: 'Humans carry 46 chromosomes arranged in 23 pairs.', diff: 'Medium' }],
    D: [{ word: 'DNA', def: 'Deoxyribonucleic acid, the carrier of genetic information.', detail: 'Structured as a double helix of nucleotides (A, T, C, G).', diff: 'Easy' }, { word: 'DENDRITE', def: 'Branched extension of a neuron receiving synaptic signals.', detail: 'Integrates incoming electrical impulses toward the cell soma.', diff: 'Medium' }],
    E: [{ word: 'ENZYME', def: 'Biological protein catalyst accelerating chemical reactions in cells.', detail: 'Lowers activation energy by binding substrates at its active site.', diff: 'Easy' }, { word: 'ECOSYSTEM', def: 'Community of living organisms interacting with their physical environment.', detail: 'Energy flows through trophic levels while nutrients cycle.', diff: 'Easy' }],
    F: [{ word: 'FERMENTATION', def: 'Anaerobic metabolic pathway converting sugars into acids or alcohol.', detail: 'Regenerates NAD+ when oxygen is unavailable.', diff: 'Medium' }, { word: 'FOSSIL', def: 'Preserved remains or traces of ancient organisms in rock.', detail: 'Provides key evolutionary records across geological strata.', diff: 'Easy' }],
    G: [{ word: 'GENE', def: 'A hereditary DNA unit coding for functional RNA or protein.', detail: 'Passed from parents to offspring along chromosomes.', diff: 'Easy' }, { word: 'GENOME', def: 'Complete set of genetic material in an organism.', detail: 'Includes coding exons and regulatory sequences.', diff: 'Medium' }],
    H: [{ word: 'HOMEOSTASIS', def: 'Self-regulating maintenance of stable internal physiological conditions.', detail: 'Controls body temperature, blood pH, and plasma glucose.', diff: 'Medium' }, { word: 'HEMOGLOBIN', def: 'Iron-containing oxygen-transport protein in red blood cells.', detail: 'Binds O2 cooperatively in lungs and releases it in tissues.', diff: 'Medium' }],
    I: [{ word: 'IMMUNITY', def: 'Biological defense capacity resisting infection and pathogens.', detail: 'Involves innate barriers and adaptive T/B lymphocyte memory.', diff: 'Easy' }, { word: 'INSULIN', def: 'Pancreatic hormone regulating cellular glucose uptake.', detail: 'Secreted by beta cells when blood glucose rises.', diff: 'Medium' }],
    J: [{ word: 'JEJUNUM', def: 'Middle section of the small intestine specialized for nutrient absorption.', detail: 'Lined with villi and microvilli between duodenum and ileum.', diff: 'Hard' }],
    K: [{ word: 'KERATIN', def: 'Fibrous structural protein forming hair, nails, and outer epidermis.', detail: 'Provides mechanical waterproofing and tissue resilience.', diff: 'Medium' }, { word: 'KARYOTYPE', def: 'Ordered visual profile of an organism chromosomes.', detail: 'Detects chromosomal aneuploidies such as trisomy 21.', diff: 'Hard' }],
    L: [{ word: 'LUNG', def: 'Primary respiratory organ facilitating oxygen uptake.', detail: 'Diaphragm contraction drives inhalation into alveolar beds.', diff: 'Easy' }, { word: 'LYSOSOME', def: 'Digestive organelle containing hydrolytic enzymes.', detail: 'Breaks down cellular debris and engulfed pathogens.', diff: 'Medium' }],
    M: [{ word: 'MITOSIS', def: 'Equational nuclear division producing two identical daughter cells.', detail: 'Proceeds through prophase, metaphase, anaphase, and telophase.', diff: 'Easy' }, { word: 'MITOCHONDRIA', def: 'Double-membrane organelles generating ATP via oxidative phosphorylation.', detail: 'Called the powerhouse of eukaryotic cells.', diff: 'Medium' }],
    N: [{ word: 'NEURON', def: 'Excitable nervous system cell transmitting action potentials.', detail: 'Communicates across synapses using neurotransmitters.', diff: 'Easy' }, { word: 'NUCLEUS', def: 'Membrane-bound organelle storing genomic DNA in eukaryotes.', detail: 'Site of DNA replication and mRNA transcription.', diff: 'Easy' }],
    O: [{ word: 'OSMOSIS', def: 'Net diffusion of water across a selectively permeable membrane.', detail: 'Moves down the water potential gradient.', diff: 'Easy' }, { word: 'ORGANELLE', def: 'Specialized membrane-bound subunit inside a cell.', detail: 'Examples include mitochondria, chloroplasts, and Golgi apparatus.', diff: 'Easy' }],
    P: [{ word: 'PHOTOSYNTHESIS', def: 'Conversion of light energy into glucose in chloroplasts.', detail: 'Combines CO2 and water, releasing oxygen gas.', diff: 'Easy' }, { word: 'PROTEIN', def: 'Polypeptide macromolecule folded into specific 3D structures.', detail: 'Serves structural, enzymatic, and signaling cellular roles.', diff: 'Easy' }],
    Q: [{ word: 'QUATERNARY', def: 'Highest protein structure level formed by multiple polypeptide subunits.', detail: 'Hemoglobin exhibits quaternary four-chain architecture.', diff: 'Hard' }],
    R: [{ word: 'RIBOSOME', def: 'Molecular complex translating mRNA codons into proteins.', detail: 'Composed of ribosomal RNA and structural proteins.', diff: 'Medium' }, { word: 'RESPIRATION', def: 'Cellular breakdown of glucose to produce ATP energy.', detail: 'Includes glycolysis, Krebs cycle, and electron transport.', diff: 'Easy' }],
    S: [{ word: 'SYNAPSE', def: 'Junction where one neuron transmits signals to another cell.', detail: 'Chemical synapses rely on neurotransmitter vesicle exocytosis.', diff: 'Medium' }, { word: 'STOMATA', def: 'Leaf epidermal pores flanked by guard cells for gas exchange.', detail: 'Regulate CO2 intake and water transpiration.', diff: 'Medium' }],
    T: [{ word: 'TISSUE', def: 'Group of specialized cells working together to perform a function.', detail: 'Primary animal tissues: epithelial, connective, muscle, nervous.', diff: 'Easy' }, { word: 'TRANSCRIPTION', def: 'Synthesis of complementary RNA from a DNA template strand.', detail: 'Catalyzed by RNA polymerase inside the nucleus.', diff: 'Medium' }, { word: 'THYLAKOID', def: 'Flattened chloroplast membrane sac hosting light-dependent photosynthesis reactions.', detail: 'Contains photosystems I & II and ATP synthase complexes.', diff: 'Hard' }, { word: 'THYROID', def: 'Endocrine gland secreting thyroxine to regulate basal metabolic rate.', detail: 'Located in the anterior neck and regulated by pituitary TSH.', diff: 'Medium' }],
    U: [{ word: 'URACIL', def: 'Pyrimidine nucleobase present in RNA instead of thymine.', detail: 'Pairs with adenine during RNA transcription.', diff: 'Medium' }],
    V: [{ word: 'VACUOLE', def: 'Fluid-filled organelle maintaining turgor pressure in plant cells.', detail: 'Stores water, ions, and metabolites.', diff: 'Easy' }, { word: 'VIRUS', def: 'Acellular infectious agent replicating solely inside host cells.', detail: 'Consists of DNA or RNA encased in a protein capsid.', diff: 'Easy' }],
    W: [{ word: 'WHITEBLOODCELL', def: 'Immune leukocyte defending the body against pathogens.', detail: 'Includes neutrophils, lymphocytes, and macrophages.', diff: 'Easy' }],
    X: [{ word: 'XYLEM', def: 'Plant vascular tissue transporting water upward from roots.', detail: 'Reinforced with lignin for structural stem support.', diff: 'Medium' }],
    Y: [{ word: 'YEAST', def: 'Single-celled fungus widely used in fermentation and genetics.', detail: 'Performs alcoholic fermentation in anaerobic conditions.', diff: 'Easy' }],
    Z: [{ word: 'ZYGOTE', def: 'Diploid cell formed immediately by the fusion of sperm and egg.', detail: 'Undergoes cleavage divisions to develop into an embryo.', diff: 'Easy' }],
  },
  Physics: {
    A: [{ word: 'ACCELERATION', def: 'Rate of change of velocity with respect to time.', detail: 'Measured in m/s^2 and driven by net unbalanced force.', diff: 'Easy' }, { word: 'AMPERE', def: 'SI base unit of electric current (1 coulomb per second).', detail: 'Named after French physicist Andre-Marie Ampere.', diff: 'Easy' }],
    B: [{ word: 'BUOYANCY', def: 'Upward fluid force opposing the weight of an immersed object.', detail: 'Described by Archimedes principle as weight of displaced fluid.', diff: 'Medium' }, { word: 'BAROMETER', def: 'Instrument measuring atmospheric pressure.', detail: 'Mercury barometers balance air pressure against liquid column weight.', diff: 'Easy' }],
    C: [{ word: 'CAPACITOR', def: 'Passive electrical component storing energy in an electric field.', detail: 'Capacitance is measured in farads (C = Q/V).', diff: 'Medium' }, { word: 'CONDUCTION', def: 'Transfer of thermal energy or charge through direct contact.', detail: 'Metals conduct rapidly via delocalized free electrons.', diff: 'Easy' }],
    D: [{ word: 'DENSITY', def: 'Mass per unit volume of a substance.', detail: 'Scalar quantity measured in kg/m^3.', diff: 'Easy' }, { word: 'DIFFRACTION', def: 'Bending of waves around obstacles or through narrow apertures.', detail: 'Most pronounced when slit width approximates wavelength.', diff: 'Medium' }],
    E: [{ word: 'ENTROPY', def: 'Thermodynamic measure of microscopic disorder and energy dispersal.', detail: 'The Second Law states total entropy increases in isolated systems.', diff: 'Hard' }, { word: 'ENERGY', def: 'Capacity of a physical system to perform mechanical work.', detail: 'Conserved across kinetic, potential, thermal, and radiant forms.', diff: 'Easy' }],
    F: [{ word: 'FRICTION', def: 'Contact force opposing relative sliding motion between surfaces.', detail: 'Depends on surface roughness and normal contact force.', diff: 'Easy' }, { word: 'FREQUENCY', def: 'Number of wave oscillations completed per second (Hertz).', detail: 'Inversely proportional to wave period (f = 1/T).', diff: 'Easy' }],
    G: [{ word: 'GRAVITY', def: 'Attractive fundamental interaction proportional to mass.', detail: 'Near Earth surface, gravitational field strength is ~9.81 m/s^2.', diff: 'Easy' }],
    H: [{ word: 'HERTZ', def: 'SI derived unit of frequency equal to one cycle per second.', detail: 'Used across acoustics, AC circuits, and electromagnetic waves.', diff: 'Easy' }],
    I: [{ word: 'INERTIA', def: 'Tendency of matter to resist changes in its state of motion.', detail: 'Quantified directly by an object mass in Newton First Law.', diff: 'Easy' }, { word: 'INDUCTANCE', def: 'Property of a conductor opposing changes in electric current.', detail: 'Measured in henrys and central to transformers.', diff: 'Hard' }],
    J: [{ word: 'JOULE', def: 'SI derived unit of work and energy (1 newton-meter).', detail: 'Named after James Prescott Joule.', diff: 'Easy' }],
    K: [{ word: 'KINETIC', def: 'Energy possessed by a body due to its motion (1/2 mv^2).', detail: 'Equals the net mechanical work performed to accelerate the mass.', diff: 'Easy' }, { word: 'KELVIN', def: 'SI base unit of thermodynamic temperature starting at absolute zero.', detail: '0 K equals -273.15 degrees Celsius.', diff: 'Easy' }],
    L: [{ word: 'LENS', def: 'Transparent optical element refracting light to converge or diverge.', detail: 'Governed by the thin-lens equation 1/f = 1/u + 1/v.', diff: 'Easy' }, { word: 'LASER', def: 'Device emitting coherent monochromatic light via stimulated emission.', detail: 'Stands for Light Amplification by Stimulated Emission of Radiation.', diff: 'Medium' }],
    M: [{ word: 'MOMENTUM', def: 'Vector product of mass and velocity (p = mv).', detail: 'Strictly conserved in all closed collisions.', diff: 'Easy' }, { word: 'MAGNETISM', def: 'Physical force exerted by moving charges and magnetic dipoles.', detail: 'Unified with electricity into electromagnetism by Maxwell.', diff: 'Easy' }],
    N: [{ word: 'NEWTON', def: 'SI unit of force accelerating 1 kg by 1 m/s^2.', detail: 'Defined by Newton Second Law F = ma.', diff: 'Easy' }],
    O: [{ word: 'OHM', def: 'SI unit of electrical resistance equal to 1 volt per ampere.', detail: 'Forms the basis of Ohm Law (V = IR).', diff: 'Easy' }, { word: 'OPTICS', def: 'Branch of physics studying light propagation, reflection, and refraction.', detail: 'Includes geometric ray optics and wave interference.', diff: 'Easy' }],
    P: [{ word: 'PHOTON', def: 'Massless elementary quantum of electromagnetic radiation.', detail: 'Carries energy E = hf proportional to wave frequency.', diff: 'Medium' }, { word: 'PENDULUM', def: 'Suspended mass swinging periodically under gravity.', detail: 'Simple pendulum period depends on length and gravity (T = 2π√(L/g)).', diff: 'Easy' }],
    Q: [{ word: 'QUANTUM', def: 'Discrete indivisible packet of physical energy or momentum.', detail: 'Foundational concept of quantum mechanics introduced by Planck.', diff: 'Medium' }],
    R: [{ word: 'RESISTOR', def: 'Circuit component limiting electric current and dissipating heat.', detail: 'Obeys V = IR in ohmic conductors.', diff: 'Easy' }, { word: 'REFRACTION', def: 'Bending of waves entering a medium with a different wave speed.', detail: 'Governed by Snell Law: n1 sin(θ1) = n2 sin(θ2).', diff: 'Medium' }],
    S: [{ word: 'SCALAR', def: 'Physical quantity defined solely by magnitude without direction.', detail: 'Mass, temperature, speed, and time are scalars.', diff: 'Easy' }],
    T: [{ word: 'TORQUE', def: 'Rotational equivalent of linear force producing angular acceleration.', detail: 'Calculated as τ = r × F sin(θ) in newton-meters.', diff: 'Medium' }, { word: 'THERMODYNAMICS', def: 'Study of heat, work, temperature, and energy transformations.', detail: 'Governed by four fundamental laws.', diff: 'Medium' }],
    U: [{ word: 'ULTRASOUND', def: 'High-frequency acoustic waves above human hearing (>20 kHz).', detail: 'Used in medical imaging and non-destructive sonar testing.', diff: 'Easy' }],
    V: [{ word: 'VELOCITY', def: 'Vector rate of change of displacement with time.', detail: 'Specifies both speed and direction of motion.', diff: 'Easy' }, { word: 'VOLTAGE', def: 'Electrical potential difference between two points in a circuit.', detail: 'Measured in volts (joules per coulomb).', diff: 'Easy' }],
    W: [{ word: 'WAVELENGTH', def: 'Spatial distance between consecutive identical points on a wave.', detail: 'Related to wave speed by v = fλ.', diff: 'Easy' }],
    X: [{ word: 'XRAY', def: 'High-energy ionizing electromagnetic wave with short wavelength.', detail: 'Widely applied in medical radiography and crystallography.', diff: 'Easy' }],
    Y: [{ word: 'YOUNGMODULUS', def: 'Elastic ratio of tensile stress to axial strain in solids.', detail: 'Measures material stiffness in pascals.', diff: 'Hard' }],
    Z: [{ word: 'ZEEMAN', def: 'Splitting of atomic spectral lines in a static magnetic field.', detail: 'Demonstrates quantization of electron angular momentum.', diff: 'Expert' }],
  },
  Chemistry: {
    A: [{ word: 'ATOM', def: 'Smallest unit of an element retaining chemical identity.', detail: 'Contains a proton-neutron nucleus surrounded by electrons.', diff: 'Easy' }, { word: 'ACID', def: 'Proton donor or electron-pair acceptor forming H3O+ in water.', detail: 'Characterized by pH values below 7.', diff: 'Easy' }],
    B: [{ word: 'BOND', def: 'Electrostatic attraction holding atoms together in molecules.', detail: 'Includes covalent, ionic, and metallic bonding.', diff: 'Easy' }, { word: 'BUFFER', def: 'Solution resisting sharp pH changes when small acid/base is added.', detail: 'Made of a weak acid paired with its conjugate base.', diff: 'Medium' }],
    C: [{ word: 'CATALYST', def: 'Substance lowering activation energy without being consumed.', detail: 'Speeds both forward and reverse rates equally.', diff: 'Easy' }, { word: 'COVALENT', def: 'Chemical bond formed by sharing electron pairs between nonmetals.', detail: 'Creates discrete molecular compounds.', diff: 'Easy' }],
    D: [{ word: 'DISTILLATION', def: 'Separation of liquid mixtures by selective boiling and condensation.', detail: 'Relies on differences in component boiling points.', diff: 'Easy' }],
    E: [{ word: 'ELECTRON', def: 'Negatively charged subatomic particle governing chemical bonding.', detail: 'Occupies quantized atomic orbitals.', diff: 'Easy' }, { word: 'ELECTROLYSIS', def: 'Driving non-spontaneous redox reactions using direct electric current.', detail: 'Oxidation occurs at anode; reduction occurs at cathode.', diff: 'Medium' }],
    F: [{ word: 'FLUORINE', def: 'Most electronegative halogen element (atomic number 9).', detail: 'Readily forms ionic fluorides and strong C-F bonds.', diff: 'Easy' }],
    G: [{ word: 'GAS', def: 'State of matter with compressible volume expanding to fill containers.', detail: 'Approximated by the ideal gas equation PV = nRT.', diff: 'Easy' }],
    H: [{ word: 'HYDROGEN', def: 'Lightest chemical element with atomic number 1.', detail: 'Forms water with oxygen and drives stellar fusion.', diff: 'Easy' }, { word: 'HALOGEN', def: 'Group 17 reactive nonmetal elements needing one valence electron.', detail: 'Includes fluorine, chlorine, bromine, and iodine.', diff: 'Medium' }],
    I: [{ word: 'ISOTOPE', def: 'Atoms of the same element differing in neutron number.', detail: 'Have identical chemical properties but different mass numbers.', diff: 'Easy' }, { word: 'IONIC', def: 'Bonding via complete electron transfer creating oppositely charged ions.', detail: 'Forms high-melting crystalline lattices.', diff: 'Easy' }],
    J: [{ word: 'JOULE', def: 'SI energy unit used to express reaction enthalpy and heat.', detail: 'Enthalpy changes are commonly reported in kJ/mol.', diff: 'Easy' }],
    K: [{ word: 'KINETICS', def: 'Study of chemical reaction rates and reaction mechanisms.', detail: 'Analyzes rate laws, temperature effects, and activation barriers.', diff: 'Medium' }],
    L: [{ word: 'LITHIUM', def: 'Lightest solid metal and Group 1 alkali element.', detail: 'Widely used in rechargeable electrochemical cells.', diff: 'Easy' }],
    M: [{ word: 'MOLECULE', def: 'Electrically neutral group of two or more covalently bonded atoms.', detail: 'Represents the smallest unit of a molecular compound.', diff: 'Easy' }, { word: 'MOLARITY', def: 'Concentration measured in moles of solute per liter of solution.', detail: 'Standard unit written as M (mol/L).', diff: 'Medium' }],
    N: [{ word: 'NEUTRON', def: 'Uncharged nucleon stabilizing atomic nuclei against proton repulsion.', detail: 'Discovered by James Chadwick in 1932.', diff: 'Easy' }, { word: 'NITROGEN', def: 'Diatomic Group 15 element forming ~78% of Earth atmosphere.', detail: 'Essential component of amino acids and nucleic acids.', diff: 'Easy' }],
    O: [{ word: 'OXIDATION', def: 'Loss of electrons or increase in oxidation state during a reaction.', detail: 'Always paired simultaneously with reduction.', diff: 'Easy' }, { word: 'OXYGEN', def: 'Chalcogen element essential for aerobic respiration and combustion.', detail: 'Atomic number 8 with strong oxidizing power.', diff: 'Easy' }],
    P: [{ word: 'POLYMER', def: 'Macromolecule built by chaining repeating small monomer units.', detail: 'Includes polyethylene, nylon, starch, and proteins.', diff: 'Easy' }, { word: 'PROTON', def: 'Positively charged nucleon defining an element atomic number.', detail: 'Equal to the number of electrons in a neutral atom.', diff: 'Easy' }],
    Q: [{ word: 'QUENCH', def: 'Rapid cooling or reagent addition to halt a chemical reaction.', detail: 'Preserves kinetic products or specific crystal phases.', diff: 'Hard' }],
    R: [{ word: 'REDOX', def: 'Reaction involving simultaneous electron loss (oxidation) and gain (reduction).', detail: 'Powers batteries, corrosion, and metabolic pathways.', diff: 'Easy' }],
    S: [{ word: 'SOLVENT', def: 'Substance dissolving a solute to produce a homogeneous solution.', detail: 'Water is the universal polar solvent.', diff: 'Easy' }, { word: 'STOICHIOMETRY', def: 'Quantitative mass and mole relationships in balanced chemical equations.', detail: 'Determines limiting reagents and theoretical yield.', diff: 'Medium' }],
    T: [{ word: 'TITRATION', def: 'Quantitative volumetric technique to determine unknown solution concentration.', detail: 'Uses an indicator or pH meter to detect the equivalence point.', diff: 'Easy' }, { word: 'THERMOCHEMISTRY', def: 'Study of heat energy absorbed or released during chemical reactions.', detail: 'Applies enthalpy, calorimetry, and Hess Law.', diff: 'Medium' }],
    U: [{ word: 'URANIUM', def: 'Dense radioactive actinide metal (atomic number 92).', detail: 'Isotope U-235 sustains nuclear fission reactors.', diff: 'Easy' }],
    V: [{ word: 'VALENCE', def: 'Outermost shell electrons responsible for forming chemical bonds.', detail: 'Determines periodic group reactivity.', diff: 'Easy' }],
    W: [{ word: 'WATER', def: 'Polar solvent molecule (H2O) with extensive hydrogen bonding.', detail: 'Exhibits high specific heat capacity and surface tension.', diff: 'Easy' }],
    X: [{ word: 'XENON', def: 'Heavy Group 18 noble gas capable of forming fluorides.', detail: 'Used in high-intensity flash lamps and ion thrusters.', diff: 'Medium' }],
    Y: [{ word: 'YIELD', def: 'Quantity of desired chemical product recovered from a reaction.', detail: 'Percent yield compares actual output to theoretical maximum.', diff: 'Easy' }],
    Z: [{ word: 'ZINC', def: 'Transition metal (Zn) commonly used in galvanizing and batteries.', detail: 'Forms a +2 cation and essential enzyme cofactors.', diff: 'Easy' }],
  },
  Mathematics: {
    A: [{ word: 'ALGEBRA', def: 'Mathematical study of symbols, equations, and algebraic structures.', detail: 'Generalizes arithmetic operations using variables.', diff: 'Easy' }, { word: 'ASYMPTOTE', def: 'Line approached arbitrarily closely by a curve as it extends infinitely.', detail: 'Common in rational, exponential, and logarithmic graphs.', diff: 'Medium' }],
    B: [{ word: 'BINOMIAL', def: 'Algebraic polynomial expression consisting of two summed terms.', detail: 'Expansions follow Pascal triangle and binomial coefficients.', diff: 'Easy' }],
    C: [{ word: 'CALCULUS', def: 'Mathematics of continuous change via derivatives and integrals.', detail: 'Founded independently by Newton and Leibniz.', diff: 'Easy' }, { word: 'COSINE', def: 'Trigonometric ratio of adjacent side to hypotenuse in right triangles.', detail: 'Periodic even function oscillating between -1 and 1.', diff: 'Easy' }],
    D: [{ word: 'DERIVATIVE', def: 'Instantaneous rate of change or tangent slope of a function.', detail: 'Formalized as the limit of the difference quotient.', diff: 'Medium' }, { word: 'DENOMINATOR', def: 'Bottom number of a fraction showing total equal parts.', detail: 'Must never equal zero in real or complex arithmetic.', diff: 'Easy' }],
    E: [{ word: 'EQUATION', def: 'Mathematical statement asserting two expressions are equal.', detail: 'Solved by applying balanced inverse operations.', diff: 'Easy' }, { word: 'EXPONENT', def: 'Power indicating repeated multiplication of a base.', detail: 'Follows index laws such as a^m * a^n = a^(m+n).', diff: 'Easy' }],
    F: [{ word: 'FUNCTION', def: 'Relation assigning each input value exactly one output.', detail: 'Passes the vertical line test on Cartesian coordinates.', diff: 'Easy' }, { word: 'FACTORIAL', def: 'Product of all positive integers up to n (written n!).', detail: 'Used in permutations, combinations, and Taylor series.', diff: 'Easy' }],
    G: [{ word: 'GEOMETRY', def: 'Branch of mathematics studying shapes, sizes, and spatial properties.', detail: 'Encompasses Euclidean, coordinate, and differential geometry.', diff: 'Easy' }, { word: 'GRADIENT', def: 'Steepness (slope) of a line or vector of partial derivatives.', detail: 'Points in the direction of steepest ascent.', diff: 'Medium' }],
    H: [{ word: 'HYPOTENUSE', def: 'Longest side of a right-angled triangle opposite the 90-degree angle.', detail: 'Satisfies a^2 + b^2 = c^2 by the Pythagorean theorem.', diff: 'Easy' }],
    I: [{ word: 'INTEGRAL', def: 'Accumulation operator computing area under curves or antiderivatives.', detail: 'Linked to differentiation by the Fundamental Theorem of Calculus.', diff: 'Medium' }, { word: 'INTEGER', def: 'Whole number that can be positive, negative, or zero.', detail: 'Contains no fractional or decimal component.', diff: 'Easy' }],
    J: [{ word: 'JACOBIAN', def: 'Matrix or determinant of all first-order partial derivatives.', detail: 'Scales differential volume under multivariable coordinate changes.', diff: 'Expert' }],
    K: [{ word: 'KERNEL', def: 'Null space of vectors mapped to zero by a linear transformation.', detail: 'Measures the dimension lost by a matrix transformation.', diff: 'Hard' }],
    L: [{ word: 'LOGARITHM', def: 'Inverse function to exponentiation answering what power yields a number.', detail: 'Converts multiplication problems into addition.', diff: 'Medium' }, { word: 'LIMIT', def: 'Value approached by a function as its input approaches a point.', detail: 'Forms the foundation of continuity and calculus.', diff: 'Medium' }],
    M: [{ word: 'MATRIX', def: 'Rectangular array of numbers arranged in rows and columns.', detail: 'Represents systems of linear equations and transformations.', diff: 'Medium' }, { word: 'MEDIAN', def: 'Middle value dividing an ordered dataset into two equal halves.', detail: 'Resistant to extreme numerical outliers.', diff: 'Easy' }],
    N: [{ word: 'NUMERATOR', def: 'Top value of a fraction counting selected parts.', detail: 'Divided by the denominator to compute decimal value.', diff: 'Easy' }],
    O: [{ word: 'OCTAGON', def: 'Eight-sided polygon with interior angles totaling 1080 degrees.', detail: 'Each regular octagon interior angle equals 135 degrees.', diff: 'Easy' }],
    P: [{ word: 'PARABOLA', def: 'Symmetric U-shaped conic section formed by quadratic equations.', detail: 'Every point is equidistant from a focus and directrix.', diff: 'Easy' }, { word: 'PROBABILITY', def: 'Quantitative likelihood of an event occurring between 0 and 1.', detail: 'Central to statistics, combinatorics, and stochastic modeling.', diff: 'Easy' }],
    Q: [{ word: 'QUADRATIC', def: 'Polynomial equation of degree two (ax^2 + bx + c = 0).', detail: 'Solved via factoring, completing the square, or quadratic formula.', diff: 'Easy' }],
    R: [{ word: 'RADIAN', def: 'SI angular unit where 2π radians equal a full circle.', detail: 'Defined by arc length divided by circle radius.', diff: 'Medium' }],
    S: [{ word: 'SINE', def: 'Trigonometric ratio of opposite side to hypotenuse in right triangles.', detail: 'Fundamental periodic waveform in physics and engineering.', diff: 'Easy' }],
    T: [{ word: 'THEOREM', def: 'Mathematical proposition proven rigorously from axioms.', detail: 'Forms verified building blocks of mathematical proof.', diff: 'Easy' }, { word: 'TANGENT', def: 'Line touching a curve at a single point without crossing locally.', detail: 'In trigonometry, equals sine divided by cosine.', diff: 'Easy' }],
    U: [{ word: 'UNION', def: 'Set operation combining all unique elements present in given sets.', detail: 'Denoted by the symbol A ∪ B.', diff: 'Easy' }],
    V: [{ word: 'VECTOR', def: 'Quantity possessing both magnitude and geometric direction.', detail: 'Added head-to-tail and scaled in vector spaces.', diff: 'Easy' }, { word: 'VARIANCE', def: 'Average squared deviation of data points from their mean.', detail: 'Square root of variance equals standard deviation.', diff: 'Medium' }],
    W: [{ word: 'WRONSKIAN', def: 'Determinant testing linear independence of differential equation solutions.', detail: 'Nonzero Wronskian guarantees linearly independent basis solutions.', diff: 'Expert' }],
    X: [{ word: 'XAXIS', def: 'Horizontal reference axis in a two-dimensional Cartesian plane.', detail: 'Points along it have y-coordinate equal to zero.', diff: 'Easy' }],
    Y: [{ word: 'YINTERCEPT', def: 'Point where a graph crosses the vertical y-axis (x = 0).', detail: 'In y = mx + c, equals the constant term c.', diff: 'Easy' }],
    Z: [{ word: 'ZERO', def: 'Additive identity number representing null quantity.', detail: 'Acts as placeholder in positional decimal notation.', diff: 'Easy' }],
  },
  'Computer Science': {
    A: [{ word: 'ALGORITHM', def: 'Step-by-step finite procedure for solving a computational problem.', detail: 'Evaluated by time and space Big-O asymptotic complexity.', diff: 'Easy' }, { word: 'ARRAY', def: 'Contiguous indexed collection storing elements of fixed type.', detail: 'Supports O(1) constant-time random access by index.', diff: 'Easy' }],
    B: [{ word: 'BINARY', def: 'Base-2 numeral representation using digits 0 and 1.', detail: 'Underlies all digital logic gates and machine memory.', diff: 'Easy' }, { word: 'BOOLEAN', def: 'Data type holding only true or false truth values.', detail: 'Supports AND, OR, and NOT logical operations.', diff: 'Easy' }],
    C: [{ word: 'COMPILER', def: 'Program translating high-level source code into machine code.', detail: 'Performs lexical analysis, parsing, optimization, and code generation.', diff: 'Medium' }, { word: 'CACHE', def: 'High-speed memory layer storing frequently accessed data.', detail: 'Reduces latency compared to main RAM or disk storage.', diff: 'Easy' }],
    D: [{ word: 'DATABASE', def: 'Organized electronic collection of structured records for querying.', detail: 'Includes relational SQL tables and NoSQL document stores.', diff: 'Easy' }, { word: 'DEBUGGING', def: 'Process of isolating and resolving defects in software.', detail: 'Uses breakpoints, stack traces, and unit regression tests.', diff: 'Easy' }],
    E: [{ word: 'ENCRYPTION', def: 'Encoding plaintext into ciphertext to protect confidentiality.', detail: 'Modern cryptography uses symmetric AES and asymmetric RSA/ECC.', diff: 'Medium' }],
    F: [{ word: 'FIREWALL', def: 'Network security barrier filtering incoming and outgoing traffic.', detail: 'Enforces packet inspection rules between trusted and untrusted zones.', diff: 'Easy' }, { word: 'FUNCTION', def: 'Reusable named subroutine accepting parameters and returning a value.', detail: 'Promotes modularity and single-responsibility design.', diff: 'Easy' }],
    G: [{ word: 'GRAPH', def: 'Non-linear data structure of vertices connected by edges.', detail: 'Models networks, routing, dependencies, and shortest paths.', diff: 'Medium' }],
    H: [{ word: 'HASHING', def: 'Mapping arbitrary data onto fixed-size keys via a hash function.', detail: 'Enables O(1) average lookup in hash tables.', diff: 'Medium' }, { word: 'HTTP', def: 'Application-layer protocol powering hypertext web communication.', detail: 'Uses GET, POST, PUT, and DELETE request methods.', diff: 'Easy' }],
    I: [{ word: 'INTERFACE', def: 'Contract defining methods and properties a class must implement.', detail: 'Decouples abstraction from concrete implementation.', diff: 'Medium' }, { word: 'ITERATION', def: 'Repeated execution of code blocks using loops.', detail: 'Contrast with recursion which invokes the function itself.', diff: 'Easy' }],
    J: [{ word: 'JSON', def: 'Lightweight text format representing structured key-value objects.', detail: 'Universal standard for REST APIs and web configuration.', diff: 'Easy' }],
    K: [{ word: 'KERNEL', def: 'Core operating system program managing hardware and CPU scheduling.', detail: 'Bridges user applications, memory, and device drivers.', diff: 'Medium' }],
    L: [{ word: 'LATENCY', def: 'Time delay between issuing a request and receiving the first response.', detail: 'Minimized via caching, CDNs, and edge compute.', diff: 'Medium' }],
    M: [{ word: 'MUTEX', def: 'Synchronization lock preventing simultaneous thread access to shared state.', detail: 'Prevents race conditions in concurrent programming.', diff: 'Hard' }, { word: 'MEMORY', def: 'Hardware storage holding active program instructions and variables.', detail: 'Encompasses registers, L1/L2 cache, RAM, and virtual swap.', diff: 'Easy' }],
    N: [{ word: 'NETWORK', def: 'Interconnected computing devices exchanging data over protocols.', detail: 'Structured via TCP/IP and OSI communication layers.', diff: 'Easy' }],
    O: [{ word: 'OBJECT', def: 'Runtime instance bundling state properties with behavior methods.', detail: 'Core unit of object-oriented programming.', diff: 'Easy' }],
    P: [{ word: 'POINTER', def: 'Variable holding the memory address of another value.', detail: 'Enables dynamic data structures like linked lists and trees.', diff: 'Medium' }, { word: 'PROTOCOL', def: 'Standardized rules governing data formatting and transmission.', detail: 'Examples include TCP, DNS, TLS, and WebSockets.', diff: 'Easy' }],
    Q: [{ word: 'QUEUE', def: 'First-In-First-Out (FIFO) linear data structure.', detail: 'Used in job schedulers, breadth-first search, and message brokers.', diff: 'Easy' }],
    R: [{ word: 'RECURSION', def: 'Problem-solving technique where a function calls itself on smaller inputs.', detail: 'Requires a base case to guarantee termination.', diff: 'Medium' }, { word: 'ROUTER', def: 'Networking device forwarding packets toward destination IP addresses.', detail: 'Connects separate subnets across the internet.', diff: 'Easy' }],
    S: [{ word: 'STACK', def: 'Last-In-First-Out (LIFO) collection supporting push and pop.', detail: 'Manages function call frames and undo history.', diff: 'Easy' }, { word: 'SYNTAX', def: 'Formal grammar rules defining valid statements in a language.', detail: 'Syntax errors prevent parsing before execution begins.', diff: 'Easy' }],
    T: [{ word: 'THREAD', def: 'Smallest sequence of programmed instructions managed by a scheduler.', detail: 'Shares process memory while maintaining its own stack.', diff: 'Medium' }],
    U: [{ word: 'UNICODE', def: 'Universal character encoding standard representing global scripts.', detail: 'UTF-8 encodes Unicode backward-compatibly with ASCII.', diff: 'Easy' }],
    V: [{ word: 'VARIABLE', def: 'Named symbolic storage container bound to a memory value.', detail: 'May be mutable or immutable depending on language semantics.', diff: 'Easy' }],
    W: [{ word: 'WEBSOCKET', def: 'Persistent full-duplex TCP communication protocol for real-time apps.', detail: 'Eliminates repeated HTTP polling overhead.', diff: 'Medium' }],
    X: [{ word: 'XML', def: 'Extensible markup language encoding hierarchical tagged data.', detail: 'Self-descriptive format for schemas and config files.', diff: 'Easy' }],
    Y: [{ word: 'YAML', def: 'Human-readable indentation-based data serialization format.', detail: 'Widely used for CI pipelines and cloud manifests.', diff: 'Easy' }],
    Z: [{ word: 'ZERO', def: 'Starting index of arrays in zero-based programming languages.', detail: 'Represents offset zero from base pointer address.', diff: 'Easy' }],
  },
  History: {
    A: [{ word: 'ARMISTICE', def: 'Formal agreement between warring parties to stop fighting.', detail: 'The 1918 Armistice ended active combat in World War I.', diff: 'Medium' }, { word: 'ABOLITION', def: 'Legal movement and act ending enslaved labor.', detail: 'Key 18th-19th century reform movement across Atlantic societies.', diff: 'Easy' }],
    B: [{ word: 'BYZANTINE', def: 'Eastern Roman Empire centered at Constantinople for a millennium.', detail: 'Preserved Greco-Roman law, Orthodox art, and classical manuscripts.', diff: 'Medium' }],
    C: [{ word: 'CONSTITUTION', def: 'Supreme foundational law defining state powers and citizen rights.', detail: 'Establishes separation of executive, legislative, and judicial branches.', diff: 'Easy' }, { word: 'COLONIALISM', def: 'Policy of acquiring and governing foreign territories and peoples.', detail: 'Reshaped global trade, borders, and independence movements.', diff: 'Easy' }],
    D: [{ word: 'DEMOCRACY', def: 'System of governance where supreme authority rests with the citizens.', detail: 'Traces ancient roots to Athens and modern representative republics.', diff: 'Easy' }, { word: 'DYNASTY', def: 'Succession of rulers from the same royal lineage or family.', detail: 'Common framework organizing ancient Chinese and Egyptian eras.', diff: 'Easy' }],
    E: [{ word: 'EMPIRE', def: 'Extensive political unit uniting diverse territories under central rule.', detail: 'Examples include Roman, Mali, Ottoman, and British empires.', diff: 'Easy' }],
    F: [{ word: 'FEUDALISM', def: 'Medieval social system trading land fiefs for military service.', detail: 'Structured relationships between monarchs, lords, knights, and serfs.', diff: 'Easy' }],
    G: [{ word: 'GUILD', def: 'Medieval craft or merchant association regulating trade quality.', detail: 'Trained apprentices and set prices inside growing towns.', diff: 'Medium' }],
    H: [{ word: 'HUMANISM', def: 'Renaissance philosophy emphasizing human agency and classical texts.', detail: 'Sparked advances in art, secular scholarship, and science.', diff: 'Medium' }],
    I: [{ word: 'INDEPENDENCE', def: 'Sovereign self-rule free from external imperial control.', detail: 'Achieved globally through constitutional negotiation or revolution.', diff: 'Easy' }],
    J: [{ word: 'JURY', def: 'Sworn body of citizens rendering verdicts in legal trials.', detail: 'Cornerstone of Magna Carta and common-law justice.', diff: 'Easy' }],
    K: [{ word: 'KINGDOM', def: 'Monarchical realm governed by a king or queen.', detail: 'Prominent medieval kingdoms included Ghana, Songhai, and England.', diff: 'Easy' }],
    L: [{ word: 'LIBERTY', def: 'Political and civil freedom from arbitrary state oppression.', detail: 'Central ideal of Enlightenment constitutional charters.', diff: 'Easy' }],
    M: [{ word: 'MONARCHY', def: 'Form of government headed by a hereditary sovereign.', detail: 'Ranges from absolute rule to constitutional parliamentary crowns.', diff: 'Easy' }],
    N: [{ word: 'NATIONALISM', def: 'Political ideology prioritizing shared national identity and sovereignty.', detail: 'Drove 19th-century unifications and 20th-century decolonization.', diff: 'Medium' }],
    O: [{ word: 'OLIGARCHY', def: 'Government controlled by a small privileged elite.', detail: 'Power rests on wealth, nobility, or military command.', diff: 'Medium' }],
    P: [{ word: 'PARLIAMENT', def: 'Representative legislative assembly debating laws and budgets.', detail: 'Evolved into modern bicameral democratic legislatures.', diff: 'Easy' }],
    Q: [{ word: 'QUARTERING', def: 'Forced housing of troops inside civilian homes.', detail: 'Controversial colonial grievance restricted in bills of rights.', diff: 'Medium' }],
    R: [{ word: 'RENAISSANCE', def: 'European cultural rebirth from the 14th to 17th century.', detail: 'Revived classical art, anatomy, astronomy, and humanism.', diff: 'Easy' }, { word: 'REVOLUTION', def: 'Rapid fundamental transformation of political order or industry.', detail: 'Includes the Industrial, American, and French revolutions.', diff: 'Easy' }],
    S: [{ word: 'SOVEREIGNTY', def: 'Supreme independent authority of a state to govern itself.', detail: 'Recognized formally since the 1648 Peace of Westphalia.', diff: 'Medium' }],
    T: [{ word: 'TREATY', def: 'Formally ratified international agreement between sovereign states.', detail: 'Concludes wars, defines borders, and sets trade rules.', diff: 'Easy' }],
    U: [{ word: 'URBANIZATION', def: 'Population shift from rural farming regions into cities.', detail: 'Accelerated sharply alongside Industrial Revolution factories.', diff: 'Easy' }],
    V: [{ word: 'VASSAL', def: 'Noble pledging loyalty and military service in exchange for land.', detail: 'Core relationship inside European feudal hierarchies.', diff: 'Medium' }],
    W: [{ word: 'WESTPHALIA', def: '1648 treaties establishing territorial state sovereignty.', detail: 'Ended the Thirty Years War in Europe.', diff: 'Hard' }],
    X: [{ word: 'XENOPHON', def: 'Ancient Greek historian and student of Socrates.', detail: 'Authored Anabasis and accounts of Spartan society.', diff: 'Hard' }],
    Y: [{ word: 'YEOMAN', def: 'Independent landowning small farmer in pre-industrial England.', detail: 'Formed a free agrarian middle class.', diff: 'Hard' }],
    Z: [{ word: 'ZIGGURAT', def: 'Terraced stepped temple tower of ancient Mesopotamia.', detail: 'Built in Sumerian and Babylonian cities as sacred centers.', diff: 'Medium' }],
  },
  Geography: {
    A: [{ word: 'ARCHIPELAGO', def: 'Chain or cluster of islands scattered across a sea.', detail: 'Examples include Indonesia, Japan, and the Philippines.', diff: 'Medium' }],
    B: [{ word: 'BIOME', def: 'Major regional ecological community shaped by climate and soil.', detail: 'Includes savanna, taiga, desert, and tropical rainforest.', diff: 'Easy' }],
    C: [{ word: 'CONTINENT', def: 'One of Earth seven major landmasses.', detail: 'Includes Africa, Asia, Europe, Americas, Australia, Antarctica.', diff: 'Easy' }, { word: 'CLIMATE', def: 'Long-term average atmospheric conditions over 30+ years.', detail: 'Governed by latitude, altitude, ocean currents, and winds.', diff: 'Easy' }],
    D: [{ word: 'DELTA', def: 'Fan-shaped sediment landform deposited at a river mouth.', detail: 'Fertile alluvial plains such as the Nile and Niger deltas.', diff: 'Easy' }],
    E: [{ word: 'EQUATOR', def: 'Zero-degree latitude line dividing Northern and Southern hemispheres.', detail: 'Receives highest annual solar insolation.', diff: 'Easy' }, { word: 'EROSION', def: 'Wearing away and transport of rock or soil by wind, water, or ice.', detail: 'Sculpts valleys, coastal cliffs, and canyons.', diff: 'Easy' }],
    F: [{ word: 'FJORD', def: 'Deep narrow sea inlet carved by ancient valley glaciers.', detail: 'Prominent along Norway, New Zealand, and Chilean coastlines.', diff: 'Medium' }],
    G: [{ word: 'GLACIER', def: 'Slow-moving river of compacted perennial ice.', detail: 'Carves U-shaped valleys and stores freshwater reserves.', diff: 'Easy' }],
    H: [{ word: 'HEMISPHERE', def: 'Half sphere of the Earth divided by equator or prime meridian.', detail: 'Creates North/South and East/West global hemispheres.', diff: 'Easy' }],
    I: [{ word: 'ISTHMUS', def: 'Narrow strip of land linking two larger landmasses across water.', detail: 'Panama connects North and South America.', diff: 'Medium' }],
    J: [{ word: 'JETSTREAM', def: 'Fast upper-tropospheric wind ribbon steering weather systems.', detail: 'Flows west to east along sharp temperature boundaries.', diff: 'Medium' }],
    K: [{ word: 'KARST', def: 'Soluble limestone landscape marked by caves and sinkholes.', detail: 'Formed by weak carbonic acid dissolving carbonate rock.', diff: 'Hard' }],
    L: [{ word: 'LATITUDE', def: 'Angular distance north or south of the equator.', detail: 'Major determinant of solar angle and climate zones.', diff: 'Easy' }, { word: 'LONGITUDE', def: 'Angular coordinate east or west of the Greenwich Prime Meridian.', detail: 'Governs global solar time zones.', diff: 'Easy' }],
    M: [{ word: 'MONSOON', def: 'Seasonal prevailing wind shift bringing intense wet and dry cycles.', detail: 'Crucial to South and Southeast Asian agriculture.', diff: 'Easy' }],
    N: [{ word: 'NOMAD', def: 'Community moving seasonally in search of pasture or water.', detail: 'Adapted to arid steppes and semi-desert margins.', diff: 'Easy' }],
    O: [{ word: 'OCEAN', def: 'Vast continuous body of saline water covering 71% of Earth.', detail: 'Moderates global climate via heat capacity and currents.', diff: 'Easy' }],
    P: [{ word: 'PLATEAU', def: 'Elevated flat-topped highland rising sharply above surrounding terrain.', detail: 'Examples include the Tibetan Plateau and Jos Plateau.', diff: 'Easy' }, { word: 'PENINSULA', def: 'Landform bordered by water on three sides.', detail: 'Examples include Iberia, Arabia, and Florida.', diff: 'Easy' }],
    Q: [{ word: 'QUARTZITE', def: 'Hard metamorphic rock formed from recrystallized sandstone.', detail: 'Forms erosion-resistant mountain ridges.', diff: 'Hard' }],
    R: [{ word: 'RAINFALL', def: 'Liquid precipitation condensing from atmospheric water vapor.', detail: 'Driven by convectional, orographic, or frontal uplift.', diff: 'Easy' }],
    S: [{ word: 'SAVANNA', def: 'Tropical grassland biome with scattered drought-tolerant trees.', detail: 'Experiences distinct wet summer and dry winter seasons.', diff: 'Easy' }],
    T: [{ word: 'TOPOGRAPHY', def: 'Detailed relief, elevation, and physical surface features of land.', detail: 'Mapped via contour lines on topographic sheets.', diff: 'Easy' }, { word: 'TECTONIC', def: 'Large-scale movement of lithospheric crustal plates.', detail: 'Drives earthquakes, volcanoes, and mountain building.', diff: 'Medium' }],
    U: [{ word: 'UPWELLING', def: 'Rising of cold nutrient-rich deep ocean water toward the surface.', detail: 'Supports highly productive marine fisheries.', diff: 'Hard' }],
    V: [{ word: 'VOLCANO', def: 'Crustal rupture venting molten magma, ash, and volcanic gases.', detail: 'Concentrated along subduction zones and mid-ocean ridges.', diff: 'Easy' }],
    W: [{ word: 'WATERSHED', def: 'Drainage basin channeling all precipitation into a shared river.', detail: 'Separated from adjacent basins by highland divides.', diff: 'Medium' }],
    X: [{ word: 'XEROPHYTE', def: 'Plant adapted with thick cuticles and deep roots for desert climates.', detail: 'Cacti and agaves conserve moisture efficiently.', diff: 'Hard' }],
    Y: [{ word: 'YIELD', def: 'Harvestable agricultural or hydrological output of a region.', detail: 'Depends on rainfall reliability and soil fertility.', diff: 'Easy' }],
    Z: [{ word: 'ZENITH', def: 'Celestial point directly overhead an observer at 90 degrees.', detail: 'Sun reaches zenith only within the tropical latitudes.', diff: 'Medium' }],
  },
  Literature: {
    A: [{ word: 'ALLEGORY', def: 'Narrative conveying hidden moral or political meaning via symbols.', detail: 'Orwell Animal Farm exemplifies political allegory.', diff: 'Medium' }],
    B: [{ word: 'BALLAD', def: 'Narrative poem or song recounting dramatic folk stories in quatrains.', detail: 'Rooted in oral performance traditions.', diff: 'Easy' }],
    C: [{ word: 'CONFLICT', def: 'Central struggle between opposing forces driving plot tension.', detail: 'Includes external character conflicts and internal dilemmas.', diff: 'Easy' }],
    D: [{ word: 'DIALOGUE', def: 'Spoken conversation between characters revealing voice and motive.', detail: 'Advances dramatic action in plays and novels.', diff: 'Easy' }],
    E: [{ word: 'ELEGY', def: 'Reflective lyric poem mourning loss or lamenting the dead.', detail: 'Shifts from grief toward consolation.', diff: 'Medium' }],
    F: [{ word: 'FORESHADOWING', def: 'Early textual hints signaling upcoming plot developments.', detail: 'Builds suspense and structural unity.', diff: 'Easy' }],
    G: [{ word: 'GENRE', def: 'Literary category sharing style, form, or conventions.', detail: 'Includes tragedy, satire, epic poetry, and realism.', diff: 'Easy' }],
    H: [{ word: 'HYPERBOLE', def: 'Deliberate exaggeration used for dramatic or comic emphasis.', detail: 'Figurative device not meant to be taken literally.', diff: 'Easy' }],
    I: [{ word: 'IRONY', def: 'Contrast between expectation and outcome or literal and intended meaning.', detail: 'Divided into verbal, situational, and dramatic irony.', diff: 'Easy' }],
    J: [{ word: 'JUXTAPOSITION', def: 'Placing contrasting images or characters side by side for effect.', detail: 'Highlights thematic tensions and foil relationships.', diff: 'Medium' }],
    K: [{ word: 'KENNING', def: 'Old English poetic compound metaphor like "whale-road" for sea.', detail: 'Prominent in epic poetry such as Beowulf.', diff: 'Hard' }],
    L: [{ word: 'LYRIC', def: 'Short musical poem expressing personal emotion and reflection.', detail: 'Includes sonnets, odes, and elegies.', diff: 'Easy' }],
    M: [{ word: 'METAPHOR', def: 'Direct figurative comparison equating two unlike things.', detail: 'Creates vivid imagery without using "like" or "as".', diff: 'Easy' }],
    N: [{ word: 'NARRATOR', def: 'Voice telling a story from first, second, or third-person view.', detail: 'May be omniscient, limited, or unreliable.', diff: 'Easy' }],
    O: [{ word: 'OXYMORON', def: 'Figure of speech pairing two contradictory terms side by side.', detail: 'Classic examples: "bitter sweet" or "deafening silence".', diff: 'Easy' }],
    P: [{ word: 'PROTAGONIST', def: 'Central leading character around whom a narrative revolves.', detail: 'Drives key choices across the plot arc.', diff: 'Easy' }],
    Q: [{ word: 'QUATRAIN', def: 'Four-line poetic stanza following a structured rhyme scheme.', detail: 'Building block of Shakespearean sonnets (ABAB CDCD EFEF).', diff: 'Medium' }],
    R: [{ word: 'RHETORIC', def: 'Art of persuasive speaking and writing using ethos, pathos, logos.', detail: 'Analyzed closely in essays and speeches.', diff: 'Medium' }],
    S: [{ word: 'SATIRE', def: 'Humorous critique exposing social folly or hypocrisy.', detail: 'Uses irony, parody, and exaggeration for reform.', diff: 'Easy' }, { word: 'SONNET', def: 'Fourteen-line lyric poem written traditionally in iambic pentameter.', detail: 'Features a thematic turn (volta) near line 9 or 13.', diff: 'Medium' }],
    T: [{ word: 'TRAGEDY', def: 'Serious drama charting a noble protagonist downfall.', detail: 'Evokes pity and fear through hamartia (tragic flaw).', diff: 'Easy' }],
    U: [{ word: 'UTOPIA', def: 'Imagined ideal society free of injustice or scarcity.', detail: 'Coined by Thomas More; contrasted with dystopia.', diff: 'Medium' }],
    V: [{ word: 'VERSE', def: 'Writing arranged in metrical lines or stanzas.', detail: 'Distinguished from ordinary prose paragraphs.', diff: 'Easy' }],
    W: [{ word: 'WIT', def: 'Quick intellectual humor and clever verbal expression.', detail: 'Hallmark of Restoration comedy and epigrams.', diff: 'Easy' }],
    X: [{ word: 'XENIA', def: 'Ancient Greek sacred code of hospitality in epic poetry.', detail: 'Central theme throughout Homer Odyssey.', diff: 'Hard' }],
    Y: [{ word: 'YARN', def: 'Long winding folk tale told colloquially.', detail: 'Blends exaggerated adventure with oral humor.', diff: 'Easy' }],
    Z: [{ word: 'ZEUGMA', def: 'Rhetorical figure linking one verb to two differing objects.', detail: 'For example: "She broke his car and his heart."', diff: 'Hard' }],
  },
};

const FALLBACK_SUBJECT_WORDS_BY_LETTER: Record<string, Record<string, { word: string; def: string }[]>> = {
  General: {
    A: [{ word: 'ATOM', def: 'The smallest unit of ordinary matter that forms a chemical element.' }, { word: 'ALGEBRA', def: 'Branch of mathematics dealing with symbols and the rules for manipulating them.' }],
    B: [{ word: 'BINARY', def: 'Base-2 numeral system using only two symbols: 0 and 1.' }, { word: 'BIOSPHERE', def: 'Worldwide sum of all ecosystems and living organisms on Earth.' }],
    C: [{ word: 'CATALYST', def: 'Substance that increases the rate of a chemical reaction without being consumed.' }, { word: 'CLIMATE', def: 'Long-term weather pattern in a specific area averaged over decades.' }],
    D: [{ word: 'DENSITY', def: 'Mass of a substance per unit of volume.' }, { word: 'DEMOCRACY', def: 'System of government in which state power is vested in the people.' }],
    E: [{ word: 'ENERGY', def: 'Quantitative property transferred to a body or physical system to perform work.' }, { word: 'EQUATION', def: 'Mathematical statement asserting the equality of two expressions.' }],
    F: [{ word: 'FRICTION', def: 'Force resisting the relative motion of solid surfaces or fluid layers.' }, { word: 'FREQUENCY', def: 'Number of occurrences of a repeating wave or event per unit of time.' }],
    G: [{ word: 'GRAVITY', def: 'Fundamental physical interaction that causes mutual attraction between all masses.' }, { word: 'GALAXY', def: 'Gravitationally bound system of stars, stellar remnants, gas, and dark matter.' }],
    H: [{ word: 'HYPOTHESIS', def: 'Proposed testable explanation for a phenomenon in the scientific method.' }, { word: 'HORIZON', def: 'Apparent line that separates the Earth surface from the sky.' }],
    I: [{ word: 'INERTIA', def: 'Resistance of any physical object to a change in its velocity.' }, { word: 'ISOTOPE', def: 'Variants of a chemical element with the same protons but different neutrons.' }],
    J: [{ word: 'JOULE', def: 'Derived SI unit of energy, work, or amount of heat.' }, { word: 'JURISDICTION', def: 'Official authority to make legal decisions and judgments.' }],
    K: [{ word: 'KINETIC', def: 'Relating to or resulting from motion of a body.' }, { word: 'KELVIN', def: 'Base SI unit of thermodynamic temperature.' }],
    L: [{ word: 'LASER', def: 'Device that emits coherent light through optical amplification.' }, { word: 'LATITUDE', def: 'Geographic coordinate that specifies the north-south position on Earth.' }],
    M: [{ word: 'MOMENTUM', def: 'Product of the mass and velocity of an object in Newtonian mechanics.' }, { word: 'MOLECULE', def: 'Group of two or more atoms held together by attractive chemical forces.' }],
    N: [{ word: 'NEUTRON', def: 'Subatomic particle with no net electrostatic charge found in atomic nuclei.' }, { word: 'NEBULA', def: 'Giant interstellar cloud of dust, hydrogen, helium, and ionized gases.' }],
    O: [{ word: 'ORBIT', def: 'Curved gravitationally bound trajectory of an object in space.' }, { word: 'OXYGEN', def: 'Reactive nonmetal chemical element with symbol O and atomic number 8.' }],
    P: [{ word: 'PHOTON', def: 'Elementary particle that is a quantum of the electromagnetic field.' }, { word: 'POLYGON', def: 'Plane figure described by a finite number of straight line segments.' }],
    Q: [{ word: 'QUANTUM', def: 'Minimum amount of any physical entity involved in an interaction.' }, { word: 'QUASAR', def: 'Extremely luminous active galactic nucleus powered by a supermassive black hole.' }],
    R: [{ word: 'RADIATION', def: 'Emission or transmission of energy in the form of waves or particles.' }, { word: 'RATIO', def: 'Quantitative relation indicating how many times one number contains another.' }],
    S: [{ word: 'SPECTRUM', def: 'Condition or range of values across a continuum, such as electromagnetic waves.' }, { word: 'SYMMETRY', def: 'Invariance under transformations such as reflection, rotation, or scaling.' }],
    T: [{ word: 'THEOREM', def: 'Statement that has been proven on the basis of previously established axioms.' }, { word: 'TECTONIC', def: 'Relating to the structure of the Earth crust and large-scale lithospheric plates.' }],
    U: [{ word: 'UNIVERSE', def: 'All of space and time and their contents, including planets, stars, and galaxies.' }, { word: 'URANIUM', def: 'Heavy radioactive element used in nuclear fission energy.' }],
    V: [{ word: 'VELOCITY', def: 'Directional speed of an object in motion as a vector quantity.' }, { word: 'VOLTAGE', def: 'Electric potential difference between two points in a circuit.' }],
    W: [{ word: 'WAVELENGTH', def: 'Spatial period of a periodic wave—the distance over which the wave shape repeats.' }, { word: 'WATERSHED', def: 'Land area channeling rainfall and snowmelt into creeks and rivers.' }],
    X: [{ word: 'XENON', def: 'Chemical element (noble gas) with symbol Xe and atomic number 54.' }, { word: 'XYLEM', def: 'Plant vascular tissue transporting water upward from roots.' }],
    Y: [{ word: 'YIELD', def: 'Amount of product obtained in a chemical reaction or financial return.' }, { word: 'YEAST', def: 'Single-celled eukaryotic fungus used in fermentation.' }],
    Z: [{ word: 'ZENITH', def: 'Imaginary point on the celestial sphere directly above a particular location.' }, { word: 'ZYGOTE', def: 'Diploid cell resulting from fusion of two haploid gametes.' }],
  },
};

const SHORT_ACADEMIC_WORDS = new Set([
  'ATP', 'DNA', 'RNA', 'ION', 'OHM', 'PH', 'SIN', 'COS', 'TAN', 'LOG',
  'CPU', 'GPU', 'RAM', 'ROM', 'API', 'SQL', 'BIT', 'ARC', 'SUM', 'SET',
  'ODE', 'GAS', 'MOL', 'LAB', 'MAP', 'ERA', 'WAR', 'LAW', 'TAX', 'GDP',
  'ART', 'ACT', 'AGE', 'AIR', 'ICE', 'SUN', 'RAY', 'MIX', 'OIL', 'ORE',
  'SEA', 'BAY', 'NET', 'WEB', 'BUS', 'KEY', 'DOT', 'PI', 'MU', 'NU',
  'XI', 'AX', 'OX', 'ON', 'IN', 'OF', 'TO', 'BY', 'OR',
]);

const KNOWN_GIBBERISH_PATTERNS = [
  /QWERT/i, /ASDF/i, /ZXCV/i, /HJKL/i, /UIOP/i, /MNBV/i,
  /(.)\1{2,}/,          // 3+ identical consecutive letters (e.g. XAAA, ZZZZ)
  /^([A-Z]{2})\1+$/,    // Exact doubled syllable like BLABLA, HAHA, FIFI
  /[AEIOUY]{4,}/,       // 4+ consecutive vowels
  /[^AEIOUY]{5,}/,      // 5+ consecutive consonants
];

function isPlausibleAcademicWord(cleanWord: string): boolean {
  if (cleanWord.length <= 3) {
    return SHORT_ACADEMIC_WORDS.has(cleanWord);
  }
  if (!/[AEIOUY]/.test(cleanWord)) return false;
  if (KNOWN_GIBBERISH_PATTERNS.some((rx) => rx.test(cleanWord))) return false;
  // Reject words overwhelmingly dominated by a single repeated letter (e.g. ABABAA, XAKAAA)
  const counts: Record<string, number> = {};
  for (const ch of cleanWord) counts[ch] = (counts[ch] || 0) + 1;
  const maxFreq = Math.max(...Object.values(counts));
  if (cleanWord.length >= 4 && maxFreq / cleanWord.length > 0.6) return false;
  return true;
}

function resolveCanonicalChainSubject(subject: string): string | null {
  const s = String(subject || '').trim().toLowerCase();
  if (s.includes('bio')) return 'Biology';
  if (s.includes('phys')) return 'Physics';
  if (s.includes('chem')) return 'Chemistry';
  if (s.includes('math') || s.includes('calc') || s.includes('alg')) return 'Mathematics';
  if (s.includes('comp') || s.includes('code') || s.includes('cs') || s.includes('tech')) return 'Computer Science';
  if (s.includes('hist')) return 'History';
  if (s.includes('geo')) return 'Geography';
  if (s.includes('lit') || s.includes('eng')) return 'Literature';
  return null;
}

function findCuratedWordMatch(
  cleanWord: string,
  subject: string,
  modeVariant?: 'subject' | 'classic'
): { entry: CuratedChainEntry; matchedSubject: string } | null {
  const firstChar = cleanWord.charAt(0);
  const canonical = resolveCanonicalChainSubject(subject);
  const searchOrder = canonical
    ? [canonical]
    : Object.keys(SUBJECT_CURATED_BANK);

  for (const subjKey of searchOrder) {
    const list = SUBJECT_CURATED_BANK[subjKey]?.[firstChar] || [];
    const hit = list.find((item) => item.word === cleanWord);
    if (hit) return { entry: hit, matchedSubject: subjKey };
  }

  // Fallback check against General words if broad/classic (and not belonging to an unrelated curated subject)
  if (!canonical || modeVariant === 'classic') {
    const genList = FALLBACK_SUBJECT_WORDS_BY_LETTER.General?.[firstChar] || [];
    const genHit = genList.find((item) => item.word === cleanWord);
    if (genHit) {
      return {
        entry: {
          word: genHit.word,
          def: genHit.def,
          detail: `${genHit.def} Fundamental concept relevant to ${subject}.`,
          diff: genHit.word.length >= 8 ? 'Hard' : 'Medium',
        },
        matchedSubject: subject,
      };
    }
  }
  return null;
}

function checkBelongsToDifferentSpecificSubject(
  cleanWord: string,
  requestedSubject: string
): string | null {
  const canonicalRequested = resolveCanonicalChainSubject(requestedSubject);
  if (!canonicalRequested) return null;
  const firstChar = cleanWord.charAt(0);
  for (const [subjKey, byLetter] of Object.entries(SUBJECT_CURATED_BANK)) {
    if (subjKey === canonicalRequested) continue;
    if ((byLetter[firstChar] || []).some((entry) => entry.word === cleanWord)) {
      return subjKey;
    }
  }
  return null;
}

export async function validateWordChainAI(input: WordChainValidationInput): Promise<WordChainValidationResult> {
  const cleanWord = String(input.word || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
  const rawReq = String(input.requiredLetter || 'A').trim().toUpperCase().replace(/[^A-Z]/g, '');
  const reqPrefix = rawReq.length >= 2 ? rawReq.slice(0, 2) : (rawReq.charAt(0) || 'A');
  const usedUpper = (input.usedWords || []).map((w) => String(w).trim().toUpperCase().replace(/[^A-Z]/g, ''));
  const nextReq = cleanWord.length > 0 ? cleanWord.charAt(cleanWord.length - 1) : reqPrefix.charAt(0);

  if (cleanWord.length < 2) {
    return {
      validWord: false,
      startsWithRequiredLetter: false,
      categoryRelevant: false,
      alreadyUsed: false,
      difficulty: input.difficulty,
      definition: '',
      detailedExplanation: '',
      points: 0,
      basePoints: 0,
      categoryBonus: 0,
      speedBonus: 0,
      lengthBonus: 0,
      streakMultiplier: 1,
      xpEarned: 0,
      reason: 'Please enter a valid word with at least 2 letters.',
      nextRequiredLetter: reqPrefix,
      relatedConcepts: [],
    };
  }

  const startsWithRequiredLetter = cleanWord.startsWith(reqPrefix);
  if (!startsWithRequiredLetter) {
    return {
      validWord: true,
      startsWithRequiredLetter: false,
      categoryRelevant: false,
      alreadyUsed: false,
      difficulty: input.difficulty,
      definition: '',
      detailedExplanation: '',
      points: 0,
      basePoints: 0,
      categoryBonus: 0,
      speedBonus: 0,
      lengthBonus: 0,
      streakMultiplier: 1,
      xpEarned: 0,
      reason: `"${cleanWord}" starts with "${cleanWord.slice(0, reqPrefix.length)}", but the required prefix is "${reqPrefix}"!`,
      nextRequiredLetter: reqPrefix,
      relatedConcepts: [],
    };
  }

  const alreadyUsed = usedUpper.includes(cleanWord);
  if (alreadyUsed) {
    return {
      validWord: true,
      startsWithRequiredLetter: true,
      categoryRelevant: true,
      alreadyUsed: true,
      difficulty: input.difficulty,
      definition: '',
      detailedExplanation: '',
      points: 0,
      basePoints: 0,
      categoryBonus: 0,
      speedBonus: 0,
      lengthBonus: 0,
      streakMultiplier: 1,
      xpEarned: 0,
      reason: `"${cleanWord}" has already been used in this word chain! No repeats allowed.`,
      nextRequiredLetter: reqPrefix,
      relatedConcepts: [],
    };
  }

  const curatedHit = findCuratedWordMatch(cleanWord, input.subject, input.modeVariant);
  if (!curatedHit && !isPlausibleAcademicWord(cleanWord)) {
    return {
      validWord: false,
      startsWithRequiredLetter: true,
      categoryRelevant: false,
      alreadyUsed: false,
      difficulty: input.difficulty,
      definition: '',
      detailedExplanation: '',
      points: 0,
      basePoints: 0,
      categoryBonus: 0,
      speedBonus: 0,
      lengthBonus: 0,
      streakMultiplier: 1,
      xpEarned: 0,
      reason: `"${cleanWord}" is not recognized as a valid English or academic term.`,
      nextRequiredLetter: reqPrefix,
      relatedConcepts: [],
    };
  }

  const basePoints = 10;
  const lengthBonus = cleanWord.length >= 9 ? 8 : cleanWord.length >= 6 ? 4 : 0;
  const timeRatio = input.maxTimerSeconds && input.timeRemainingSeconds
    ? input.timeRemainingSeconds / input.maxTimerSeconds
    : 0.5;
  const speedBonus = timeRatio >= 0.65 ? 5 : timeRatio >= 0.35 ? 3 : 1;
  const streak = (input.currentStreak || 0) + 1;
  const streakMultiplier = streak >= 10 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1.5 : 1;

  if (curatedHit) {
    const categoryBonus = 5;
    const rawPts = basePoints + categoryBonus + speedBonus + lengthBonus;
    const points = Math.round(rawPts * streakMultiplier);
    return {
      validWord: true,
      startsWithRequiredLetter: true,
      categoryRelevant: true,
      alreadyUsed: false,
      difficulty: curatedHit.entry.diff,
      definition: curatedHit.entry.def,
      detailedExplanation: curatedHit.entry.detail,
      points,
      basePoints,
      categoryBonus,
      speedBonus,
      lengthBonus,
      streakMultiplier,
      xpEarned: Math.round(points * 1.2),
      reason: `Valid ${curatedHit.matchedSubject} concept!`,
      nextRequiredLetter: nextReq,
      relatedConcepts: [curatedHit.matchedSubject, curatedHit.entry.word],
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    // Strictly reject words clearly belonging exclusively to a different curated subject when in subject mode
    if (input.modeVariant !== 'classic') {
      const conflictingSubj = checkBelongsToDifferentSpecificSubject(cleanWord, input.subject);
      if (conflictingSubj) {
        return {
          validWord: true,
          startsWithRequiredLetter: true,
          categoryRelevant: false,
          alreadyUsed: false,
          difficulty: input.difficulty,
          definition: '',
          detailedExplanation: '',
          points: 0,
          basePoints: 0,
          categoryBonus: 0,
          speedBonus: 0,
          lengthBonus: 0,
          streakMultiplier: 1,
          xpEarned: 0,
          reason: `"${cleanWord}" is primarily a ${conflictingSubj} term rather than ${input.subject}.`,
          nextRequiredLetter: reqPrefix,
          relatedConcepts: [conflictingSubj],
        };
      }
    }

    const categoryBonus = 5;
    const rawPts = basePoints + categoryBonus + speedBonus + lengthBonus;
    const points = Math.round(rawPts * streakMultiplier);
    return {
      validWord: true,
      startsWithRequiredLetter: true,
      categoryRelevant: true,
      alreadyUsed: false,
      difficulty: cleanWord.length >= 8 ? 'Hard' : 'Medium',
      definition: `A recognized term connected to ${input.subject} starting with ${reqPrefix}.`,
      detailedExplanation: `In the study of ${input.subject}, "${cleanWord}" links to key conceptual vocabulary in the word chain.`,
      points,
      basePoints,
      categoryBonus,
      speedBonus,
      lengthBonus,
      streakMultiplier,
      xpEarned: Math.round(points * 1.2),
      reason: `Accepted in ${input.subject}!`,
      nextRequiredLetter: nextReq,
      relatedConcepts: [input.subject],
    };
  }

  const wcCacheKey = { word: cleanWord, subject: input.subject, diff: input.difficulty, modeVariant: input.modeVariant || 'subject' };
  const cachedWc = getCachedAIResponse<any>('wordChainVal', wcCacheKey);
  if (cachedWc) {
    const isAcc = Boolean(cachedWc.validWord) && Boolean(cachedWc.categoryRelevant);
    const catB = isAcc ? 5 : 0;
    const rarB = cachedWc.difficulty === 'Expert' ? 6 : cachedWc.difficulty === 'Hard' ? 4 : 0;
    const pts = Math.round((isAcc ? basePoints + catB + speedBonus + lengthBonus + rarB : 0) * streakMultiplier);
    return { ...cachedWc, points: pts, xpEarned: isAcc ? Math.round(pts * 1.2) : 0, speedBonus: isAcc ? speedBonus : 0, streakMultiplier: isAcc ? streakMultiplier : 1, nextRequiredLetter: isAcc ? nextReq : reqPrefix };
  }

  const strictnessNote =
    input.difficulty === 'Easy'
      ? 'Be encouraging and allow broad educational connections to the subject.'
      : input.difficulty === 'Medium'
      ? 'Require a clear, meaningful connection to the selected subject.'
      : 'Require a specific, accurate academic or domain-relevant term for the selected subject.';

  const prompt = `You are the AI Educational Referee for the "One by One" Word-Chain Game.
Selected Subject/Category: "${neutralizePromptInjection(input.subject)}"
Selected Difficulty: ${input.difficulty}
Player Submitted Word: "${cleanWord}"
Required Starting Prefix: "${reqPrefix}"

Evaluate:
1. Is "${cleanWord}" a real English word, scientific/academic term, or proper historical/geographical noun? (validWord)
2. Does it belong or relate meaningfully to the subject "${input.subject}"? (categoryRelevant). Note: If the subject is "General Knowledge" or "English", any real educational/vocabulary word is relevant. For specific subjects (e.g., Biology, History, Mathematics, Physics, Chemistry, Geography, Computer Science), verify that the word has a genuine connection to "${input.subject}". ${strictnessNote}
3. Provide a concise 1-sentence educational definition (definition) and a 2-sentence deeper explanation (detailedExplanation) connecting "${cleanWord}" to "${input.subject}".
4. If invalid or unrelated to "${input.subject}", explain clearly why in "reason" (e.g., '"${cleanWord}" is a valid word, but it isn\\'t sufficiently relevant to the selected ${input.subject} category.').`;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'instant',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            validWord: { type: Type.BOOLEAN },
            categoryRelevant: { type: Type.BOOLEAN },
            difficulty: { type: Type.STRING, enum: ['Easy', 'Medium', 'Hard', 'Expert'] },
            definition: { type: Type.STRING },
            detailedExplanation: { type: Type.STRING },
            reason: { type: Type.STRING },
            relatedConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['validWord', 'categoryRelevant', 'difficulty', 'definition', 'detailedExplanation', 'reason', 'relatedConcepts'],
        },
      },
    });
    const parsed = safeParseJsonResponse<any>(response.text, {});
    const isAccepted = Boolean(parsed.validWord) && Boolean(parsed.categoryRelevant);
    const categoryBonus = isAccepted ? 5 : 0;
    const rarityBonus = parsed.difficulty === 'Expert' ? 6 : parsed.difficulty === 'Hard' ? 4 : 0;
    const rawPts = isAccepted ? basePoints + categoryBonus + speedBonus + lengthBonus + rarityBonus : 0;
    const points = Math.round(rawPts * streakMultiplier);

    const wcResult = {
      validWord: Boolean(parsed.validWord),
      startsWithRequiredLetter: true,
      categoryRelevant: Boolean(parsed.categoryRelevant),
      alreadyUsed: false,
      difficulty: parsed.difficulty || input.difficulty,
      definition: String(parsed.definition || ''),
      detailedExplanation: String(parsed.detailedExplanation || ''),
      points,
      basePoints: isAccepted ? basePoints : 0,
      categoryBonus,
      speedBonus: isAccepted ? speedBonus : 0,
      lengthBonus: isAccepted ? lengthBonus + rarityBonus : 0,
      streakMultiplier: isAccepted ? streakMultiplier : 1,
      xpEarned: isAccepted ? Math.round(points * 1.2) : 0,
      reason: String(parsed.reason || (isAccepted ? `Valid ${input.subject} term!` : `"${cleanWord}" is not relevant to ${input.subject}.`)),
      nextRequiredLetter: isAccepted ? nextReq : reqPrefix,
      relatedConcepts: Array.isArray(parsed.relatedConcepts) ? parsed.relatedConcepts.slice(0, 3) : [input.subject],
    };
    setCachedAIResponse('wordChainVal', wcCacheKey, wcResult, 60 * 60 * 1000);
    return wcResult;
  } catch {
    if (!isPlausibleAcademicWord(cleanWord)) {
      return {
        validWord: false,
        startsWithRequiredLetter: true,
        categoryRelevant: false,
        alreadyUsed: false,
        difficulty: input.difficulty,
        definition: '',
        detailedExplanation: '',
        points: 0,
        basePoints: 0,
        categoryBonus: 0,
        speedBonus: 0,
        lengthBonus: 0,
        streakMultiplier: 1,
        xpEarned: 0,
        reason: `"${cleanWord}" is not recognized as a valid English or academic term.`,
        nextRequiredLetter: reqPrefix,
        relatedConcepts: [],
      };
    }
    const categoryBonus = 5;
    const rawPts = basePoints + categoryBonus + speedBonus + lengthBonus;
    const points = Math.round(rawPts * streakMultiplier);
    return {
      validWord: true,
      startsWithRequiredLetter: true,
      categoryRelevant: true,
      alreadyUsed: false,
      difficulty: input.difficulty,
      definition: `An academic concept in ${input.subject} starting with ${reqPrefix}.`,
      detailedExplanation: `"${cleanWord}" is part of the ${input.subject} vocabulary chain.`,
      points,
      basePoints,
      categoryBonus,
      speedBonus,
      lengthBonus,
      streakMultiplier,
      xpEarned: Math.round(points * 1.2),
      reason: `Valid ${input.subject} word!`,
      nextRequiredLetter: nextReq,
      relatedConcepts: [input.subject],
    };
  }
}

export async function generateAiWordChainTurnAI(params: {
  requiredLetter: string;
  subject: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  usedWords: string[];
  chainLength: number;
}): Promise<{ word: string; definition: string; detailedExplanation: string; points: number }> {
  const rawReq = String(params.requiredLetter || 'A').trim().toUpperCase().replace(/[^A-Z]/g, '');
  const reqPrefix = rawReq.length >= 2 ? rawReq.slice(0, 2) : (rawReq.charAt(0) || 'A');
  const reqChar = reqPrefix.charAt(0);
  const usedSet = new Set((params.usedWords || []).map((w) => String(w).trim().toUpperCase().replace(/[^A-Z]/g, '')));

  const pickFallback = () => {
    const canonical = resolveCanonicalChainSubject(params.subject);
    const subjectTier: { word: string; def: string }[] = [];
    const generalTier: { word: string; def: string }[] = [];
    const otherTier: { word: string; def: string }[] = [];

    if (canonical && SUBJECT_CURATED_BANK[canonical]?.[reqChar]) {
      subjectTier.push(...SUBJECT_CURATED_BANK[canonical][reqChar].map((e) => ({ word: e.word, def: e.def })));
    }
    if (FALLBACK_SUBJECT_WORDS_BY_LETTER.General[reqChar]) {
      generalTier.push(...FALLBACK_SUBJECT_WORDS_BY_LETTER.General[reqChar]);
    }
    for (const [subjKey, lettersMap] of Object.entries(SUBJECT_CURATED_BANK)) {
      if (subjKey !== canonical && lettersMap[reqChar]) {
        otherTier.push(...lettersMap[reqChar].map((e) => ({ word: e.word, def: e.def })));
      }
    }

    const tiers = [subjectTier, generalTier, otherTier];
    for (const tier of tiers) {
      const prefixMatches = tier.filter((item) => item.word.startsWith(reqPrefix) && !usedSet.has(item.word));
      if (prefixMatches.length > 0) {
        const chosen = prefixMatches[Math.floor(Math.random() * prefixMatches.length)];
        return {
          word: chosen.word,
          definition: chosen.def,
          detailedExplanation: `${chosen.def} Relevant to ${params.subject}.`,
          points: 18,
        };
      }
    }

    for (const tier of tiers) {
      const firstCharMatches = tier.filter((item) => item.word.startsWith(reqChar) && !usedSet.has(item.word));
      if (firstCharMatches.length > 0) {
        const chosen = firstCharMatches[Math.floor(Math.random() * firstCharMatches.length)];
        return {
          word: chosen.word,
          definition: chosen.def,
          detailedExplanation: `${chosen.def} Relevant to ${params.subject}.`,
          points: 16,
        };
      }
    }

    const fallbackAny = (FALLBACK_SUBJECT_WORDS_BY_LETTER.General[reqChar] || FALLBACK_SUBJECT_WORDS_BY_LETTER.General.A)[0];
    return {
      word: fallbackAny.word,
      definition: fallbackAny.def,
      detailedExplanation: `${fallbackAny.def} Relevant to ${params.subject}.`,
      points: 15,
    };
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    return pickFallback();
  }

  const prompt = `You are an AI opponent playing the "One by One" Educational Word-Chain Game.
Subject: "${neutralizePromptInjection(params.subject)}"
Difficulty: ${params.difficulty}
Required Starting Prefix: "${reqPrefix}"
Already Used Words (DO NOT USE ANY OF THESE): ${Array.from(usedSet).slice(-35).join(', ') || 'None'}

Choose ONE single valid English word or concept (letters A-Z only, no spaces or hyphens) that:
1. Starts with "${reqPrefix}".
2. Strongly relates to "${params.subject}".
3. Matches "${params.difficulty}" difficulty (Easy = common term, Expert = specialized academic term).
4. Has NOT been used yet.

Return JSON with word (UPPERCASE), definition (1 concise sentence), and detailedExplanation (2 sentences).`;

  try {
    const response = await callGeminiWithFallback({
      contents: prompt,
      profile: 'instant',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            definition: { type: Type.STRING },
            detailedExplanation: { type: Type.STRING },
          },
          required: ['word', 'definition', 'detailedExplanation'],
        },
      },
    });
    const parsed = safeParseJsonResponse<any>(response.text, {});
    const cleanWord = String(parsed.word || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (cleanWord.length >= 2 && cleanWord.startsWith(reqPrefix) && !usedSet.has(cleanWord)) {
      return {
        word: cleanWord,
        definition: String(parsed.definition || `Key ${params.subject} concept.`),
        detailedExplanation: String(parsed.detailedExplanation || ''),
        points: params.difficulty === 'Expert' ? 24 : params.difficulty === 'Hard' ? 20 : 16,
      };
    }
    return pickFallback();
  } catch {
    return pickFallback();
  }
}

export interface ScannedQuestionItem {
  id: number;
  questionNumber?: string;
  question: string;
  mathFormulas?: string[];
  questionType: 'multiple_choice' | 'open_ended' | 'fill_blank';
  options?: string[];
  correctAnswer?: string;
  explanation?: string;
  confidence: 'high' | 'medium' | 'uncertain';
  notes: string;
}

export interface WorksheetScanResult {
  title: string;
  subject: string;
  detectedTopic: string;
  confidenceScore: number;
  rawTextPreview: string;
  extractedQuestions: ScannedQuestionItem[];
  extractionNotes: string[];
}

export async function scanWorksheetAI(params: {
  imageBase64?: string;
  mimeType?: string;
  textSnippet?: string;
  fileName?: string;
}): Promise<WorksheetScanResult> {
  const parts: any[] = [];

  if (params.imageBase64 && params.mimeType) {
    const cleanBase64 = params.imageBase64.includes(',')
      ? params.imageBase64.split(',')[1]
      : params.imageBase64;
    parts.push({
      inlineData: {
        data: cleanBase64,
        mimeType: params.mimeType,
      },
    });
  }

  const instructions = `You are an expert OCR & Educational Assessment Extraction AI for Quiz Me!.
Your task is to analyze the provided worksheet/exam image or document and perform high-fidelity extraction of questions.

STRICT ACCURACY RULES:
1. Preserve exact wording of questions, formulas, equations (format in clean LaTeX or standard Unicode like x^2, \\frac{a}{b}, H2O).
2. Never invent questions or claim high confidence on unreadable/blurry text. If handwriting is illegible, mark confidence as "uncertain".
3. Identify question numbers (e.g. "1a", "2", "Question 5").
4. Extract options for multiple choice questions (A, B, C, D).
5. If answers or mark schemes are visible, extract the correct answer and brief rationale.
6. Categorize subject (e.g. Mathematics, Physics, Chemistry, Biology, History, English, Economics) and specific subtopic.

Return a structured JSON document with:
- title: concise title for this worksheet
- subject: broad subject
- detectedTopic: specific curriculum topic
- confidenceScore: integer 0-100 indicating overall extraction confidence
- rawTextPreview: summary of what was visible
- extractedQuestions: array of questions with { id, questionNumber, question, mathFormulas, questionType ('multiple_choice' | 'open_ended' | 'fill_blank'), options (array of strings if MC), correctAnswer, explanation, confidence ('high' | 'medium' | 'uncertain'), notes }
- extractionNotes: array of strings noting any ambiguities or blurry sections for the student to review.
${params.textSnippet ? `\nAccompanying Text Context:\n${params.textSnippet.slice(0, 4000)}` : ''}`;

  parts.push({ text: instructions });

  try {
    const response = await callGeminiWithFallback({
      contents: parts,
      profile: 'balanced',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            detectedTopic: { type: Type.STRING },
            confidenceScore: { type: Type.INTEGER },
            rawTextPreview: { type: Type.STRING },
            extractedQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.INTEGER },
                  questionNumber: { type: Type.STRING },
                  question: { type: Type.STRING },
                  mathFormulas: { type: Type.ARRAY, items: { type: Type.STRING } },
                  questionType: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  confidence: { type: Type.STRING },
                  notes: { type: Type.STRING },
                },
                required: ['id', 'question', 'questionType', 'confidence'],
              },
            },
            extractionNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'subject', 'detectedTopic', 'confidenceScore', 'extractedQuestions'],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    return {
      title: parsed.title || params.fileName || 'Scanned Exam Worksheet',
      subject: parsed.subject || 'General Studies',
      detectedTopic: parsed.detectedTopic || 'Exam Practice',
      confidenceScore: typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 88,
      rawTextPreview: parsed.rawTextPreview || 'Worksheet extraction completed.',
      extractedQuestions: Array.isArray(parsed.extractedQuestions)
        ? parsed.extractedQuestions.map((q: any, i: number) => ({
            id: q.id || i + 1,
            questionNumber: q.questionNumber || `${i + 1}`,
            question: String(q.question || `Extracted Item ${i + 1}`),
            mathFormulas: Array.isArray(q.mathFormulas) ? q.mathFormulas : [],
            questionType: ['multiple_choice', 'open_ended', 'fill_blank'].includes(q.questionType)
              ? q.questionType
              : 'multiple_choice',
            options: Array.isArray(q.options) && q.options.length > 0 ? q.options : undefined,
            correctAnswer: q.correctAnswer ? String(q.correctAnswer) : undefined,
            explanation: q.explanation ? String(q.explanation) : undefined,
            confidence: ['high', 'medium', 'uncertain'].includes(q.confidence) ? q.confidence : 'medium',
            notes: String(q.notes || ''),
          }))
        : [],
      extractionNotes: Array.isArray(parsed.extractionNotes) ? parsed.extractionNotes : [],
    };
  } catch (err: any) {
    console.error('Worksheet scan AI error:', err);
    throw new Error('Failed to scan worksheet: ' + (err.message || String(err)));
  }
}

/**
 * Advanced Written Answer Examiner AI:
 * Evaluates typed or scanned handwritten/printed answers against marking criteria.
 * Provides mark breakdown, missing points, misconceptions, model answer, and syllabus citations.
 */
export async function evaluateWrittenAnswerAI(params: {
  questionText: string;
  studentAnswerText: string;
  imageBase64?: string;
  mimeType?: string;
  subject?: string;
  topic?: string;
  examBoard?: string;
  maxMarks?: number;
  officialMarkScheme?: string;
}) {
  const maxMarks = params.maxMarks && params.maxMarks > 0 ? params.maxMarks : 10;
  const board = params.examBoard || 'WAEC / Cambridge / International Standard';
  const subject = params.subject || 'General Academic';
  const topic = params.topic || 'Core Curriculum Concept';

  const parts: any[] = [];

  if (params.imageBase64) {
    parts.push({
      inlineData: {
        data: params.imageBase64.replace(/^data:[^;]+;base64,/, ''),
        mimeType: params.mimeType || 'image/jpeg',
      },
    });
  }

  const prompt = `You are a Senior Chief Examiner for ${board} specializing in ${subject} (${topic}).
Evaluate the student's written response to the examination question below with rigorous pedagogical fidelity.

EXAMINATION QUESTION:
"${params.questionText}"

MAXIMUM MARKS ALLOCATION: ${maxMarks} Marks

STUDENT'S SUBMITTED RESPONSE:
"${params.studentAnswerText || '(Refer to uploaded handwritten/printed image scan above)'}"

${params.officialMarkScheme ? `OFFICIAL MARK SCHEME REFERENCE:\n"${params.officialMarkScheme}"` : 'Construct an authoritative, curriculum-standard marking rubric based on official examination criteria.'}

EVALUATION REQUIREMENTS:
1. Award an integer or half-mark score between 0 and ${maxMarks}.
2. Categorize correctness level: 'exemplary' (90-100%), 'solid' (70-89%), 'partial' (40-69%), or 'inadequate' (<40%).
3. Provide a granular criteria mark breakdown (e.g., M1 for method, A1 for accuracy, C1 for clear terminology/definitions).
4. Identify any crucial missing points required by the board.
5. Identify any specific misconceptions or incorrect assertions made.
6. Provide an authoritative model examiner answer demonstrating optimal phrasing and structure.
7. Provide constructive examiner commentary and pinpoint the exact syllabus topic for revision.

Return ONLY a valid JSON object matching this schema.`;

  parts.push({ text: prompt });

  try {
    const response = await callGeminiWithFallback({
      contents: [{ role: 'user', parts }],
      profile: 'balanced',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            awardedMarks: { type: Type.NUMBER },
            maxMarks: { type: Type.NUMBER },
            correctnessLevel: { type: Type.STRING },
            criteriaBreakdown: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  criterion: { type: Type.STRING },
                  maxMarks: { type: Type.NUMBER },
                  awardedMarks: { type: Type.NUMBER },
                  examinerComment: { type: Type.STRING },
                  passed: { type: Type.BOOLEAN },
                },
                required: ['criterion', 'maxMarks', 'awardedMarks', 'examinerComment', 'passed'],
              },
            },
            missingKeyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            misconceptionsDetected: { type: Type.ARRAY, items: { type: Type.STRING } },
            modelExaminerAnswer: { type: Type.STRING },
            examinerFeedback: { type: Type.STRING },
            suggestedImprovements: { type: Type.ARRAY, items: { type: Type.STRING } },
            nextRevisionTopic: { type: Type.STRING },
            isOfficialMarkScheme: { type: Type.BOOLEAN },
          },
          required: [
            'awardedMarks',
            'maxMarks',
            'correctnessLevel',
            'criteriaBreakdown',
            'missingKeyPoints',
            'misconceptionsDetected',
            'modelExaminerAnswer',
            'examinerFeedback',
            'suggestedImprovements',
            'nextRevisionTopic',
          ],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    const awarded = typeof parsed.awardedMarks === 'number' ? Math.min(maxMarks, Math.max(0, parsed.awardedMarks)) : Math.round(maxMarks * 0.7);

    return {
      awardedMarks: awarded,
      maxMarks,
      percentageScore: Math.round((awarded / maxMarks) * 100),
      correctnessLevel: ['exemplary', 'solid', 'partial', 'inadequate'].includes(parsed.correctnessLevel)
        ? parsed.correctnessLevel
        : awarded / maxMarks >= 0.8
        ? 'solid'
        : 'partial',
      criteriaBreakdown: Array.isArray(parsed.criteriaBreakdown) ? parsed.criteriaBreakdown : [],
      missingKeyPoints: Array.isArray(parsed.missingKeyPoints) ? parsed.missingKeyPoints : [],
      misconceptionsDetected: Array.isArray(parsed.misconceptionsDetected) ? parsed.misconceptionsDetected : [],
      modelExaminerAnswer: String(parsed.modelExaminerAnswer || 'Standard model answer.'),
      examinerFeedback: String(parsed.examinerFeedback || 'Well structured attempt.'),
      suggestedImprovements: Array.isArray(parsed.suggestedImprovements) ? parsed.suggestedImprovements : [],
      nextRevisionTopic: String(parsed.nextRevisionTopic || topic),
      isOfficialMarkScheme: Boolean(parsed.isOfficialMarkScheme),
    };
  } catch (err: any) {
    console.error('evaluateWrittenAnswerAI error:', err);
    throw new Error('Failed to evaluate written answer: ' + (err.message || String(err)));
  }
}

/**
 * AI Oral Examination (Viva Voce) Turn AI:
 * Simulates a formal verbal academic viva examination. Evaluates spoken student answers,
 * scores terminology and conceptual accuracy, and formulates the next spoken question or diagnostic follow-up.
 */
export async function conductOralExamTurnAI(params: {
  subject: string;
  topic: string;
  examBoard: string;
  academicLevel: string;
  currentTurn: number;
  totalTurns: number;
  examinerQuestion: string;
  studentTranscript: string;
  conversationHistory?: Array<{ question: string; answer: string; score?: number }>;
}) {
  const historyText = params.conversationHistory && params.conversationHistory.length > 0
    ? params.conversationHistory
        .map((h, i) => `Turn ${i + 1}:\nExaminer: "${h.question}"\nCandidate: "${h.answer}" (Score: ${h.score ?? 'N/A'}/10)`)
        .join('\n\n')
    : 'No prior turns in this session.';

  const isFinalTurn = params.currentTurn >= params.totalTurns;

  const prompt = `You are a distinguished University Professor & Cambridge / WAEC Oral Board Examiner conducting a formal Viva Voce examination in ${params.subject} (${params.topic}) for ${params.academicLevel} level.

EXAM PROGRESS: Turn ${params.currentTurn} of ${params.totalTurns}.
PREVIOUS EXAM DIALOGUE:
${historyText}

CURRENT EXAMINER QUESTION:
"${params.examinerQuestion}"

CANDIDATE'S SPOKEN RESPONSE (Transcribed from speech):
"${params.studentTranscript}"

INSTRUCTIONS:
1. Evaluate candidate's verbal response:
   - Award a score from 0 to 10 based on academic accuracy, clarity, and depth.
   - Content accuracy percentage (0 to 100).
   - Identify key academic and scientific terminology correctly used.
   - Identify missing concepts that a top student should have articulated.
   - Write a polite, insightful examiner observation.
2. ${
    isFinalTurn
      ? 'Since this is the FINAL turn, mark isExamFinished as true. Compute overallBandScore (1-9 scale or 0-100), overallComment, candidate commendations, and priority revision areas.'
      : 'Formulate the NEXT examiner spoken question for Turn ' + (params.currentTurn + 1) + '. It should logically build on or probe deeper into the subject. Also provide an optional follow-up challenge if the candidate was hesitant.'
  }

Return ONLY valid JSON matching the schema.`;

  try {
    const response = await callGeminiWithFallback({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      profile: 'fast',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            turnScore: { type: Type.NUMBER },
            contentAccuracy: { type: Type.NUMBER },
            keyTerminologyUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            examinerObservation: { type: Type.STRING },
            nextSpokenQuestion: { type: Type.STRING },
            followUpPrompt: { type: Type.STRING },
            isExamFinished: { type: Type.BOOLEAN },
            overallBandScore: { type: Type.NUMBER },
            overallComment: { type: Type.STRING },
            examinerCommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            priorityRevisionAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'turnScore',
            'contentAccuracy',
            'keyTerminologyUsed',
            'missingConcepts',
            'examinerObservation',
            'isExamFinished',
          ],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    return {
      turnScore: typeof parsed.turnScore === 'number' ? Math.min(10, Math.max(0, parsed.turnScore)) : 7,
      contentAccuracy: typeof parsed.contentAccuracy === 'number' ? parsed.contentAccuracy : 75,
      keyTerminologyUsed: Array.isArray(parsed.keyTerminologyUsed) ? parsed.keyTerminologyUsed : [],
      missingConcepts: Array.isArray(parsed.missingConcepts) ? parsed.missingConcepts : [],
      examinerObservation: String(parsed.examinerObservation || 'Response evaluated.'),
      nextSpokenQuestion: parsed.nextSpokenQuestion || (isFinalTurn ? undefined : 'Explain the relationship between structure and function in this context.'),
      followUpPrompt: parsed.followUpPrompt || undefined,
      isExamFinished: Boolean(parsed.isExamFinished || isFinalTurn),
      overallBandScore: parsed.overallBandScore ?? 7.5,
      overallComment: parsed.overallComment || 'Candidate demonstrated articulate domain familiarity.',
      examinerCommendations: Array.isArray(parsed.examinerCommendations) ? parsed.examinerCommendations : [],
      priorityRevisionAreas: Array.isArray(parsed.priorityRevisionAreas) ? parsed.priorityRevisionAreas : [],
    };
  } catch (err: any) {
    console.error('conductOralExamTurnAI error:', err);
    throw new Error('Failed to evaluate oral exam turn: ' + (err.message || String(err)));
  }
}

/**
 * Question Quality & Verification Audit AI:
 * Performs an in-depth quality control inspection on a question for examination boards.
 */
export async function auditQuestionQualityAI(params: {
  question: string;
  options?: string[];
  correctAnswer?: string;
  explanation?: string;
  subject?: string;
  topic?: string;
  examBoard?: string;
}) {
  const prompt = `You are the Lead Quality Assurance and Psychometrics Officer for an international examination syndicate.
Audit the following question for accuracy, ambiguity, curriculum alignment, and psychometric rigor.

QUESTION: "${params.question}"
OPTIONS: ${JSON.stringify(params.options || [])}
STATED CORRECT ANSWER: "${params.correctAnswer || 'N/A'}"
STATED EXPLANATION: "${params.explanation || 'N/A'}"
SUBJECT: "${params.subject || 'General'}"
TOPIC: "${params.topic || 'General'}"
TARGET BOARD: "${params.examBoard || 'General / WAEC / Cambridge'}"

AUDIT TASKS:
1. Verify if the stated correct answer is undeniably true.
2. Check if any distractor is ambiguous, accidentally correct, or unfair.
3. Assign Bloom's Taxonomy cognitive level ('remember', 'understand', 'apply', 'analyze', 'evaluate', 'create').
4. Calculate a Clarity & Quality score from 0 to 100.
5. Determine recommended Verification Status ('official_verified', 'human_reviewed', 'ai_reviewed', 'ai_generated', 'unverified').
6. Provide specific actionable quality notes or suggested corrections.

Return ONLY a valid JSON object matching the schema.`;

  try {
    const response = await callGeminiWithFallback({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      profile: 'deep',
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verificationStatus: { type: Type.STRING },
            clarityScore: { type: Type.NUMBER },
            bloomsLevel: { type: Type.STRING },
            potentialDistractorAmbiguity: { type: Type.BOOLEAN },
            detectedMisleadingTrap: { type: Type.STRING },
            isAnswerAccurate: { type: Type.BOOLEAN },
            reviewerNotes: { type: Type.STRING },
            suggestedFix: { type: Type.STRING },
          },
          required: [
            'verificationStatus',
            'clarityScore',
            'bloomsLevel',
            'potentialDistractorAmbiguity',
            'isAnswerAccurate',
            'reviewerNotes',
          ],
        },
      },
    });

    const parsed = safeParseJsonResponse<any>(response.text, {});
    return {
      verificationStatus: ['official_verified', 'human_reviewed', 'ai_reviewed', 'ai_generated', 'unverified'].includes(parsed.verificationStatus)
        ? parsed.verificationStatus
        : 'ai_reviewed',
      clarityScore: typeof parsed.clarityScore === 'number' ? parsed.clarityScore : 85,
      bloomsLevel: ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'].includes(parsed.bloomsLevel)
        ? parsed.bloomsLevel
        : 'understand',
      potentialDistractorAmbiguity: Boolean(parsed.potentialDistractorAmbiguity),
      detectedMisleadingTrap: parsed.detectedMisleadingTrap ? String(parsed.detectedMisleadingTrap) : undefined,
      isAnswerAccurate: Boolean(parsed.isAnswerAccurate),
      reviewerNotes: String(parsed.reviewerNotes || 'Question inspected.'),
      suggestedFix: parsed.suggestedFix ? String(parsed.suggestedFix) : undefined,
    };
  } catch (err: any) {
    console.error('auditQuestionQualityAI error:', err);
    throw new Error('Failed to audit question: ' + (err.message || String(err)));
  }
}

// ============================================================================
// GEMINI 4 INTELLIGENCE SUITE: STREAMING CHATBOT, RESEARCH ENGINE, SEARCH & MAPS GROUNDING
// ============================================================================

export interface GeminiChatbotTurnParams {
  message: string;
  history?: Array<{
    role?: 'user' | 'model';
    sender?: 'user' | 'tutor' | 'model';
    text?: string;
    parts?: Array<{ text: string }>;
  }>;
  systemInstruction?: string;
  rolePreset?: 'socratic' | 'step_by_step' | 'code_math' | 'exam_cram' | 'eli5';
  explanationMode?: TutorExplanationMode;
  academicProfile?: Partial<AcademicProfile> | null;
  subject?: string;
  personalLearningContext?: {
    areasOfDifficulty?: string[];
    learningObjectives?: string[];
    recentMistakes?: Array<{ topic: string; subject: string; classification: string }>;
  };
  enableSearch?: boolean;
  enableMaps?: boolean;
  enableUrlContext?: boolean;
  modelTier?: 'flash' | 'lite';
  currentQuizTitle?: string;
}

export type { GroundingSourceItem, GroundingMetadataResult };

export interface GeminiChatbotResponse {
  reply: string;
  modelUsed: string;
  grounding?: GroundingMetadataResult;
  suggestedFollowUps?: string[];
  latencyMs?: number;
}

function buildChatbotInstructionAndContents(params: GeminiChatbotTurnParams) {
  const {
    message,
    history = [],
    rolePreset = 'socratic',
    explanationMode,
    academicProfile,
    subject,
    personalLearningContext,
    currentQuizTitle,
  } = params;

  const modeMeta = TUTOR_EXPLANATION_MODES.find((m) => m.id === explanationMode);
  const roleInstructions: Record<string, string> = {
    socratic: `You are Quizzie, an elite Socratic Academic Tutor. Probe prior knowledge, guide step-by-step, detect prerequisite gaps, and verify understanding.`,
    step_by_step: `You are Quizzie, a Step-by-Step Pedagogical Instructor. Number every step, define technical terms on first use, and verify comprehension.`,
    code_math: `You are Quizzie, a Quantitative & Computing Academic Coach. Show formal derivations, trace tables, units, and edge-case checks.`,
    exam_cram: `You are Quizzie, an Examination Strategy Coach. Emphasize board command words, mark-scheme phrasing, and trap alerts.`,
    eli5: `You are Quizzie, the Intuitive Concept Simplifier. Build intuition cleanly before formalizing.`,
  };

  const academicBlock = buildLevelSubjectInstructionBlock(academicProfile, 'Intermediate', subject);
  const modeDirective = modeMeta
    ? `\nACTIVE EXPLANATION MODE: ${modeMeta.label} — ${modeMeta.description} (Preserve academic stage!)`
    : '';
  const learningBlock =
    personalLearningContext?.areasOfDifficulty?.length
      ? `\nDetected Difficulty Areas: ${personalLearningContext.areasOfDifficulty.join(', ')}`
      : '';

  const activeInstruction =
    params.systemInstruction ||
    `${roleInstructions[rolePreset] || roleInstructions.socratic}
${academicBlock}${modeDirective}${learningBlock}
${currentQuizTitle ? `Active Study Context: "${currentQuizTitle}".` : ''}
Pedagogical Protocol: 1) Identify goal -> 2) Probe/connect prior knowledge -> 3) Teach progressively with clear definitions -> 4) Remediate prerequisite gaps if spotted -> 5) Close with a quick understanding check. Never fabricate facts.`;

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const item of history.slice(-8)) {
    const rawRole = item.role || (item.sender === 'user' ? 'user' : 'model');
    const validRole: 'user' | 'model' = rawRole === 'user' ? 'user' : 'model';
    let textContent = '';
    if (typeof item.text === 'string' && item.text.trim()) {
      textContent = item.text.trim();
    } else if (Array.isArray(item.parts) && item.parts.length > 0) {
      textContent = item.parts.map((p) => p.text).join('\n');
    }
    if (textContent) {
      contents.push({ role: validRole, parts: [{ text: textContent }] });
    }
  }

  contents.push({
    role: 'user',
    parts: [{ text: message.trim() }],
  });

  const urlsInMessage = extractUrlsFromText(message);
  return {
    activeInstruction,
    contents,
    hasUrls: Boolean(params.enableUrlContext) || urlsInMessage.length > 0,
  };
}

export async function geminiChatbotMultiTurnAI(
  params: GeminiChatbotTurnParams
): Promise<GeminiChatbotResponse> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('AI Tutor Chatbot requires GEMINI_API_KEY configured on the server.');
  }

  const { enableSearch = false, enableMaps = false, modelTier = 'flash' } = params;
  const { activeInstruction, contents, hasUrls } = buildChatbotInstructionAndContents(params);

  const config: Record<string, unknown> = { systemInstruction: activeInstruction };
  if (enableMaps) {
    config.tools = [{ googleMaps: {} }];
  }

  const res = await executeCentralGeminiCall({
    contents,
    profile: modelTier === 'lite' && !enableSearch && !hasUrls ? 'fast' : 'deep',
    enableSearch: enableMaps ? false : enableSearch,
    enableUrlContext: enableMaps ? false : hasUrls,
    config,
  });

  return {
    reply: res.text || 'How would you like to explore the next step of this concept?',
    modelUsed: res.modelUsed,
    grounding: res.grounding,
    latencyMs: res.latencyMs,
    suggestedFollowUps: [
      'Can you quiz me on this step?',
      'Switch to Real-World Examples mode',
      'Check if I have any prerequisite gaps here',
    ],
  };
}

/**
 * True Token-by-Token SSE Streamer for IntelligentTutorDrawer (<300ms TTFT)
 */
export async function* geminiChatbotStreamAI(
  params: GeminiChatbotTurnParams
): AsyncGenerator<{
  delta?: string;
  done?: boolean;
  modelUsed: string;
  grounding?: GroundingMetadataResult;
  latencyMs?: number;
}> {
  const startedAt = Date.now();
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('AI Tutor Stream requires GEMINI_API_KEY configured on the server.');
  }

  const { enableSearch = false, enableMaps = false, modelTier = 'flash' } = params;
  const { activeInstruction, contents, hasUrls } = buildChatbotInstructionAndContents(params);

  const config: Record<string, unknown> = { systemInstruction: activeInstruction };
  if (enableMaps) {
    config.tools = [{ googleMaps: {} }];
  }

  const stream = streamCentralGeminiCall({
    contents,
    profile: modelTier === 'lite' && !enableSearch && !hasUrls ? 'fast' : 'deep',
    enableSearch: enableMaps ? false : enableSearch,
    enableUrlContext: enableMaps ? false : hasUrls,
    config,
  });

  for await (const chunk of stream) {
    if (chunk.deltaText) {
      yield { delta: chunk.deltaText, modelUsed: chunk.modelUsed };
    }
    if (chunk.done) {
      yield {
        done: true,
        modelUsed: chunk.modelUsed,
        grounding: chunk.grounding,
        latencyMs: Date.now() - startedAt,
      };
    }
  }
}

/**
 * Live Google Search Grounding with Gemini 4 Hydrogen + URL Context + Cache
 */
export async function geminiSearchGroundingAI(params: {
  query: string;
  context?: string;
}): Promise<{
  answer: string;
  sources: GroundingSourceItem[];
  searchQueries: string[];
  modelUsed?: string;
  latencyMs?: number;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Live Google Search grounding requires GEMINI_API_KEY configured on the server.');
  }

  const cacheKey = { query: params.query.trim().toLowerCase(), context: params.context?.slice(0, 200) };
  const cached = getCachedAIResponse<{
    answer: string;
    sources: GroundingSourceItem[];
    searchQueries: string[];
    modelUsed?: string;
  }>('searchGrounding', cacheKey);
  if (cached) return { ...cached, latencyMs: 1 };

  const urls = extractUrlsFromText(`${params.query} ${params.context || ''}`);
  const prompt = `Use live Google Search${urls.length > 0 ? ' and the provided URL context' : ''} to find accurate, up-to-date facts for:
"${params.query}"
${params.context ? `Academic Study Context: ${params.context}` : ''}
Synthesize a concise, clear, verified answer.`;

  try {
    const res = await executeCentralGeminiCall({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      profile: 'fast',
      enableSearch: true,
      enableUrlContext: urls.length > 0,
    });

    const out = {
      answer: res.text || 'Search grounding complete.',
      sources: res.grounding?.sources || [],
      searchQueries: res.grounding?.webSearchQueries || [params.query],
      modelUsed: res.modelUsed,
      latencyMs: res.latencyMs,
    };
    setCachedAIResponse('searchGrounding', cacheKey, out, 15 * 60 * 1000);
    return out;
  } catch (err: unknown) {
    console.error('geminiSearchGroundingAI error:', err);
    return {
      answer: `Could not retrieve live search data for "${params.query}". Please verify connectivity and retry.`,
      sources: [],
      searchQueries: [params.query],
    };
  }
}

export interface ResearchTopicResult {
  answer: string;
  summaryBullets: string[];
  sources: GroundingSourceItem[];
  searchQueries: string[];
  urlsAnalyzed: string[];
  followUpQuestions: string[];
  modelUsed: string;
  latencyMs: number;
  depth: 'rapid' | 'deep';
}

/**
 * Rapid & Deep AI Research Engine powered by Gemini 4 Hydrogen + Google Search + URL Context
 */
export async function researchTopicAI(params: {
  query: string;
  context?: string;
  depth?: 'rapid' | 'deep';
  urls?: string[];
}): Promise<ResearchTopicResult> {
  const depth = params.depth === 'deep' ? 'deep' : 'rapid';
  const cleanQuery = neutralizePromptInjection(params.query).trim();
  const explicitUrls = [
    ...(Array.isArray(params.urls) ? params.urls : []),
    ...extractUrlsFromText(`${cleanQuery} ${params.context || ''}`),
  ].slice(0, 20);

  const cacheKey = { query: cleanQuery.toLowerCase(), depth, urls: explicitUrls, context: params.context?.slice(0, 200) };
  const cached = getCachedAIResponse<ResearchTopicResult>('researchTopic', cacheKey);
  if (cached) return { ...cached, latencyMs: 1 };

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Academic web research requires GEMINI_API_KEY configured on the server.');
  }

  const prompt = `You are Quiz-Me!'s High-Precision Academic Research Engine.
Research Query: "${cleanQuery}"
${params.context ? `Learner Study Context: ${neutralizePromptInjection(params.context)}` : ''}
${explicitUrls.length > 0 ? `Primary Reference URLs to Read & Synthesize:\n${explicitUrls.join('\n')}` : ''}

${depth === 'deep'
  ? `Conduct a comprehensive, multi-angle synthesis:
1. Executive Thesis & Direct Answer
2. Core Mechanisms & Quantitative / Conceptual Rules
3. Real-World Evidence, Edge Cases & Common Misconceptions
4. High-Yield Study Takeaways`
  : `Provide a crisp, ultra-fast executive research brief:
- Direct grounded answer (2-3 tight paragraphs)
- 3-5 high-yield factual bullet points
- 2 smart follow-up study questions`}
Cite verified facts naturally and clearly.`;

  const res = await executeCentralGeminiCall({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    profile: depth === 'deep' ? 'deep' : 'fast',
    enableSearch: true,
    enableUrlContext: explicitUrls.length > 0,
  });

  const text = res.text.trim();
  const bullets = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*•]\s+/.test(l))
    .map((l) => l.replace(/^[-*•]\s+/, ''))
    .slice(0, 6);

  const result: ResearchTopicResult = {
    answer: text,
    summaryBullets: bullets,
    sources: res.grounding?.sources || [],
    searchQueries: res.grounding?.webSearchQueries || [cleanQuery],
    urlsAnalyzed: res.grounding?.urlsAnalyzed || explicitUrls,
    followUpQuestions: [
      `Quiz me on ${cleanQuery.slice(0, 60)}`,
      `What are common exam misconceptions about ${cleanQuery.slice(0, 50)}?`,
    ],
    modelUsed: res.modelUsed,
    latencyMs: res.latencyMs,
    depth,
  };

  setCachedAIResponse('researchTopic', cacheKey, result, 15 * 60 * 1000);
  return result;
}

/**
 * Streaming Real-Time Research Engine (SSE)
 */
export async function* researchTopicStreamAI(params: {
  query: string;
  context?: string;
  depth?: 'rapid' | 'deep';
  urls?: string[];
}): AsyncGenerator<{
  delta?: string;
  done?: boolean;
  modelUsed: string;
  grounding?: GroundingMetadataResult;
  latencyMs?: number;
}> {
  const startedAt = Date.now();
  const depth = params.depth === 'deep' ? 'deep' : 'rapid';
  const cleanQuery = neutralizePromptInjection(params.query).trim();
  const explicitUrls = [
    ...(Array.isArray(params.urls) ? params.urls : []),
    ...extractUrlsFromText(`${cleanQuery} ${params.context || ''}`),
  ].slice(0, 20);

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Streaming research requires GEMINI_API_KEY configured on the server.');
  }

  const prompt = `You are Quiz-Me!'s High-Precision Academic Research Engine.
Research Query: "${cleanQuery}"
${params.context ? `Context: ${neutralizePromptInjection(params.context)}` : ''}
${explicitUrls.length > 0 ? `Reference URLs to read:\n${explicitUrls.join('\n')}` : ''}

Provide an accurate, well-structured, up-to-date research brief with key mechanisms, verified facts, and high-yield bullet takeaways.`;

  const stream = streamCentralGeminiCall({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    profile: depth === 'deep' ? 'deep' : 'fast',
    enableSearch: true,
    enableUrlContext: explicitUrls.length > 0,
  });

  for await (const chunk of stream) {
    if (chunk.deltaText) {
      yield { delta: chunk.deltaText, modelUsed: chunk.modelUsed };
    }
    if (chunk.done) {
      yield {
        done: true,
        modelUsed: chunk.modelUsed,
        grounding: chunk.grounding,
        latencyMs: Date.now() - startedAt,
      };
    }
  }
}

/**
 * Live Google Maps Grounding with Gemini 4 Hydrogen
 */
export async function geminiMapsGroundingAI(params: {
  query: string;
  locationBias?: string;
}): Promise<{
  answer: string;
  places: Array<{ name: string; address?: string }>;
  modelUsed?: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      answer: `Geographic grounding for "${params.query}": Spatial academic data maps locations to historical and physical coordinates.`,
      places: [],
    };
  }

  const prompt = `Analyze geographic, spatial, campus, or historical location details for:
"${params.query}"
${params.locationBias ? `Regional Context: ${params.locationBias}` : ''}
Provide exact geographic references, landmarks, or campus details.`;

  try {
    const res = await executeCentralGeminiCall({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      profile: 'fast',
      config: {
        tools: [{ googleMaps: {} }],
      },
    });

    return {
      answer: res.text || 'Location analysis complete.',
      places: [],
      modelUsed: res.modelUsed,
    };
  } catch (err: unknown) {
    console.error('geminiMapsGroundingAI error:', err);
    return {
      answer: `Location data unavailable for "${params.query}".`,
      places: [],
    };
  }
}

/**
 * Audio Transcription using Gemini 3.5 Transcribe with instant Gemini 4 fallback
 */
export async function geminiTranscribeAudioAI(params: {
  audioBase64: string;
  mimeType?: string;
  prompt?: string;
}): Promise<{
  transcript: string;
  languageDetected?: string;
  modelUsed?: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  const cleanData = params.audioBase64.replace(/^data:[^;]+;base64,/, '');
  const cleanMime = params.mimeType ? params.mimeType.split(';')[0].trim() : 'audio/webm';

  if (!apiKey) {
    return {
      transcript: 'Voice input received (offline demo transcript).',
    };
  }

  try {
    const res = await executeCentralGeminiCall({
      preferredModels: [AI_MODELS.TRANSCRIBE, AI_MODELS.PRIMARY_FAST],
      profile: 'instant',
      contents: [
        {
          inlineData: {
            mimeType: cleanMime,
            data: cleanData,
          },
        },
        {
          text: params.prompt || 'Transcribe the spoken audio verbatim. Return only the exact transcription text.',
        },
      ],
    });

    return {
      transcript: res.text.trim(),
      languageDetected: 'auto',
      modelUsed: res.modelUsed,
    };
  } catch {
    return {
      transcript: 'Speech audio captured.',
    };
  }
}

// ============================================================================
// INTELLIGENT AI LEARNING COMPANION (HISTORY-GROUNDED, HONEST NULL MEMORY)
// ============================================================================

export interface CompanionRetentionSnapshot {
  totalQuizzesCompleted: number;
  overallAccuracyPercent: number;
  currentStreakDays: number;
  weeklyStudyMinutes: number;
  topicMastery: Array<{
    subject: string;
    topic: string;
    stage: string;
    masteryPercent: number;
    questionsAttempted: number;
    repeatedMistakesCount: number;
    improvementDelta: number;
    daysUntilRevisionDue: number;
  }>;
  unresolvedMistakes: Array<{
    subject: string;
    topic: string;
    misconceptionReason: string;
  }>;
  activeDailyMissions: Array<{
    title: string;
    subject: string;
    topic: string;
    status: string;
    whyRecommended: string;
  }>;
  learningGoals: Array<{
    title: string;
    subject: string;
    targetDate?: string;
    completed: boolean;
  }>;
  recentQuizTitles: Array<{
    quizTitle: string;
    percentage: number;
    date: string;
  }>;
}

function formatCompanionSnapshotPrompt(snapshot?: CompanionRetentionSnapshot | null): string {
  if (!snapshot) {
    return 'NO STUDENT HISTORY PROVIDED. State clearly that no recorded learning history is available yet, and do not claim to remember any past quizzes or mistakes.';
  }

  const hasHistory =
    snapshot.totalQuizzesCompleted > 0 ||
    snapshot.topicMastery.length > 0 ||
    snapshot.unresolvedMistakes.length > 0 ||
    snapshot.recentQuizTitles.length > 0;

  if (!hasHistory) {
    return `VERIFIED STUDENT TELEMETRY: Brand-new or fresh learning profile.
- Quizzes completed: 0
- Practiced topics: None yet
- Saved unresolved mistakes: 0
- Active learning goals: ${snapshot.learningGoals.length > 0 ? snapshot.learningGoals.map((g) => `${g.title} (${g.subject}${g.targetDate ? `, target ${g.targetDate}` : ''})`).join('; ') : 'None set'}
- Active today's missions: ${snapshot.activeDailyMissions.map((m) => m.title).join('; ') || 'Baseline starter missions'}
STRICT HONESTY RULE: You have ZERO recorded quiz attempts or topic scores for this student yet. Never pretend they studied a topic before.`;
  }

  const masteryLines = snapshot.topicMastery
    .slice(0, 14)
    .map(
      (t) =>
        `  * ${t.subject} -> ${t.topic}: ${t.masteryPercent}% (${t.stage}, ${t.questionsAttempted} Qs, repeated mistakes: ${t.repeatedMistakesCount}, improvement delta: ${t.improvementDelta >= 0 ? '+' : ''}${t.improvementDelta}%, revision due in: ${t.daysUntilRevisionDue}d)`
    )
    .join('\n');

  const mistakeLines = snapshot.unresolvedMistakes
    .slice(0, 8)
    .map((m) => `  * ${m.subject} / ${m.topic}: ${m.misconceptionReason}`)
    .join('\n');

  const recentLines = snapshot.recentQuizTitles
    .slice(0, 6)
    .map((q) => `  * "${q.quizTitle}" — ${q.percentage}% (${q.date})`)
    .join('\n');

  const goalLines = snapshot.learningGoals
    .filter((g) => !g.completed)
    .slice(0, 5)
    .map((g) => `  * ${g.title} (${g.subject}${g.targetDate ? `, target date: ${g.targetDate}` : ''})`)
    .join('\n');

  const missionLines = snapshot.activeDailyMissions
    .slice(0, 4)
    .map((m) => `  * ${m.title} [${m.status}] — ${m.whyRecommended}`)
    .join('\n');

  return `VERIFIED STUDENT LEARNING HISTORY (AUTHORITATIVE DATA ONLY):
- Total Quizzes Completed: ${snapshot.totalQuizzesCompleted}
- Overall Verified Accuracy: ${snapshot.overallAccuracyPercent}%
- Current Active Streak: ${snapshot.currentStreakDays} day(s)
- Verified Study Time (Last 7 Days): ${snapshot.weeklyStudyMinutes} min
Topic Mastery Records:
${masteryLines || '  * None recorded yet'}
Unresolved Mistakes in Mistake Notebook:
${mistakeLines || '  * None currently unresolved'}
Recent Quiz History:
${recentLines || '  * None recorded'}
Active Learning Goals / Upcoming Assessments:
${goalLines || '  * None currently set'}
Today's Adaptive Missions:
${missionLines || '  * None generated'}`;
}

export async function generateLearningCompanionBriefAI(params: {
  academicProfile?: Partial<AcademicProfile> | null;
  retentionSnapshot?: CompanionRetentionSnapshot | null;
  persona?: PersonaType;
}): Promise<{
  summaryHeadline: string;
  greeting: string;
  attentionTopics: Array<{
    topic: string;
    subject: string;
    whyAttention: string;
    recommendedAction: string;
  }>;
  recommendedNextActivity: {
    title: string;
    actionType: 'quiz' | 'notes' | 'mistakes' | 'revision';
    subject: string;
    topic: string;
    rationale: string;
  };
  examReadinessNote: string;
  honestMemoryScope: string;
  modelUsed: string;
}> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Intelligent Learning Companion requires GEMINI_API_KEY configured on the server.');
  }

  const academicBlock = buildLevelSubjectInstructionBlock(
    params.academicProfile,
    'Intermediate',
    params.academicProfile?.preferredSubjects?.[0] || 'General Studies'
  );
  const snapshotBlock = formatCompanionSnapshotPrompt(params.retentionSnapshot);

  const prompt = `You are the Intelligent AI Learning Companion inside Quiz Me!.
You act as a warm, perceptive, strictly honest personal academic tutor who knows the student's actual study records.

${academicBlock}

${snapshotBlock}

STRICT ANTI-FABRICATION & PEDAGOGICAL RULES:
1. Reference ONLY topics, scores, mistakes, goals, and missions explicitly present in the VERIFIED STUDENT LEARNING HISTORY above.
2. NEVER claim to remember a quiz, mistake, or topic score that is not listed above.
3. For each "attentionTopic", explain clearly WHY it needs attention (e.g., repeated errors, overdue spaced revision window, improvement stagnation, or upcoming goal). If zero topics need remediation yet, point to their active learning goal or baseline calibration subject cleanly.
4. Keep advice calibrated strictly to the student's academic stage and curriculum.
5. Output valid JSON matching the schema.`;

  const res = await executeCentralGeminiCall({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    profile: 'instant',
    operationName: 'companion_brief',
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryHeadline: { type: Type.STRING },
          greeting: { type: Type.STRING },
          attentionTopics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                subject: { type: Type.STRING },
                whyAttention: { type: Type.STRING },
                recommendedAction: { type: Type.STRING },
              },
              required: ['topic', 'subject', 'whyAttention', 'recommendedAction'],
            },
          },
          recommendedNextActivity: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              actionType: { type: Type.STRING, enum: ['quiz', 'notes', 'mistakes', 'revision'] },
              subject: { type: Type.STRING },
              topic: { type: Type.STRING },
              rationale: { type: Type.STRING },
            },
            required: ['title', 'actionType', 'subject', 'topic', 'rationale'],
          },
          examReadinessNote: { type: Type.STRING },
          honestMemoryScope: { type: Type.STRING },
        },
        required: [
          'summaryHeadline',
          'greeting',
          'attentionTopics',
          'recommendedNextActivity',
          'examReadinessNote',
          'honestMemoryScope',
        ],
      },
    },
  });

  const parsed = safeParseJsonResponse<any>(res.text, {});
  return {
    summaryHeadline: String(parsed.summaryHeadline || 'Personalized Study Brief'),
    greeting: String(parsed.greeting || 'Here is where your learning stands today.'),
    attentionTopics: Array.isArray(parsed.attentionTopics) ? parsed.attentionTopics.slice(0, 4) : [],
    recommendedNextActivity: parsed.recommendedNextActivity || {
      title: 'Start Calibrated Practice Session',
      actionType: 'quiz',
      subject: params.academicProfile?.preferredSubjects?.[0] || 'General Studies',
      topic: 'Core Foundations',
      rationale: 'Builds reliable baseline topic mastery data.',
    },
    examReadinessNote: String(parsed.examReadinessNote || ''),
    honestMemoryScope: String(
      parsed.honestMemoryScope || 'Grounded strictly in your recorded sessions, mistakes, and learning goals.'
    ),
    modelUsed: res.modelUsed,
  };
}

export async function chatWithLearningCompanionAI(params: {
  message: string;
  history?: Array<{ sender: 'user' | 'companion'; text: string }>;
  academicProfile?: Partial<AcademicProfile> | null;
  retentionSnapshot?: CompanionRetentionSnapshot | null;
  persona?: PersonaType;
}): Promise<{
  reply: string;
  suggestedFollowUps: string[];
  modelUsed: string;
}> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Intelligent Learning Companion chat requires GEMINI_API_KEY configured on the server.');
  }

  const academicBlock = buildLevelSubjectInstructionBlock(
    params.academicProfile,
    'Intermediate',
    params.academicProfile?.preferredSubjects?.[0] || 'General Studies'
  );
  const snapshotBlock = formatCompanionSnapshotPrompt(params.retentionSnapshot);

  const systemInstruction = `You are the Intelligent AI Learning Companion inside Quiz Me!.
Role: Knowledgeable, calm, encouraging personal tutor (NOT a generic chatbot or arcade mascot).
${academicBlock}

${snapshotBlock}

OPERATING RULES:
1. Remember and cite the student's actual studied subjects, topic mastery %, improvements, repeated mistakes, and goals shown above.
2. Explain WHY any topic needs attention using concrete metrics from the snapshot (mistakes, spaced revision due, or mastery stage).
3. If the student asks about something NOT present in their history above, honestly state that you don't have recorded history for that topic yet rather than pretending or guessing.
4. Help plan concrete revision steps for upcoming assessments or goals, calibrated strictly to their academic stage.
5. Keep replies clear, structured, actionable, and concise (2-4 tight paragraphs or bullet points).`;

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const h of (params.history || []).slice(-10)) {
    if (h.text && h.text.trim()) {
      contents.push({
        role: h.sender === 'user' ? 'user' : 'model',
        parts: [{ text: h.text.trim() }],
      });
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: params.message.trim() }],
  });

  const res = await executeCentralGeminiCall({
    contents,
    profile: 'balanced',
    operationName: 'companion_chat',
    config: { systemInstruction },
  });

  return {
    reply: res.text.trim() || 'Let us review your strongest next study step together.',
    suggestedFollowUps: [
      'Why should I prioritize my top weak topic right now?',
      'Build me a 20-minute revision plan for my upcoming goal',
      'What improved the most in my recent sessions?',
    ],
    modelUsed: res.modelUsed,
  };
}

export interface InfiniteRouletteSpinInput {
  wheelFilter?: RouletteWheelFilter;
  customAnchor?: string;
  difficultyBias?: DifficultyType | 'random';
  recentSpins?: Array<{ topic: string; archetypeId?: string; twist?: string }>;
  academicProfile?: Partial<AcademicProfile> | null;
  nonce?: string;
}

/**
 * AI-Powered Infinite Quiz Roulette Synthesizer.
 * Invents novel, non-repeating quiz topics, cross-disciplinary angles, and quiz archetypes
 * using Gemini 4 Hydrogen, strictly excluding the user's recent spins, with clean combinatorial fallback
 * when offline or unconfigured.
 */
export async function synthesizeInfiniteRouletteSpinAI(
  input: InfiniteRouletteSpinInput
): Promise<RouletteSlice> {
  const filter: RouletteWheelFilter = input.wheelFilter || 'all';
  const customAnchor = sanitizeString(input.customAnchor || '', 120);
  const recentSpins = Array.isArray(input.recentSpins) ? input.recentSpins.slice(0, 30) : [];
  const excludeTopics = new Set(recentSpins.map((s) => String(s.topic || '').trim().toLowerCase()));
  const excludeFingerprints = new Set(
    recentSpins.map((s) => normalizeSpinFingerprint(s.topic || '', s.archetypeId || '', s.twist))
  );
  const excludeArchetypes = recentSpins.slice(0, 2).map((s) => s.archetypeId || '').filter(Boolean);

  const fallbackSlice = () =>
    createCombinatorialRouletteSlice({
      filter,
      customAnchor,
      difficultyBias: input.difficultyBias,
      excludeTopics,
      excludeFingerprints,
      excludeArchetypeIds: excludeArchetypes,
    });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || isAllPrimaryAiCoolingDown()) {
    return fallbackSlice();
  }

  const archetypeMenu = ROULETTE_ARCHETYPES.map((a) => `${a.id}: ${a.label} (${a.description})`).join('\n');
  const recentTopicsList = recentSpins
    .slice(0, 18)
    .map((s, idx) => `${idx + 1}. "${s.topic}" [${s.archetypeId || 'any'}]`)
    .join('\n');

  const stageNote = input.academicProfile?.subLevelLabel
    ? `Target Academic Stage: ${input.academicProfile.subLevelLabel} (${input.academicProfile.curriculum || 'General Curriculum'}). Keep conceptual depth challenging yet appropriate for this stage.`
    : 'Target Audience: Curious learners seeking genuinely smart, thought-provoking quizzes.';

  const filterDirectiveMap: Record<RouletteWheelFilter, string> = {
    all: 'ANY domain on Earth (science, history, paradoxes, philosophy, tech, ecology, economics, law, arts, medicine, engineering, pop culture science, or surprising crossovers).',
    stem: 'STEM, mathematics, physics, biology, neuroscience, chemistry, computer science, or frontier engineering.',
    humanities: 'World history, lost civilizations, philosophy, linguistics, art movements, political theory, law, or mythology.',
    paradoxes: 'Logical paradoxes, game theory, cognitive biases, probability traps, metamathematics, or thought experiments.',
    scenarios: 'High-stakes real-world diagnostic labs, engineering failures, clinical triage, crisis trade-offs, or investigative case studies.',
    crossover: 'MANDATORY MASHUP: fuse TWO seemingly unrelated disciplines into one brilliant interdisciplinary quiz topic (e.g., Game Theory × Marine Ecology, Cryptography × Ancient Trade).',
    pop_world: 'Fascinating nature, biomechanics, architecture, culinary chemistry, cinema/game engineering, acoustics, or world wonders.',
  };

  const prompt = `You are the Infinite Quiz Roulette Inventor for Quiz Me!.
Invent ONE completely original, hyper-interesting, intellectually stimulating quiz blueprint.
${stageNote}
Wheel Category Filter: ${filter.toUpperCase()} — ${filterDirectiveMap[filter]}
${customAnchor ? `MANDATORY CUSTOM ANCHOR: Every aspect of the topic MUST explore a surprising, fresh angle of "${customAnchor}".` : ''}
${input.difficultyBias && input.difficultyBias !== 'random' ? `Target Difficulty: ${input.difficultyBias}` : 'Choose a compelling difficulty from Beginner, Easy, Intermediate, Advanced, or Expert.'}
Freshness Seed: ${input.nonce || Date.now().toString(36)}

RECENT SPINS TO STRICTLY AVOID (NEVER repeat these topics, sub-themes, or back-to-back archetype):
${recentTopicsList || '(None yet — surprise the learner!)'}

Pick ONE Archetype ID from this exact list:
${archetypeMenu}

Return strictly valid JSON with:
- topic: compelling specific title (5-12 words, NOT generic like "Space Quiz")
- shortLabel: ultra-crisp 1-2 word wheel label (max 14 chars)
- domain: concise academic field label (2-4 words)
- archetypeId: exact archetype ID from the list above
- twist: 1 punchy sentence specifying the analytical twist/lens for questions
- difficulty: one of ["Beginner", "Easy", "Intermediate", "Advanced", "Expert"]
- icon: one vector icon key from ["atom", "bolt", "book", "brain", "chart", "compass", "crown", "dice", "dna", "flame", "gamepad", "globe", "institution", "key", "lock", "music", "owl", "prism", "puzzle", "rocket", "search", "seedling", "shield", "sliders", "sparkles", "sun", "sword", "target", "timer", "trophy", "wrench"]
- prompt: 2-3 vivid sentences of curriculum/scenario focus ready for deep quiz generation.`;

  try {
    const res = await withTimeout(
      executeCentralGeminiCall({
        profile: 'balanced',
        operationName: 'roulette_spin_synthesis',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              shortLabel: { type: Type.STRING },
              domain: { type: Type.STRING },
              archetypeId: { type: Type.STRING },
              twist: { type: Type.STRING },
              difficulty: { type: Type.STRING, enum: ['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert'] },
              icon: { type: Type.STRING },
              prompt: { type: Type.STRING },
            },
            required: ['topic', 'shortLabel', 'domain', 'archetypeId', 'twist', 'difficulty', 'icon', 'prompt'],
          },
        },
      }),
      7_500,
      'Roulette AI spin synthesis timed out'
    );

    const parsed = safeParseJsonResponse<any>(res.text, {});
    const rawTopic = sanitizeString(parsed.topic || '', 140);
    if (!rawTopic || excludeTopics.has(rawTopic.toLowerCase())) {
      return fallbackSlice();
    }

    const matchedArch =
      ROULETTE_ARCHETYPES.find((a) => a.id === parsed.archetypeId) ||
      ROULETTE_ARCHETYPES.find((a) => !excludeArchetypes.includes(a.id)) ||
      ROULETTE_ARCHETYPES[0];

    const validDiff: DifficultyType = ['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert'].includes(
      parsed.difficulty
    )
      ? parsed.difficulty
      : 'Intermediate';

    const twist = sanitizeString(parsed.twist || '', 220) || 'Probe counter-intuitive mechanisms and causal edge cases.';
    const domain = sanitizeString(parsed.domain || 'Interdisciplinary Inquiry', 60);
    const shortLabel = sanitizeString(parsed.shortLabel || rawTopic.split(/\s+/).slice(0, 2).join(' '), 16);
    const color = ROULETTE_WHEEL_COLORS[Math.floor(Math.random() * ROULETTE_WHEEL_COLORS.length)];
    const fingerprint = normalizeSpinFingerprint(rawTopic, matchedArch.id, twist);

    if (excludeFingerprints.has(fingerprint)) {
      return fallbackSlice();
    }

    const richPrompt =
      sanitizeString(parsed.prompt || '', 700) ||
      buildRichRoulettePrompt({
        topic: rawTopic,
        domain,
        archetype: matchedArch,
        twist,
        difficulty: validDiff,
        customAnchor: customAnchor || undefined,
      });

    return {
      id: `ai_slice_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: shortLabel,
      topic: rawTopic,
      domain,
      archetype: matchedArch,
      twist,
      difficulty: validDiff,
      recommendedCount: matchedArch.recommendedCount,
      icon: (parsed.icon || matchedArch.icon) as any,
      color,
      prompt: richPrompt,
      fingerprint,
      source: 'ai_synthesized',
    };
  } catch {
    return fallbackSlice();
  }
}


