import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Optional Firebase App Check: activates automatically once VITE_FIREBASE_APP_CHECK_SITE_KEY is set.
const appCheckSiteKey = (import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY as string | undefined)?.trim();
let appCheckEnabled = false;
if (typeof window !== 'undefined' && appCheckSiteKey) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
    appCheckEnabled = true;
  } catch (err) {
    console.warn('Firebase App Check gagal diinisialisasi:', err);
  }
}

// CRITICAL: Pass firestoreDatabaseId explicitly so the app connects to the provisioned Enterprise database.
// experimentalAutoDetectLongPolling prevents false offline/unavailable errors behind iframes, proxies, or mobile networks.
export const db = initializeFirestore(
  app,
  {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId,
);
export const auth = getAuth(app);

export const firebaseMeta = {
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
  storageBucket: firebaseConfig.storageBucket,
  appCheckEnabled,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isTransientOfflineError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('the client is offline') ||
    lower.includes('could not reach cloud firestore') ||
    lower.includes('code=unavailable') ||
    lower.includes('network-request-failed')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function extractFriendlyErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed.error) {
      if (parsed.error.includes('Quota exceeded')) {
        return 'Kuota harian Firestore telah tercapai. Kuota akan direset besok (tengah malam Pacific).';
      }
      if (
        parsed.error.includes('Missing or insufficient permissions') ||
        parsed.error.includes('PERMISSION_DENIED')
      ) {
        return `Akses ditolak oleh aturan keamanan Firestore (${parsed.operationType || 'akses'} ${parsed.path || ''}). Pastikan akun Anda memiliki hak akses yang sesuai.`;
      }
      if (isTransientOfflineError(parsed.error)) {
        return 'Koneksi ke Firebase Firestore sedang tidak stabil atau offline. Periksa jaringan internet Anda lalu klik Coba Lagi.';
      }
      return parsed.error;
    }
  } catch {
    // non-JSON message
  }
  if (raw.includes('Quota exceeded')) {
    return 'Kuota harian Firestore telah tercapai. Kuota akan direset besok (tengah malam Pacific).';
  }
  if (isTransientOfflineError(raw)) {
    return 'Koneksi ke Firebase Firestore sedang tidak stabil atau offline. Periksa jaringan internet Anda lalu klik Coba Lagi.';
  }
  return raw || fallback;
}

let connectionTested = false;

export async function testConnection(): Promise<{ ok: boolean; offline?: boolean }> {
  if (connectionTested) return { ok: true };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      connectionTested = true;
      return { ok: true };
    } catch (error) {
      if (isTransientOfflineError(error)) {
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }
        console.error('Please check your Firebase configuration.');
        return { ok: false, offline: true };
      }
      // Permission denied on default-deny test/connection confirms live server connectivity.
      connectionTested = true;
      return { ok: true };
    }
  }
  return { ok: false, offline: true };
}
