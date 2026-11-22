import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  Firestore,
  initializeFirestore,
  connectFirestoreEmulator
} from 'firebase/firestore';
import { environment } from '../../../environments/environment';

let dbInstance: Firestore | null = null;

/** Shared Firebase app instance. */
export function getFirebaseApp(): FirebaseApp {
  return getApps().length === 0 ? initializeApp(environment.firebaseConfig) : getApp();
}

/**
 * Shared Firestore instance.
 * `ignoreUndefinedProperties` lets models carry optional (undefined) fields
 * without Firestore rejecting the write.
 */
export function getAppFirestore(): Firestore {
  if (dbInstance) return dbInstance;

  dbInstance = initializeFirestore(getFirebaseApp(), { ignoreUndefinedProperties: true });

  if (environment.useEmulators && environment.emulatorConfig?.firestoreHost) {
    try {
      connectFirestoreEmulator(
        dbInstance,
        environment.emulatorConfig.firestoreHost,
        environment.emulatorConfig.firestorePort
      );
    } catch {
      // Emulator already connected
    }
  }
  return dbInstance;
}
