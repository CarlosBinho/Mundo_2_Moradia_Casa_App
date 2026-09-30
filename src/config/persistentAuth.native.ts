import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp } from 'firebase/app';
import { Auth, getAuth, initializeAuth } from 'firebase/auth';
import * as FirebaseAuth from 'firebase/auth';
type NativeAuth = typeof FirebaseAuth & {
  getReactNativePersistence: (storage: typeof AsyncStorage) => import('firebase/auth').Persistence;
};
export function initializePersistentAuth(app: FirebaseApp, fallback: typeof getAuth): Auth {
  try {
    return initializeAuth(app, {
      persistence: (FirebaseAuth as NativeAuth).getReactNativePersistence(AsyncStorage),
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'auth/already-initialized') return fallback(app);
    throw error;
  }
}
