import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { EDITORIAL_DRAFTS_MODE } from './editorialFeatureFlag';

const LOCAL_EDITORIAL_MODE = EDITORIAL_DRAFTS_MODE === 'emulator';
const EMULATOR_REQUESTED = import.meta.env?.VITE_FIREBASE_EMULATOR === 'true';
// O modo production nunca conecta emuladores, mesmo com configuração conflitante.
export const FIREBASE_EMULATORS_ENABLED = LOCAL_EDITORIAL_MODE
  || (EMULATOR_REQUESTED && EDITORIAL_DRAFTS_MODE !== 'production');

const firebaseConfig = {
  apiKey: FIREBASE_EMULATORS_ENABLED ? 'demo-api-key' : "AIzaSyAKKLAXfNlwD6eqvkIltZhQ9F4TTPEHzek",
  authDomain: FIREBASE_EMULATORS_ENABLED ? 'demo-lodi-advocacia.firebaseapp.com' : "lodiadvocacia-79fd5.firebaseapp.com",
  projectId: FIREBASE_EMULATORS_ENABLED ? 'demo-lodi-advocacia' : "lodiadvocacia-79fd5",
  storageBucket: FIREBASE_EMULATORS_ENABLED ? 'demo-lodi-advocacia.firebasestorage.app' : "lodiadvocacia-79fd5.firebasestorage.app",
  messagingSenderId: FIREBASE_EMULATORS_ENABLED ? '000000000000' : "616201446435",
  appId: FIREBASE_EMULATORS_ENABLED ? '1:000000000000:web:demo' : "1:616201446435:web:c53eecd4e0b77bceaf3d96",
  measurementId: FIREBASE_EMULATORS_ENABLED ? undefined : "G-E7Z7T853MQ"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
export const auth = getAuth(app);
export const db = getFirestore(app);

if (FIREBASE_EMULATORS_ENABLED) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
  console.log('Firebase Auth e Firestore Emulator habilitados: demo-lodi-advocacia');
}

// Enable offline persistence
try {
  // Firebase will automatically enable offline persistence
  console.log('Firebase initialized successfully');
} catch (error) {
  console.error('Firebase initialization error:', error);
}

export default app;
