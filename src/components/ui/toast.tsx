"use client";

import { useEffect } from "react";

/**
 * What just happened, with its undo, for six seconds over the action. The
 * caller owns the message: null hides it.
 */
export function Toast({
  message,
  action,
  onAction,
  onDismiss,
}: {
  message: string | null;
  action?: string;
  onAction?: () => void;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDismiss, 6000);
    return () => clearTimeout(timer);
  }, [message, onDismiss]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 border-0 bottom-[calc(var(--nav)+88px)] z-40 mx-auto max-w-[568px] md:left-[232px]"
    >
      {message ? (
        <div className="animate-rise pointer-events-auto flex min-h-14 items-center justify-between gap-3 rounded-lg bg-on py-1.5 pr-2 pl-[18px] text-note font-bold text-field">
          <span className="min-w-0 flex-1">{message}</span>
          {action ? (
            <button
              type="button"
              onClick={onAction}
              className="min-h-11 flex-none px-3 font-extrabold underline decoration-2 underline-offset-4"
            >
              {action}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
