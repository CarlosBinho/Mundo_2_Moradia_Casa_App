import { FirebaseApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
export function initializePersistentAuth(app: FirebaseApp, fallback: typeof getAuth): Auth {
  return fallback(app);
}
