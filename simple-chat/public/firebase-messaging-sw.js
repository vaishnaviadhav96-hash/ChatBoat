/* eslint-disable no-undef */
// Firebase Cloud Messaging Service Worker for Simple Chat
// Uses Firebase compat CDN scripts because public/ service workers are served
// as static files without bundler transformation.

importScripts(
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js"
);
importScripts(
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js"
);

// Public web app config is passed via registration query parameters by lib/firebase-messaging.js
// so no keys are hardcoded in this file and no private credentials are ever included.
const swUrl = new URL(self.location.href);
const firebaseConfig = {
  apiKey: swUrl.searchParams.get("apiKey") || "",
  authDomain: swUrl.searchParams.get("authDomain") || "",
  projectId: swUrl.searchParams.get("projectId") || "",
  storageBucket: swUrl.searchParams.get("storageBucket") || "",
  messagingSenderId: swUrl.searchParams.get("messagingSenderId") || "",
  appId: swUrl.searchParams.get("appId") || "",
};

const hasConfig = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

if (hasConfig) {
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    // Avoid duplicate notifications: Firebase automatically displays notification payloads.
    if (payload?.notification) {
      return;
    }

    const data = payload?.data || {};
    const title = data.senderName || data.title || "Simple Chat";
    const body = data.text || data.body || "New message";
    const chatId = data.chatId || "";
    const messageId = data.messageId || "";
    const senderId = data.senderId || "";
    const link = data.link || (senderId ? `/?chatWith=${encodeURIComponent(senderId)}` : "/");
    const tag = chatId && messageId ? `${chatId}:${messageId}` : `simple-chat-${Date.now()}`;

    self.registration.showNotification(title, {
      body,
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      tag,
      renotify: false,
      data: {
        chatId,
        messageId,
        senderId,
        link,
      },
    });
  });
}

// Handle clicks on desktop notifications (both FCM-displayed and data-only notifications)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification?.data || {};
  const fcmLink = data?.FCM_MSG?.fcmOptions?.link || data?.FCM_MSG?.data?.link;
  const senderId = data?.senderId || data?.FCM_MSG?.data?.senderId || "";
  const targetPath =
    data.link ||
    fcmLink ||
    (senderId ? `/?chatWith=${encodeURIComponent(senderId)}` : "/");

  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            client.postMessage({
              type: "OPEN_CHAT",
              senderId,
              chatId: data.chatId || data?.FCM_MSG?.data?.chatId || "",
              link: targetUrl,
            });
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
