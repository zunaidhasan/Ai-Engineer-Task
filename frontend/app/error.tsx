"use client";
import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { btnPrimary } from "@/components/ui";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Unhandled page error:", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
        <AlertTriangle size={24} aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-gray-900">Something went wrong</h1>
      <p className="mt-1 max-w-md text-sm text-gray-500">
        This page hit an unexpected error. You can retry the render, or return to the dashboard if the problem persists.
      </p>
      {error?.message && (
        <p className="mt-2 max-w-lg break-words rounded-lg bg-gray-100 px-3 py-1.5 font-mono text-xs text-gray-600">
          {error.message}
        </p>
      )}
      <button type="button" onClick={reset} className={`${btnPrimary} mt-5`}>
        <RotateCcw size={15} aria-hidden="true" /> Try again
      </button>
    </div>
  );
}
