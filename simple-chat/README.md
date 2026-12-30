# Simple Chat

A modern, responsive, WhatsApp-inspired **real-time two-way private messaging** web application built with **Next.js (App Router)**, **Tailwind CSS**, **Firebase Authentication**, **Cloud Firestore**, **Firebase Realtime Database** (for online/offline presence), and **Lucide React**.

> **Note:** Simple Chat is a real person-to-person messaging app — not an AI chatbot. Two or more registered users communicate directly in real time across separate devices using the same deployed app URL.

## Features

- **Authentication**: Register, Login, Logout, password visibility toggle, validation, persistent sessions, duplicate email prevention, protected routes.
- **User Directory & Search**: Live search across registered users by name or email, plus a quick "Browse all users" view.
- **Real-Time One-to-One Messaging**: Instant sync via Firestore `onSnapshot` listeners with no refresh required, deterministic private `chatId`, auto-scroll, date dividers, message history persistence across logout/login.
- **Presence & Live Indicators**:
  - Online/offline status powered by Firebase Realtime Database (`onDisconnect`) mirrored to Firestore.
  - Last seen timestamps.
  - Real-time typing indicator.
  - Unread message count badges.
  - Read receipts (sent check, delivered double-check, blue read double-check).
- **Rich Chat Controls**: Categorized emoji picker, Enter to send (Shift+Enter for new line), Delete for me, Delete for everyone (sender only).
- **Responsive Design**: Split sidebar + chat window on desktop/tablet; conversation list ↔ full-screen chat with back button on mobile.
- **Security**: Production-ready `firestore.rules` and `database.rules.json` restricting chat and message access strictly to participants.

## Quick Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Firebase

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a project.
2. Enable:
   - **Authentication** → Sign-in method → **Email/Password**
   - **Cloud Firestore** → Create database
   - **Realtime Database** → Create database (for real-time online/offline presence)
3. Register a **Web App** in Project Settings → General and copy its config values.
4. Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://<your-project>-default-rtdb.firebaseio.com
```

### 3. Apply Firebase Security Rules

Paste the contents of the included rule files into your Firebase Console (or deploy via Firebase CLI `firebase deploy --only firestore,database`):

- `firestore.rules` → Cloud Firestore → Rules
- `database.rules.json` → Realtime Database → Rules
- `firestore.indexes.json` → Cloud Firestore → Indexes (optional, if prompted)

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Testing Two-Way Messaging

1. **Device 1 / Browser Window 1 (User A)**:
   - Open the app, click **Create one**, and register User A.
2. **Device 2 / Incognito Window 2 (User B)**:
   - Open the same app URL, click **Create one**, and register User B.
3. On Device 1, search for **User B** (or click the **Users** icon) and send a message.
4. Confirm User B receives it instantly without refreshing, then reply.
5. Confirm User A receives the reply instantly, read receipts turn blue, typing indicators appear, and history persists after refresh or logout/login.

## Database Structure

- `users/{uid}`: `uid`, `name`, `nameLower`, `email`, `photoURL`, `isOnline`, `lastSeen`, `createdAt`
- `chats/{chatId}`: `chatId`, `participants`, `lastMessage`, `lastMessageSenderId`, `lastMessageStatus`, `lastMessageDeleted`, `lastMessageTime`, `unreadCount`, `typing`, `createdAt`
- `chats/{chatId}/messages/{messageId}`: `messageId`, `senderId`, `receiverId`, `text`, `timestamp`, `status`, `readAt`, `deletedFor`, `deletedForEveryone`
- Realtime Database `status/{uid}`: `state` (`online`/`offline`), `lastChanged`
