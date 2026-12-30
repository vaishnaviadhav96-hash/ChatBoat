"use client";

import { useState, useMemo } from "react";
import {
  Search,
  X,
  MessageSquarePlus,
  Users,
  Check,
  CheckCheck,
  Ban,
} from "lucide-react";
import Avatar from "./Avatar";
import BrandLogo from "./BrandLogo";
import HeaderMenu from "./HeaderMenu";
import ImagePreviewModal from "./ImagePreviewModal";
import { formatChatListTime, toDate } from "@/lib/chat";

export default function Sidebar({
  currentUser,
  currentProfile,
  allUsers,
  chats,
  selectedUserId,
  onSelectUser,
  onLogout,
  loadingChats,
  presenceMap,
  notificationPrefs,
  onUpdateNotificationPrefs,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllUsers, setShowAllUsers] = useState(false);
  const [previewUser, setPreviewUser] = useState(null);

  const usersById = useMemo(() => {
    const map = {};
    allUsers.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [allUsers]);

  const getUserOnline = (user) => {
    if (!user) return false;
    const rtdbStatus = presenceMap[user.uid];
    if (rtdbStatus !== undefined && rtdbStatus !== null) {
      return rtdbStatus.isOnline;
    }
    return Boolean(user.isOnline);
  };

  // Build sorted recent conversations list
  const conversationItems = useMemo(() => {
    if (!currentUser) return [];
    return chats
      .map((chat) => {
        const otherId = (chat.participants || []).find((id) => id !== currentUser.uid);
        if (!otherId) return null;
        const otherUser = usersById[otherId];
        if (!otherUser) return null;
        const unread = chat.unreadCount?.[currentUser.uid] || 0;
        const isTyping = Boolean(chat.typing?.[otherId]);
        return {
          chat,
          otherUser,
          unread,
          isTyping,
          timeMs: toDate(chat.lastMessageTime)?.getTime() || 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.timeMs - a.timeMs);
  }, [chats, currentUser, usersById]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  // Filter registered users by name or email
  const matchingUsers = useMemo(() => {
    const others = allUsers.filter((u) => u.uid !== currentUser?.uid);
    if (!trimmedQuery) {
      return [...others].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    }
    return others
      .filter((u) => {
        const nameMatch = (u.name || "").toLowerCase().includes(trimmedQuery);
        const emailMatch = (u.email || "").toLowerCase().includes(trimmedQuery);
        return nameMatch || emailMatch;
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [allUsers, currentUser, trimmedQuery]);

  const displayName =
    currentProfile?.name || currentUser?.displayName || currentUser?.email?.split("@")[0] || "User";

  const handleUserPick = (user) => {
    onSelectUser(user);
    setSearchQuery("");
    setShowAllUsers(false);
  };

  return (
    <aside className="flex h-full w-full flex-col bg-white border-r border-slate-200">
      {/* Top Brand Header */}
      <div className="flex items-center justify-between bg-emerald-600 px-4 py-3 text-white shrink-0">
        <BrandLogo size="sm" light />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowAllUsers((prev) => !prev);
              setSearchQuery("");
            }}
            title={showAllUsers ? "Show recent chats" : "Browse all users"}
            aria-label={showAllUsers ? "Show recent chats" : "Browse all users"}
            className={`rounded-full p-2 transition-colors cursor-pointer ${
              showAllUsers ? "bg-white/25 text-white" : "hover:bg-white/15 text-emerald-50"
            }`}
          >
            {showAllUsers ? <MessageSquarePlus className="h-5 w-5" /> : <Users className="h-5 w-5" />}
          </button>
          <HeaderMenu
            currentUser={currentUser}
            currentProfile={currentProfile}
            onLogout={onLogout}
            notificationPrefs={notificationPrefs}
            onUpdatePrefs={onUpdateNotificationPrefs}
          />
        </div>
      </div>

      {/* Current User Profile Strip */}
      <div className="flex items-center justify-between bg-emerald-50/70 px-4 py-2.5 border-b border-emerald-100 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() =>
              setPreviewUser({
                name: displayName,
                email: currentUser?.email,
                photoURL: currentProfile?.photoURL || currentUser?.photoURL,
              })
            }
            title="View profile photo"
            aria-label="View your profile photo"
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer shrink-0"
          >
            <Avatar
              uid={currentUser?.uid}
              name={displayName}
              email={currentUser?.email}
              photoURL={currentProfile?.photoURL || currentUser?.photoURL}
              size="sm"
              showStatus
              isOnline
            />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
            <p className="truncate text-xs text-emerald-700">{currentUser?.email}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
          Online
        </span>
      </div>

      {/* Search Bar */}
      <div className="px-3 py-2.5 border-b border-slate-100 bg-white shrink-0">
        <div className="relative flex items-center">
          <Search className="absolute left-3 h-4 w-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search users by name or email..."
            aria-label="Search users by name or email"
            className="w-full rounded-xl bg-slate-100 py-2 pl-9 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 border border-transparent focus:border-emerald-300 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* List Content */}
      <div className="flex-1 overflow-y-auto">
        {trimmedQuery || showAllUsers ? (
          <div>
            <div className="flex items-center justify-between px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-50/70 border-b border-slate-100">
              <span>
                {trimmedQuery
                  ? `Search results (${matchingUsers.length})`
                  : `Registered users (${matchingUsers.length})`}
              </span>
              {showAllUsers && !trimmedQuery && (
                <button
                  type="button"
                  onClick={() => setShowAllUsers(false)}
                  className="text-emerald-600 hover:underline normal-case font-medium cursor-pointer"
                >
                  Recent chats
                </button>
              )}
            </div>

            {matchingUsers.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <Users className="h-8 w-8 mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-600">No users found</p>
                <p className="text-xs text-slate-400">
                  {trimmedQuery
                    ? `No registered account matches "${searchQuery}".`
                    : "Ask another person to register on Simple Chat to start messaging."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {matchingUsers.map((user) => {
                  const isSelected = selectedUserId === user.uid;
                  const online = getUserOnline(user);
                  return (
                    <li key={user.uid}>
                      <button
                        type="button"
                        onClick={() => handleUserPick(user)}
                        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                          isSelected ? "bg-emerald-50" : "hover:bg-slate-50"
                        }`}
                      >
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewUser({
                              name: user.name || user.email,
                              email: user.email,
                              photoURL: user.photoURL,
                            });
                          }}
                          title="View profile photo"
                          className="rounded-full cursor-pointer shrink-0"
                        >
                          <Avatar
                            uid={user.uid}
                            name={user.name}
                            email={user.email}
                            photoURL={user.photoURL}
                            size="md"
                            showStatus
                            isOnline={online}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {user.name || "Unnamed User"}
                            </p>
                            <span
                              className={`text-[10px] font-medium shrink-0 ${
                                online ? "text-emerald-600" : "text-slate-400"
                              }`}
                            >
                              {online ? "Online" : "Offline"}
                            </span>
                          </div>
                          <p className="truncate text-xs text-slate-500">{user.email}</p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : loadingChats ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="h-11 w-11 rounded-full bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/2 rounded bg-slate-200" />
                  <div className="h-3 w-3/4 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : conversationItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center space-y-3">
            <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <MessageSquarePlus className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-700">No conversations yet</p>
              <p className="text-xs text-slate-500 leading-relaxed max-w-[240px]">
                Search for a registered user above or browse all users to start your first private chat.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllUsers(true)}
              className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              Find users
            </button>
          </div>
        ) : (
          <div>
            <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-50/70 border-b border-slate-100">
              Recent chats ({conversationItems.length})
            </div>
            <ul className="divide-y divide-slate-100">
              {conversationItems.map(({ chat, otherUser, unread, isTyping }) => {
                const isSelected = selectedUserId === otherUser.uid;
                const online = getUserOnline(otherUser);
                const isMyLast = chat.lastMessageSenderId === currentUser?.uid;
                const timeLabel = formatChatListTime(chat.lastMessageTime);

                return (
                  <li key={chat.chatId}>
                    <button
                      type="button"
                      onClick={() => onSelectUser(otherUser)}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-emerald-50 border-l-4 border-emerald-600 pl-3"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewUser({
                            name: otherUser.name || otherUser.email,
                            email: otherUser.email,
                            photoURL: otherUser.photoURL,
                          });
                        }}
                        title="View profile photo"
                        className="rounded-full cursor-pointer shrink-0"
                      >
                        <Avatar
                          uid={otherUser.uid}
                          name={otherUser.name}
                          email={otherUser.email}
                          photoURL={otherUser.photoURL}
                          size="md"
                          showStatus
                          isOnline={online}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {otherUser.name || otherUser.email}
                          </p>
                          <span
                            className={`text-[11px] shrink-0 ${
                              unread > 0 ? "text-emerald-600 font-semibold" : "text-slate-400"
                            }`}
                          >
                            {timeLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 min-w-0 text-xs text-slate-500">
                            {isTyping ? (
                              <span className="font-medium text-emerald-600">Typing...</span>
                            ) : (
                              <>
                                {isMyLast && chat.lastMessage && !chat.lastMessageDeleted && (
                                  chat.lastMessageStatus === "read" ? (
                                    <CheckCheck className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                                  ) : chat.lastMessageStatus === "delivered" ? (
                                    <CheckCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                  )
                                )}
                                {chat.lastMessageDeleted ? (
                                  <span className="flex items-center gap-1 truncate italic text-slate-400">
                                    <Ban className="h-3 w-3 shrink-0" />
                                    This message was deleted
                                  </span>
                                ) : (
                                  <span className="truncate">
                                    {chat.lastMessage || "Say hi to start chatting"}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          {unread > 0 && (
                            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">
                              {unread > 99 ? "99+" : unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Profile Photo Pop-up */}
      <ImagePreviewModal
        open={Boolean(previewUser)}
        photoURL={previewUser?.photoURL}
        name={previewUser?.name}
        email={previewUser?.email}
        onClose={() => setPreviewUser(null)}
      />
    </aside>
  );
}
