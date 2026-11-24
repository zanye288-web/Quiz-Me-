import { evaluateExamBoardGrade } from '../utils/examFormats';
import { loadDailyChallengeState } from '../utils/adaptiveLearningEngine';
import { getAscensionProfile } from '../services/ascensionEngine';
import { escapeXml } from '../../server/securityMiddleware';
import type { ExamFormatId } from '../types/quiz';

export function runPublicBetaReadinessTests(): { passed: number; failed: number } {
  console.log('\n--- Running Public Beta Readiness Tests ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // 1. All 26 global ExamFormatId boards return non-empty grading evaluations
  const allBoards: ExamFormatId[] = [
    'checkpoint',
    'waec',
    'jamb',
    'neco',
    'nabteb',
    'bece',
    'nbais',
    'igcse',
    'edexcel_igcse',
    'sat',
    'ap_ib',
    'ged',
    'gcse_uk',
    'alevel_uk',
    'kcse_kenya',
    'uneb_uganda',
    'zimsec',
    'nsc_matric_sa',
    'gaokao_china',
    'jee_neet_india',
    'atar_australia',
    'abitur_germany',
    'bac_france',
    'enem_brazil',
    'ielts_toefl',
    'standard_exam',
  ];

  for (const board of allBoards) {
    const res = evaluateExamBoardGrade(board, 84);
    assert(
      Boolean(res.boardName && res.gradeBadge && res.scaledScoreText && res.verdict),
      `evaluateExamBoardGrade supports "${board}" (${res.gradeBadge})`
    );
  }

  // 2. Zero fabricated daily streak seed
  const dailyState = loadDailyChallengeState();
  assert(
    dailyState.dailyStreak === 0 && dailyState.completedDates.length === 0,
    'loadDailyChallengeState initializes with 0 streak and empty completedDates (no mock seed)'
  );

  // 3. Ascension profile SSR / Node safety when localStorage is unavailable
  let ascensionOk = false;
  let ascensionRank = '';
  try {
    const profile = getAscensionProfile();
    ascensionOk = typeof profile.cumulativeXp === 'number' && Array.isArray(profile.activeQuests);
    ascensionRank = profile.rankId || '';
  } catch {
    ascensionOk = false;
  }
  assert(
    ascensionOk && Boolean(ascensionRank),
    'getAscensionProfile executes cleanly without window.localStorage in Node/SSR'
  );

  // 4. SVG / XML XSS escaping
  const escaped = escapeXml(`<script>alert("xss") & 'hack'</script>`);
  assert(
    escaped === '&lt;script&gt;alert(&quot;xss&quot;) &amp; &#39;hack&#39;&lt;/script&gt;',
    'escapeXml safely neutralizes XML/SVG injection characters'
  );

  return { passed, failed };
}
