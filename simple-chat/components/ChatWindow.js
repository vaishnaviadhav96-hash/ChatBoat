"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
} from "firebase/firestore";
import {
  ArrowLeft,
  Send,
  Smile,
  Loader2,
  AlertCircle,
  MessageCircle,
  Search,
  X,
  Timer,
} from "lucide-react";
import { db } from "@/lib/firebase";
import {
  getChatId,
  ensureChat,
  sendMessage,
  markMessagesAsRead,
  deleteMessageForMe,
  deleteMessageForEveryone,
  clearChatForMe,
  setDisappearingMessages,
  setTypingStatus,
  formatDateDivider,
  formatLastSeen,
  toDate,
} from "@/lib/chat";
import Avatar from "./Avatar";
import MessageBubble from "./MessageBubble";
import EmojiPicker from "./EmojiPicker";
import ChatHeaderMenu from "./ChatHeaderMenu";
import ImagePreviewModal from "./ImagePreviewModal";

export default function ChatWindow({
  currentUser,
  selectedUser,
  otherPresence,
  onBack,
}) {
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [disappearingDuration, setDisappearingDuration] = useState(0);
  const [showSearch, setShowSearch] = useState(false);
  const [messageSearch, setMessageSearch] = useState("");
  const [clearingChat, setClearingChat] = useState(false);
  const [previewPhotoOpen, setPreviewPhotoOpen] = useState(false);

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const emojiContainerRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  const chatId = useMemo(
    () => (currentUser?.uid && selectedUser?.uid ? getChatId(currentUser.uid, selectedUser.uid) : ""),
    [currentUser?.uid, selectedUser?.uid]
  );

  // Close emoji popover on outside click
  useEffect(() => {
    if (!showEmoji) return;
    const handleClick = (e) => {
      if (emojiContainerRef.current && !emojiContainerRef.current.contains(e.target)) {
        setShowEmoji(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showEmoji]);

  // Ensure chat doc exists & subscribe to messages + typing state
  useEffect(() => {
    if (!db || !chatId || !currentUser?.uid || !selectedUser?.uid) return;

    let cancelled = false;
    let unsubscribeMessages = null;
    let unsubscribeChat = null;

    setLoadingMessages(true);
    setError("");
    setMessages([]);
    setOtherTyping(false);
    setDisappearingDuration(0);
    setShowSearch(false);
    setMessageSearch("");

    ensureChat(currentUser.uid, selectedUser.uid)
      .then(() => {
        if (cancelled) return;

        // Listen to parent chat document for typing indicator & disappearing timer
        unsubscribeChat = onSnapshot(
          doc(db, "chats", chatId),
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            setOtherTyping(Boolean(data.typing?.[selectedUser.uid]));
            setDisappearingDuration(Number(data.disappearingDuration) || 0);
          },
          () => {}
        );

        // Listen to messages in real time
        const q = query(
          collection(db, "chats", chatId, "messages"),
          orderBy("timestamp", "asc")
        );

        unsubscribeMessages = onSnapshot(
          q,
          (snapshot) => {
            const list = snapshot.docs.map((d) => ({
              id: d.id,
              ...d.data(),
            }));
            setMessages(list);
            setLoadingMessages(false);

            // Mark incoming unread messages as read
            const unreadIds = list
              .filter(
                (m) =>
                  m.receiverId === currentUser.uid &&
                  m.status !== "read"
              )
              .map((m) => m.id);

            if (unreadIds.length > 0) {
              markMessagesAsRead({
                chatId,
                currentUserId: currentUser.uid,
                unreadMessageIds: unreadIds,
              }).catch(() => {});
            } else {
              // Ensure unread counter is cleared for the open chat
              markMessagesAsRead({
                chatId,
                currentUserId: currentUser.uid,
                unreadMessageIds: [],
              }).catch(() => {});
            }
          },
          (err) => {
            setError(err?.message || "Failed to load messages.");
            setLoadingMessages(false);
          }
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || "Could not open conversation.");
          setLoadingMessages(false);
        }
      });

    return () => {
      cancelled = true;
      if (unsubscribeMessages) unsubscribeMessages();
      if (unsubscribeChat) unsubscribeChat();
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (isTypingRef.current) {
        setTypingStatus({ chatId, userId: currentUser.uid, isTyping: false });
        isTypingRef.current = false;
      }
    };
  }, [chatId, currentUser?.uid, selectedUser?.uid]);

  // Filter out messages deleted for the current user, expired disappearing messages, and search query
  const visibleMessages = useMemo(() => {
    const nowMs = Date.now();
    const expiryMs = disappearingDuration > 0 ? disappearingDuration * 1000 : 0;
    const queryLower = messageSearch.trim().toLowerCase();

    return messages.filter((m) => {
      const deletedFor = m.deletedFor || [];
      if (deletedFor.includes(currentUser?.uid)) return false;

      if (expiryMs > 0) {
        const msgDate = toDate(m.timestamp);
        if (msgDate && nowMs - msgDate.getTime() > expiryMs) {
          return false;
        }
      }

      if (queryLower) {
        if (m.deletedForEveryone) return false;
        return (m.text || "").toLowerCase().includes(queryLower);
      }

      return true;
    });
  }, [messages, currentUser?.uid, disappearingDuration, messageSearch]);

  // Auto-scroll to the latest message
  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [visibleMessages.length, otherTyping]);

  // Group messages with date dividers
  const messagesWithDividers = useMemo(() => {
    const items = [];
    let lastDateKey = "";
    visibleMessages.forEach((msg) => {
      const d = toDate(msg.timestamp);
      const dateKey = d ? d.toDateString() : "";
      if (dateKey && dateKey !== lastDateKey) {
        items.push({
          type: "divider",
          id: `divider-${dateKey}`,
          label: formatDateDivider(msg.timestamp),
        });
        lastDateKey = dateKey;
      }
      items.push({ type: "message", data: msg });
    });
    return items;
  }, [visibleMessages]);

  const handleTypingChange = (value) => {
    setText(value);
    if (!chatId || !currentUser?.uid) return;

    if (value.trim().length > 0 && !isTypingRef.current) {
      isTypingRef.current = true;
      setTypingStatus({ chatId, userId: currentUser.uid, isTyping: true });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (value.trim().length === 0) {
      isTypingRef.current = false;
      setTypingStatus({ chatId, userId: currentUser.uid, isTyping: false });
      return;
    }

    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false;
      setTypingStatus({ chatId, userId: currentUser.uid, isTyping: false });
    }, 2000);
  };

  const handleSend = async (e) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || !chatId || !currentUser?.uid || !selectedUser?.uid) return;

    setSending(true);
    setError("");
    setText("");
    setShowEmoji(false);

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    isTypingRef.current = false;

    try {
      await sendMessage({
        chatId,
        senderId: currentUser.uid,
        receiverId: selectedUser.uid,
        text: trimmed,
      });
      inputRef.current?.focus();
    } catch (err) {
      setText(trimmed);
      setError(err?.message || "Failed to send message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleEmojiSelect = (emoji) => {
    const next = text + emoji;
    handleTypingChange(next);
    inputRef.current?.focus();
  };

  const handleDeleteForMe = async (message) => {
    try {
      await deleteMessageForMe({
        chatId,
        messageId: message.id,
        userId: currentUser.uid,
      });
    } catch (err) {
      setError(err?.message || "Could not delete message.");
    }
  };

  const handleDeleteForEveryone = async (message) => {
    try {
      const latestMsg = messages[messages.length - 1];
      const isLastMessage = latestMsg?.id === message.id;
      await deleteMessageForEveryone({
        chatId,
        messageId: message.id,
        isLastMessage,
      });
    } catch (err) {
      setError(err?.message || "Could not delete message for everyone.");
    }
  };

  const handleClearChat = async () => {
    if (!chatId || !currentUser?.uid) return;
    setClearingChat(true);
    setError("");
    try {
      const idsToClear = messages
        .filter((m) => !(m.deletedFor || []).includes(currentUser.uid))
        .map((m) => m.id);
      await clearChatForMe({
        chatId,
        userId: currentUser.uid,
        messageIds: idsToClear,
      });
    } catch (err) {
      setError(err?.message || "Could not clear chat.");
    } finally {
      setClearingChat(false);
    }
  };

  const handleSetDisappearing = async (durationSeconds) => {
    if (!chatId) return;
    setError("");
    try {
      await setDisappearingMessages({ chatId, durationSeconds });
    } catch (err) {
      setError(err?.message || "Could not update disappearing messages.");
    }
  };

  const isOnline =
    otherPresence !== undefined && otherPresence !== null
      ? otherPresence.isOnline
      : Boolean(selectedUser?.isOnline);

  const lastSeenSource = otherPresence?.lastChanged || selectedUser?.lastSeen;
  const statusText = otherTyping
    ? "typing..."
    : formatLastSeen(lastSeenSource, isOnline);

  return (
    <section className="flex h-full w-full flex-col bg-[#efeae2]">
      {/* Chat Header */}
      <header className="flex items-center justify-between gap-3 bg-white px-3 sm:px-4 py-2.5 border-b border-slate-200 shadow-xs shrink-0 z-10">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="md:hidden rounded-full p-2 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setPreviewPhotoOpen(true)}
            title="View profile photo"
            aria-label={`View ${selectedUser?.name || "user"}'s profile photo`}
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer shrink-0"
          >
            <Avatar
              uid={selectedUser?.uid}
              name={selectedUser?.name}
              email={selectedUser?.email}
              photoURL={selectedUser?.photoURL}
              size="md"
              showStatus
              isOnline={isOnline}
            />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm sm:text-base font-semibold text-slate-900">
              {selectedUser?.name || selectedUser?.email}
            </h2>
            <p
              className={`truncate text-xs ${
                otherTyping
                  ? "font-medium text-emerald-600"
                  : isOnline
                  ? "text-emerald-600"
                  : "text-slate-500"
              }`}
            >
              {statusText}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {disappearingDuration > 0 && (
            <span
              className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-100"
              title="Disappearing messages active"
            >
              <Timer className="h-3 w-3" />
              {disappearingDuration === 86400
                ? "24h"
                : disappearingDuration === 604800
                ? "7d"
                : "90d"}
            </span>
          )}
          <ChatHeaderMenu
            onToggleSearch={() => {
              setShowSearch((prev) => {
                if (prev) setMessageSearch("");
                return !prev;
              });
            }}
            onClearChat={handleClearChat}
            onCloseChat={onBack}
            disappearingDuration={disappearingDuration}
            onSetDisappearing={handleSetDisappearing}
            clearing={clearingChat}
          />
        </div>
      </header>

      {/* Inline Message Search Bar */}
      {showSearch && (
        <div className="flex items-center gap-2 bg-slate-50 border-b border-slate-200 px-3 sm:px-4 py-2 shrink-0">
          <div className="relative flex-1 flex items-center">
            <Search className="absolute left-3 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={messageSearch}
              onChange={(e) => setMessageSearch(e.target.value)}
              placeholder="Search messages in this chat..."
              className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          {messageSearch.trim() && (
            <span className="text-xs font-medium text-slate-500 shrink-0">
              {visibleMessages.length} found
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setMessageSearch("");
            }}
            aria-label="Close search"
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="flex items-center gap-2 bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs text-rose-700 shrink-0">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="truncate flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div className="chat-wallpaper flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-2">
        {loadingMessages ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
            <span>Loading conversation...</span>
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center space-y-3">
            <div className="h-14 w-14 rounded-2xl bg-white/90 text-emerald-600 flex items-center justify-center shadow-xs border border-emerald-100">
              <MessageCircle className="h-7 w-7" />
            </div>
            <div className="rounded-xl bg-white/90 px-4 py-2.5 shadow-xs max-w-xs border border-slate-100">
              <p className="text-sm font-semibold text-slate-800">
                Say hello to {selectedUser?.name || "your contact"}!
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Messages are private and sync in real time between both devices.
              </p>
            </div>
          </div>
        ) : (
          <>
            {messagesWithDividers.map((item) => {
              if (item.type === "divider") {
                return (
                  <div key={item.id} className="flex justify-center py-2">
                    <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-xs border border-slate-100">
                      {item.label}
                    </span>
                  </div>
                );
              }
              const msg = item.data;
              return (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isMine={msg.senderId === currentUser?.uid}
                  onDeleteForMe={handleDeleteForMe}
                  onDeleteForEveryone={handleDeleteForEveryone}
                />
              );
            })}

            {otherTyping && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-1 rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 shadow-xs border border-slate-100">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-bounce" />
                </div>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <footer className="relative bg-[#f0f2f5] px-3 sm:px-4 py-2.5 border-t border-slate-200 shrink-0">
        {showEmoji && (
          <div
            ref={emojiContainerRef}
            className="absolute bottom-full left-3 mb-2 z-40"
          >
            <EmojiPicker
              onSelect={handleEmojiSelect}
              onClose={() => setShowEmoji(false)}
            />
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => setShowEmoji((prev) => !prev)}
            aria-label="Toggle emoji picker"
            className={`mb-0.5 rounded-full p-2.5 transition-colors cursor-pointer shrink-0 ${
              showEmoji
                ? "bg-emerald-100 text-emerald-700"
                : "text-slate-600 hover:bg-slate-200/80"
            }`}
          >
            <Smile className="h-5 w-5" />
          </button>

          <div className="flex-1">
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              onChange={(e) => handleTypingChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              aria-label="Message input"
              inputMode="text"
              enterKeyHint="send"
              autoComplete="off"
              className="w-full max-h-32 resize-none rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={!text.trim() || sending}
            aria-label="Send message"
            className="mb-0.5 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs transition-all hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </footer>
      {/* Selected User Profile Photo Pop-up */}
      <ImagePreviewModal
        open={previewPhotoOpen}
        photoURL={selectedUser?.photoURL}
        name={selectedUser?.name || selectedUser?.email}
        email={selectedUser?.email}
        onClose={() => setPreviewPhotoOpen(false)}
      />
    </section>
  );
}
