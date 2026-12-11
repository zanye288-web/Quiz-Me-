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
import { runLearningOrchestratorTests } from './learningOrchestrator.test';
import { runAiServiceLayerTests } from './aiServiceLayer.test';
import { runSecurityHardeningTests } from './securityHardening.test';
import { runFirestoreRulesSpecTests } from './firestoreRulesSpec.test';
import { runGuestPreviewModeTests } from './guestPreviewMode.test';
import { runVoiceCalcDictionaryTests } from './voiceCalcDictionary.test';
import { runTutorialPrefsTests } from './tutorialPrefs.test';
import { runQuestionBankAndDesignPlaytestTests } from './questionBankAndDesignPlaytest.test';
import { runThemeAndTypographyTests } from './themeAndTypography.test';
import { runPhase2ThemeContrastTests } from './phase2ThemeContrast.test';
import { runPhase3TypographyTests } from './phase3Typography.test';
import { runVisualWorldsTests } from './visualWorlds.test';
import { runMascotSystemTests } from './mascotSystem.test';
import { runStepFOverhaulTests } from './stepFOverhaul.test';
import { runClassroomPresenceTests } from './classroomPresence.test';
import { runUiAndPersistenceOverhaulTests } from './uiAndPersistenceOverhaul.test';
import { runDailyStreakAndVersusTests } from './dailyStreakAndVersus.test';
import { runArcadeFiveModesTests } from './arcadeFiveModes.test';
import { runPhase1InfrastructureTests } from './phase1Infrastructure.test';
import { runPhase3StudyWorkspaceTests } from './phase3StudyWorkspace.test';
import { runPhase4AssistantTests } from './phase4Assistant.test';
import { runPhase5DeepLearningTests } from './phase5DeepLearning.test';
import { runPhase7AccessibilityTests } from './phase7Accessibility.test';
import { runPhase8DataIntegrationsTests } from './phase8DataIntegrations.test';
import { runPhase9EngagementTests } from './phase9Engagement.test';
import { runPhase10PublishingTests } from './phase10Publishing.test';
import { runPhase11AdminOperationsTests } from './phase11AdminOperations.test';
import { runPhase12AdvancedExperimentalTests } from './phase12AdvancedExperimental.test';
import { runPhase13CustomizationExportTests } from './phase13CustomizationExport.test';
import { runPhase14ExamIntelligenceTests } from './phase14ExamIntelligence.test';
import { runPhase15QuestionQualityTests } from './phase15QuestionQuality.test';
import { runPhase16TeacherWorkspaceTests } from './phase16TeacherWorkspace.test';
import { runPhase17SchoolSystemTests } from './phase17SchoolSystem.test';
import { runRouletteAndSmartAiTests } from './rouletteAndSmartAi.test';
import { runHighConcurrencyAiAndLottieTests } from './highConcurrencyAiAndLottie.test';
import { runSecurityAuditRegressionTests } from './securityAuditRegression.test';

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
  const orchestratorResults = runLearningOrchestratorTests();
  const aiServiceResults = runAiServiceLayerTests();
  const securityResults = runSecurityHardeningTests();
  const firestoreSpecResults = runFirestoreRulesSpecTests();
  const guestPreviewResults = await runGuestPreviewModeTests();
  const voiceCalcDictResults = runVoiceCalcDictionaryTests();
  const tutorialPrefsResults = runTutorialPrefsTests();
  const questionBankDesignResults = runQuestionBankAndDesignPlaytestTests();
  const themeTypographyResults = runThemeAndTypographyTests();
  const phase2ThemeResults = runPhase2ThemeContrastTests();
  const phase3TypographyResults = runPhase3TypographyTests();
  const visualWorldsResults = runVisualWorldsTests();
  const mascotSystemResults = runMascotSystemTests();
  const stepFOverhaulResults = runStepFOverhaulTests();
  const classroomPresenceResults = runClassroomPresenceTests();
  const uiPersistenceResults = runUiAndPersistenceOverhaulTests();
  const dailyStreakVersusResults = runDailyStreakAndVersusTests();
  const arcadeFiveModesResults = runArcadeFiveModesTests();
  const phase1InfraResults = await runPhase1InfrastructureTests();
  const phase3WorkspaceResults = await runPhase3StudyWorkspaceTests();
  const phase4AssistantResults = await runPhase4AssistantTests();
  const phase5DeepLearningResults = await runPhase5DeepLearningTests();
  const phase7AccessibilityResults = runPhase7AccessibilityTests();
  const phase8DataIntegrationsResults = await runPhase8DataIntegrationsTests();
  const phase9EngagementResults = runPhase9EngagementTests();
  const phase10PublishingResults = await runPhase10PublishingTests();
  const phase11AdminResults = await runPhase11AdminOperationsTests();
  const phase12ExperimentalResults = await runPhase12AdvancedExperimentalTests();
  const phase13CustomizationResults = await runPhase13CustomizationExportTests();
  const phase14ExamIntelResults = await runPhase14ExamIntelligenceTests();
  const phase15QualityResults = runPhase15QuestionQualityTests();
  const phase16TeacherResults = runPhase16TeacherWorkspaceTests();
  const phase17SchoolResults = await runPhase17SchoolSystemTests();
  const rouletteSmartAiResults = await runRouletteAndSmartAiTests();
  const highConcurrencyLottieResults = await runHighConcurrencyAiAndLottieTests();
  const securityAuditRegressionResults = await runSecurityAuditRegressionTests();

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
    motionPresetsResults.passed +
    orchestratorResults.passed +
    aiServiceResults.passed +
    securityResults.passed +
    firestoreSpecResults.passed +
    guestPreviewResults.passed +
    voiceCalcDictResults.passed +
    tutorialPrefsResults.passed +
    questionBankDesignResults.passed +
    themeTypographyResults.passed +
    phase2ThemeResults.passed +
    phase3TypographyResults.passed +
    visualWorldsResults.passed +
    mascotSystemResults.passed +
    stepFOverhaulResults.passed +
    classroomPresenceResults.passed +
    uiPersistenceResults.passed +
    dailyStreakVersusResults.passed +
    arcadeFiveModesResults.passed +
    phase1InfraResults.passed +
    phase3WorkspaceResults.passed +
    phase4AssistantResults.passed +
    phase5DeepLearningResults.passed +
    phase7AccessibilityResults.passed +
    phase8DataIntegrationsResults.passed +
    phase9EngagementResults.passed +
    phase10PublishingResults.passed +
    phase11AdminResults.passed +
    phase12ExperimentalResults.passed +
    phase13CustomizationResults.passed +
    phase14ExamIntelResults.passed +
    phase15QualityResults.passed +
    phase16TeacherResults.passed +
    phase17SchoolResults.passed +
    rouletteSmartAiResults.passed +
    highConcurrencyLottieResults.passed +
    securityAuditRegressionResults.passed;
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
    motionPresetsResults.failed +
    orchestratorResults.failed +
    aiServiceResults.failed +
    securityResults.failed +
    firestoreSpecResults.failed +
    guestPreviewResults.failed +
    voiceCalcDictResults.failed +
    tutorialPrefsResults.failed +
    questionBankDesignResults.failed +
    themeTypographyResults.failed +
    phase2ThemeResults.failed +
    phase3TypographyResults.failed +
    visualWorldsResults.failed +
    mascotSystemResults.failed +
    stepFOverhaulResults.failed +
    classroomPresenceResults.failed +
    uiPersistenceResults.failed +
    dailyStreakVersusResults.failed +
    arcadeFiveModesResults.failed +
    phase1InfraResults.failed +
    phase3WorkspaceResults.failed +
    phase4AssistantResults.failed +
    phase5DeepLearningResults.failed +
    phase7AccessibilityResults.failed +
    phase8DataIntegrationsResults.failed +
    phase9EngagementResults.failed +
    phase10PublishingResults.failed +
    phase11AdminResults.failed +
    phase12ExperimentalResults.failed +
    phase13CustomizationResults.failed +
    phase14ExamIntelResults.failed +
    phase15QualityResults.failed +
    phase16TeacherResults.failed +
    phase17SchoolResults.failed +
    rouletteSmartAiResults.failed +
    highConcurrencyLottieResults.failed +
    securityAuditRegressionResults.failed;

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
