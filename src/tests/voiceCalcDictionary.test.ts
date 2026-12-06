import {
  evaluateMathExpression,
  compileMathExpression,
  toExactFraction,
  solveQuadratic,
  solveLinear2x2,
  computeStatsSummary,
  convertUnit,
  convertNumberBase,
} from '../utils/mathEvaluator';
import {
  speechEngine,
  GEMINI_AI_VOICES,
  FREE_HUMAN_VOICES,
  getFreeHumanVoiceById,
  AI_VOICE_STYLE_PRESETS,
  DEFAULT_SPEECH_SETTINGS,
} from '../utils/speech';
import { isSupportedHumanLanguage } from '../data/languages';
import {
  OFFLINE_ACADEMIC_LEXICON,
  normalizeDictionaryTermKey,
  toggleWordbookEntry,
} from '../components/AdvancedDictionaryPanel';

export function runVoiceCalcDictionaryTests(): { passed: number; failed: number } {
  console.log('\n--- Running AI Voice, Advanced Calculator & Academic Dictionary Tests ---');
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

  function assertClose(actual: number | undefined, expected: number, eps: number, testName: string) {
    const ok = typeof actual === 'number' && Math.abs(actual - expected) <= eps;
    assert(ok, `${testName} (got ${actual}, expected ${expected})`);
  }

  // ==================== 1. SAFE MATH EVALUATOR ====================
  const precedenceRes = evaluateMathExpression('2 + 3 * 4^2 - 1');
  assert(precedenceRes.ok && precedenceRes.value === 49, 'Handles operator precedence (2 + 3 * 4^2 - 1 = 49)');

  const implicitMult = evaluateMathExpression('2(3 + 4) + 3π');
  assertClose(implicitMult.value, 14 + 3 * Math.PI, 1e-8, 'Supports implicit multiplication (2(3+4) + 3π)');

  const degTrig = evaluateMathExpression('sin(30) + cos(60)', { angleUnit: 'DEG' });
  assertClose(degTrig.value, 1, 1e-8, 'Computes DEG trigonometry accurately (sin(30)+cos(60)=1)');

  const radTrig = evaluateMathExpression('sin(pi / 2)', { angleUnit: 'RAD' });
  assertClose(radTrig.value, 1, 1e-8, 'Computes RAD trigonometry accurately (sin(pi/2)=1)');

  const gradTrig = evaluateMathExpression('sin(100)', { angleUnit: 'GRAD' });
  assertClose(gradTrig.value, 1, 1e-8, 'Computes GRAD trigonometry accurately (sin(100)=1)');

  const invTrig = evaluateMathExpression('asin(0.5)', { angleUnit: 'DEG' });
  assertClose(invTrig.value, 30, 1e-8, 'Computes inverse trig in DEG (asin(0.5)=30)');

  const factorialRes = evaluateMathExpression('5! + ncr(6, 2) + npr(5, 2)');
  assert(factorialRes.ok && factorialRes.value === 155, 'Computes factorial, nCr, and nPr (120+15+20=155)');

  const numberTheoryRes = evaluateMathExpression('gcd(48, 18) + lcm(6, 8)');
  assert(numberTheoryRes.ok && numberTheoryRes.value === 30, 'Computes gcd and lcm (6 + 24 = 30)');

  const statsFuncRes = evaluateMathExpression('mean(2, 4, 6, 8) + stdev(2, 4, 4, 4, 5, 5, 7, 9)');
  assertClose(statsFuncRes.value, 7, 1e-8, 'Computes inline mean() + stdev() functions');

  const compiledFn = compileMathExpression('2x^2 - 3x + 1');
  assert(compiledFn !== null && compiledFn(3, 'RAD') === 10, 'Compiles reusable function f(x) for grapher (f(3)=10)');

  const unsafeInject = evaluateMathExpression('window.alert(1)');
  assert(!unsafeInject.ok, 'Rejects unknown/unsafe tokens cleanly without eval');

  const divZero = evaluateMathExpression('10 / 0');
  assert(!divZero.ok, 'Rejects division by zero cleanly');

  // ==================== 2. FRACTIONS, SOLVERS & CONVERTERS ====================
  const frac = toExactFraction(0.375);
  assert(frac !== null && frac.formatted === '3/8', 'Converts 0.375 into exact fraction 3/8');

  const quadTwo = solveQuadratic(1, -5, 6);
  assert(
    quadTwo.isValid && quadTwo.nature === 'two_real' && quadTwo.realRoots?.[0] === 3 && quadTwo.realRoots?.[1] === 2,
    'Solves quadratic x^2 - 5x + 6 = 0 -> roots 3, 2'
  );

  const quadComplex = solveQuadratic(1, 0, 4);
  assert(
    quadComplex.isValid && quadComplex.nature === 'complex' && quadComplex.rootsFormatted[0].includes('2i'),
    'Solves complex quadratic x^2 + 4 = 0 with imaginary roots'
  );

  const lin = solveLinear2x2(2, 1, 5, 1, -1, 1);
  assert(
    lin.status === 'unique' && Math.abs((lin.x ?? 0) - 2) < 1e-9 && Math.abs((lin.y ?? 0) - 1) < 1e-9,
    'Solves 2x2 linear system (2x+y=5, x-y=1 -> x=2, y=1)'
  );

  const statsSum = computeStatsSummary([10, 20, 20, 30, 40]);
  assert(
    statsSum !== null && statsSum.mean === 24 && statsSum.median === 20 && statsSum.mode === '20',
    'Computes descriptive stats summary accurately'
  );

  assertClose(convertUnit(100, 'temperature', 'C', 'F') ?? undefined, 212, 1e-8, 'Converts 100°C to 212°F');
  assertClose(convertUnit(0, 'temperature', 'C', 'K') ?? undefined, 273.15, 1e-8, 'Converts 0°C to 273.15K');
  assertClose(convertUnit(5, 'length', 'km', 'm') ?? undefined, 5000, 1e-8, 'Converts 5 km to 5000 m');

  const baseConv = convertNumberBase('FF', 16);
  assert(
    baseConv.ok && baseConv.dec === '255' && baseConv.bin === '11111111' && baseConv.oct === '377',
    'Converts hexadecimal FF across DEC/BIN/OCT bases'
  );

  // ==================== 3. AI VOICE CUSTOMIZATION ENGINE ====================
  speechEngine.resetDefaults();
  const defaultVoiceSettings = speechEngine.getSettings();
  const uniqueAcousticSignatures = new Set(
    GEMINI_AI_VOICES.map((v) => `${v.defaultPitch.toFixed(2)}:${v.defaultRate.toFixed(2)}:${v.gender}`)
  );
  const uniqueSlotIndices = new Set(GEMINI_AI_VOICES.map((v) => v.voiceSlotIndex));
  assert(
    defaultVoiceSettings.ttsProvider === DEFAULT_SPEECH_SETTINGS.ttsProvider &&
      defaultVoiceSettings.geminiVoice === 'Kore' &&
      GEMINI_AI_VOICES.length === 10 &&
      uniqueAcousticSignatures.size === 10 &&
      uniqueSlotIndices.size === 10 &&
      AI_VOICE_STYLE_PRESETS.length >= 5,
    'Initializes 10 distinct Gemini AI voices with unique acoustic signatures and Voice Design presets'
  );

  speechEngine.updateSettings({
    ttsProvider: 'gemini_ai',
    geminiVoice: 'Fenrir',
    useVoiceDesignStudio: true,
    voiceStylePrompt: 'Expressive Socratic lecturer',
    rate: 1.15,
    pitch: 1.05,
  });

  const savedProfile = speechEngine.saveCustomProfile('Biology Narrator');
  assert(
    savedProfile !== null &&
      savedProfile.geminiVoice === 'Fenrir' &&
      savedProfile.useVoiceDesignStudio === true &&
      speechEngine.getSettings().customVoiceProfiles.some((p) => p.id === savedProfile.id),
    'Saves custom AI Voice Profile cleanly'
  );

  speechEngine.updateSettings({ geminiVoice: 'Puck', rate: 0.85, useVoiceDesignStudio: false });
  const applied = savedProfile ? speechEngine.applyCustomProfile(savedProfile.id) : false;
  const afterApply = speechEngine.getSettings();
  assert(
    applied &&
      afterApply.geminiVoice === 'Fenrir' &&
      afterApply.rate === 1.15 &&
      afterApply.useVoiceDesignStudio === true,
    'Applies saved custom AI Voice Profile parameters accurately'
  );

  if (savedProfile) {
    speechEngine.deleteCustomProfile(savedProfile.id);
    assert(
      !speechEngine.getSettings().customVoiceProfiles.some((p) => p.id === savedProfile.id),
      'Deletes custom AI Voice Profile cleanly'
    );
  }

  const uniqueHumanIds = new Set(FREE_HUMAN_VOICES.map((v) => v.id));
  assert(
    FREE_HUMAN_VOICES.length >= 14 &&
      uniqueHumanIds.size === FREE_HUMAN_VOICES.length &&
      getFreeHumanVoiceById('Brian').id === 'Brian',
    'Exposes 14+ distinct Human Web Voices with working lookup'
  );

  speechEngine.updateSettings({
    ttsProvider: 'free_human',
    humanVoice: 'Matthew',
    googleCloudVoice: 'en-GB-Neural2-B',
  });
  speechEngine.setLanguage('en-US');
  const afterSameLang = speechEngine.getSettings();
  assert(
    afterSameLang.ttsProvider === 'free_human' &&
      afterSameLang.humanVoice === 'Matthew' &&
      afterSameLang.googleCloudVoice === 'en-GB-Neural2-B',
    'Preserves active human/cloud voice when setLanguage matches current language'
  );

  assert(
    isSupportedHumanLanguage('Spanish') &&
      isSupportedHumanLanguage('fr-FR') &&
      !isSupportedHumanLanguage('Python') &&
      !isSupportedHumanLanguage('C'),
    'Distinguishes spoken human languages from programming language names'
  );
  speechEngine.resetDefaults();

  // ==================== 4. ACADEMIC DICTIONARY & WORDBOOK ====================
  const offlineKeys = Object.keys(OFFLINE_ACADEMIC_LEXICON);
  assert(
    offlineKeys.length >= 6 &&
      Boolean(OFFLINE_ACADEMIC_LEXICON.mitosis?.examTip) &&
      Boolean(OFFLINE_ACADEMIC_LEXICON.derivative?.senses?.[0]?.simpleDefinition),
    'Offline academic lexicon provides structured definitions, simple intuition, and exam tips'
  );

  assert(
    normalizeDictionaryTermKey('  PhotoSynthesis   Rate ') === 'photosynthesis rate',
    'Normalizes dictionary lookup keys consistently'
  );

  const initialWordbook = toggleWordbookEntry([], OFFLINE_ACADEMIC_LEXICON.mitosis);
  assert(initialWordbook.length === 1, 'Adds academic term to Wordbook list');
  const toggledOff = toggleWordbookEntry(initialWordbook, OFFLINE_ACADEMIC_LEXICON.mitosis);
  assert(toggledOff.length === 0, 'Toggles existing academic term out of Wordbook list');

  return { passed, failed };
}
