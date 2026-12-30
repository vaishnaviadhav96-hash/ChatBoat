"use client";

import { AlertTriangle } from "lucide-react";

export default function FirebaseSetupBanner({ errorMessage }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">
            {errorMessage ? "Firebase configuration error" : "Firebase setup required"}
          </p>
          <p className="text-amber-800 leading-relaxed break-words">
            {errorMessage ? (
              errorMessage
            ) : (
              <>
                Copy <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">.env.example</code>{" "}
                to <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">.env.local</code>,
                add your Firebase project keys, and restart the dev server (or redeploy on Vercel) to enable authentication and real-time messaging.
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
