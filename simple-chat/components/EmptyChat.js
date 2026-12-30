"use client";

import { MessageSquareLock, ShieldCheck, Zap } from "lucide-react";
import BrandLogo from "./BrandLogo";

export default function EmptyChat() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#f0f7f4] px-6 text-center border-b-4 border-emerald-500">
      <div className="max-w-md space-y-5">
        <div className="flex justify-center">
          <BrandLogo size="lg" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold text-slate-800">
            Start a real-time conversation
          </h2>
          <p className="text-sm text-slate-500 leading-relaxed">
            Search for a registered user by name or email in the sidebar, or pick a recent chat to send and receive messages instantly across devices.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs text-slate-600">
          <div className="flex flex-col items-center gap-1.5 rounded-xl bg-white/80 p-3 border border-emerald-100 shadow-xs">
            <Zap className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">Instant Sync</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-xl bg-white/80 p-3 border border-emerald-100 shadow-xs">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">Private Chats</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-xl bg-white/80 p-3 border border-emerald-100 shadow-xs">
            <MessageSquareLock className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">Live Receipts</span>
          </div>
        </div>
      </div>
    </div>
  );
}
