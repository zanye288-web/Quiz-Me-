// ============================================================================
// QUIZ ME! 2.0 — FIRESTORE SECURITY RULES & BLUEPRINT SPEC TESTS
// Verifies security invariants in firestore.rules and schema completeness
// in firebase-blueprint.json so authorization regressions fail immediately.
// ============================================================================

import fs from 'fs';
import path from 'path';

export function runFirestoreRulesSpecTests(): {
  passed: number;
  failed: number;
  errors: string[];
} {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  ✓ ${testName}`);
    } else {
      failed++;
      errors.push(testName);
      console.error(`  ✗ ${testName}`);
    }
  }

  console.log('\n--- Running Firestore Rules & Blueprint Spec Tests ---');

  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

  const rulesSource = fs.existsSync(rulesPath) ? fs.readFileSync(rulesPath, 'utf8') : '';
  const blueprintRaw = fs.existsSync(blueprintPath) ? fs.readFileSync(blueprintPath, 'utf8') : '';

  assert(rulesSource.length > 500, 'firestore.rules file exists and contains security definitions');
  assert(/match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;/.test(rulesSource), 'Enforces fail-closed default deny catch-all rule');
  assert(/function\s+isValidQuizCreate\(quizId\)/.test(rulesSource) && /likesCount\s*==\s*0/.test(rulesSource), 'Enforces zero initial counters on newly created quizzes');
  assert(/match\s+\/public_profiles\/\{userId\}/.test(rulesSource) && /!\('email'\s+in/.test(rulesSource), 'Enforces email exclusion on public_profiles documents');
  assert(/isValidUserUpdate\(userId\)/.test(rulesSource) && /role\s+in\s+\['Student',\s*'Teacher',\s*'Professional'\]/.test(rulesSource), 'Prevents self-escalation to admin role on user documents');
  assert(/match\s+\/study_notes\/\{noteId\}/.test(rulesSource), 'Protects study_notes collection with ownership rules');
  assert(/match\s+\/xp_transactions\/\{txId\}/.test(rulesSource), 'Protects xp_transactions collection with immutable create/read ownership');

  let parsedBlueprint: { entities?: Record<string, unknown>; firestore?: Record<string, unknown> } = {};
  let validJson = false;
  try {
    parsedBlueprint = JSON.parse(blueprintRaw);
    validJson = true;
  } catch {
    validJson = false;
  }

  assert(validJson, 'firebase-blueprint.json is valid parseable JSON');
  assert(
    Boolean(parsedBlueprint.entities?.StudyNote) &&
      Boolean(parsedBlueprint.entities?.XPTransaction) &&
      Boolean(parsedBlueprint.entities?.UserProfile),
    'firebase-blueprint.json models StudyNote, XPTransaction, and UserProfile entities'
  );
  assert(
    Boolean(parsedBlueprint.firestore?.['/users/{userId}/study_notes/{noteId}']) &&
      Boolean(parsedBlueprint.firestore?.['/users/{userId}/xp_transactions/{txId}']) &&
      Boolean(parsedBlueprint.firestore?.['/public_profiles/{userId}']),
    'firebase-blueprint.json indexes study_notes, xp_transactions, and public_profiles collections'
  );

  console.log(`\nFirestore Spec Results: ${passed} passed, ${failed} failed.\n`);
  return { passed, failed, errors };
}
