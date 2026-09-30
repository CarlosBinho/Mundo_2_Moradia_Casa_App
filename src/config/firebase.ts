import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { initializePersistentAuth } from './persistentAuth';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { resolveEmulatorHost } from './emulatorHost';
export const emulatorEnabled = process.env.EXPO_PUBLIC_USE_EMULATORS === 'true';
export const emulatorHost = emulatorEnabled
  ? resolveEmulatorHost({
      configuredHost: process.env.EXPO_PUBLIC_EMULATOR_HOST,
      metroHost: Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost,
      platform: Platform.OS,
    })
  : undefined;
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || (emulatorEnabled ? 'demo-key' : undefined),
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: emulatorEnabled ? 'demo-moradia' : process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || (emulatorEnabled ? 'demo-app' : undefined),
};
export const configurationReady = !!(
  config.apiKey &&
  config.projectId &&
  config.appId &&
  (!emulatorEnabled || emulatorHost)
);
export const app = getApps().length
  ? getApp()
  : initializeApp(
      configurationReady
        ? config
        : { apiKey: 'demo-key', projectId: 'demo-moradia', appId: 'demo-app' },
    );
export const auth = initializePersistentAuth(app, getAuth);
export const db = getFirestore(app);
if (emulatorEnabled && emulatorHost) {
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
}
export const firebaseDiagnostics = {
  mode: emulatorEnabled ? 'emulator' : 'firebase',
  projectId: config.projectId,
  authEndpoint: emulatorEnabled
    ? `http://${emulatorHost || 'unresolved'}:9099`
    : 'https://identitytoolkit.googleapis.com',
  firestoreEndpoint: emulatorEnabled
    ? `${emulatorHost || 'unresolved'}:8080`
    : 'firestore.googleapis.com',
};
if (__DEV__) console.info('[Moradia Firebase]', firebaseDiagnostics);
