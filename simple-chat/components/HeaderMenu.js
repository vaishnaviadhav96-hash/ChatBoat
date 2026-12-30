"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  MoreVertical,
  Bell,
  BellRing,
  BellOff,
  Settings,
  User,
  LogOut,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Camera,
} from "lucide-react";
import {
  enableDesktopNotifications,
  getNotificationPermissionState,
  isMessagingSupported,
} from "@/lib/firebase-messaging";
import { useAuth } from "@/contexts/AuthContext";
import Avatar from "./Avatar";
import ImagePreviewModal from "./ImagePreviewModal";

function compressImageToDataUrl(file, size = 256, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not process image."));
          return;
        }
        // Center-crop to square
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export default function HeaderMenu({
  currentUser,
  currentProfile,
  onLogout,
  notificationPrefs,
  onUpdatePrefs,
}) {
  const router = useRouter();
  const { updateUserName, updateUserPhoto, deleteAccount } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | "settings" | "profile" | "confirm-delete"
  const [desktopStatus, setDesktopStatus] = useState("idle"); // idle | loading | enabled | denied | unsupported | error
  const [feedback, setFeedback] = useState("");

  // Profile edit state
  const [editName, setEditName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");
  const [previewPhotoOpen, setPreviewPhotoOpen] = useState(false);

  // Delete profile state
  const [deletingProfile, setDeletingProfile] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [needsReauth, setNeedsReauth] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");

  const menuRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    isMessagingSupported().then((supported) => {
      if (!active) return;
      if (!supported) {
        setDesktopStatus("unsupported");
        return;
      }
      const perm = getNotificationPermissionState();
      if (perm === "denied") {
        setDesktopStatus("denied");
      } else if (
        perm === "granted" &&
        Array.isArray(currentProfile?.fcmInstallationIds) &&
        currentProfile.fcmInstallationIds.length > 0
      ) {
        setDesktopStatus("enabled");
      }
    });
    return () => {
      active = false;
    };
  }, [currentProfile?.fcmInstallationIds]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const isDesktopActive =
    desktopStatus === "enabled" && notificationPrefs.desktop !== false;

  const handleEnableDesktop = async () => {
    if (!currentUser?.uid || desktopStatus === "loading") return;
    setDesktopStatus("loading");
    setFeedback("");
    try {
      await enableDesktopNotifications(currentUser.uid);
      setDesktopStatus("enabled");
      onUpdatePrefs({ desktop: true });
      setFeedback("Desktop notifications enabled for this device.");
    } catch (err) {
      const perm = getNotificationPermissionState();
      setDesktopStatus(perm === "denied" ? "denied" : "error");
      setFeedback(err?.message || "Could not enable desktop notifications.");
    }
  };

  const handleToggleDesktop = async () => {
    if (desktopStatus === "loading") return;
    if (isDesktopActive) {
      onUpdatePrefs({ desktop: false });
      setFeedback("Desktop notifications disabled.");
      setMenuOpen(false);
    } else if (desktopStatus === "enabled") {
      onUpdatePrefs({ desktop: true });
      setFeedback("Desktop notifications enabled.");
      setMenuOpen(false);
    } else {
      await handleEnableDesktop();
    }
  };

  const handleToggleMute = () => {
    onUpdatePrefs({ muted: !notificationPrefs.muted });
    setMenuOpen(false);
  };

  const handleOpenProfile = () => {
    const currentName =
      currentProfile?.name ||
      currentUser?.displayName ||
      currentUser?.email?.split("@")[0] ||
      "";
    setEditName(currentName);
    setProfileMsg("");
    setMenuOpen(false);
    setActiveModal("profile");
  };

  const handleOpenSettings = () => {
    setFeedback("");
    setMenuOpen(false);
    setActiveModal("settings");
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setProfileMsg("Please select a valid image file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setProfileMsg("Image must be smaller than 8 MB.");
      return;
    }
    setUploadingPhoto(true);
    setProfileMsg("");
    try {
      const dataUrl = await compressImageToDataUrl(file, 256, 0.82);
      await updateUserPhoto(dataUrl);
      setProfileMsg("Profile picture updated.");
    } catch (err) {
      setProfileMsg(err?.message || "Could not update profile picture.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true);
    setProfileMsg("");
    try {
      await updateUserPhoto("");
      setProfileMsg("Profile picture removed.");
    } catch (err) {
      setProfileMsg(err?.message || "Could not remove profile picture.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (trimmed.length < 2) {
      setProfileMsg("Name must be at least 2 characters.");
      return;
    }
    setSavingProfile(true);
    setProfileMsg("");
    try {
      await updateUserName(trimmed);
      setProfileMsg("Profile updated.");
    } catch (err) {
      setProfileMsg(err?.message || "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConfirmDeleteProfile = async () => {
    if (deletingProfile) return;
    if (needsReauth && !confirmPassword) {
      setDeleteError("Please enter your password to confirm permanent deletion.");
      return;
    }

    setDeletingProfile(true);
    setDeleteError("");
    try {
      await deleteAccount(needsReauth ? confirmPassword : "");
      setActiveModal(null);
      router.replace("/login");
    } catch (err) {
      if (err?.code === "auth/requires-recent-login") {
        setNeedsReauth(true);
        setDeleteError("For security, please enter your password to permanently delete your profile.");
      } else if (err?.code === "auth/wrong-password" || err?.code === "auth/invalid-credential") {
        setDeleteError("Incorrect password. Please try again.");
      } else {
        setDeleteError(err?.message || "Could not delete profile. Please try again.");
      }
    } finally {
      setDeletingProfile(false);
    }
  };

  const handleTestNotification = () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setFeedback("Browser notifications are not supported.");
      return;
    }
    if (Notification.permission !== "granted") {
      setFeedback("Click Enable Desktop Notifications first to allow banners.");
      return;
    }
    try {
      new Notification("Simple Chat", {
        body: "Desktop notifications are working!",
        icon: "/favicon.ico",
      });
      setFeedback("Test notification sent.");
    } catch (err) {
      setFeedback(err?.message || "Could not display test notification.");
    }
  };

  const displayName =
    currentProfile?.name ||
    currentUser?.displayName ||
    currentUser?.email?.split("@")[0] ||
    "User";

  const permissionLabel = getNotificationPermissionState();

  return (
    <div ref={menuRef} className="relative">
      {/* 3-Dots Trigger */}
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        title="More options"
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className={`rounded-full p-2 transition-colors cursor-pointer ${
          menuOpen ? "bg-white/25 text-white" : "hover:bg-white/15 text-emerald-50"
        }`}
      >
        <MoreVertical className="h-5 w-5" />
      </button>

      {/* Dropdown Menu */}
      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-64 origin-top-right rounded-2xl border border-slate-700/60 bg-[#182235] py-1.5 text-slate-100 shadow-2xl z-50"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleToggleDesktop}
            disabled={desktopStatus === "loading"}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-60"
          >
            {desktopStatus === "loading" ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400 shrink-0" />
            ) : isDesktopActive ? (
              <BellRing className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <Bell className="h-4 w-4 text-slate-300 shrink-0" />
            )}
            <span className="truncate">
              {desktopStatus === "loading"
                ? "Enabling Notifications..."
                : isDesktopActive
                ? "Disable Desktop Notifications"
                : "Enable Desktop Notifications"}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleToggleMute}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
          >
            {notificationPrefs.muted ? (
              <>
                <Bell className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Unmute Notifications</span>
              </>
            ) : (
              <>
                <BellOff className="h-4 w-4 text-slate-300 shrink-0" />
                <span>Mute Notifications</span>
              </>
            )}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleOpenSettings}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4 text-slate-300 shrink-0" />
            <span>Notification Settings</span>
          </button>

          <div className="my-1.5 border-t border-slate-700/80" />

          <button
            type="button"
            role="menuitem"
            onClick={handleOpenProfile}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
          >
            <User className="h-4 w-4 text-slate-300 shrink-0" />
            <span>Profile</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onLogout();
            }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      )}

      {/* Feedback Banner (small toast inside menu corner when enabling directly) */}
      {feedback && menuOpen && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 shadow-lg">
          {desktopStatus === "enabled" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
          )}
          <span>{feedback}</span>
        </div>
      )}

      {/* Notification Settings Modal */}
      {activeModal === "settings" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Notification Settings</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close settings"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-100">
                <span className="text-slate-600">Browser permission</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                    permissionLabel === "granted"
                      ? "bg-emerald-100 text-emerald-700"
                      : permissionLabel === "denied"
                      ? "bg-rose-100 text-rose-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {permissionLabel}
                </span>
              </div>

              <label className="flex items-center justify-between rounded-xl px-1 py-1 cursor-pointer">
                <span className="text-slate-700 font-medium">Mute all notifications</span>
                <input
                  type="checkbox"
                  checked={Boolean(notificationPrefs.muted)}
                  onChange={(e) => onUpdatePrefs({ muted: e.target.checked })}
                  className="h-4 w-4 accent-emerald-600 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl px-1 py-1 cursor-pointer">
                <span className="text-slate-700 font-medium">In-app toast alerts</span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.inApp !== false}
                  onChange={(e) => onUpdatePrefs({ inApp: e.target.checked })}
                  className="h-4 w-4 accent-emerald-600 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl px-1 py-1 cursor-pointer">
                <span className="text-slate-700 font-medium">Desktop banners</span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.desktop !== false}
                  onChange={(e) => onUpdatePrefs({ desktop: e.target.checked })}
                  className="h-4 w-4 accent-emerald-600 cursor-pointer"
                />
              </label>
            </div>

            {feedback && (
              <p
                className={`text-xs rounded-xl px-3 py-2 ${
                  feedback.includes("sent") || feedback.includes("enabled")
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {feedback}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleEnableDesktop}
                disabled={desktopStatus === "loading"}
                className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                {desktopStatus === "loading"
                  ? "Enabling..."
                  : desktopStatus === "enabled"
                  ? "Re-sync Device"
                  : "Enable Desktop"}
              </button>
              <button
                type="button"
                onClick={handleTestNotification}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Test Banner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {activeModal === "profile" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Your Profile</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close profile"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-2 py-1">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPreviewPhotoOpen(true)}
                  title="View profile photo"
                  aria-label="View profile photo"
                  className="rounded-full focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer"
                >
                  <Avatar
                    uid={currentUser?.uid}
                    name={displayName}
                    email={currentUser?.email}
                    photoURL={currentProfile?.photoURL || currentUser?.photoURL}
                    size="xl"
                    showStatus
                    isOnline
                  />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  title="Change profile picture"
                  aria-label="Change profile picture"
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md ring-2 ring-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </div>

              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer disabled:opacity-60"
                >
                  {currentProfile?.photoURL ? "Change photo" : "Add photo"}
                </button>
                {currentProfile?.photoURL && (
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={handleRemovePhoto}
                    className="font-semibold text-rose-500 hover:text-rose-600 hover:underline cursor-pointer disabled:opacity-60"
                  >
                    Remove photo
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-500">{currentUser?.email}</p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Display name
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  required
                />
              </div>

              {profileMsg && (
                <p
                  className={`text-xs rounded-xl px-3 py-2 ${
                    profileMsg.includes("updated")
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {profileMsg}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError("");
                    setNeedsReauth(false);
                    setConfirmPassword("");
                    setActiveModal("confirm-delete");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete profile
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Profile Confirmation Modal */}
      {activeModal === "confirm-delete" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (!deletingProfile) setActiveModal("profile");
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Delete profile?
                </h3>
                <p className="text-xs leading-relaxed text-slate-500">
                  Are you sure you want to delete your profile? This action is permanent and will delete your account immediately.
                </p>
              </div>
            </div>

            {needsReauth && (
              <div className="space-y-1.5">
                <label
                  htmlFor="delete-confirm-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirm your password
                </label>
                <input
                  id="delete-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                  autoFocus
                />
              </div>
            )}

            {deleteError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 break-words">
                {deleteError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingProfile}
                onClick={() => setActiveModal("profile")}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProfile}
                onClick={handleConfirmDeleteProfile}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
              >
                {deletingProfile ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Delete"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Full-size Photo Preview Modal */}
      <ImagePreviewModal
        open={previewPhotoOpen}
        photoURL={currentProfile?.photoURL || currentUser?.photoURL}
        name={displayName}
        email={currentUser?.email}
        onClose={() => setPreviewPhotoOpen(false)}
      />
    </div>
  );
}
