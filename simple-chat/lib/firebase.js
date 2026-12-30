import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, setPersistence, browserLocalPersistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";

const cleanEnv = (value) => (typeof value === "string" ? value.trim() : "");

const firebaseConfig = {
  apiKey: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
  authDomain: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
  projectId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
  databaseURL: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !firebaseConfig.apiKey.includes("your_api_key")
);

let app = null;
let auth = null;
let db = null;
let rtdb = null;
let firebaseInitError = null;

if (typeof window !== "undefined" && isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    setPersistence(auth, browserLocalPersistence).catch(() => {
      // Fallback to default persistence if storage is restricted
    });
    db = getFirestore(app);
    if (
      firebaseConfig.databaseURL &&
      !firebaseConfig.databaseURL.includes("your_project_id")
    ) {
      try {
        rtdb = getDatabase(app);
      } catch (rtdbErr) {
        console.warn("Firebase Realtime Database init skipped:", rtdbErr);
        rtdb = null;
      }
    }
  } catch (err) {
    firebaseInitError = err?.message || "Failed to initialize Firebase.";
    console.error("Firebase initialization error:", err);
  }
}

export { app, auth, db, rtdb, firebaseInitError };
