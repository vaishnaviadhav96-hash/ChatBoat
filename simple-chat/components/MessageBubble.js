"use client";

import { useState, useRef, useEffect } from "react";
import { Check, CheckCheck, ChevronDown, Trash2, Ban } from "lucide-react";
import { formatMessageTime } from "@/lib/chat";

export default function MessageBubble({
  message,
  isMine,
  onDeleteForMe,
  onDeleteForEveryone,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const timeText = formatMessageTime(message.timestamp);
  const isDeletedAll = Boolean(message.deletedForEveryone);

  const renderStatus = () => {
    if (!isMine || isDeletedAll) return null;
    if (message.status === "read") {
      return (
        <CheckCheck
          className="h-3.5 w-3.5 text-sky-500 shrink-0"
          title="Read"
          aria-label="Read"
        />
      );
    }
    if (message.status === "delivered") {
      return (
        <CheckCheck
          className="h-3.5 w-3.5 text-emerald-700/60 shrink-0"
          title="Delivered"
          aria-label="Delivered"
        />
      );
    }
    return (
      <Check
        className="h-3.5 w-3.5 text-emerald-700/60 shrink-0"
        title="Sent"
        aria-label="Sent"
      />
    );
  };

  return (
    <div className={`flex w-full ${isMine ? "justify-end" : "justify-start"} group`}>
      <div
        ref={menuRef}
        className={`relative max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 shadow-xs transition-colors ${
          isMine
            ? "bg-[#d9fdd3] text-slate-900 rounded-tr-sm"
            : "bg-white text-slate-900 rounded-tl-sm border border-slate-100"
        }`}
      >
        {/* Context Menu Trigger */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Message options"
          className={`absolute top-1.5 right-1.5 rounded-full p-0.5 transition-opacity cursor-pointer ${
            menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
          } ${isMine ? "bg-[#d9fdd3]/90 hover:bg-emerald-200/80 text-slate-600" : "bg-white/90 hover:bg-slate-100 text-slate-500"}`}
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {/* Dropdown Menu */}
        {menuOpen && (
          <div
            className={`absolute top-7 z-30 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-lg text-xs text-slate-700 ${
              isMine ? "right-0" : "left-0"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDeleteForMe(message);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-500" />
              Delete for me
            </button>
            {isMine && !isDeletedAll && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDeleteForEveryone(message);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Ban className="h-3.5 w-3.5" />
                Delete for everyone
              </button>
            )}
          </div>
        )}

        {/* Message Body */}
        {isDeletedAll ? (
          <div className="flex items-center gap-1.5 pr-6 text-sm italic text-slate-500">
            <Ban className="h-3.5 w-3.5 shrink-0" />
            <span>This message was deleted</span>
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words pr-5 text-[14.5px] leading-snug">
            {message.text}
          </p>
        )}

        {/* Timestamp & Read Receipts */}
        <div
          className={`mt-1 flex items-center justify-end gap-1 text-[10.5px] leading-none ${
            isMine ? "text-emerald-900/60" : "text-slate-400"
          }`}
        >
          <span>{timeText || "Sending..."}</span>
          {renderStatus()}
        </div>
      </div>
    </div>
  );
}
