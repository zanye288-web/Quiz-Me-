import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from '../lib/firebase';
import {
  UserProfileDocument,
  subscribeUserProfile,
  upsertUserProfile,
  resetAllSignedInUsersLevelsInFirestore,
  testFirestoreConnection,
} from '../services/firestore';
import { UserStats, PersonaType, AssessmentConfig } from '../types/quiz';
import type { AcademicProfile, PersonalLearningProfile } from '../types/academicProfile';
import { saveAcademicProfile } from '../utils/personalLearningIntelligence';
import { LEVEL_SYSTEM_VERSION } from '../utils/levelingSystem';

interface AuthContextType {
  user: User | null;
  userProfile: UserProfileDocument | null;
  isAuthLoading: boolean;
  isFirebaseConnected: boolean;
  isSwitchingAccount: boolean;
  isGuestMode: boolean;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  switchAccount: () => Promise<void>;
  cancelSwitchAccount: () => void;
  updatePersonaInCloud: (persona: PersonaType) => Promise<void>;
  updateUserProfileInCloud: (profileData: Partial<UserProfileDocument>) => Promise<void>;
  syncStatsToCloud: (stats: UserStats) => Promise<void>;
  syncAssessmentConfigToCloud: (config: AssessmentConfig) => Promise<void>;
  syncAcademicProfileToCloud: (
    academicProfile: AcademicProfile,
    learningProfile?: PersonalLearningProfile
  ) => Promise<void>;
}

const LEGACY_SESSION_KEY = 'quizme_authenticated_scholar_v2';
const SWITCH_ACCOUNT_FLAG_KEY = 'quizme_switching_account_flag';
export const GUEST_PREVIEW_SESSION_KEY = 'quizme_guest_preview_v1';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDocument | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(false);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem(SWITCH_ACCOUNT_FLAG_KEY) === 'true';
    }
    return false;
  });
  const [isGuestMode, setIsGuestMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem(GUEST_PREVIEW_SESSION_KEY) === 'true';
    }
    return false;
  });

  useEffect(() => {
    // Purge legacy spoofed localStorage session key if left over from older versions
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(LEGACY_SESSION_KEY);
      } catch {
        // ignore
      }
    }

    let unsubscribeProfile: (() => void) | null = null;
    let isMounted = true;

    void testFirestoreConnection().then((ok) => {
      if (isMounted) setIsFirebaseConnected(ok);
    });

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setIsGuestMode(false);
        void testFirestoreConnection().then((ok) => {
          if (isMounted) setIsFirebaseConnected(ok);
        });
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('quizme_active_uid', currentUser.uid);
            sessionStorage.removeItem(SWITCH_ACCOUNT_FLAG_KEY);
            sessionStorage.removeItem(GUEST_PREVIEW_SESSION_KEY);
          } catch {
            // ignore
          }
        }
        setIsSwitchingAccount(false);

        try {
          await upsertUserProfile(currentUser.uid, {
            displayName: currentUser.displayName || 'Scholar',
            email: currentUser.email || null,
            photoURL: currentUser.photoURL || null,
          });
        } catch (profileErr) {
          console.warn('Upsert profile notice:', profileErr);
        }

        if (unsubscribeProfile) unsubscribeProfile();
        unsubscribeProfile = subscribeUserProfile(currentUser.uid, (profile) => {
          if (profile) {
            if (profile.academicProfile?.isConfigured) {
              saveAcademicProfile(profile.academicProfile);
            }
            if (profile.levelSystemVersion !== LEVEL_SYSTEM_VERSION) {
              const resetProfile: UserProfileDocument = {
                ...profile,
                level: 1,
                xp: 0,
                levelSystemVersion: LEVEL_SYSTEM_VERSION,
              };
              setUserProfile(resetProfile);
              resetAllSignedInUsersLevelsInFirestore(currentUser.uid).catch(() => {});
            } else {
              setUserProfile(profile);
            }
          }
        });

        resetAllSignedInUsersLevelsInFirestore(currentUser.uid).catch(() => {});
        setIsAuthLoading(false);
      } else {
        setUser(null);
        setUserProfile(null);
        setIsFirebaseConnected(false);
        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem('quizme_active_uid');
          } catch {
            // ignore
          }
        }
        if (unsubscribeProfile) {
          unsubscribeProfile();
          unsubscribeProfile = null;
        }
        setIsAuthLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  const signInWithGoogle = async () => {
    try {
      setIsAuthLoading(true);
      const res = await signInWithPopup(auth, googleProvider);
      setUser(res.user);
      setIsFirebaseConnected(true);
      await upsertUserProfile(res.user.uid, {
        displayName: res.user.displayName || 'Scholar',
        email: res.user.email || null,
        photoURL: res.user.photoURL || null,
      });
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (
        code === 'auth/network-request-failed' ||
        code === 'auth/popup-blocked' ||
        code === 'auth/admin-restricted-operation' ||
        code === 'auth/operation-not-allowed' ||
        err?.message?.includes('network-request-failed')
      ) {
        console.warn('Google sign-in notice:', code || err?.message);
      } else {
        console.warn('Google sign-in error:', err);
      }
      throw err;
    } finally {
      setIsAuthLoading(false);
    }
  };

  /**
   * Explicit sign out: Clears Firebase session and returns user to login page
   */
  const logout = async () => {
    try {
      setIsAuthLoading(true);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(LEGACY_SESSION_KEY);
        localStorage.removeItem('quizme_active_uid');
        sessionStorage.removeItem(SWITCH_ACCOUNT_FLAG_KEY);
        sessionStorage.removeItem(GUEST_PREVIEW_SESSION_KEY);
      }
      setIsGuestMode(false);
      setIsSwitchingAccount(false);
      await signOut(auth);
    } catch (err) {
      console.error('Sign-out error:', err);
    } finally {
      setUser(null);
      setUserProfile(null);
      setIsFirebaseConnected(false);
      setIsAuthLoading(false);
    }
  };

  /**
   * Explicit switch account: Clears current session, sets switch flag,
   * and takes user to login page with switch banner
   */
  const switchAccount = async () => {
    try {
      setIsAuthLoading(true);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(LEGACY_SESSION_KEY);
        localStorage.removeItem('quizme_active_uid');
        sessionStorage.setItem(SWITCH_ACCOUNT_FLAG_KEY, 'true');
        sessionStorage.removeItem(GUEST_PREVIEW_SESSION_KEY);
      }
      setIsGuestMode(false);
      setIsSwitchingAccount(true);
      await signOut(auth);
    } catch (err) {
      console.error('Switch account error:', err);
    } finally {
      setUser(null);
      setUserProfile(null);
      setIsFirebaseConnected(false);
      setIsAuthLoading(false);
    }
  };

  const cancelSwitchAccount = () => {
    sessionStorage.removeItem(SWITCH_ACCOUNT_FLAG_KEY);
    setIsSwitchingAccount(false);
  };

  const enterGuestMode = () => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(GUEST_PREVIEW_SESSION_KEY, 'true');
        sessionStorage.removeItem(SWITCH_ACCOUNT_FLAG_KEY);
      } catch {
        // ignore storage restrictions
      }
    }
    setIsSwitchingAccount(false);
    setIsGuestMode(true);
  };

  const exitGuestMode = () => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(GUEST_PREVIEW_SESSION_KEY);
      } catch {
        // ignore
      }
    }
    setIsGuestMode(false);
  };

  const updatePersonaInCloud = async (persona: PersonaType) => {
    if (!user) return;
    try {
      await upsertUserProfile(user.uid, { role: persona });
    } catch (err) {
      console.error('Error updating persona in Firestore:', err);
    }
  };

  const updateUserProfileInCloud = async (profileData: Partial<UserProfileDocument>) => {
    if (!user) return;
    try {
      await upsertUserProfile(user.uid, profileData);
      setUserProfile((prev) => (prev ? { ...prev, ...profileData } : null));
    } catch (err) {
      console.error('Error updating profile in Firestore:', err);
    }
  };

  const syncStatsToCloud = async (stats: UserStats) => {
    if (!user) return;
    try {
      await upsertUserProfile(user.uid, {
        streak: stats.streak,
        hearts: stats.hearts,
        maxHearts: stats.maxHearts,
        xp: stats.xp,
        gems: stats.gems,
        ...(stats.coins !== undefined ? { coins: stats.coins } : {}),
        ...(stats.unlockedMascots ? { unlockedMascots: stats.unlockedMascots } : {}),
        ...(stats.unlockedAccessories ? { unlockedAccessories: stats.unlockedAccessories } : {}),
        ...(stats.equippedAccessory !== undefined ? { equippedAccessory: stats.equippedAccessory } : {}),
        level: stats.level,
        levelSystemVersion: LEVEL_SYSTEM_VERSION,
        quizzesCompleted: stats.quizzesCompleted,
        totalCorrect: stats.totalCorrect,
        totalQuestions: stats.totalQuestions,
        badges: stats.badges,
        lastActiveDate: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Error syncing stats to Firestore:', err);
    }
  };

  const syncAssessmentConfigToCloud = async (config: AssessmentConfig) => {
    if (!user) return;
    try {
      await upsertUserProfile(user.uid, {
        assessmentConfig: config,
      });
    } catch (err) {
      console.error('Error syncing assessment config to Firestore:', err);
    }
  };

  const syncAcademicProfileToCloud = async (
    academicProfile: AcademicProfile,
    learningProfile?: PersonalLearningProfile
  ) => {
    saveAcademicProfile(academicProfile);
    if (!user) return;
    try {
      await upsertUserProfile(user.uid, {
        academicProfile,
        ...(learningProfile ? { personalLearningProfile: learningProfile } : {}),
      });
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              academicProfile,
              ...(learningProfile ? { personalLearningProfile: learningProfile } : {}),
            }
          : null
      );
    } catch (err) {
      console.error('Error syncing academic profile to Firestore:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        isAuthLoading,
        isFirebaseConnected,
        isGuestMode,
        enterGuestMode,
        exitGuestMode,
        signInWithGoogle,
        logout,
        switchAccount,
        cancelSwitchAccount,
        isSwitchingAccount,
        updatePersonaInCloud,
        updateUserProfileInCloud,
        syncStatsToCloud,
        syncAssessmentConfigToCloud,
        syncAcademicProfileToCloud,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
