"use client";

import { useEffect, useState } from "react";

/**
 * Success feedback rendered from a server redirect (?ok=key). It is a polite
 * live region, dismissible and auto-hides.
 */
export function FlashToast({ message }: { message: string }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [message]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-emerald-900 shadow-[var(--shadow-raised)]"
    >
      <span aria-hidden="true" className="mt-0.5 text-emerald-600">
        ●
      </span>
      <p className="flex-1">{message}</p>
      <button
        type="button"
        onClick={() => setVisible(false)}
        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}
