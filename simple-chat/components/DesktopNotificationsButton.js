"use client";

import { useState, useEffect } from "react";
import { Bell, BellRing, BellOff, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import {
  enableDesktopNotifications,
  getNotificationPermissionState,
  isMessagingSupported,
} from "@/lib/firebase-messaging";

export default function DesktopNotificationsButton({ currentUser, currentProfile }) {
  const [status, setStatus] = useState("idle"); // idle | loading | enabled | denied | unsupported | error
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let active = true;
    isMessagingSupported().then((supported) => {
      if (!active) return;
      if (!supported) {
        setStatus("unsupported");
        return;
      }
      const perm = getNotificationPermissionState();
      if (perm === "denied") {
        setStatus("denied");
      } else if (
        perm === "granted" &&
        Array.isArray(currentProfile?.fcmInstallationIds) &&
        currentProfile.fcmInstallationIds.length > 0
      ) {
        setStatus("enabled");
      }
    });
    return () => {
      active = false;
    };
  }, [currentProfile?.fcmInstallationIds]);

  const handleEnable = async () => {
    if (!currentUser?.uid || status === "loading") return;
    setStatus("loading");
    setFeedback("");

    try {
      await enableDesktopNotifications(currentUser.uid);
      setStatus("enabled");
      setFeedback("Desktop notifications enabled for this device.");
    } catch (err) {
      const perm = getNotificationPermissionState();
      if (perm === "denied") {
        setStatus("denied");
      } else {
        setStatus("error");
      }
      setFeedback(err?.message || "Could not enable desktop notifications.");
    }
  };

  if (status === "unsupported") {
    return null;
  }

  return (
    <div className="px-3 py-2 bg-slate-50/80 border-b border-slate-100 shrink-0">
      <button
        type="button"
        onClick={handleEnable}
        disabled={status === "loading"}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed ${
          status === "enabled"
            ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
            : status === "denied"
            ? "bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200/70"
            : "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
        }`}
      >
        {status === "loading" ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Enabling...</span>
          </>
        ) : status === "enabled" ? (
          <>
            <BellRing className="h-3.5 w-3.5" />
            <span>Desktop Notifications Enabled</span>
          </>
        ) : status === "denied" ? (
          <>
            <BellOff className="h-3.5 w-3.5" />
            <span>Enable Desktop Notifications</span>
          </>
        ) : (
          <>
            <Bell className="h-3.5 w-3.5" />
            <span>Enable Desktop Notifications</span>
          </>
        )}
      </button>

      {feedback && (
        <div
          className={`mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug ${
            status === "enabled" ? "text-emerald-700" : "text-rose-600"
          }`}
        >
          {status === "enabled" ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          )}
          <span className="break-words">{feedback}</span>
        </div>
      )}
    </div>
  );
}
