"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import {
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { ref, remove } from "firebase/database";
import { auth, db, rtdb, isFirebaseConfigured, firebaseInitError } from "@/lib/firebase";
import { setupPresence, markUserOffline } from "@/lib/presence";

const AuthContext = createContext({
  user: null,
  profile: null,
  loading: true,
  isConfigured: false,
  register: async () => {},
  login: async () => {},
  logout: async () => {},
  updateUserName: async () => {},
  updateUserPhoto: async () => {},
  deleteAccount: async () => {},
});

export function getAuthErrorMessage(error) {
  const code = error?.code || "";
  switch (code) {
    case "auth/email-already-in-use":
      return "An account with this email already exists. Please log in instead.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password must be at least 6 characters long.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Invalid email or password. Please check your credentials and try again.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Please check your internet connection.";
    case "auth/operation-not-allowed":
      return "Email/Password sign-in is not enabled in Firebase Authentication.";
    default:
      return error?.message || "Something went wrong. Please try again.";
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setLoading(false);
      return;
    }

    let unsubscribeProfile = null;
    let cleanupPresence = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
      if (cleanupPresence) {
        cleanupPresence();
        cleanupPresence = null;
      }

      if (firebaseUser) {
        setUser(firebaseUser);
        const userRef = doc(db, "users", firebaseUser.uid);

        // Listen to current user's Firestore profile
        unsubscribeProfile = onSnapshot(
          userRef,
          (snapshot) => {
            if (snapshot.exists()) {
              setProfile(snapshot.data());
            } else {
              setProfile({
                uid: firebaseUser.uid,
                name: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "User",
                email: firebaseUser.email || "",
                photoURL: firebaseUser.photoURL || "",
                isOnline: true,
              });
            }
            setLoading(false);
          },
          () => {
            setLoading(false);
          }
        );

        // Start real-time presence tracking
        cleanupPresence = setupPresence(firebaseUser.uid);
      } else {
        setUser(null);
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
      if (cleanupPresence) cleanupPresence();
    };
  }, []);

  const register = async ({ name, email, password }) => {
    if (!isFirebaseConfigured || !auth || !db) {
      throw new Error(
        "Firebase is not configured yet. Please add your credentials to .env.local."
      );
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const firebaseUser = credential.user;

    await updateProfile(firebaseUser, {
      displayName: cleanName,
    });

    const userDocData = {
      uid: firebaseUser.uid,
      name: cleanName,
      nameLower: cleanName.toLowerCase(),
      email: cleanEmail,
      photoURL: firebaseUser.photoURL || "",
      isOnline: true,
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
    };

    await setDoc(doc(db, "users", firebaseUser.uid), userDocData);
    setProfile(userDocData);

    return firebaseUser;
  };

  const login = async ({ email, password }) => {
    if (!isFirebaseConfigured || !auth || !db) {
      throw new Error(
        "Firebase is not configured yet. Please add your credentials to .env.local."
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const firebaseUser = credential.user;

    // Ensure profile doc exists in Firestore
    const userRef = doc(db, "users", firebaseUser.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: firebaseUser.uid,
        name: firebaseUser.displayName || cleanEmail.split("@")[0],
        nameLower: (firebaseUser.displayName || cleanEmail.split("@")[0]).toLowerCase(),
        email: cleanEmail,
        photoURL: firebaseUser.photoURL || "",
        isOnline: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        isOnline: true,
        lastSeen: serverTimestamp(),
      });
    }

    return firebaseUser;
  };

  const logout = async () => {
    if (!auth) return;
    const currentUid = auth.currentUser?.uid;
    if (currentUid) {
      await markUserOffline(currentUid);
    }
    await signOut(auth);
  };

  const updateUserName = async (newName) => {
    if (!auth?.currentUser || !db) return;
    const trimmed = newName.trim();
    if (!trimmed) return;
    await updateProfile(auth.currentUser, { displayName: trimmed });
    await updateDoc(doc(db, "users", auth.currentUser.uid), {
      name: trimmed,
      nameLower: trimmed.toLowerCase(),
    });
  };

  const updateUserPhoto = async (photoURL) => {
    if (!auth?.currentUser || !db) {
      throw new Error("You must be signed in to update your profile picture.");
    }
    await updateDoc(doc(db, "users", auth.currentUser.uid), {
      photoURL: photoURL || "",
    });
  };

  const deleteAccount = async (password) => {
    if (!auth?.currentUser || !db) {
      throw new Error("You must be signed in to delete your profile.");
    }
    const currentUser = auth.currentUser;
    const uid = currentUser.uid;

    // Re-authenticate first if the user supplied their password
    if (password && currentUser.email) {
      const credential = EmailAuthProvider.credential(currentUser.email, password);
      await reauthenticateWithCredential(currentUser, credential);
    }

    // Delete Auth user first so if requires-recent-login is thrown we don't wipe their profile early
    // Wait: Firestore delete must run while still signed in!
    // Check recent login safely by removing Auth only after verifying rules or re-auth.
    try {
      await deleteDoc(doc(db, "users", uid));
    } catch (err) {
      if (err?.code === "permission-denied") {
        throw new Error(
          "Firestore blocked profile deletion. Publish the updated firestore.rules (allow delete: if isOwner(userId)) in Firebase Console and try again."
        );
      }
      throw err;
    }

    if (rtdb) {
      try {
        await remove(ref(rtdb, `status/${uid}`));
      } catch {
        // Ignore RTDB cleanup failure
      }
    }

    await deleteUser(currentUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isConfigured: isFirebaseConfigured && !firebaseInitError,
        initError: firebaseInitError,
        register,
        login,
        logout,
        updateUserName,
        updateUserPhoto,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
