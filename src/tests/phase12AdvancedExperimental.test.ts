import { performance } from 'node:perf_hooks';
import { experimentalLearningEngine, ExperimentalLearningError } from '../../server/services/experimentalLearningEngine';
import { AdminOperationsEngine, AdminOperationsError } from '../../server/services/adminOperationsEngine';
import { runDebateTurn } from '../../server/services/ai/learningAssistantEngine';
import {
  AR_EXPERIENCE_PRESETS,
  EDUCATIONAL_WORLD_PRESETS,
  evaluateCapabilitiesSnapshot,
} from '../services/experimentalLearningClient';
import {
  PHASE12_MATURITY_CATALOG,
  PREDICTIONS_ESTIMATE_DISCLAIMER,
  SIMULATION_CONTROLLED_DISCLAIMER,
  HIGH_STAKES_PROHIBITION_NOTICE,
} from '../types/experimentalLearning';
import type { AuthContextUser } from '../domain/sharedModels';

export async function runPhase12AdvancedExperimentalTests(): Promise<{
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

  console.log('\n--- Running Phase 12 Advanced & Experimental Learning Technology Tests ---');

  // 1. Release Maturity Catalog (15 features)
  const expectedIds = [
    'personal_knowledge_graph',
    'ai_learning_simulation',
    'virtual_laboratory',
    'ai_debate_practice',
    'interactive_3d_models',
    'ar_learning_experiences',
    'concept_relationship_discovery',
    'dynamic_learning_scenarios',
    'research_reading_workspace',
    'personal_digital_twin',
    'advanced_learning_predictions',
    'cross_subject_connections',
    'interactive_educational_worlds',
    'developer_documentation_portal',
    'institution_sso',
  ];
  const validLevels = new Set(['stable', 'beta', 'experimental']);
  assert(
    PHASE12_MATURITY_CATALOG.length === 15 &&
      expectedIds.every((id) =>
        PHASE12_MATURITY_CATALOG.some(
          (item) => item.id === id && validLevels.has(item.maturity) && item.caveat.length > 10
        )
      ),
    'Release maturity catalog registers all 15 Phase 12 capabilities with valid maturity tags and caveats'
  );

  // 2. Personal Knowledge Graph CRUD, Cycle Detection, Evidence & BFS Performance
  const graphUser = 'p12_learner_graph_1';
  const baseGraph = experimentalLearningEngine.getKnowledgeGraph(graphUser);
  const initialCount = baseGraph.nodes.length;

  const afterUpsert = experimentalLearningEngine.upsertKnowledgeNode(graphUser, {
    id: 'node_thermo_entropy',
    label: 'Thermodynamic Entropy & Spontaneity',
    subject: 'Chemistry',
    masteryPct: 58,
    prerequisites: ['node_chem_eq'],
  });
  experimentalLearningEngine.addKnowledgeEdge(graphUser, {
    fromNodeId: 'node_chem_eq',
    toNodeId: 'node_thermo_entropy',
    relationship: 'prerequisite',
    rationale: 'Gibbs free energy relates directly to equilibrium constant K.',
  });

  // Cycle rejection check: trying to make node_thermo_entropy a prerequisite of its ancestor node_algebra_quad
  let cycleBlocked = false;
  try {
    experimentalLearningEngine.addKnowledgeEdge(graphUser, {
      fromNodeId: 'node_thermo_entropy',
      toNodeId: 'node_algebra_quad',
      relationship: 'prerequisite',
      rationale: 'Invalid cycle test',
    });
  } catch (err) {
    cycleBlocked = err instanceof ExperimentalLearningError && err.statusCode === 400;
  }

  const prevMastery =
    afterUpsert.nodes.find((n) => n.id === 'node_thermo_entropy')?.masteryPct || 0;
  const afterEvidence = experimentalLearningEngine.attachKnowledgeEvidence(
    graphUser,
    'node_thermo_entropy',
    {
      kind: 'quiz_attempt',
      summary: 'Entropy & Gibbs Free Energy Drill (9/10)',
      accuracyPct: 90,
    }
  );
  const updatedMastery =
    afterEvidence.nodes.find((n) => n.id === 'node_thermo_entropy')?.masteryPct || 0;

  const prereqChain = experimentalLearningEngine.findPrerequisiteChain(
    graphUser,
    'node_thermo_entropy'
  );
  assert(
    afterUpsert.nodes.length === initialCount + 1 &&
      cycleBlocked &&
      updatedMastery > prevMastery &&
      prereqChain.orderedPrerequisiteIds.includes('node_algebra_quad') &&
      prereqChain.orderedPrerequisiteIds.includes('node_chem_eq'),
    'Personal Knowledge Graph supports node CRUD, evidence mastery calibration, prerequisite BFS, and cycle rejection'
  );

  // Performance test on a 200-node prerequisite graph
  const perfUser = 'p12_perf_graph';
  for (let i = 0; i < 200; i++) {
    experimentalLearningEngine.upsertKnowledgeNode(perfUser, {
      id: `perf_node_${i}`,
      label: `Perf Concept ${i}`,
      subject: i % 2 === 0 ? 'Mathematics' : 'Physics',
      masteryPct: 70,
      prerequisites: i > 0 ? [`perf_node_${i - 1}`] : [],
    });
  }
  const t0 = performance.now();
  const perfChain = experimentalLearningEngine.findPrerequisiteChain(perfUser, 'perf_node_199');
  const elapsedMs = performance.now() - t0;
  assert(
    perfChain.orderedPrerequisiteIds.length >= 199 && elapsedMs < 50,
    `Knowledge Graph BFS prerequisite path over 200-node chain resolves accurately in ${elapsedMs.toFixed(2)}ms (< 50ms)`
  );

  // 3. AI Concept Relationship Discovery (Confirmation-Gated)
  const preEdgeCount = experimentalLearningEngine.getKnowledgeGraph(graphUser).edges.length;
  const proposals = experimentalLearningEngine.discoverConceptRelationships(graphUser, {
    focalConcept: 'Projectile Apex & Horizontal Range',
    subject: 'Physics',
    notesOrContext: 'Optimization via quadratic vertex',
  });
  const postDiscoverEdgeCount =
    experimentalLearningEngine.getKnowledgeGraph(graphUser).edges.length;
  const acceptedState = experimentalLearningEngine.acceptConceptProposal(graphUser, proposals[0]);
  assert(
    proposals.length > 0 &&
      postDiscoverEdgeCount === preEdgeCount &&
      acceptedState.acceptedProposalIds.includes(proposals[0].id),
    'Concept Relationship Discovery proposes links non-destructively until explicit learner confirmation'
  );

  // 4. Intelligent Cross-Subject Connections
  const allBridges = experimentalLearningEngine.listCrossSubjectConnections('all');
  const physicsBridges = experimentalLearningEngine.listCrossSubjectConnections('Physics');
  assert(
    allBridges.length >= 5 &&
      physicsBridges.length > 0 &&
      physicsBridges.every(
        (b) =>
          b.fromSubject.toLowerCase().includes('physics') ||
          b.toSubject.toLowerCase().includes('physics')
      ),
    'Cross-subject connection catalog filters structural principle bridges cleanly by discipline'
  );

  // 5. Dynamic Rule-Verifiable Scenarios & Simulation Invariants
  const scenarios = experimentalLearningEngine.listDynamicScenarios();
  const safeEstuary = experimentalLearningEngine.evaluateDynamicScenarioStep(
    'scen_river_ecosystem_policy',
    1,
    'opt_wetland_strip'
  );
  const unsafeEstuary = experimentalLearningEngine.evaluateDynamicScenarioStep(
    'scen_river_ecosystem_policy',
    1,
    'opt_algicide_dump'
  );
  const unsafeBuffer = experimentalLearningEngine.evaluateDynamicScenarioStep(
    'scen_buffer_ph_bioreactor',
    1,
    'opt_bolus_naoh'
  );
  const unsafeOrbit = experimentalLearningEngine.evaluateDynamicScenarioStep(
    'scen_orbital_transfer_burn',
    1,
    'opt_radial_out_burn'
  );
  assert(
    scenarios.length >= 3 &&
      safeEstuary.invariantsPassed === true &&
      safeEstuary.simulationDisclaimer === SIMULATION_CONTROLLED_DISCLAIMER &&
      unsafeEstuary.invariantsPassed === false &&
      unsafeEstuary.checks.some((c) => c.invariantId === 'inv_do_floor' && !c.passed) &&
      unsafeBuffer.invariantsPassed === false &&
      unsafeOrbit.invariantsPassed === false,
    'Dynamic Learning Scenarios verify physical/ecological invariants and expose honest simulation disclaimers'
  );

  // 6. AI Debate Practice 3-Pillar Grading Rubric
  const debateCtx = {
    userKey: 'p12_debate_tester',
    callerUid: 'p12_debate_tester',
    subject: 'Environmental Engineering',
    approvedSources: [],
  };
  const turn1 = await runDebateTurn(debateCtx, {
    motion: 'Nuclear microreactors should anchor campus clean-energy baseload.',
    learnerStance: 'pro',
    learnerArgument:
      'Because microreactors operate at 92% capacity factor according to DOE experiment data, therefore grid stability improves without battery overuse.',
  });
  const turn2 = await runDebateTurn(debateCtx, {
    motion: 'Nuclear microreactors should anchor campus clean-energy baseload.',
    learnerStance: 'pro',
    learnerArgument: 'Short claim.',
    currentSession: turn1.result,
  });
  const turn3 = await runDebateTurn(debateCtx, {
    motion: 'Nuclear microreactors should anchor campus clean-energy baseload.',
    learnerStance: 'pro',
    learnerArgument:
      'Therefore paired thermal storage resolves peak spikes because dispatchable heat matches campus district heating demand.',
    currentSession: turn2.result,
  });
  const learnerTurn1 = turn1.result.turns.find((t) => t.speaker === 'learner');
  const learnerTurn2 = turn2.result.turns.filter((t) => t.speaker === 'learner')[1];
  assert(
    Boolean(learnerTurn1) &&
      typeof learnerTurn1?.factualAccuracyScore === 'number' &&
      typeof learnerTurn1?.logicalStructureScore === 'number' &&
      typeof learnerTurn1?.supportingEvidenceScore === 'number' &&
      (learnerTurn1?.supportingEvidenceScore ?? -1) >
        (learnerTurn2?.supportingEvidenceScore ?? 100) &&
      turn3.result.completed === true &&
      typeof turn3.result.overallRubric?.factualAccuracy === 'number' &&
      typeof turn3.result.overallRubric?.logicalStructure === 'number' &&
      typeof turn3.result.overallRubric?.supportingEvidence === 'number',
    'AI Debate Practice scores Factual Accuracy, Logical Structure, and Supporting Evidence independently across rounds'
  );

  // 7. 3D, AR & Educational Worlds Device Capability & Reduced-Motion Adaptation
  const probeImmersive = evaluateCapabilitiesSnapshot({
    webglSupported: true,
    isSoftwareWebGL: false,
    rendererLabel: 'Apple M3 GPU',
    webXrArSupported: true,
    cameraPermissionApiAvailable: true,
    prefersReducedMotion: false,
    hardwareConcurrency: 8,
  });
  const probeSoftware = evaluateCapabilitiesSnapshot({
    webglSupported: true,
    isSoftwareWebGL: true,
    rendererLabel: 'Google SwiftShader',
    webXrArSupported: true,
    cameraPermissionApiAvailable: true,
    prefersReducedMotion: false,
    hardwareConcurrency: 4,
  });
  const probeReduced = evaluateCapabilitiesSnapshot({
    webglSupported: true,
    isSoftwareWebGL: false,
    rendererLabel: 'NVIDIA RTX',
    webXrArSupported: true,
    cameraPermissionApiAvailable: true,
    prefersReducedMotion: true,
    hardwareConcurrency: 8,
  });
  const probeNoWebGL = evaluateCapabilitiesSnapshot({
    webglSupported: false,
    isSoftwareWebGL: false,
    rendererLabel: 'unavailable',
    webXrArSupported: false,
    cameraPermissionApiAvailable: false,
    prefersReducedMotion: false,
  });
  assert(
    probeImmersive.recommendedMode === 'immersive_ar' &&
      probeSoftware.recommendedMode === 'webgl_spatial_fallback' &&
      probeReduced.recommendedMode === 'accessible_2d_fallback' &&
      probeNoWebGL.recommendedMode === 'accessible_2d_fallback' &&
      AR_EXPERIENCE_PRESETS.length >= 3 &&
      EDUCATIONAL_WORLD_PRESETS.every((w) => w.landmarks.length >= 3),
    'AR & Educational Worlds capability probe cleanly degrades across WebXR, software WebGL, missing WebGL, and reduced-motion modes'
  );

  // 8. Personal Digital Twin & High-Stakes Prohibition Guardrail
  const twinUser = 'p12_twin_learner';
  const twin = experimentalLearningEngine.getOrBuildDigitalTwin(twinUser, {
    quizzesCompleted: 12,
    accuracyPct: 84,
    strongestSubjects: ['Physics'],
    weakestSubjects: ['Organic Chemistry'],
  });
  const overriddenTwin = experimentalLearningEngine.overrideDigitalTwin(twinUser, {
    inferredPaceMinutesPerSession: 32,
    preferredModality: 'visual',
    reason: 'Prefer shorter visual blocks on weekday evenings.',
  });
  let admissionsBlocked = false;
  let hiringBlocked = false;
  try {
    experimentalLearningEngine.assertUseCasePermittedForDigitalTwin('university_admissions_ranking');
  } catch (err) {
    admissionsBlocked = err instanceof ExperimentalLearningError && err.statusCode === 403;
  }
  try {
    experimentalLearningEngine.assertUseCasePermittedForDigitalTwin('automated_hiring_screen');
  } catch (err) {
    hiringBlocked = err instanceof ExperimentalLearningError && err.statusCode === 403;
  }
  let selfStudyAllowed = true;
  try {
    experimentalLearningEngine.assertUseCasePermittedForDigitalTwin('self_directed_study_pacing');
  } catch {
    selfStudyAllowed = false;
  }
  assert(
    twin.highStakesDecisionAllowed === false &&
      twin.highStakesProhibitionNotice === HIGH_STAKES_PROHIBITION_NOTICE &&
      overriddenTwin.inferredPaceMinutesPerSession === 32 &&
      overriddenTwin.preferredModality === 'visual' &&
      overriddenTwin.overrides.length >= 2 &&
      overriddenTwin.overrides[0].reason.includes('weekday evenings') &&
      admissionsBlocked &&
      hiringBlocked &&
      selfStudyAllowed,
    'Personal Digital Twin preserves learner-audited overrides and strictly blocks high-stakes admissions/hiring uses (403)'
  );

  // 9. Advanced Learning Predictions (Estimate-Only + Uncertainty Bounds)
  const report = experimentalLearningEngine.generateAdvancedPredictions(twinUser, {
    subjects: [
      { subject: 'Physics', masteryPct: 84, attemptCount: 9, daysSinceLastReview: 2 },
      { subject: 'Chemistry', masteryPct: 60, attemptCount: 2, daysSinceLastReview: 8 },
    ],
  });
  assert(
    report.estimateOnly === true &&
      report.disclaimerBanner === PREDICTIONS_ESTIMATE_DISCLAIMER &&
      report.subjectForecasts.length === 2 &&
      report.subjectForecasts.every(
        (f) =>
          f.confidenceInterval80Pct[0] <= f.predictedMasteryIn14DaysPct &&
          f.predictedMasteryIn14DaysPct <= f.confidenceInterval80Pct[1] &&
          f.formulaSummary.includes('R(t) =')
      ),
    'Advanced Predictions mark reports Estimate Only with calibrated Ebbinghaus trajectories and 80% uncertainty bands'
  );

  // 10. Developer Documentation Portal (Secret-Free Catalog)
  const devCatalog = experimentalLearningEngine.getDeveloperPortalCatalog();
  const devJson = JSON.stringify(devCatalog);
  assert(
    devCatalog.endpoints.length >= 4 &&
      devCatalog.webhookNodeSnippet.includes('createHmac') &&
      devCatalog.webhookWebCryptoSnippet.includes('crypto.subtle.verify') &&
      devCatalog.pluginSdkLifecycleHooks.length >= 3 &&
      !devJson.includes('AIza') &&
      !devJson.includes('BEGIN RSA PRIVATE KEY'),
    'Developer Portal serves versioned API docs, HMAC snippets, Plugin SDK hooks, and SSO specs without secret leakage'
  );

  // 11. Institution Single Sign-On (OIDC & SAML 2.0) Security & Tenant Isolation
  const adminEngine = new AdminOperationsEngine(true);
  const superAdmin: AuthContextUser = {
    uid: 'p12_super_admin',
    role: 'super_admin',
    email: 'root@quizme.app',
    displayName: 'Platform Root',
  };
  const orgAlpha = adminEngine.createOrganization(superAdmin, {
    name: 'Alpha University',
    type: 'university',
    verifiedDomain: 'alpha.edu',
  });
  const orgBeta = adminEngine.createOrganization(superAdmin, {
    name: 'Beta Polytechnic',
    type: 'university',
    verifiedDomain: 'beta.edu',
  });
  const adminAlpha: AuthContextUser = {
    uid: 'p12_admin_alpha',
    role: 'org_admin',
    orgId: orgAlpha.id,
    email: 'it@alpha.edu',
    displayName: 'Alpha IT',
  };
  const adminBeta: AuthContextUser = {
    uid: 'p12_admin_beta',
    role: 'org_admin',
    orgId: orgBeta.id,
    email: 'it@beta.edu',
    displayName: 'Beta IT',
  };

  const secretRaw = 'super-secret-oidc-value-9a2f';
  const configuredOidc = adminEngine.configureOrganizationSso(adminAlpha, orgAlpha.id, {
    enabled: true,
    protocol: 'oidc',
    enforceForVerifiedDomain: true,
    allowedDomains: ['alpha.edu'],
    defaultRoleOnProvision: 'student',
    oidc: {
      issuerUrl: 'https://sso.alpha.edu/oauth2',
      clientId: 'quizme-alpha-client',
      authorizationEndpoint: 'https://sso.alpha.edu/oauth2/authorize',
      tokenEndpoint: 'https://sso.alpha.edu/oauth2/token',
      jwksUri: 'https://sso.alpha.edu/oauth2/jwks.json',
      clientSecret: secretRaw,
    },
  });

  const fetchedAlpha = adminEngine.getOrganizationSso(adminAlpha, orgAlpha.id);
  const serializedPublic = JSON.stringify(fetchedAlpha);
  const listedAlphaOrgs = adminEngine.listOrganizations(adminAlpha);

  let crossTenantBlocked = false;
  try {
    adminEngine.getOrganizationSso(adminBeta, orgAlpha.id);
  } catch (err) {
    crossTenantBlocked = err instanceof AdminOperationsError && err.status === 403;
  }

  let ssrfBlocked = false;
  try {
    adminEngine.configureOrganizationSso(adminAlpha, orgAlpha.id, {
      enabled: true,
      protocol: 'oidc',
      enforceForVerifiedDomain: false,
      allowedDomains: ['alpha.edu'],
      defaultRoleOnProvision: 'student',
      oidc: {
        issuerUrl: 'https://169.254.169.254/latest',
        clientId: 'quizme-alpha-client',
        authorizationEndpoint: 'http://sso.alpha.edu/auth',
        tokenEndpoint: 'https://sso.alpha.edu/token',
        jwksUri: 'https://sso.alpha.edu/jwks',
      },
    });
  } catch (err) {
    ssrfBlocked = err instanceof AdminOperationsError && err.status === 400;
  }

  let superAdminProvisionBlocked = false;
  try {
    adminEngine.configureOrganizationSso(adminAlpha, orgAlpha.id, {
      enabled: true,
      protocol: 'oidc',
      enforceForVerifiedDomain: false,
      allowedDomains: ['alpha.edu'],
      defaultRoleOnProvision: 'super_admin' as any,
      oidc: {
        issuerUrl: 'https://sso.alpha.edu/oauth2',
        clientId: 'quizme-alpha-client',
        authorizationEndpoint: 'https://sso.alpha.edu/oauth2/authorize',
        tokenEndpoint: 'https://sso.alpha.edu/oauth2/token',
        jwksUri: 'https://sso.alpha.edu/oauth2/jwks.json',
      },
    });
  } catch (err) {
    superAdminProvisionBlocked = err instanceof AdminOperationsError && err.status === 403;
  }

  const validSsoAssertion = adminEngine.verifyOrganizationSsoMapping(adminAlpha, orgAlpha.id, {
    email: 'prof.smith@alpha.edu',
    claimedRole: 'teacher',
  });
  const escalationAssertion = adminEngine.verifyOrganizationSsoMapping(adminAlpha, orgAlpha.id, {
    email: 'attacker@alpha.edu',
    claimedRole: 'super_admin',
  });
  const wrongDomainAssertion = adminEngine.verifyOrganizationSsoMapping(adminAlpha, orgAlpha.id, {
    email: 'outsider@evil.org',
    claimedRole: 'student',
  });

  const configuredSaml = adminEngine.configureOrganizationSso(superAdmin, orgBeta.id, {
    enabled: true,
    protocol: 'saml2',
    enforceForVerifiedDomain: true,
    allowedDomains: ['beta.edu'],
    defaultRoleOnProvision: 'student',
    saml: {
      idpEntityId: 'https://idp.beta.edu/saml/metadata',
      ssoUrl: 'https://idp.beta.edu/saml/sso',
      x509CertificatePem:
        '-----BEGIN CERTIFICATE-----\nMIIDTestCertBodyForVerificationOnly\n-----END CERTIFICATE-----',
    },
  });

  assert(
    configuredOidc.oidc?.clientSecretConfigured === true &&
      configuredOidc.oidc?.clientSecretLastFour === '9a2f' &&
      !serializedPublic.includes(secretRaw) &&
      listedAlphaOrgs.length === 1 &&
      listedAlphaOrgs[0].id === orgAlpha.id &&
      crossTenantBlocked &&
      ssrfBlocked &&
      superAdminProvisionBlocked &&
      validSsoAssertion.accepted === true &&
      validSsoAssertion.assignedRole === 'teacher' &&
      escalationAssertion.accepted === false &&
      wrongDomainAssertion.accepted === false &&
      configuredSaml.saml?.certificateConfigured === true &&
      Boolean(configuredSaml.saml?.certificateFingerprintSha256?.length === 32) &&
      !JSON.stringify(configuredSaml).includes('BEGIN CERTIFICATE'),
    'Institution SSO (OIDC & SAML 2.0) enforces write-only encrypted secrets, HTTPS/SSRF validation, tenant isolation, and super_admin anti-escalation'
  );

  console.log(`Phase 12 Results: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
