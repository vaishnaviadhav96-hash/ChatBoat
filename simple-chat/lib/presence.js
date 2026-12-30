import {
  ref,
  onValue,
  onDisconnect,
  set,
  serverTimestamp as rtdbServerTimestamp,
} from "firebase/database";
import {
  doc,
  updateDoc,
  serverTimestamp as fsServerTimestamp,
} from "firebase/firestore";
import { db, rtdb } from "./firebase";

/**
 * Sets up real-time online/offline presence using Firebase Realtime Database
 * `.info/connected` + `onDisconnect`, and mirrors status into Firestore `users/{uid}`.
 * Falls back to Firestore-only online/offline updates if RTDB is not configured.
 * Returns a cleanup function that marks the user offline and detaches listeners.
 */
export function setupPresence(uid) {
  if (!uid || !db) return () => {};

  const userDocRef = doc(db, "users", uid);

  const setFirestoreStatus = async (isOnline) => {
    try {
      await updateDoc(userDocRef, {
        isOnline,
        lastSeen: fsServerTimestamp(),
      });
    } catch {
      // User doc may not exist yet during first milliseconds of signup
    }
  };

  let unsubscribeConnected = null;
  let visibilityHandler = null;
  let beforeUnloadHandler = null;

  if (rtdb) {
    const connectedRef = ref(rtdb, ".info/connected");
    const userStatusRef = ref(rtdb, `status/${uid}`);

    unsubscribeConnected = onValue(connectedRef, (snapshot) => {
      if (snapshot.val() === false) {
        return;
      }

      onDisconnect(userStatusRef)
        .set({
          state: "offline",
          lastChanged: rtdbServerTimestamp(),
        })
        .then(() => {
          set(userStatusRef, {
            state: "online",
            lastChanged: rtdbServerTimestamp(),
          });
          setFirestoreStatus(true);
        })
        .catch(() => {
          setFirestoreStatus(true);
        });
    });

    visibilityHandler = () => {
      if (document.visibilityState === "hidden") {
        set(userStatusRef, {
          state: "offline",
          lastChanged: rtdbServerTimestamp(),
        }).catch(() => {});
        setFirestoreStatus(false);
      } else {
        set(userStatusRef, {
          state: "online",
          lastChanged: rtdbServerTimestamp(),
        }).catch(() => {});
        setFirestoreStatus(true);
      }
    };

    beforeUnloadHandler = () => {
      set(userStatusRef, {
        state: "offline",
        lastChanged: rtdbServerTimestamp(),
      }).catch(() => {});
      setFirestoreStatus(false);
    };
  } else {
    setFirestoreStatus(true);
    visibilityHandler = () => {
      setFirestoreStatus(document.visibilityState === "visible");
    };
    beforeUnloadHandler = () => {
      setFirestoreStatus(false);
    };
  }

  document.addEventListener("visibilitychange", visibilityHandler);
  window.addEventListener("beforeunload", beforeUnloadHandler);

  return () => {
    if (unsubscribeConnected) unsubscribeConnected();
    if (visibilityHandler) {
      document.removeEventListener("visibilitychange", visibilityHandler);
    }
    if (beforeUnloadHandler) {
      window.removeEventListener("beforeunload", beforeUnloadHandler);
    }
  };
}

/**
 * Explicitly marks a user offline (used during logout).
 */
export async function markUserOffline(uid) {
  if (!uid) return;
  try {
    if (rtdb) {
      await set(ref(rtdb, `status/${uid}`), {
        state: "offline",
        lastChanged: rtdbServerTimestamp(),
      });
    }
  } catch {
    // Ignore RTDB errors on sign-out
  }
  try {
    if (db) {
      await updateDoc(doc(db, "users", uid), {
        isOnline: false,
        lastSeen: fsServerTimestamp(),
      });
    }
  } catch {
    // Ignore Firestore errors on sign-out
  }
}

/**
 * Subscribes to a single user's RTDB presence status.
 * Returns unsubscribe function.
 */
export function subscribeToUserPresence(uid, callback) {
  if (!uid || !rtdb) {
    callback(null);
    return () => {};
  }

  const userStatusRef = ref(rtdb, `status/${uid}`);
  return onValue(
    userStatusRef,
    (snapshot) => {
      const val = snapshot.val();
      if (!val) {
        callback(null);
        return;
      }
      callback({
        isOnline: val.state === "online",
        lastChanged: val.lastChanged || null,
      });
    },
    () => callback(null)
  );
}
