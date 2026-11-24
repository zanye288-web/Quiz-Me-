import { runAllTests } from './domain.test';
import { runAscensionTests } from './ascension.test';
import { runSupabaseTests } from './supabase.test';
import { runAnalyticsAndFormsTests } from './analyticsAndForms.test';
import { runAudioEngineTests } from './audioEngine.test';
import { runAiEngineTests } from './aiEngine.test';
import { runBackgroundSyncTests } from './backgroundSync.test';
import { runAiIntelligenceOverhaulTests } from './aiIntelligenceOverhaul.test';
import { runRetentionSystemTests } from './retentionSystem.test';
import { runPublicBetaReadinessTests } from './publicBetaReadiness.test';
import { runCardDecorationEngineTests } from './cardDecorationEngine.test';
import { runRtxGlowDefaultsTests } from './rtxGlowDefaults.test';
import { runMotionPresetsTests } from './motionPresets.test';

async function main() {
  const domainResults = runAllTests();
  const ascensionResults = runAscensionTests();
  const supabaseResults = await runSupabaseTests();
  const analyticsAndFormsResults = runAnalyticsAndFormsTests();
  const audioResults = runAudioEngineTests();
  const aiEngineResults = await runAiEngineTests();
  const backgroundSyncResults = await runBackgroundSyncTests();
  const overhaulResults = await runAiIntelligenceOverhaulTests();
  const retentionResults = await runRetentionSystemTests();
  const publicBetaResults = runPublicBetaReadinessTests();
  const cardDecorationResults = runCardDecorationEngineTests();
  const rtxGlowResults = runRtxGlowDefaultsTests();
  const motionPresetsResults = runMotionPresetsTests();

  const totalPassed =
    domainResults.passed +
    ascensionResults.passed +
    supabaseResults.passed +
    analyticsAndFormsResults.passed +
    audioResults.passed +
    aiEngineResults.passed +
    backgroundSyncResults.passed +
    overhaulResults.passed +
    retentionResults.passed +
    publicBetaResults.passed +
    cardDecorationResults.passed +
    rtxGlowResults.passed +
    motionPresetsResults.passed;
  const totalFailed =
    domainResults.failed +
    ascensionResults.failed +
    supabaseResults.failed +
    analyticsAndFormsResults.failed +
    audioResults.failed +
    aiEngineResults.failed +
    backgroundSyncResults.failed +
    overhaulResults.failed +
    retentionResults.failed +
    publicBetaResults.failed +
    cardDecorationResults.failed +
    rtxGlowResults.failed +
    motionPresetsResults.failed;

  console.log(`\n========================================`);
  console.log(`TOTAL TEST RESULTS: ${totalPassed} passed, ${totalFailed} failed.`);
  console.log(`========================================\n`);

  if (totalFailed > 0) {
    console.error(`Tests failed: ${totalFailed} failures.`);
    process.exit(1);
  } else {
    console.log(`All ${totalPassed} tests passed successfully!`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Test runner error:', err);
  process.exit(1);
});
