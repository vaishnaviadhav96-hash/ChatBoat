"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toDate } from "@/lib/chat";

const MAX_VISIBLE = 3;
const AUTO_HIDE_MS = 5000;

/**
 * Listens in real time to incoming Firestore messages across all chats the
 * current user participates in and produces toast notifications.
 *
 * - Never notifies about the sender's own messages (`receiverId === currentUser.uid`).
 * - Prevents duplicate and old-message notifications on login/refresh.
 * - Auto-dismisses notifications after 5 seconds and keeps at most 3 visible.
 * - Cleans up all Firestore listeners and timers on logout/unmount.
 */
export function useMessageNotifications({
  currentUser,
  chats,
  loadingChats,
  allUsers,
  selectedUserId,
  presenceMap,
  notificationPrefs,
}) {
  const [notifications, setNotifications] = useState([]);

  const allUsersRef = useRef(allUsers);
  const selectedUserIdRef = useRef(selectedUserId);
  const presenceMapRef = useRef(presenceMap);
  const prefsRef = useRef(notificationPrefs || { muted: false, inApp: true, desktop: true });

  const listenersRef = useRef(new Map());
  const seenIdsRef = useRef(new Set());
  const timersRef = useRef(new Map());
  const initialChatIdsRef = useRef(null);
  const sessionStartMsRef = useRef(0);
  const activeUidRef = useRef(null);

  useEffect(() => {
    allUsersRef.current = allUsers;
  }, [allUsers]);

  useEffect(() => {
    selectedUserIdRef.current = selectedUserId;
  }, [selectedUserId]);

  useEffect(() => {
    presenceMapRef.current = presenceMap;
  }, [presenceMap]);

  useEffect(() => {
    prefsRef.current = notificationPrefs || { muted: false, inApp: true, desktop: true };
  }, [notificationPrefs]);

  const dismissNotification = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const dismissForSender = useCallback((senderId) => {
    if (!senderId) return;
    setNotifications((prev) => {
      const remaining = [];
      prev.forEach((item) => {
        if (item.senderId === senderId) {
          const timer = timersRef.current.get(item.id);
          if (timer) {
            clearTimeout(timer);
            timersRef.current.delete(item.id);
          }
        } else {
          remaining.push(item);
        }
      });
      return remaining;
    });
  }, []);

  const cleanupAll = useCallback(() => {
    listenersRef.current.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // Ignore cleanup errors
      }
    });
    listenersRef.current.clear();

    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();

    seenIdsRef.current.clear();
    initialChatIdsRef.current = null;
    sessionStartMsRef.current = 0;
    setNotifications([]);
  }, []);

  // Reset state cleanly when user logs out or changes
  useEffect(() => {
    const uid = currentUser?.uid || null;
    if (activeUidRef.current !== uid) {
      cleanupAll();
      activeUidRef.current = uid;
      if (uid) {
        sessionStartMsRef.current = Date.now();
      }
    }

    return () => {
      if (!uid) {
        cleanupAll();
      }
    };
  }, [currentUser?.uid, cleanupAll]);

  // Final cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAll();
    };
  }, [cleanupAll]);

  const pushNotification = useCallback(
    (payload) => {
      const prefs = prefsRef.current || { muted: false, inApp: true, desktop: true };
      if (prefs.muted) return;

      if (prefs.inApp !== false) {
        setNotifications((prev) => {
          if (prev.some((n) => n.id === payload.id)) {
            return prev;
          }
          const next = [...prev, payload];
          // Keep only the latest MAX_VISIBLE notifications and clear timers of evicted ones
          while (next.length > MAX_VISIBLE) {
            const evicted = next.shift();
            if (evicted) {
              const evictedTimer = timersRef.current.get(evicted.id);
              if (evictedTimer) {
                clearTimeout(evictedTimer);
                timersRef.current.delete(evicted.id);
              }
            }
          }
          return next;
        });

        const timeoutId = setTimeout(() => {
          dismissNotification(payload.id);
        }, AUTO_HIDE_MS);
        timersRef.current.set(payload.id, timeoutId);
      }

      // Show a native browser notification when the tab is hidden/minimized OR
      // when the browser window does not have focus (e.g., user switched to another window).
      // Reusing `tag` ensures the browser deduplicates it if an FCM push arrives.
      const isWindowAway =
        typeof document !== "undefined" && (document.hidden || !document.hasFocus());

      if (
        prefs.desktop !== false &&
        typeof window !== "undefined" &&
        isWindowAway &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        const showNative = () => {
          const title = payload.senderName || "Simple Chat";
          const options = {
            body: payload.text,
            icon: "/favicon.ico",
            tag: payload.id,
          };
          try {
            const browserNotif = new Notification(title, options);
            browserNotif.onclick = () => {
              window.focus();
              window.dispatchEvent(
                new CustomEvent("simple-chat:open-chat", {
                  detail: { senderId: payload.senderId },
                })
              );
              browserNotif.close();
            };
          } catch {
            if ("serviceWorker" in navigator) {
              navigator.serviceWorker.ready
                .then((reg) =>
                  reg.showNotification(title, {
                    ...options,
                    data: {
                      senderId: payload.senderId,
                      chatId: payload.chatId,
                      link: payload.senderId
                        ? `/?chatWith=${encodeURIComponent(payload.senderId)}`
                        : "/",
                    },
                  })
                )
                .catch(() => {});
            }
          }
        };
        showNative();
      }
    },
    [dismissNotification]
  );

  // Manage per-chat Firestore onSnapshot listeners
  useEffect(() => {
    const currentUid = currentUser?.uid;
    if (!db || !currentUid || loadingChats) return;

    // Record the set of chats that already existed when the user logged in/refreshed
    if (initialChatIdsRef.current === null) {
      initialChatIdsRef.current = new Set(chats.map((c) => c.chatId));
    }

    const activeChatIds = new Set(chats.map((c) => c.chatId));

    // Unsubscribe from chats that are no longer present
    listenersRef.current.forEach((unsub, chatId) => {
      if (!activeChatIds.has(chatId)) {
        try {
          unsub();
        } catch {
          // Ignore cleanup errors
        }
        listenersRef.current.delete(chatId);
      }
    });

    // Subscribe to each chat's messages subcollection
    chats.forEach((chat) => {
      const chatId = chat.chatId;
      if (!chatId || listenersRef.current.has(chatId)) return;

      const isPreExistingChat = initialChatIdsRef.current.has(chatId);
      let isFirstSnapshot = true;

      const q = query(
        collection(db, "chats", chatId, "messages"),
        orderBy("timestamp", "asc")
      );

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          snapshot.docChanges().forEach((change) => {
            if (change.type !== "added") return;

            const msgId = change.doc.id;
            const seenKey = `${chatId}:${msgId}`;
            if (seenIdsRef.current.has(seenKey)) return;

            const data = change.doc.data();
            seenIdsRef.current.add(seenKey);

            // On initial load of an existing chat, mark historical messages as seen only
            if (isFirstSnapshot && isPreExistingChat) {
              return;
            }

            // Strictly notify only the intended receiver, never the sender
            if (data.receiverId !== currentUid) return;
            if (data.senderId === currentUid) return;
            if (data.deletedForEveryone) return;
            if (!data.text || !data.text.trim()) return;

            // Extra guard on first snapshot of a newly created chat to skip any stale messages
            if (isFirstSnapshot && !isPreExistingChat) {
              const msgDate = toDate(data.timestamp);
              if (msgDate && msgDate.getTime() < sessionStartMsRef.current - 5000) {
                return;
              }
            }

            // Skip notification only if the user is actively looking at this sender's chat
            const isWindowAway =
              typeof document !== "undefined" && (document.hidden || !document.hasFocus());
            if (!isWindowAway && selectedUserIdRef.current === data.senderId) return;

            const sender = allUsersRef.current.find((u) => u.uid === data.senderId);
            const rtdbStatus = presenceMapRef.current?.[data.senderId];
            const isOnline =
              rtdbStatus !== undefined && rtdbStatus !== null
                ? rtdbStatus.isOnline
                : Boolean(sender?.isOnline);

            pushNotification({
              id: seenKey,
              chatId,
              senderId: data.senderId,
              senderName: sender?.name || sender?.email || "New message",
              senderEmail: sender?.email || "",
              senderPhotoURL: sender?.photoURL || "",
              senderIsOnline: isOnline,
              text: data.text,
              timestamp: data.timestamp || Date.now(),
            });
          });

          isFirstSnapshot = false;
        },
        () => {
          // Ignore transient listener errors; chat UI displays errors separately
        }
      );

      listenersRef.current.set(chatId, unsubscribe);
    });
  }, [currentUser?.uid, chats, loadingChats, pushNotification]);

  const pushExternalNotification = useCallback(
    ({ chatId, messageId, senderId, senderName, text, timestamp }) => {
      const currentUid = currentUser?.uid;
      if (!currentUid || !senderId || !text || !text.trim()) return;
      if (senderId === currentUid) return;
      const isWindowAway =
        typeof document !== "undefined" && (document.hidden || !document.hasFocus());
      if (!isWindowAway && selectedUserIdRef.current === senderId) return;

      const dedupeKey = chatId && messageId ? `${chatId}:${messageId}` : `fcm:${senderId}:${text}`;
      if (seenIdsRef.current.has(dedupeKey)) return;
      seenIdsRef.current.add(dedupeKey);

      const sender = allUsersRef.current.find((u) => u.uid === senderId);
      const rtdbStatus = presenceMapRef.current?.[senderId];
      const isOnline =
        rtdbStatus !== undefined && rtdbStatus !== null
          ? rtdbStatus.isOnline
          : Boolean(sender?.isOnline);

      pushNotification({
        id: dedupeKey,
        chatId: chatId || "",
        senderId,
        senderName: senderName || sender?.name || sender?.email || "New message",
        senderEmail: sender?.email || "",
        senderPhotoURL: sender?.photoURL || "",
        senderIsOnline: isOnline,
        text,
        timestamp: timestamp || Date.now(),
      });
    },
    [currentUser?.uid, pushNotification]
  );

  return {
    notifications,
    dismissNotification,
    dismissForSender,
    pushExternalNotification,
  };
}
