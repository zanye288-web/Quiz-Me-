import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
  updateProfile,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  setLogLevel,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Suppress noisy internal @firebase/firestore offline/WebChannel retry console.error logs
try {
  setLogLevel('silent');
} catch {
  // Ignore if setLogLevel is unavailable
}

// Initialize Firebase App instance
const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firebase Auth
export const auth = getAuth(app);

// Provisioned Google Auth Provider
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Initialize Cloud Firestore with provisioned named database & long-polling for iframe/proxy resilience
const customDbId = (firebaseConfig as any).firestoreDatabaseId;
const dbName =
  customDbId &&
  customDbId !== '(default)' &&
  typeof customDbId === 'string' &&
  customDbId.trim() !== ''
    ? customDbId
    : undefined;

function createResilientFirestore(): Firestore {
  try {
    return dbName
      ? initializeFirestore(
          app,
          {
            experimentalForceLongPolling: true,
            ignoreUndefinedProperties: true,
          },
          dbName
        )
      : initializeFirestore(app, {
          experimentalForceLongPolling: true,
          ignoreUndefinedProperties: true,
        });
  } catch {
    return dbName ? getFirestore(app, dbName) : getFirestore(app);
  }
}

export const db: Firestore = createResilientFirestore();

export {
  app,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  updateProfile,
};
export type { User };
