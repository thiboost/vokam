export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

export interface FirebaseEnvVars {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_MEASUREMENT_ID?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
}

export interface ResolvedFirebaseConfig {
  config: FirebaseClientConfig;
  databaseId: string | undefined;
  source: 'env' | 'file';
}

function clean(value?: string): string {
  return (value ?? '').trim();
}

export function normalizeDatabaseId(raw?: string): string | undefined {
  const trimmed = clean(raw);
  if (!trimmed || trimmed === '(default)') {
    return undefined;
  }
  return trimmed;
}

export function resolveFirebaseConfig(
  env: FirebaseEnvVars,
  fallback: FirebaseClientConfig
): ResolvedFirebaseConfig {
  const apiKey = clean(env.VITE_FIREBASE_API_KEY);
  const authDomain = clean(env.VITE_FIREBASE_AUTH_DOMAIN);
  const projectId = clean(env.VITE_FIREBASE_PROJECT_ID);
  const appId = clean(env.VITE_FIREBASE_APP_ID);

  if (apiKey && authDomain && projectId && appId) {
    const databaseId = normalizeDatabaseId(env.VITE_FIREBASE_DATABASE_ID);
    const storageBucket = clean(env.VITE_FIREBASE_STORAGE_BUCKET);
    const messagingSenderId = clean(env.VITE_FIREBASE_MESSAGING_SENDER_ID);
    const measurementId = clean(env.VITE_FIREBASE_MEASUREMENT_ID);

    return {
      source: 'env',
      databaseId,
      config: {
        apiKey,
        authDomain,
        projectId,
        appId,
        ...(storageBucket ? { storageBucket } : {}),
        ...(messagingSenderId ? { messagingSenderId } : {}),
        ...(measurementId ? { measurementId } : {}),
        ...(databaseId ? { firestoreDatabaseId: databaseId } : {}),
      },
    };
  }

  return {
    source: 'file',
    databaseId: normalizeDatabaseId(fallback.firestoreDatabaseId),
    config: fallback,
  };
}
