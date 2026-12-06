// ============================================================================
// PHASE 5 — DEEP LEARNING & INTERACTIVE CONTENT AUTOMATED TEST SUITE
// Covers 3D model metadata & WebGL fallback detection, physics/chemistry labs,
// biological/ecological simulations, zero-eval formula plotter, pronunciation
// scoring, video chapters, transcript search, citation/bibliography formatting,
// persistence & Study Workspace integration, and Express v1 route handlers.
// ============================================================================

import type { Request, Response } from 'express';
import {
  DEEP_LEARNING_DEVICE_MATRIX,
  GUIDED_EXPERIMENTS,
  MODEL_3D_CATALOG,
  PRONUNCIATION_PROMPTS,
  RESEARCH_ARTICLES,
  SAMPLE_VIDEO_CHAPTERS,
  SAMPLE_VIDEO_TRANSCRIPT,
  STARTER_AUDIO_LESSONS,
  STARTER_BIBLIOGRAPHY,
  analyzeAndSampleFormula,
  deduplicateBibliography,
  detectSoftwareWebGLRenderer,
  evaluateBohrDissociation,
  evaluateCircuitNetwork,
  evaluateFormulaAtX,
  evaluateIdealGasLaw,
  evaluatePendulumTrial,
  evaluatePlantVascularFlow,
  evaluateProjectileMotion,
  evaluatePronunciationAttempt,
  evaluateTitrationState,
  evaluateWaveInterference,
  exportBibliographyToBibTeX,
  exportBibliographyToRIS,
  formatCitation,
  formatSafeDoiOrUrl,
  formatTimestampMmSs,
  getActiveChapterAtTime,
  searchTranscriptCues,
  stepLotkaVolterra,
} from '../services/deepLearningEngines';
import {
  addOrUpdateBibliographyEntry,
  createDefaultDeepLearningState,
  loadDeepLearningState,
  mergeDeepLearningStates,
  saveDeepLearningState,
  saveDictatedOrResearchNoteToWorkspace,
} from '../services/deepLearningPersistence';
import { loadStudyWorkspaceState } from '../services/studyWorkspaceEngine';
import { deepLearningRoutes } from '../../server/routes/v1/deepLearningRoutes';
import type { BibliographyEntry } from '../types/deepLearning';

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

async function invokeRouter(
  router: any,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: Record<string, unknown>,
  query?: Record<string, string>
): Promise<{ status: number; json: any }> {
  return new Promise((resolve) => {
    const req = {
      method,
      url: path,
      originalUrl: `/api/v1${path}`,
      path,
      body: body || {},
      query: query || {},
      headers: {
        'x-quizme-preview': 'guest',
      },
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
      app: { get: () => false },
    } as unknown as Request;

    const resHeaders: Record<string, string> = {};
    let statusCode = 200;
    let settled = false;
    const finish = (payload: any) => {
      if (settled) return;
      settled = true;
      resolve({ status: statusCode, json: payload });
    };

    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        finish(payload);
        return this;
      },
      send(payload: any) {
        finish(payload);
        return this;
      },
      setHeader(k: string, v: string) {
        resHeaders[k] = String(v);
        return this;
      },
      getHeader(k: string) {
        return resHeaders[k];
      },
    } as unknown as Response;

    router.handle(req, res, (err: any) => {
      if (err) {
        statusCode =
          typeof err.statusCode === 'number'
            ? err.statusCode
            : typeof err.status === 'number'
              ? err.status
              : String(err.name).includes('ValidationError')
                ? 400
                : 500;
        finish({ success: false, error: err.message || 'Validation error' });
      } else {
        statusCode = 404;
        finish({ success: false, error: 'Route not found' });
      }
    });
  });
}

export async function runPhase5DeepLearningTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;
  const restoreStorage = installMemoryStorageIfMissing();

  function assert(condition: boolean, label: string) {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] Phase 5: ${label}`);
    }
  }

  console.log('\n🧪 Running Phase 5 Deep Learning & Interactive Content Tests...');

  try {
    // 1. Device compatibility & software WebGL detection
    assert(DEEP_LEARNING_DEVICE_MATRIX.length >= 6, 'Device compatibility matrix lists all 6 studio modules');
    assert(
      detectSoftwareWebGLRenderer('Google SwiftShader WebGL2'),
      'Detects SwiftShader software WebGL renderer for low-power mode handling'
    );
    assert(
      detectSoftwareWebGLRenderer('llvmpipe (LLVM 15.0.7, 256 bits)'),
      'Detects llvmpipe software renderer'
    );
    assert(
      !detectSoftwareWebGLRenderer('ANGLE (Apple, Apple M3 Pro, OpenGL 4.1)'),
      'Does not misclassify hardware GPU renderer as software fallback'
    );

    // 2. 3D Model catalog & guided experiments integrity
    assert(MODEL_3D_CATALOG.length === 4, 'Catalog provides 4 composite interactive 3D models');
    assert(
      MODEL_3D_CATALOG.every((m) => m.parts.length >= 3 && m.recommendedFallbackSummary.length > 20),
      'Every 3D model defines >= 3 inspectable subparts and 2D fallback summary'
    );
    assert(
      GUIDED_EXPERIMENTS.every((e) => e.hypotheses.some((h) => h.isScientificallyAccurate)),
      'Each guided experiment has an accurate scientific hypothesis'
    );

    // 3. Pendulum law verification
    const pend1 = evaluatePendulumTrial(0.5, 1.0, 9.81);
    const pend2 = evaluatePendulumTrial(2.0, 5.0, 9.81); // 4x L, 5x mass => T should double
    assert(pend1.valid && pend2.valid, 'Valid pendulum inputs succeed');
    assert(
      Math.abs(pend2.periodSec / pend1.periodSec - 2.0) < 0.01,
      'Quadrupling pendulum length doubles period T regardless of mass'
    );
    assert(
      !evaluatePendulumTrial(0, 1.0).valid && !evaluatePendulumTrial(1.0, -2).valid,
      'Invalid pendulum length or mass rejected'
    );

    // 4. Acid-Base Titration Lab
    const strongEq = evaluateTitrationState({
      acidVolumeMl: 25,
      acidMolarity: 0.1,
      baseVolumeMl: 25,
      baseMolarity: 0.1,
      acidMode: 'strong_hcl',
    });
    assert(strongEq.pH === 7.0 && strongEq.region === 'equivalence', 'Strong HCl+NaOH reaches exact pH 7.00 equivalence at 25 mL');

    const strongExcess = evaluateTitrationState({
      acidVolumeMl: 25,
      acidMolarity: 0.1,
      baseVolumeMl: 35,
      baseMolarity: 0.1,
      acidMode: 'strong_hcl',
    });
    assert(
      strongExcess.pH > 11 && strongExcess.indicatorColorHex === '#ec4899',
      'Basic excess above pH 9.5 switches phenolphthalein indicator magenta'
    );

    const weakHalfEq = evaluateTitrationState({
      acidVolumeMl: 25,
      acidMolarity: 0.1,
      baseVolumeMl: 12.5,
      baseMolarity: 0.1,
      acidMode: 'weak_acetic',
    });
    assert(
      weakHalfEq.region === 'buffer' && Math.abs(weakHalfEq.pH - 4.76) < 0.02,
      'Weak acetic acid half-equivalence obeys Henderson-Hasselbalch pH ≈ pKa (4.76)'
    );

    // 5. DC Circuit Solver
    const series = evaluateCircuitNetwork({
      voltageVolt: 12,
      r1Ohm: 10,
      r2Ohm: 20,
      topology: 'series',
    });
    assert(
      series.totalResistanceOhm === 30 &&
        Math.abs(series.totalCurrentAmp - 0.4) < 0.001 &&
        Math.abs(series.voltageDropsVolt[0] - 4) < 0.01 &&
        Math.abs(series.voltageDropsVolt[1] - 8) < 0.01,
      'Series Kirchhoff loop computes Req=30Ω, I=0.4A, V1=4V, V2=8V'
    );

    const parallelOverload = evaluateCircuitNetwork({
      voltageVolt: 24,
      r1Ohm: 4,
      r2Ohm: 4,
      topology: 'parallel',
    });
    assert(
      parallelOverload.totalResistanceOhm === 2 &&
        parallelOverload.totalPowerWatt === 288 &&
        parallelOverload.overloadWarning === true,
      'Parallel circuit computes Req=2Ω and triggers >50W thermal overload warning'
    );
    assert(
      Boolean(
        evaluateCircuitNetwork({ voltageVolt: 12, r1Ohm: 0, r2Ohm: 10, topology: 'series' }).validationError
      ),
      'Zero-ohm resistor prevented as short-circuit validation error'
    );

    // 6. Ideal Gas Law & Projectile Motion
    const gas = evaluateIdealGasLaw({ moles: 1, temperatureK: 298.15, volumeL: 22.4 });
    assert(Math.abs(gas.pressureKpa - 110.67) < 0.2, 'Ideal gas law PV=nRT returns accurate kPa');
    assert(
      Boolean(evaluateIdealGasLaw({ moles: 1, temperatureK: -5, volumeL: 10 }).validationError),
      'Negative Kelvin temperature rejected'
    );

    const projVacuum45 = evaluateProjectileMotion({
      angleDeg: 45,
      velocityMs: 30,
      gravityMs2: 9.81,
      enableAirDrag: false,
    });
    const projDrag45 = evaluateProjectileMotion({
      angleDeg: 45,
      velocityMs: 30,
      gravityMs2: 9.81,
      enableAirDrag: true,
    });
    assert(
      projDrag45.rangeM < projVacuum45.rangeM && projDrag45.maxHeightM < projVacuum45.maxHeightM,
      'Quadratic air drag reduces both projectile horizontal range and apex height'
    );

    // 7. Interactive Educational Simulations (Bohr, Plant Vascular, Lotka-Volterra, Wave Interference)
    const bohrNormal = evaluateBohrDissociation({ bloodPh: 7.4, pCo2MmHg: 40, temperatureC: 37 });
    const bohrExercise = evaluateBohrDissociation({ bloodPh: 7.1, pCo2MmHg: 62, temperatureC: 39 });
    assert(
      bohrNormal.shiftDirection === 'normal' &&
        bohrExercise.shiftDirection === 'right_enhanced_unloading' &&
        bohrExercise.p50MmHg > bohrNormal.p50MmHg &&
        bohrExercise.oxygenUnloadedPct > bohrNormal.oxygenUnloadedPct,
      'Bohr effect shifts P50 rightward during acidosis/hypercapnia and increases O2 unloading'
    );

    const plantDrought = evaluatePlantVascularFlow({
      lightIntensityPct: 85,
      airHumidityPct: 20,
      soilWaterPct: 8,
    });
    const plantWet = evaluatePlantVascularFlow({
      lightIntensityPct: 85,
      airHumidityPct: 50,
      soilWaterPct: 75,
    });
    assert(
      plantDrought.stomatalConductancePct < plantWet.stomatalConductancePct,
      'ABA drought clamp closes stomata when soil moisture is low'
    );

    let eco = { step: 0, time: 0, prey: 40, predator: 12 };
    for (let i = 0; i < 25; i++) {
      eco = stepLotkaVolterra(eco, { alpha: 1.1, beta: 0.04, delta: 0.02, gamma: 0.4 });
    }
    assert(
      eco.step === 25 && Number.isFinite(eco.prey) && Number.isFinite(eco.predator) && eco.prey > 0,
      'Lotka-Volterra RK4 remains stable and positive across simulation steps'
    );

    const waveRed = evaluateWaveInterference({ wavelengthNm: 650, slitSeparationMm: 0.25, screenDistanceM: 1.5 });
    const waveViolet = evaluateWaveInterference({ wavelengthNm: 420, slitSeparationMm: 0.25, screenDistanceM: 1.5 });
    assert(
      waveRed.fringeSpacingMm > waveViolet.fringeSpacingMm && waveRed.profile.length > 40,
      'Longer red wavelength creates wider double-slit interference fringe spacing than violet'
    );

    // 8. Formula Visualization Engine (zero eval)
    assert(Math.abs((evaluateFormulaAtX('a*x^2 + b*x + c', 3, { a: 2, b: -1, c: 5 }) ?? 0) - 20) < 1e-6, 'Evaluates polynomial a*x^2+b*x+c accurately');
    assert(Math.abs((evaluateFormulaAtX('sin(pi/2) + cos(0)', 0) ?? 0) - 2) < 1e-6, 'Evaluates trig & pi constants accurately');

    const quadAnalysis = analyzeAndSampleFormula({
      expr: 'x^2 - 4',
      xMin: -4,
      xMax: 4,
      integralFrom: 0,
      integralTo: 3,
      samples: 120,
    });
    assert(quadAnalysis.ok, 'Quadratic formula analysis succeeds');
    // Integral of (x^2 - 4) from 0 to 3 is [x^3/3 - 4x]_0^3 = 9 - 12 = -3
    assert(
      quadAnalysis.integralApprox !== null && Math.abs(quadAnalysis.integralApprox - -3) < 0.02,
      'Numerical trapezoidal integral matches analytical result (-3.00)'
    );
    assert(
      quadAnalysis.approximateRoots.some((r) => Math.abs(r + 2) < 0.15) &&
        quadAnalysis.approximateRoots.some((r) => Math.abs(r - 2) < 0.15),
      'Root finder detects both x = -2 and x = +2 roots'
    );
    const derivCheck = analyzeAndSampleFormula({
      expr: 'x^2',
      xMin: 0,
      xMax: 4,
      integralFrom: 0,
      integralTo: 2,
      samples: 80,
    });
    const ptAtTwo = derivCheck.points.find((p) => Math.abs(p.x - 2) < 0.06);
    assert(
      Boolean(ptAtTwo && ptAtTwo.dyDx !== null && Math.abs(ptAtTwo.dyDx - 4) < 0.2),
      'Central-difference numerical derivative d/dx(x^2) ≈ 4 at x=2'
    );
    const syntaxErr = analyzeAndSampleFormula({
      expr: 'process.exit(1)',
      xMin: -2,
      xMax: 2,
      integralFrom: 0,
      integralTo: 1,
    });
    assert(!syntaxErr.ok, 'Safe parser blocks arbitrary JS identifiers and expressions');

    // 9. Pronunciation Practice, Audio Lessons, Video Chapters & Transcript Search
    const exactPron = evaluatePronunciationAttempt(
      PRONUNCIATION_PROMPTS[0].phrase,
      PRONUNCIATION_PROMPTS[0].phrase
    );
    assert(exactPron.accuracyScorePct === 100 && exactPron.verdict === 'excellent', 'Exact pronunciation match scores 100%');

    const partialPron = evaluatePronunciationAttempt(
      'Photosynthesis converts light energy into chemical glucose',
      'Photosynthesis converts light into glucose'
    );
    assert(
      partialPron.missedWords.includes('energy') && partialPron.accuracyScorePct < 100 && partialPron.accuracyScorePct > 40,
      'Partial pronunciation identifies missed words accurately'
    );

    const emptyPron = evaluatePronunciationAttempt('Photosynthesis', '   ');
    assert(emptyPron.accuracyScorePct === 0 && emptyPron.verdict === 'needs_practice', 'Empty transcript safely scores 0%');

    assert(STARTER_AUDIO_LESSONS.length >= 2 && STARTER_AUDIO_LESSONS[0].segments.length >= 3, 'Audio lessons ship with multi-speaker segments');
    assert(formatTimestampMmSs(75) === '01:15' && formatTimestampMmSs(0) === '00:00', 'Timestamp formatting outputs mm:ss');
    assert(
      getActiveChapterAtTime(SAMPLE_VIDEO_CHAPTERS, 16.5)?.id === 'chap_equiv',
      'Active chapter lookup resolves chapter 3 at 16.5s'
    );
    const transcriptMatches = searchTranscriptCues(SAMPLE_VIDEO_TRANSCRIPT, 'equivalence');
    assert(
      transcriptMatches.length >= 2 && transcriptMatches[0].cue.startSec >= 8,
      'Transcript search locates timestamped lecture cues matching keyword'
    );

    // 10. Citation Generator, Bibliography Manager, Research Reading & Study Workspace Integration
    const apaOut = formatCitation(STARTER_BIBLIOGRAPHY[1], 'APA7');
    assert(
      apaOut.inText === '(Watson & Crick, 1953)' &&
        apaOut.reference.includes('https://doi.org/10.1038/171737a0'),
      'APA 7 formats two authors and DOI link properly'
    );
    const ieeeOut = formatCitation(STARTER_BIBLIOGRAPHY[0], 'IEEE');
    assert(ieeeOut.inText === '[1]' && ieeeOut.reference.includes('C. Bohr'), 'IEEE formats numeric citation and initials');

    const mlaOut = formatCitation(STARTER_BIBLIOGRAPHY[2], 'MLA9');
    assert(mlaOut.inText.includes('Roediger and Karpicke') && mlaOut.reference.includes('pp. 249-255'), 'MLA 9 formats pages and dual authors');

    const unsafeUrlCheck = formatSafeDoiOrUrl({
      doi: 'bad-doi',
      url: 'javascript:alert(1)',
    });
    assert(
      unsafeUrlCheck.safeWebUrl === null &&
        unsafeUrlCheck.doiUrl === null &&
        unsafeUrlCheck.warnings.length === 2,
      'Rejects javascript: URI and malformed DOI with explicit warnings'
    );

    const bibtex = exportBibliographyToBibTeX(STARTER_BIBLIOGRAPHY);
    const ris = exportBibliographyToRIS(STARTER_BIBLIOGRAPHY);
    assert(bibtex.includes('@article{') && ris.includes('TY  - JOUR') && ris.includes('ER  -'), 'Exports valid BibTeX and RIS formats');

    const dupTest = deduplicateBibliography([STARTER_BIBLIOGRAPHY[0], { ...STARTER_BIBLIOGRAPHY[0], id: 'dup' }]);
    assert(dupTest.unique.length === 1 && dupTest.duplicatesRemoved === 1, 'Deduplicates matching DOIs');

    assert(
      RESEARCH_ARTICLES.every((a) => a.checkpoints.every((c) => c.sectionIndex < a.sections.length)),
      'All interactive reading checkpoints reference valid article sections'
    );

    // Persistence & Study Workspace bridge
    const defaultDl = createDefaultDeepLearningState();
    saveDeepLearningState(defaultDl);
    const newEntryRes = addOrUpdateBibliographyEntry(loadDeepLearningState(), {
      kind: 'website',
      authors: ['Ada Lovelace'],
      title: 'Notes on the Analytical Engine',
      year: '1843',
      containerOrPublisher: 'Scientific Memoirs',
      url: 'https://example.org/lovelace',
      tags: ['computing'],
    } as Omit<BibliographyEntry, 'id' | 'createdAt' | 'updatedAt'>);
    assert(
      newEntryRes.state.bibliography.length === defaultDl.bibliography.length + 1,
      'Persists newly added bibliography entry locally'
    );

    const mergedDl = mergeDeepLearningStates(newEntryRes.state, {
      ...defaultDl,
      dictatedNotesCount: 9,
      completedCheckpoints: {
        chk_dna_gc: {
          selectedIndex: 0,
          isCorrect: true,
          answeredAt: new Date().toISOString(),
        },
      },
    });
    assert(
      mergedDl.dictatedNotesCount === 9 && mergedDl.completedCheckpoints['chk_dna_gc']?.isCorrect === true,
      'Cloud merge combines checkpoint progress & dictated note count monotonically'
    );

    const wsSaved = saveDictatedOrResearchNoteToWorkspace({
      title: 'Phase 5 Synthesis Note',
      subject: 'Biochemistry',
      markdownBody: 'Bohr shift increases P50 when pH drops.',
      citationText: apaOut.reference,
    });
    const wsAfter = loadStudyWorkspaceState();
    assert(
      wsAfter.materials.some(
        (m) =>
          m.id === wsSaved.materialId &&
          m.type === 'note' &&
          (m.attribution?.citationText || '').includes('10.1038')
      ),
      'Saves dictated/research notes directly into Phase 3 Study Workspace with attribution'
    );

    // 11. Express v1 API routes dispatch
    const compatRes = await invokeRouter(deepLearningRoutes, 'GET', '/deep-learning/compatibility');
    assert(
      compatRes.status === 200 &&
        compatRes.json.matrix?.length >= 6 &&
        compatRes.json.matrix?.length === DEEP_LEARNING_DEVICE_MATRIX.length,
      'GET /deep-learning/compatibility returns full device compatibility matrix (>= 6 specs)'
    );

    const formulaApiRes = await invokeRouter(deepLearningRoutes, 'POST', '/deep-learning/formula/evaluate', {
      expr: '2*x + 1',
      xMin: -2,
      xMax: 2,
      integralFrom: 0,
      integralTo: 2,
    });
    assert(
      formulaApiRes.status === 200 &&
        formulaApiRes.json.success === true &&
        Math.abs(formulaApiRes.json.result.integralApprox - 6) < 0.05,
      'POST /deep-learning/formula/evaluate returns accurate integral (= 6)'
    );

    const invalidFormulaApiRes = await invokeRouter(deepLearningRoutes, 'POST', '/deep-learning/formula/evaluate', {
      expr: '',
    });
    assert(invalidFormulaApiRes.status === 400, 'POST /deep-learning/formula/evaluate rejects empty expression with 400');

    const citeApiRes = await invokeRouter(deepLearningRoutes, 'POST', '/deep-learning/citation/format', {
      style: 'APA7',
      entry: STARTER_BIBLIOGRAPHY[1],
    });
    assert(
      citeApiRes.status === 200 && citeApiRes.json.formatted?.inText === '(Watson & Crick, 1953)',
      'POST /deep-learning/citation/format formats citations cleanly'
    );

    const transcriptApiRes = await invokeRouter(
      deepLearningRoutes,
      'GET',
      '/deep-learning/transcript/search',
      undefined,
      { q: 'phenolphthalein' }
    );
    assert(
      transcriptApiRes.status === 200 && transcriptApiRes.json.matches?.length >= 1,
      'GET /deep-learning/transcript/search returns matching lecture cues'
    );
  } finally {
    restoreStorage();
  }

  console.log(`  Phase 5 Deep Learning Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
