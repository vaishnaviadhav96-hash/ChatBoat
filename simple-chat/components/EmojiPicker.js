"use client";

import { useState } from "react";

const EMOJI_GROUPS = [
  {
    label: "Smileys",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣",
      "😊", "😇", "🙂", "😉", "😍", "🥰", "😘", "😋",
      "😎", "🤓", "🥳", "🤩", "🤔", "🤗", "😴", "😮",
      "😢", "😭", "😤", "😡", "🤯", "🥺", "😬", "🙏",
    ],
  },
  {
    label: "Gestures",
    emojis: [
      "👍", "👎", "👌", "✌️", "🤞", "🤟", "👏", "🙌",
      "🤝", "💪", "👋", "🤚", "✋", "🫶", "❤️", "🧡",
      "💛", "💚", "💙", "💜", "🔥", "✨", "⭐", "🎉",
    ],
  },
  {
    label: "Everyday",
    emojis: [
      "☕", "🍕", "🍔", "🎂", "🚀", "💡", "💻", "📱",
      "🎧", "🎵", "📸", "⚽", "🏆", "🌈", "☀️", "🌙",
      "⏰", "📍", "✅", "❌", "⚠️", "💯", "👀", "💬",
    ],
  },
];

export default function EmojiPicker({ onSelect, onClose }) {
  const [activeGroup, setActiveGroup] = useState(0);

  return (
    <div
      className="w-72 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden z-40"
      role="dialog"
      aria-label="Emoji picker"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 bg-slate-50/80">
        <div className="flex gap-1">
          {EMOJI_GROUPS.map((group, idx) => (
            <button
              key={group.label}
              type="button"
              onClick={() => setActiveGroup(idx)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeGroup === idx
                  ? "bg-emerald-100 text-emerald-700"
                  : "text-slate-600 hover:bg-slate-200/60"
              }`}
            >
              {group.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-400 hover:text-slate-700 px-1 cursor-pointer"
          aria-label="Close emoji picker"
        >
          ✕
        </button>
      </div>
      <div className="grid grid-cols-8 gap-1 p-2.5 max-h-48 overflow-y-auto">
        {EMOJI_GROUPS[activeGroup].emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSelect(emoji)}
            className="h-8 w-8 flex items-center justify-center rounded-lg text-xl hover:bg-emerald-50 transition-transform hover:scale-110 cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
