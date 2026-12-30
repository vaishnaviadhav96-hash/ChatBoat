"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

export default function ImagePreviewModal({
  open,
  photoURL,
  name,
  email,
  onClose,
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const initials = (name || email || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${name || "User"} profile photo`}
    >
      <div
        className="relative flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl bg-[#111b21] p-5 text-white shadow-2xl border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex w-full items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-white">
              {name || "Profile photo"}
            </h3>
            {email && (
              <p className="truncate text-xs text-slate-400">{email}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo preview"
            className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex w-full items-center justify-center py-2">
          {photoURL ? (
            <img
              src={photoURL}
              alt={name || "Profile photo"}
              className="aspect-square w-64 max-w-full rounded-2xl object-cover shadow-lg ring-1 ring-white/10"
            />
          ) : (
            <div className="flex aspect-square w-56 max-w-full items-center justify-center rounded-full bg-emerald-600 text-6xl font-bold text-white shadow-lg select-none">
              {initials}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
