"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { subscribeToUserPresence } from "@/lib/presence";
import { subscribeToForegroundMessages } from "@/lib/firebase-messaging";
import { useAuth } from "@/contexts/AuthContext";
import AuthGuard from "@/components/AuthGuard";
import Sidebar from "@/components/Sidebar";
import ChatWindow from "@/components/ChatWindow";
import EmptyChat from "@/components/EmptyChat";
import BrandLogo from "@/components/BrandLogo";
import FirebaseSetupBanner from "@/components/FirebaseSetupBanner";
import MessageNotifications from "@/components/MessageNotifications";
import { useMessageNotifications } from "@/hooks/useMessageNotifications";

function Dashboard() {
  const router = useRouter();
  const { user, profile, logout, isConfigured, initError } = useAuth();

  const [allUsers, setAllUsers] = useState([]);
  const [chats, setChats] = useState([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [presenceMap, setPresenceMap] = useState({});
  const [notificationPrefs, setNotificationPrefs] = useState({
    muted: false,
    inApp: true,
    desktop: true,
  });

  // Load persisted notification preferences
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("simple_chat_notification_prefs");
      if (saved) {
        const parsed = JSON.parse(saved);
        setNotificationPrefs((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleUpdateNotificationPrefs = (partial) => {
    setNotificationPrefs((prev) => {
      const next = { ...prev, ...partial };
      try {
        window.localStorage.setItem(
          "simple_chat_notification_prefs",
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Subscribe to all registered users in Firestore
  useEffect(() => {
    if (!db || !user?.uid) return;

    const unsubscribe = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          uid: d.id,
          ...d.data(),
        }));
        setAllUsers(list);
      },
      () => {}
    );

    return () => unsubscribe();
  }, [user?.uid]);

  // Subscribe to conversations where current user is a participant
  useEffect(() => {
    if (!db || !user?.uid) return;

    setLoadingChats(true);
    const q = query(
      collection(db, "chats"),
      where("participants", "array-contains", user.uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          chatId: d.id,
          ...d.data(),
        }));
        setChats(list);
        setLoadingChats(false);
      },
      () => {
        setLoadingChats(false);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  // Subscribe to RTDB presence for all other known users
  const otherUserIdsKey = useMemo(() => {
    return allUsers
      .filter((u) => u.uid !== user?.uid)
      .map((u) => u.uid)
      .sort()
      .join(",");
  }, [allUsers, user?.uid]);

  useEffect(() => {
    if (!otherUserIdsKey) return;
    const ids = otherUserIdsKey.split(",").filter(Boolean);
    const unsubscribers = ids.map((uid) =>
      subscribeToUserPresence(uid, (status) => {
        setPresenceMap((prev) => ({
          ...prev,
          [uid]: status,
        }));
      })
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [otherUserIdsKey]);

  const selectedUser = useMemo(() => {
    if (!selectedUserId) return null;
    return allUsers.find((u) => u.uid === selectedUserId) || null;
  }, [allUsers, selectedUserId]);

  const { notifications, dismissNotification, dismissForSender, pushExternalNotification } =
    useMessageNotifications({
      currentUser: user,
      chats,
      loadingChats,
      allUsers,
      selectedUserId,
      presenceMap,
      notificationPrefs,
    });

  // Listen for foreground FCM messages via onMessage() and route to existing toast system
  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    let unsubscribe = () => {};

    subscribeToForegroundMessages((payload) => {
      if (!active) return;
      const data = payload?.data || {};
      const notif = payload?.notification || {};
      const senderId = data.senderId || "";
      const text = data.text || notif.body || "";
      if (!senderId || senderId === user.uid || !text) return;

      pushExternalNotification({
        chatId: data.chatId || "",
        messageId: data.messageId || payload?.messageId || "",
        senderId,
        senderName: data.senderName || notif.title || "",
        text,
        timestamp: Date.now(),
      });
    }).then((unsub) => {
      if (active && typeof unsub === "function") {
        unsubscribe = unsub;
      } else if (typeof unsub === "function") {
        unsub();
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.uid, pushExternalNotification]);

  // Open sender's chat when launched via desktop notification URL (?chatWith=<uid>) or SW postMessage
  useEffect(() => {
    if (typeof window === "undefined" || !user?.uid) return;

    const params = new URLSearchParams(window.location.search);
    const chatWith = params.get("chatWith");
    if (chatWith && chatWith !== user.uid) {
      setSelectedUserId(chatWith);
      dismissForSender(chatWith);
      params.delete("chatWith");
      const nextUrl =
        window.location.pathname + (params.toString() ? `?${params.toString()}` : "");
      window.history.replaceState({}, "", nextUrl);
    }

    const handleLocalNotifOpen = (event) => {
      const targetId = event.detail?.senderId;
      if (targetId && targetId !== user.uid) {
        setSelectedUserId(targetId);
        dismissForSender(targetId);
      }
    };
    window.addEventListener("simple-chat:open-chat", handleLocalNotifOpen);

    if (!("serviceWorker" in navigator)) {
      return () => {
        window.removeEventListener("simple-chat:open-chat", handleLocalNotifOpen);
      };
    }
    const handleSwMessage = (event) => {
      if (event.data?.type === "OPEN_CHAT" && event.data?.senderId) {
        const targetId = event.data.senderId;
        if (targetId !== user.uid) {
          setSelectedUserId(targetId);
          dismissForSender(targetId);
        }
      }
    };
    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => {
      window.removeEventListener("simple-chat:open-chat", handleLocalNotifOpen);
      navigator.serviceWorker.removeEventListener("message", handleSwMessage);
    };
  }, [user?.uid, dismissForSender]);

  const handleSelectUser = (targetUser) => {
    if (!targetUser?.uid) return;
    setSelectedUserId(targetUser.uid);
    dismissForSender(targetUser.uid);
  };

  const handleNotificationClick = (notification) => {
    setSelectedUserId(notification.senderId);
    dismissNotification(notification.id);
    dismissForSender(notification.senderId);
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  if (!isConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0f7f4] p-4">
        <div className="w-full max-w-lg rounded-3xl bg-white p-6 sm:p-8 shadow-xl border border-slate-100 space-y-5">
          <div className="flex justify-center">
            <BrandLogo size="lg" showTagline />
          </div>
          <FirebaseSetupBanner errorMessage={initError} />
          <div className="space-y-2 text-sm text-slate-600">
            <p className="font-semibold text-slate-800">Quick setup steps:</p>
            <ol className="list-decimal list-inside space-y-1">
              <li>Create a Firebase project in the Firebase Console.</li>
              <li>Enable Email/Password Authentication, Cloud Firestore, and Realtime Database.</li>
              <li>
                Copy <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">.env.example</code>{" "}
                to <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">.env.local</code>{" "}
                and fill in your Web App keys.
              </li>
              <li>
                Deploy <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">firestore.rules</code>{" "}
                and <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">database.rules.json</code>.
              </li>
              <li>Restart the dev server and refresh this page.</li>
            </ol>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#d1d7db] md:p-3 lg:p-4">
      <div className="mx-auto flex h-full w-full max-w-[1600px] overflow-hidden bg-white md:rounded-2xl md:shadow-xl md:border md:border-slate-200/80">
        {/* Left Sidebar: full width on mobile when no chat selected, fixed width on desktop */}
        <div
          className={`${
            selectedUser ? "hidden md:flex" : "flex"
          } h-full w-full md:w-[360px] lg:w-[390px] shrink-0`}
        >
          <Sidebar
            currentUser={user}
            currentProfile={profile}
            allUsers={allUsers}
            chats={chats}
            selectedUserId={selectedUserId}
            onSelectUser={handleSelectUser}
            onLogout={handleLogout}
            loadingChats={loadingChats}
            presenceMap={presenceMap}
            notificationPrefs={notificationPrefs}
            onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
          />
        </div>

        {/* Right Chat Area: full screen on mobile when chat selected */}
        <div
          className={`${
            selectedUser ? "flex" : "hidden md:flex"
          } h-full min-w-0 flex-1`}
        >
          {selectedUser ? (
            <ChatWindow
              currentUser={user}
              selectedUser={selectedUser}
              otherPresence={presenceMap[selectedUser.uid]}
              onBack={() => setSelectedUserId(null)}
            />
          ) : (
            <EmptyChat />
          )}
        </div>
      </div>

      {/* Real-time incoming message notifications */}
      <MessageNotifications
        notifications={notifications}
        onSelectNotification={handleNotificationClick}
        onDismiss={dismissNotification}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <AuthGuard>
      <Dashboard />
    </AuthGuard>
  );
}
