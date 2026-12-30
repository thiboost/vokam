import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  inMemoryPersistence,
  onAuthStateChanged,
  reload,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  INITIAL_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  googleWorkspaceProvider,
  handleFirestoreError,
} from './firebase';
import {
  clearLastActiveTab,
  readRememberSession,
  shouldAutoAcceptCachedSession,
  writeRememberSession,
} from './authPreferences';
import {
  buildFallbackUserProfile,
  classifyProfileSyncError,
  clearCachedUserProfile,
  getProfileSyncNotice,
  readCachedUserProfile,
  writeCachedUserProfile,
} from './profileSyncUtils';
import { FIELD_LIMITS, truncateText } from './validation';
import type { UserProfile, UserRole } from '../types';

// In-memory only OAuth token cache
let cachedMeetAccessToken: string | null = null;

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  isTeacherAccount: boolean;
  effectiveRole: UserRole;
  previewAsStudent: boolean;
  setPreviewAsStudent: (value: boolean) => void;
  meetAccessToken: string | null;
  connectGoogleMeetAuth: () => Promise<string | null>;
  clearMeetAccessToken: () => void;
  loginWithGoogle: () => Promise<void>;
  switchAccount: () => Promise<void>;
  rememberSession: boolean;
  setRememberSession: (value: boolean) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateDisplayName: (nextName: string) => Promise<void>;
  updatePhotoUrl: (nextUrl: string) => Promise<void>;
  saveUserLanguage: (lang: 'fr' | 'en') => Promise<void>;
  userLanguage: 'fr' | 'en' | null;
  authError: string | null;
  authNoticeTone: 'info' | 'error' | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isDelegatedAdmin, setIsDelegatedAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [previewAsStudent, setPreviewAsStudent] = useState(false);
  const [meetAccessToken, setMeetAccessToken] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNoticeTone, setAuthNoticeTone] = useState<'info' | 'error' | null>(null);
  const [rememberSession, setRememberSessionState] = useState<boolean>(() => readRememberSession());
  const [userLanguage, setUserLanguage] = useState<'fr' | 'en' | null>(null);
  const rememberSessionRef = useRef<boolean>(rememberSession);
  const hasExplicitSignInRef = useRef<boolean>(false);

  const isPrimaryAdmin = Boolean(user && user.emailVerified && user.email === INITIAL_ADMIN_EMAIL);
  const isAdmin = isPrimaryAdmin || isDelegatedAdmin;

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthNoticeTone(null);
  }, []);

  const syncUserProfile = useCallback(async (firebaseUser: User) => {
    let activeUser = firebaseUser;
    if (!activeUser.emailVerified) {
      try {
        await reload(activeUser);
        if (auth.currentUser && auth.currentUser.uid === firebaseUser.uid) {
          activeUser = auth.currentUser;
        }
        await activeUser.getIdToken(true);
      } catch {
        // non-blocking token refresh (e.g. offline)
      }
    }

    const userRef = doc(db, 'users', activeUser.uid);
    const privateRef = doc(db, 'users', activeUser.uid, 'private', 'info');
    const isAdminUser = Boolean(activeUser.emailVerified && activeUser.email === INITIAL_ADMIN_EMAIL);
    const cachedProfile = readCachedUserProfile(activeUser.uid);
    const fallbackProfile = buildFallbackUserProfile({
      uid: activeUser.uid,
      displayName: activeUser.displayName,
      email: activeUser.email,
      isAdmin: isAdminUser,
    });
    const safeName = fallbackProfile.displayName;

    // Immediately show cached or fallback profile so the workspace is usable offline or on slow links
    setProfile((prev) => {
      if (prev && prev.uid === activeUser.uid) return prev;
      return cachedProfile ?? fallbackProfile;
    });

    // 1. Check/bootstrap admin status (strictly aligned with firestore.rules email_verified requirement)
    if (!isAdminUser) {
      if (!activeUser.emailVerified) {
        setIsDelegatedAdmin(false);
      } else {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', activeUser.uid));
          setIsDelegatedAdmin(adminSnap.exists());
        } catch {
          setIsDelegatedAdmin(false);
        }
      }
    } else {
      setIsDelegatedAdmin(true);
      try {
        await setDoc(
          doc(db, 'admins', firebaseUser.uid),
          {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: safeName,
            promotedBy: 'system',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // non-blocking
      }
    }

    // 2. Load or create primary user profile document
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const rawData = snap.data() as UserProfile;
        const resolvedRole: UserRole =
          rawData.role === 'teacher' || rawData.role === 'student'
            ? rawData.role
            : fallbackProfile.role;
        const hydrated: UserProfile = {
          ...rawData,
          uid: firebaseUser.uid,
          displayName: truncateText((rawData.displayName || safeName).trim() || safeName, FIELD_LIMITS.displayName.max),
          role: resolvedRole,
        };
        setProfile(hydrated);
        writeCachedUserProfile(hydrated);
      } else {
        let assignedRole: UserRole = isAdminUser ? 'teacher' : 'student';
        if (!isAdminUser) {
          try {
            const teacherSnap = await getDoc(doc(db, 'teachers', firebaseUser.uid));
            if (teacherSnap.exists()) assignedRole = 'teacher';
          } catch {
            // Standard student user
          }
        }

        const newProfile = {
          uid: firebaseUser.uid,
          displayName: safeName,
          role: assignedRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        const createdProfile: UserProfile = {
          uid: firebaseUser.uid,
          displayName: safeName,
          role: assignedRole,
        };
        setProfile(createdProfile);
        writeCachedUserProfile(createdProfile);
      }

      // Profile loaded/created cleanly: clear any previous sync notice
      setAuthError(null);
      setAuthNoticeTone(null);
    } catch (error) {
      const kind = classifyProfileSyncError(error);
      if (kind === 'offline') {
        console.warn('Profile sync paused (offline/unreachable):', error);
      } else {
        // Preserve structured Firestore diagnostic log without breaking the UI
        console.error(
          'Firestore Error:',
          JSON.stringify({
            error: error instanceof Error ? error.message : String(error),
            operationType: OperationType.WRITE,
            path: `users/${firebaseUser.uid}`,
            authInfo: {
              userId: firebaseUser.uid,
              email: firebaseUser.email,
              emailVerified: firebaseUser.emailVerified,
            },
          })
        );
      }
      const notice = getProfileSyncNotice(kind, {
        emailVerified: firebaseUser.emailVerified,
        hasCachedProfile: Boolean(cachedProfile),
      });
      setAuthError(notice.message);
      setAuthNoticeTone(notice.tone);
      return;
    }

    // 3. Sync private email record (isolated, overwrite exact schema keys to avoid stale field denials)
    if (activeUser.email && activeUser.emailVerified) {
      try {
        const safeEmail = truncateText(activeUser.email, 254);
        await setDoc(privateRef, { email: safeEmail, updatedAt: serverTimestamp() });
      } catch (error) {
        console.warn('Non-blocking private email sync skipped:', error);
      }
    }

    // 4. Load saved language preference (isolated)
    try {
      const prefSnap = await getDoc(doc(db, 'users', firebaseUser.uid, 'private', 'preferences'));
      if (prefSnap.exists()) {
        const prefLang = (prefSnap.data() as { lang?: unknown }).lang;
        if (prefLang === 'fr' || prefLang === 'en') {
          setUserLanguage(prefLang);
        }
      }
    } catch {
      // non-blocking preference fetch
    }
  }, []);

  useEffect(() => {
    void setPersistence(
      auth,
      rememberSessionRef.current ? browserLocalPersistence : inMemoryPersistence
    ).catch(() => {
      // ignore persistence restrictions in strict private browsers
    });
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (
        firebaseUser &&
        !shouldAutoAcceptCachedSession({
          rememberSession: rememberSessionRef.current,
          hasExplicitSignIn: hasExplicitSignInRef.current,
        })
      ) {
        cachedMeetAccessToken = null;
        setMeetAccessToken(null);
        setUser(null);
        setProfile(null);
        setIsDelegatedAdmin(false);
        setPreviewAsStudent(false);
        try {
          await signOut(auth);
        } catch {
          // ignore sign-out errors during boot cleanup
        } finally {
          setAuthReady(true);
        }
        return;
      }

      setUser(firebaseUser);
      setAuthError(null);
      setAuthNoticeTone(null);
      if (firebaseUser) {
        if (cachedMeetAccessToken) {
          setMeetAccessToken(cachedMeetAccessToken);
        }
        await syncUserProfile(firebaseUser);
      } else {
        cachedMeetAccessToken = null;
        setMeetAccessToken(null);
        setProfile(null);
        setIsDelegatedAdmin(false);
        setPreviewAsStudent(false);
        setUserLanguage(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [syncUserProfile]);

  // Automatically re-sync the user profile once the device regains connectivity
  useEffect(() => {
    const handleOnline = () => {
      if (auth.currentUser) {
        void syncUserProfile(auth.currentUser);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [syncUserProfile]);

  const performPopupSignIn = useCallback(async (provider: GoogleAuthProvider): Promise<string | null> => {
    const previousExplicit = hasExplicitSignInRef.current;
    try {
      await setPersistence(
        auth,
        rememberSessionRef.current ? browserLocalPersistence : inMemoryPersistence
      );
    } catch {
      // continue with popup even if browser restricts persistence switching
    }
    hasExplicitSignInRef.current = true;
    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken && provider === googleWorkspaceProvider) {
        cachedMeetAccessToken = credential.accessToken;
        setMeetAccessToken(credential.accessToken);
        return credential.accessToken;
      }
      return null;
    } catch (error) {
      if (!auth.currentUser) {
        hasExplicitSignInRef.current = previousExplicit;
      }
      throw error;
    }
  }, []);

  const getReadableAuthError = (error: unknown, fallback: string): string | null => {
    const code = (error as { code?: string } | null)?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return null;
    }
    if (code === 'auth/popup-blocked') {
      return 'La fenêtre de connexion Google a été bloquée par votre navigateur. Autorisez les pop-ups puis réessayez.';
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return host
        ? `Le domaine « ${host} » n’est pas encore autorisé pour la connexion Google. Ajoutez-le dans Firebase Console → Authentication → Settings → Authorized domains.`
        : 'Ce domaine n’est pas encore autorisé pour la connexion Google dans la console Firebase.';
    }
    if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
      return 'Ce navigateur bloque le stockage nécessaire à la connexion Google. Ouvrez l’application directement dans Chrome ou Safari (hors navigation privée).';
    }
    if (code === 'auth/network-request-failed') {
      return 'Problème de connexion réseau. Vérifiez votre accès Internet puis réessayez.';
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'Un compte existe déjà avec cette adresse e-mail via une autre méthode de connexion.';
    }
    if (code === 'auth/user-disabled') {
      return 'Ce compte a été désactivé. Contactez l’administrateur Vokam.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Trop de tentatives de connexion. Patientez quelques instants avant de réessayer.';
    }
    if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
      return 'Configuration de connexion Google incomplète sur cet hébergement. Vérifiez les paramètres Firebase.';
    }
    if (code === 'auth/internal-error') {
      return 'Erreur temporaire de la fenêtre Google. Rechargez la page puis réessayez.';
    }
    return fallback;
  };

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthNoticeTone(null);
    try {
      await performPopupSignIn(googleProvider);
    } catch (error) {
      const message = getReadableAuthError(
        error,
        'La connexion a échoué. Vérifiez que les fenêtres pop-up sont autorisées.'
      );
      if (message) {
        setAuthError(message);
        setAuthNoticeTone('error');
      }
    }
  }, [performPopupSignIn]);

  const switchAccount = useCallback(async () => {
    setAuthError(null);
    setAuthNoticeTone(null);
    try {
      cachedMeetAccessToken = null;
      setMeetAccessToken(null);
      await performPopupSignIn(googleProvider);
    } catch (error) {
      const message = getReadableAuthError(
        error,
        'Impossible de changer de compte. Vérifiez que les fenêtres pop-up sont autorisées.'
      );
      if (message) {
        setAuthError(message);
        setAuthNoticeTone('error');
      }
    }
  }, [performPopupSignIn]);

  const setRememberSession = useCallback(async (value: boolean) => {
    rememberSessionRef.current = value;
    setRememberSessionState(value);
    writeRememberSession(value);
    if (value && auth.currentUser) {
      hasExplicitSignInRef.current = true;
    }
    try {
      await setPersistence(auth, value ? browserLocalPersistence : inMemoryPersistence);
    } catch {
      // non-blocking persistence update
    }
  }, []);

  const connectGoogleMeetAuth = useCallback(async (): Promise<string | null> => {
    setAuthError(null);
    setAuthNoticeTone(null);
    try {
      return await performPopupSignIn(googleWorkspaceProvider);
    } catch (error) {
      const message = getReadableAuthError(
        error,
        'Autorisation Google Workspace annulée ou bloquée. Autorisez les fenêtres pop-up.'
      );
      if (message) {
        setAuthError(message);
        setAuthNoticeTone('error');
      }
      return null;
    }
  }, [performPopupSignIn]);

  const clearMeetAccessToken = useCallback(() => {
    cachedMeetAccessToken = null;
    setMeetAccessToken(null);
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    setAuthNoticeTone(null);
    const uid = auth.currentUser?.uid;
    if (uid) {
      clearLastActiveTab(uid);
      clearCachedUserProfile(uid);
    }
    hasExplicitSignInRef.current = false;
    cachedMeetAccessToken = null;
    setMeetAccessToken(null);
    setIsDelegatedAdmin(false);
    setUserLanguage(null);
    await signOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await syncUserProfile(auth.currentUser);
  }, [syncUserProfile]);

  const updateDisplayName = useCallback(async (nextName: string) => {
    if (!auth.currentUser) throw new Error('Vous devez être connecté.');
    const safeName = truncateText(nextName.trim(), FIELD_LIMITS.displayName.max);
    if (safeName.length < 2) {
      throw new Error('Le nom doit contenir au moins 2 caractères.');
    }
    const uid = auth.currentUser.uid;
    try {
      await updateDoc(doc(db, 'users', uid), {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => {
        if (!prev) return prev;
        const next = { ...prev, displayName: safeName };
        writeCachedUserProfile(next);
        return next;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }, []);

  const updatePhotoUrl = useCallback(async (nextUrl: string) => {
    if (!auth.currentUser) throw new Error('Vous devez être connecté.');
    const cleaned = nextUrl.trim();
    if (!cleaned.startsWith('https://') || cleaned.length > 500) {
      throw new Error('URL de photo invalide.');
    }
    const uid = auth.currentUser.uid;
    try {
      await updateDoc(doc(db, 'users', uid), {
        photoUrl: cleaned,
        updatedAt: serverTimestamp(),
      });
      // Best-effort sync for teachers' public card so everyone sees the new avatar immediately
      try {
        const tutorRef = doc(db, 'tutorProfiles', uid);
        const tutorSnap = await getDoc(tutorRef);
        if (tutorSnap.exists()) {
          await updateDoc(tutorRef, {
            photoUrl: cleaned,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking: directory still falls back to users/{uid}.photoUrl
      }
      setProfile((prev) => {
        if (!prev) return prev;
        const next = { ...prev, photoUrl: cleaned };
        writeCachedUserProfile(next);
        return next;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }, []);

  const saveUserLanguage = useCallback(async (nextLang: 'fr' | 'en') => {
    setUserLanguage(nextLang);
    if (!auth.currentUser) return;
    try {
      await setDoc(
        doc(db, 'users', auth.currentUser.uid, 'private', 'preferences'),
        { lang: nextLang, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch {
      // Non-blocking language preference sync
    }
  }, []);

  const isTeacherAccount = isAdmin || profile?.role === 'teacher';
  const effectiveRole: UserRole = isTeacherAccount && !previewAsStudent ? 'teacher' : 'student';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        isPrimaryAdmin,
        isTeacherAccount,
        effectiveRole,
        previewAsStudent,
        setPreviewAsStudent,
        meetAccessToken,
        connectGoogleMeetAuth,
        clearMeetAccessToken,
        loginWithGoogle,
        switchAccount,
        rememberSession,
        setRememberSession,
        logout,
        refreshProfile,
        updateDisplayName,
        updatePhotoUrl,
        saveUserLanguage,
        userLanguage,
        authError,
        authNoticeTone,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider.');
  return ctx;
}
