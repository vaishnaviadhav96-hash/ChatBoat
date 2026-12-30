"use client";

import { useState, useRef, useEffect } from "react";
import {
  MoreVertical,
  Search,
  Timer,
  Trash2,
  XCircle,
  X,
  Check,
} from "lucide-react";

const DISAPPEARING_OPTIONS = [
  { label: "Off", value: 0 },
  { label: "24 hours", value: 86400 },
  { label: "7 days", value: 604800 },
  { label: "90 days", value: 7776000 },
];

export default function ChatHeaderMenu({
  onToggleSearch,
  onClearChat,
  onCloseChat,
  disappearingDuration,
  onSetDisappearing,
  clearing,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | "disappearing" | "clear"
  const menuRef = useRef(null);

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

  const activeDurationLabel =
    DISAPPEARING_OPTIONS.find((o) => o.value === (disappearingDuration || 0))?.label || "Off";

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        title="Chat options"
        aria-label="Chat options"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className={`rounded-full p-2 transition-colors cursor-pointer ${
          menuOpen
            ? "bg-slate-100 text-slate-900"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <MoreVertical className="h-5 w-5" />
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-60 origin-top-right rounded-2xl border border-slate-700/60 bg-[#182235] py-1.5 text-slate-100 shadow-2xl z-50"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onToggleSearch();
            }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Search className="h-4 w-4 text-slate-300 shrink-0" />
            <span>Search</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setActiveModal("disappearing");
            }}
            className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 min-w-0">
              <Timer className="h-4 w-4 text-slate-300 shrink-0" />
              <span className="truncate">Disappearing messages</span>
            </span>
            {disappearingDuration > 0 && (
              <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                {activeDurationLabel}
              </span>
            )}
          </button>

          <div className="my-1.5 border-t border-slate-700/80" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setActiveModal("clear");
            }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>Clear chat</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onCloseChat();
            }}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
          >
            <XCircle className="h-4 w-4 text-slate-300 shrink-0" />
            <span>Close chat</span>
          </button>
        </div>
      )}

      {/* Disappearing Messages Modal */}
      {activeModal === "disappearing" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Timer className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Disappearing messages
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Messages older than the selected timer are automatically hidden from this conversation.
            </p>

            <div className="space-y-1.5">
              {DISAPPEARING_OPTIONS.map((option) => {
                const isActive = (disappearingDuration || 0) === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      onSetDisappearing(option.value);
                      setActiveModal(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "hover:bg-slate-50 text-slate-700 border border-transparent"
                    }`}
                  >
                    <span>{option.label}</span>
                    {isActive && <Check className="h-4 w-4 text-emerald-600" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Clear Chat Confirmation Modal */}
      {activeModal === "clear" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">Clear this chat?</h3>
              <p className="text-sm text-slate-500">
                Messages will be removed from your view only. The other person will still keep their copy.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={async () => {
                  await onClearChat();
                  setActiveModal(null);
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
              >
                {clearing ? "Clearing..." : "Clear chat"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
