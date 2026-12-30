"use client";

import {
  getMessaging,
  isSupported,
  register,
  onRegistered,
  onMessage,
} from "firebase/messaging";
import { arrayUnion, doc, setDoc } from "firebase/firestore";
import { app, db, isFirebaseConfigured } from "./firebase";

const cleanEnv = (value) => (typeof value === "string" ? value.trim() : "");

function getPublicFirebaseConfig() {
  return {
    apiKey: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
    authDomain: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
    projectId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
    storageBucket: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID),
    appId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
  };
}

function getVapidKey() {
  return cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY);
}

let messagingInstance = null;

export async function isMessagingSupported() {
  if (typeof window === "undefined") return false;
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    return false;
  }
  if (!isFirebaseConfigured || !app) return false;
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

async function getMessagingClient() {
  if (messagingInstance) return messagingInstance;
  const supported = await isMessagingSupported();
  if (!supported) return null;
  messagingInstance = getMessaging(app);
  return messagingInstance;
}

export function getNotificationPermissionState() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

/**
 * Registers /firebase-messaging-sw.js at the root URL, passing public web app config
 * as query params so the static service worker never hardcodes keys.
 */
export async function registerMessagingServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("Service workers are not supported in this browser.");
  }

  const config = getPublicFirebaseConfig();
  const params = new URLSearchParams(config).toString();
  const swUrl = `/firebase-messaging-sw.js?${params}`;

  const registration = await navigator.serviceWorker.register(swUrl, {
    scope: "/",
  });
  await navigator.serviceWorker.ready;
  return registration;
}

/**
 * Requests notification permission (call ONLY from a user button click),
 * registers the browser with FCM via the Firebase Installation ID (FID) API,
 * and saves the resulting FID to users/{uid}.fcmInstallationIds using arrayUnion().
 */
export async function enableDesktopNotifications(uid) {
  if (!uid) {
    throw new Error("You must be signed in to enable desktop notifications.");
  }
  if (!db) {
    throw new Error("Firebase Firestore is not initialized.");
  }

  const supported = await isMessagingSupported();
  if (!supported) {
    throw new Error("Push notifications are not supported in this browser.");
  }

  const vapidKey = getVapidKey();
  if (!vapidKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_FIREBASE_VAPID_KEY. Add it to .env.local (or Vercel) and redeploy."
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked. Enable them in your browser site settings."
        : "Notification permission was dismissed."
    );
  }

  const serviceWorkerRegistration = await registerMessagingServiceWorker();
  const messaging = await getMessagingClient();
  if (!messaging) {
    throw new Error("Firebase Messaging could not be initialized.");
  }

  // Subscribe to onRegistered BEFORE calling register() so we never miss the FID callback.
  const fid = await new Promise((resolve, reject) => {
    let settled = false;
    let unsubscribe = () => {};

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        unsubscribe();
        reject(
          new Error(
            "Timed out waiting for Firebase Installation ID registration. Please try again."
          )
        );
      }
    }, 15000);

    unsubscribe = onRegistered(messaging, (installationId) => {
      if (!settled && installationId) {
        settled = true;
        clearTimeout(timer);
        unsubscribe();
        resolve(installationId);
      }
    });

    register(messaging, {
      vapidKey,
      serviceWorkerRegistration,
    }).catch((err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        unsubscribe();
        reject(err);
      }
    });
  });

  await setDoc(
    doc(db, "users", uid),
    {
      fcmInstallationIds: arrayUnion(fid),
    },
    { merge: true }
  );

  return fid;
}

/**
 * Listens for foreground Firebase Cloud Messaging payloads using onMessage().
 * Returns a Promise resolving to an unsubscribe function.
 */
export async function subscribeToForegroundMessages(handler) {
  const messaging = await getMessagingClient();
  if (!messaging) return () => {};
  return onMessage(messaging, handler);
}
