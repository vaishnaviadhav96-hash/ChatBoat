"use client";

import { MessageCircle } from "lucide-react";

export default function BrandLogo({ size = "md", showTagline = false, light = false }) {
  const sizes = {
    sm: { box: "h-8 w-8 rounded-xl", icon: "h-4 w-4", text: "text-base" },
    md: { box: "h-10 w-10 rounded-xl", icon: "h-5 w-5", text: "text-lg" },
    lg: { box: "h-12 w-12 rounded-2xl", icon: "h-6 w-6", text: "text-2xl" },
  };
  const s = sizes[size] || sizes.md;

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${s.box} flex items-center justify-center bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-sm shrink-0`}
      >
        <MessageCircle className={s.icon} strokeWidth={2.3} />
      </div>
      <div className="leading-tight">
        <div
          className={`${s.text} font-bold tracking-tight ${
            light ? "text-white" : "text-slate-900"
          }`}
        >
          Simple <span className={light ? "text-emerald-200" : "text-emerald-600"}>Chat</span>
        </div>
        {showTagline && (
          <p className={`text-xs ${light ? "text-emerald-100/90" : "text-slate-500"}`}>
            Real-time private messaging
          </p>
        )}
      </div>
    </div>
  );
}
