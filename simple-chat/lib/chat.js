import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  arrayUnion,
  increment,
  writeBatch,
  deleteField,
} from "firebase/firestore";
import { db } from "./firebase";

/**
 * Deterministic private chat ID for two users.
 * Always produces the same chatId regardless of argument order.
 */
export function getChatId(uid1, uid2) {
  if (!uid1 || !uid2) return "";
  return [uid1, uid2].sort().join("_");
}

/**
 * Ensures the chat document exists in Firestore for two participants.
 */
export async function ensureChat(currentUserId, otherUserId) {
  if (!db || !currentUserId || !otherUserId) {
    throw new Error("Firebase is not initialized or user IDs are missing.");
  }

  const chatId = getChatId(currentUserId, otherUserId);
  const chatRef = doc(db, "chats", chatId);
  const snapshot = await getDoc(chatRef);

  if (!snapshot.exists()) {
    await setDoc(chatRef, {
      chatId,
      participants: [currentUserId, otherUserId].sort(),
      lastMessage: "",
      lastMessageSenderId: "",
      lastMessageTime: null,
      unreadCount: {
        [currentUserId]: 0,
        [otherUserId]: 0,
      },
      typing: {},
      createdAt: serverTimestamp(),
    });
  }

  return chatId;
}

/**
 * Sends a text message inside chats/{chatId}/messages and updates the parent chat document.
 */
export async function sendMessage({ chatId, senderId, receiverId, text }) {
  if (!db) throw new Error("Firebase is not configured.");
  const trimmed = text.trim();
  if (!trimmed) return null;

  const chatRef = doc(db, "chats", chatId);
  const messagesRef = collection(db, "chats", chatId, "messages");

  const msgDoc = await addDoc(messagesRef, {
    senderId,
    receiverId,
    text: trimmed,
    timestamp: serverTimestamp(),
    status: "sent",
    readAt: null,
    deletedFor: [],
    deletedForEveryone: false,
  });

  // Save messageId inside the document for convenience
  await updateDoc(msgDoc, {
    messageId: msgDoc.id,
  });

  // Ensure chat metadata stays in sync (updateDoc works on existing chats)
  await setDoc(
    chatRef,
    {
      chatId,
      participants: [senderId, receiverId].sort(),
      lastMessage: trimmed,
      lastMessageSenderId: senderId,
      lastMessageStatus: "sent",
      lastMessageDeleted: false,
      lastMessageTime: serverTimestamp(),
      unreadCount: {
        [receiverId]: increment(1),
      },
      typing: {
        [senderId]: false,
      },
    },
    { merge: true }
  );

  return msgDoc.id;
}

/**
 * Marks unread incoming messages as read and resets current user's unread count.
 */
export async function markMessagesAsRead({ chatId, currentUserId, unreadMessageIds }) {
  if (!db || !chatId || !currentUserId) return;

  const chatRef = doc(db, "chats", chatId);

  if (unreadMessageIds && unreadMessageIds.length > 0) {
    const batch = writeBatch(db);
    unreadMessageIds.forEach((msgId) => {
      const msgRef = doc(db, "chats", chatId, "messages", msgId);
      batch.update(msgRef, {
        status: "read",
        readAt: serverTimestamp(),
      });
    });
    batch.set(
      chatRef,
      {
        lastMessageStatus: "read",
        unreadCount: {
          [currentUserId]: 0,
        },
      },
      { merge: true }
    );
    await batch.commit();
  } else {
    await setDoc(
      chatRef,
      {
        unreadCount: {
          [currentUserId]: 0,
        },
      },
      { merge: true }
    );
  }
}

/**
 * Deletes a message only for the current user by adding their UID to `deletedFor`.
 */
export async function deleteMessageForMe({ chatId, messageId, userId }) {
  if (!db || !chatId || !messageId || !userId) return;
  const msgRef = doc(db, "chats", chatId, "messages", messageId);
  await updateDoc(msgRef, {
    deletedFor: arrayUnion(userId),
  });
}

/**
 * Marks a message as deleted for everyone (allowed only for the sender via rules & UI).
 */
export async function deleteMessageForEveryone({ chatId, messageId, isLastMessage }) {
  if (!db || !chatId || !messageId) return;
  const msgRef = doc(db, "chats", chatId, "messages", messageId);
  await updateDoc(msgRef, {
    text: "",
    deletedForEveryone: true,
    deletedAt: serverTimestamp(),
  });

  if (isLastMessage) {
    await setDoc(
      doc(db, "chats", chatId),
      {
        lastMessage: "This message was deleted",
        lastMessageDeleted: true,
      },
      { merge: true }
    );
  }
}

/**
 * Updates disappearing messages duration (in seconds, 0 = Off) for a chat.
 */
export async function setDisappearingMessages({ chatId, durationSeconds }) {
  if (!db || !chatId) return;
  const chatRef = doc(db, "chats", chatId);
  await updateDoc(chatRef, {
    disappearingDuration: durationSeconds || 0,
  });
}

/**
 * Clears all messages in a chat for the current user only using batched updates.
 */
export async function clearChatForMe({ chatId, userId, messageIds }) {
  if (!db || !chatId || !userId || !Array.isArray(messageIds) || messageIds.length === 0) {
    return;
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < messageIds.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    messageIds.slice(i, i + CHUNK_SIZE).forEach((msgId) => {
      const msgRef = doc(db, "chats", chatId, "messages", msgId);
      batch.update(msgRef, {
        deletedFor: arrayUnion(userId),
      });
    });
    await batch.commit();
  }
}

/**
 * Updates typing indicator status for a user in a chat.
 */
export async function setTypingStatus({ chatId, userId, isTyping }) {
  if (!db || !chatId || !userId) return;
  try {
    const chatRef = doc(db, "chats", chatId);
    await updateDoc(chatRef, {
      [`typing.${userId}`]: isTyping ? true : deleteField(),
    });
  } catch {
    // Ignore transient errors if chat isn't created yet
  }
}

/**
 * Converts a Firestore Timestamp, number, or Date to a JS Date.
 */
export function toDate(ts) {
  if (!ts) return null;
  if (typeof ts.toDate === "function") return ts.toDate();
  if (typeof ts === "number") return new Date(ts);
  if (ts instanceof Date) return ts;
  if (ts.seconds) return new Date(ts.seconds * 1000);
  return null;
}

/**
 * Formats message bubble timestamp (e.g., "10:42 AM").
 */
export function formatMessageTime(ts) {
  const d = toDate(ts);
  if (!d) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Formats conversation list timestamp (e.g., "10:42 AM", "Yesterday", "12/28/26").
 */
export function formatChatListTime(ts) {
  const d = toDate(ts);
  if (!d) return "";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today - target) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  if (diffDays === 1) {
    return "Yesterday";
  }
  if (diffDays < 7) {
    return d.toLocaleDateString([], { weekday: "short" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

/**
 * Formats date divider label inside chat window.
 */
export function formatDateDivider(ts) {
  const d = toDate(ts);
  if (!d) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today - target) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

/**
 * Formats online/offline last seen string.
 */
export function formatLastSeen(ts, isOnline) {
  if (isOnline) return "Online";
  const d = toDate(ts);
  if (!d) return "Offline";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today - target) / (1000 * 60 * 60 * 24));
  const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (diffDays === 0) return `Last seen today at ${timeStr}`;
  if (diffDays === 1) return `Last seen yesterday at ${timeStr}`;
  return `Last seen ${d.toLocaleDateString([], { month: "short", day: "numeric" })} at ${timeStr}`;
}
