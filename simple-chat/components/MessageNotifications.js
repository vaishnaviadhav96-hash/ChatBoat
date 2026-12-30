"use client";

import { X } from "lucide-react";
import Avatar from "./Avatar";
import { formatMessageTime } from "@/lib/chat";

export default function MessageNotifications({
  notifications,
  onSelectNotification,
  onDismiss,
}) {
  if (!notifications || notifications.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2.5 sm:w-[340px] pointer-events-none"
      aria-live="polite"
      aria-label="Incoming message notifications"
    >
      {notifications.slice(0, 3).map((item) => {
        const arrivalTime = formatMessageTime(item.timestamp);

        return (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            onClick={() => onSelectNotification(item)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectNotification(item);
              }
            }}
            className="pointer-events-auto animate-notification-in group relative overflow-hidden rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-sm p-3 shadow-lg shadow-slate-900/10 hover:border-emerald-300 hover:shadow-xl transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          >
            <div className="flex items-start gap-3">
              <Avatar
                uid={item.senderId}
                name={item.senderName}
                email={item.senderEmail}
                photoURL={item.senderPhotoURL}
                size="md"
                showStatus
                isOnline={item.senderIsOnline}
              />

              <div className="min-w-0 flex-1 pr-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {item.senderName}
                  </p>
                  <span className="shrink-0 text-[11px] font-medium text-emerald-700">
                    {arrivalTime || "Now"}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 break-words text-xs leading-relaxed text-slate-600">
                  {item.text}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(item.id);
                }}
                aria-label="Close notification"
                title="Dismiss"
                className="absolute top-2 right-2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 5-second auto-hide indicator bar */}
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-100">
              <div className="h-full bg-emerald-500 animate-notification-progress" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
