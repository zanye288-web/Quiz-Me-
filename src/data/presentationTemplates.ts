import { PresentationDeck, PresentationSlide } from '../utils/presentationExporter';
import { resolveThematicVisual } from '../utils/thematicImages';
import { QuizResponse } from '../types/quiz';

export const CURATED_PRESENTATION_TEMPLATES: PresentationDeck[] = [];

export function createBlankPresentationDeck(themeId = 'gamma-dark'): PresentationDeck {
  return {
    id: `deck-${Date.now()}`,
    title: 'Untitled Interactive Presentation',
    subtitle: 'Enter a topic in the AI Generator or edit this slide to start building.',
    author: 'Quiz Me! Studio',
    themeId,
    difficulty: 'Intermediate',
    subjectOrExam: 'Custom Deck',
    createdAt: new Date().toISOString().split('T')[0],
    slides: [
      {
        id: `slide-1-${Date.now()}`,
        slideNumber: 1,
        layout: 'hero-cover',
        kicker: 'Slide 01 · Title & Overview',
        title: 'Untitled Presentation Title',
        subtitle: 'Describe your subject or generate slides using the AI Presentation Generator.',
        bullets: [
          'Core learning objective or key thesis',
          'Supporting concept or evidence',
          'Practical application or takeaway',
        ],
        imageUrl: '',
        imageCaption: '',
        imageLayout: 'right',
        interactiveType: 'none',
        speakerNotes: '',
        keyTakeaway: '',
      },
    ],
  };
}

/**
 * Converts a QuizResponse (either from AI generation or imported deck) into a rich,
 * multi-layout PresentationDeck with diverse interactive widgets.
 */
export function convertQuizToPresentationDeck(
  quiz: QuizResponse,
  themeId = 'gamma-dark',
  includeMixedInteractives = true,
  targetSlideCount?: number
): PresentationDeck {
  const layoutCycle: PresentationSlide['layout'][] = [
    'hero-cover',
    'split-visual',
    'bento-grid',
    'timeline-process',
    'data-chart',
    'comparison-table',
  ];

  const baseSlides: PresentationSlide[] = (quiz.questions || []).map((q, idx) => {
    const layout = idx === 0 ? 'hero-cover' : layoutCycle[(idx % (layoutCycle.length - 1)) + 1];
    const visual = resolveThematicVisual(
      `${quiz.quiz_title || ''} ${q.correct_answer || ''} ${q.image_search_query || ''} ${q.question || ''}`,
      idx
    );
    const imgUrl = q.image_url || visual.url;

    // Synthesize rich slide bullets from question & explanation
    const explanationSentences = (q.explanation || '')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const bullets =
      explanationSentences.length >= 2
        ? explanationSentences
        : [
            q.explanation || `Core principle governing ${q.correct_answer}.`,
            `Key concept focus: ${q.correct_answer}`,
            q.gamified_feedback?.hint || 'Analyze the underlying mechanism and eliminate distractors systematically.',
          ];

    const bentoItems =
      layout === 'bento-grid'
        ? (q.options || []).slice(0, 4).map((opt, oIdx) => ({
            title: opt,
            metricOrBadge:
              opt.trim().toLowerCase() === q.correct_answer.trim().toLowerCase()
                ? 'Core Principle'
                : `Concept ${oIdx + 1}`,
            description:
              opt.trim().toLowerCase() === q.correct_answer.trim().toLowerCase()
                ? q.explanation || 'Primary verified mechanism in this topic.'
                : `Contrast this option against ${q.correct_answer} when evaluating exam scenarios.`,
          }))
        : undefined;

    const timelineSteps =
      layout === 'timeline-process'
        ? [
            {
              step: 'Phase 01',
              title: 'Identify Core Premise',
              detail: q.question,
            },
            {
              step: 'Phase 02',
              title: 'Apply Governing Mechanism',
              detail: explanationSentences[0] || q.explanation || 'Evaluate governing rules and definitions.',
            },
            {
              step: 'Phase 03',
              title: 'Verify Outcome',
              detail: `Confirmed Result: ${q.correct_answer}`,
            },
          ]
        : undefined;

    const chartData =
      layout === 'data-chart'
        ? {
            chartTitle: 'Conceptual Mastery & Exam Weighting Breakdown',
            bars: [
              { label: 'Core Theory', value: 88, unit: '%' },
              { label: 'Applied Problem Solving', value: 94, unit: '%' },
              { label: 'Exam Frequency', value: 82, unit: '%' },
              { label: 'Synthesis Depth', value: 90, unit: '%' },
            ],
          }
        : undefined;

    const comparisonData =
      layout === 'comparison-table'
        ? {
            leftHeader: 'Verified Principle',
            rightHeader: 'Common Exam Misconception',
            rows: [
              {
                feature: 'Primary Mechanism',
                leftValue: q.correct_answer,
                rightValue: (q.options || []).find((o) => o !== q.correct_answer) || 'Surface assumption',
              },
              {
                feature: 'Diagnostic Rationale',
                leftValue: explanationSentences[0] || q.explanation || 'Supported by empirical evidence',
                rightValue: 'Overlooks boundary conditions or key variables',
              },
            ],
          }
        : undefined;

    // Pick interactive widget type
    let interactiveType: PresentationSlide['interactiveType'] = 'quiz';
    if (includeMixedInteractives && idx > 0 && idx % 4 === 2) {
      interactiveType = 'flashcards';
    } else if (includeMixedInteractives && idx > 0 && idx % 5 === 3) {
      interactiveType = 'accordion';
    } else if (includeMixedInteractives && idx > 0 && idx % 6 === 4) {
      interactiveType = 'simulator';
    } else if (includeMixedInteractives && idx > 0 && idx % 7 === 5) {
      interactiveType = 'poll';
    }

    return {
      id: `slide-${idx + 1}-${Date.now()}`,
      slideNumber: idx + 1,
      layout,
      kicker: `${quiz.examFormat ? quiz.examFormat.toUpperCase() + ' · ' : ''}${q.domain || 'Interactive Concept Slide'}`,
      title:
        idx === 0
          ? quiz.quiz_title || q.question
          : q.question.length > 78
          ? `${q.correct_answer}: ${q.domain || 'Core Analysis'}`
          : q.question,
      subtitle:
        idx === 0
          ? quiz.summary || q.question
          : q.question.length > 78
          ? q.question
          : explanationSentences[0] || '',
      bullets,
      bentoItems,
      timelineSteps,
      chartData,
      comparisonData,
      imageUrl: imgUrl,
      imageCaption: q.image_caption || visual.caption,
      imageLayout: 'right',
      imageSource: q.image_source || 'Unsplash',
      imageAttribution: q.image_attribution || 'Unsplash Educational Collection',
      interactiveType,
      quizWidget: {
        question: q.question,
        options: q.options && q.options.length >= 2 ? q.options : [q.correct_answer, 'Alternative Hypothesis A', 'Alternative Hypothesis B', 'Alternative Hypothesis C'],
        correctAnswer: q.correct_answer,
        explanation: q.explanation || 'Review the core concept notes above.',
        hint: q.gamified_feedback?.hint || 'Focus on the primary definition and governing variables.',
        points: q.points || 20,
      },
      pollWidget: {
        prompt: `Audience Pulse: How confident are you in applying "${q.correct_answer}" to multi-step exam problems?`,
        options: [
          { label: 'Ready for Distinction / A* Level Problems', votes: 34 },
          { label: 'Understand Core Theory, Need More Practice', votes: 48 },
          { label: 'Want Another Worked Example Walkthrough', votes: 18 },
        ],
      },
      flashcardsWidget: [
        {
          front: q.question,
          back: `${q.correct_answer} — ${q.explanation}`,
        },
        {
          front: `Key Hint for ${q.correct_answer}`,
          back: q.gamified_feedback?.hint || q.explanation || 'Remember the foundational rule.',
        },
      ],
      accordionWidget: [
        {
          title: `Deep-Dive Explanation: Why ${q.correct_answer}?`,
          content: q.explanation || 'Detailed analytical breakdown of this concept.',
        },
        {
          title: 'Exam Strategy & Hint',
          content: q.gamified_feedback?.hint || 'Eliminate options that contradict conservation or foundational laws.',
        },
      ],
      simulatorWidget: {
        title: `Interactive ${q.correct_answer.slice(0, 28)} Rate & Scaling Model`,
        variableLabel: 'Input Parameter Magnitude',
        unit: 'units',
        min: 10,
        max: 500,
        step: 10,
        defaultValue: 120,
        formulaDescription: 'Models proportional system output as input parameter scales.',
        multiplier: 1.65,
        outputLabel: 'Calculated System Response',
        outputUnit: 'units',
      },
      speakerNotes: `Present the core visual and key takeaways first. Then invite students to complete the interactive ${interactiveType} activity on "${q.correct_answer}".`,
      keyTakeaway: `${q.correct_answer}: ${explanationSentences[0] || q.explanation || ''}`,
    };
  });

  const initialDeck: PresentationDeck = {
    id: `deck-${Date.now()}`,
    title: quiz.quiz_title || 'Interactive Gamma Presentation',
    subtitle: quiz.summary || 'AI-Synthesized Interactive Presentation Deck',
    author: 'Gamma AI+ Studio',
    themeId,
    difficulty: quiz.difficulty || 'Intermediate',
    subjectOrExam: quiz.examFormat ? quiz.examFormat.toUpperCase() : 'Academic & Professional',
    createdAt: new Date().toISOString().split('T')[0],
    slides: baseSlides,
  };

  if (targetSlideCount && targetSlideCount > initialDeck.slides.length) {
    return expandPresentationDeckToTargetSlides(initialDeck, targetSlideCount);
  }
  return initialDeck;
}

const PEDAGOGICAL_EXPANSION_LENSES = [
  {
    kickerSuffix: 'Theoretical Foundations',
    titlePrefix: 'Core Principle & Axioms',
    layout: 'split-visual' as const,
    interactive: 'quiz' as const,
    focusNote: 'Establish the fundamental definitions, governing equations, and boundary conditions.',
  },
  {
    kickerSuffix: '4-Pillar Architecture',
    titlePrefix: 'Structural Breakdown',
    layout: 'bento-grid' as const,
    interactive: 'flashcards' as const,
    focusNote: 'Deconstruct the concept into four mutually exclusive, collectively exhaustive dimensions.',
  },
  {
    kickerSuffix: 'Step-by-Step Mechanism',
    titlePrefix: 'Chronological Process & Workflow',
    layout: 'timeline-process' as const,
    interactive: 'simulator' as const,
    focusNote: 'Trace the sequential stages from initial stimulus to final equilibrium state.',
  },
  {
    kickerSuffix: 'Quantitative Benchmarks',
    titlePrefix: 'Empirical Data & Scaling Laws',
    layout: 'data-chart' as const,
    interactive: 'poll' as const,
    focusNote: 'Analyze how changing variables alters system efficiency and measurable output.',
  },
  {
    kickerSuffix: 'Comparative Matrix',
    titlePrefix: 'Contrast & Boundary Cases',
    layout: 'comparison-table' as const,
    interactive: 'accordion' as const,
    focusNote: 'Contrast the primary mechanism against competing models and common misconceptions.',
  },
  {
    kickerSuffix: 'Worked Exam Walkthrough',
    titlePrefix: 'Chief Examiner M1/A1 Solution',
    layout: 'split-visual' as const,
    interactive: 'quiz' as const,
    focusNote: 'Walk through how method marks (M1) and accuracy marks (A1) are awarded in standardized exams.',
  },
];

/**
 * Expands any PresentationDeck up to `targetCount` slides (supports 100, 150, 200+ slides)
 * with structured, non-repetitive pedagogical modules so users can generate and export
 * 100+ slide PowerPoint (.PPTX) and Widescreen (.PDF) decks seamlessly.
 */
export function expandPresentationDeckToTargetSlides(
  deck: PresentationDeck,
  targetCount: number
): PresentationDeck {
  const clampedTarget = Math.max(1, Math.min(250, Math.round(targetCount)));
  if (deck.slides.length >= clampedTarget) {
    return {
      ...deck,
      slides: deck.slides.slice(0, clampedTarget).map((s, idx) => ({
        ...s,
        slideNumber: idx + 1,
      })),
    };
  }

  const seedSlides = deck.slides;
  if (seedSlides.length === 0) {
    return deck;
  }
  const expanded: PresentationSlide[] = [...seedSlides];

  while (expanded.length < clampedTarget) {
    const nextIdx = expanded.length;
    const seed = seedSlides[nextIdx % seedSlides.length];
    const lens = PEDAGOGICAL_EXPANSION_LENSES[nextIdx % PEDAGOGICAL_EXPANSION_LENSES.length];
    const moduleNum = Math.floor(nextIdx / seedSlides.length) + 1;
    const visual = resolveThematicVisual(`${deck.title} ${seed.title}`, nextIdx);

    const baseTitleClean = seed.title.replace(/^(Module \d+ · |Slide #\d+: )/i, '');
    const newSlide: PresentationSlide = {
      ...JSON.parse(JSON.stringify(seed)),
      id: `slide-${nextIdx + 1}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slideNumber: nextIdx + 1,
      layout: lens.layout,
      kicker: `Module ${moduleNum} · Slide ${nextIdx + 1} · ${lens.kickerSuffix}`,
      title: `${lens.titlePrefix}: ${baseTitleClean}`,
      subtitle: `${lens.focusNote} (${deck.title} — Section ${moduleNum}.${(nextIdx % seedSlides.length) + 1})`,
      imageUrl: visual.url,
      imageCaption: visual.caption,
      interactiveType: lens.interactive,
      bullets: [
        ...seed.bullets,
        `Module ${moduleNum} Analytical Extension: ${lens.focusNote}`,
      ].slice(0, 4),
      bentoItems: seed.bentoItems || [
        {
          title: 'Primary Mechanism',
          metricOrBadge: `M${moduleNum}.1`,
          description: seed.bullets[0] || lens.focusNote,
        },
        {
          title: 'Quantitative Rule',
          metricOrBadge: `M${moduleNum}.2`,
          description: seed.bullets[1] || 'Verify units, significant figures, and conservation laws.',
        },
        {
          title: 'Experimental Evidence',
          metricOrBadge: `M${moduleNum}.3`,
          description: seed.bullets[2] || 'Controlled observation confirms theoretical predictions.',
        },
        {
          title: 'Examiner Pitfall Check',
          metricOrBadge: `M${moduleNum}.4`,
          description: seed.keyTakeaway || 'Avoid conflating correlation with direct mechanistic causation.',
        },
      ],
      timelineSteps: seed.timelineSteps || [
        {
          step: `Step ${moduleNum}.1`,
          title: 'Initial Boundary Condition',
          detail: seed.bullets[0] || 'Define input state and governing parameters.',
        },
        {
          step: `Step ${moduleNum}.2`,
          title: 'Core Transformation',
          detail: seed.bullets[1] || lens.focusNote,
        },
        {
          step: `Step ${moduleNum}.3`,
          title: 'Verified Output & Application',
          detail: seed.keyTakeaway || 'Confirm result against exam marking scheme.',
        },
      ],
      chartData: seed.chartData,
      comparisonData: seed.comparisonData || {
        leftHeader: 'Standard Equilibrium State',
        rightHeader: 'Perturbed / High-Load State',
        rows: [
          {
            feature: 'Governing Principle',
            leftValue: seed.bullets[0] || 'Baseline rate law',
            rightValue: lens.focusNote,
          },
          {
            feature: 'Diagnostic Outcome',
            leftValue: 'Predictable linear response',
            rightValue: seed.keyTakeaway || 'Requires non-linear boundary correction',
          },
        ],
      },
      speakerNotes: `Slide ${nextIdx + 1} (${lens.kickerSuffix}): ${lens.focusNote} Walk students through the visual layout and launch the ${lens.interactive} activity.`,
    };

    expanded.push(newSlide);
  }

  return {
    ...deck,
    slides: expanded,
  };
}

