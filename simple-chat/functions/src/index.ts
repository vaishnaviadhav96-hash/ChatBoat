import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getMessaging, type Message } from "firebase-admin/messaging";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as logger from "firebase-functions/logger";

// Uses the Cloud Function's default service identity — never embed service account keys.
initializeApp();

const db = getFirestore();
const messaging = getMessaging();

const DEFAULT_APP_URL = "https://simple-chat-tau-tawny.vercel.app";

const INVALID_FID_ERROR_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
  "messaging/unregistered",
]);

function truncatePreview(text: string, maxLength = 120): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

function getAppBaseUrl(): string {
  const configured = (process.env.APP_URL || DEFAULT_APP_URL).trim();
  return configured.replace(/\/+$/, "");
}

export const sendMessagePushNotification = onDocumentCreated(
  "chats/{chatId}/messages/{messageId}",
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const { chatId, messageId } = event.params;
    const messageData = snapshot.data();
    if (!messageData) return;

    const senderId = typeof messageData.senderId === "string" ? messageData.senderId : "";
    const receiverId = typeof messageData.receiverId === "string" ? messageData.receiverId : "";
    const text = typeof messageData.text === "string" ? messageData.text.trim() : "";
    const deletedForEveryone = Boolean(messageData.deletedForEveryone);

    // 1. Validate message payload and ignore invalid or self-messages
    if (!senderId || !receiverId || !text || deletedForEveryone || senderId === receiverId) {
      return;
    }

    // 2. Verify chat exists and both users are participants
    const chatSnap = await db.collection("chats").doc(chatId).get();
    if (!chatSnap.exists) {
      logger.warn("Skipping push: chat document missing", { chatId, messageId });
      return;
    }
    const participants = Array.isArray(chatSnap.data()?.participants)
      ? (chatSnap.data()?.participants as string[])
      : [];
    if (!participants.includes(senderId) || !participants.includes(receiverId)) {
      logger.warn("Skipping push: sender or receiver not in participants", {
        chatId,
        messageId,
        senderId,
        receiverId,
      });
      return;
    }

    // 3. Idempotency guard to handle duplicate event deliveries safely
    const dedupeRef = db.collection("notificationEvents").doc(`${chatId}_${messageId}`);
    const shouldProcess = await db.runTransaction(async (tx) => {
      const existing = await tx.get(dedupeRef);
      if (existing.exists) {
        return false;
      }
      tx.set(dedupeRef, {
        chatId,
        messageId,
        senderId,
        receiverId,
        createdAt: FieldValue.serverTimestamp(),
      });
      return true;
    });

    if (!shouldProcess) {
      logger.info("Skipping duplicate push event", { chatId, messageId });
      return;
    }

    // 4. Load receiver's registered FIDs and sender's display name
    const [receiverSnap, senderSnap] = await Promise.all([
      db.collection("users").doc(receiverId).get(),
      db.collection("users").doc(senderId).get(),
    ]);

    if (!receiverSnap.exists) {
      return;
    }

    const rawFids = receiverSnap.data()?.fcmInstallationIds;
    const fids = Array.isArray(rawFids)
      ? Array.from(
          new Set(
            rawFids.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
          )
        )
      : [];

    if (fids.length === 0) {
      return;
    }

    const senderData = senderSnap.data();
    const senderName =
      (typeof senderData?.name === "string" && senderData.name.trim()) ||
      (typeof senderData?.email === "string" && senderData.email.trim()) ||
      "New message";

    const preview = truncatePreview(text);
    const link = `${getAppBaseUrl()}/?chatWith=${encodeURIComponent(senderId)}`;
    const tag = `${chatId}:${messageId}`;

    // 5. Send notification to each FID using the current FID target field
    const invalidFids: string[] = [];

    await Promise.all(
      fids.map(async (fid) => {
        // NOTE: firebase-admin type defs may lag behind the new FID target field;
        // cast through unknown only for the `fid` field per FCM FID migration API.
        const payload = {
          fid,
          notification: {
            title: senderName,
            body: preview,
          },
          data: {
            chatId,
            messageId,
            senderId,
            senderName,
            text: preview,
            link,
          },
          webpush: {
            notification: {
              title: senderName,
              body: preview,
              icon: "/favicon.ico",
              tag,
            },
            fcmOptions: {
              link,
            },
          },
        } as unknown as Message;

        try {
          await messaging.send(payload);
        } catch (err: unknown) {
          const code =
            typeof err === "object" && err !== null && "code" in err
              ? String((err as { code?: unknown }).code || "")
              : "";
          logger.error("Failed to send push notification to FID", {
            chatId,
            messageId,
            receiverId,
            code,
          });
          if (INVALID_FID_ERROR_CODES.has(code)) {
            invalidFids.push(fid);
          }
        }
      })
    );

    // 6. Remove invalid/unregistered FIDs from the receiver's user document
    if (invalidFids.length > 0) {
      await db
        .collection("users")
        .doc(receiverId)
        .update({
          fcmInstallationIds: FieldValue.arrayRemove(...invalidFids),
        });
      logger.info("Removed invalid FIDs from user document", {
        receiverId,
        removedCount: invalidFids.length,
      });
    }
  }
);
