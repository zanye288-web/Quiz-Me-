import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

let credentialMode: 'service_account' | 'adc_project_only' = 'adc_project_only';

if (!getApps().length) {
  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawServiceAccount) {
    try {
      const parsed = JSON.parse(rawServiceAccount);
      initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || firebaseConfig.projectId,
      });
      credentialMode = 'service_account';
    } catch (err) {
      console.warn(
        '[Firebase Admin] Invalid FIREBASE_SERVICE_ACCOUNT_JSON; falling back to projectId/ADC mode.',
        err instanceof Error ? err.message : String(err)
      );
      initializeApp({
        projectId: firebaseConfig.projectId,
      });
    }
  } else {
    initializeApp({
      projectId: firebaseConfig.projectId,
    });
  }
}

export const adminAuth = getAuth();

export function getFirebaseAdminStatus() {
  return {
    projectId: firebaseConfig.projectId,
    credentialMode,
    initializedApps: getApps().length,
  };
}
