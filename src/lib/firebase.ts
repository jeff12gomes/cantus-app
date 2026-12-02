import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = Object.values(config).every(
  (value) => typeof value === "string" && value.trim().length > 0
);

export const firebaseApp = firebaseConfigured
  ? getApps()[0] ?? initializeApp(config)
  : null;

export const auth = firebaseApp ? getAuth(firebaseApp) : null;

let firestore: Firestore | null = null;
if (firebaseApp) {
  try {
    firestore = initializeFirestore(
      firebaseApp,
      {
        ignoreUndefinedProperties: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      "selahset-database",
    );
  } catch (error) {
    console.error("Não foi possível ativar o cache persistente do Firestore.", error);
    try {
      firestore = getFirestore(firebaseApp, "selahset-database");
    } catch (fallbackError) {
      console.error("Não foi possível inicializar o Firestore.", fallbackError);
    }
  }
}

export const db = firestore;
export const firebaseAvailable = Boolean(auth && db);
