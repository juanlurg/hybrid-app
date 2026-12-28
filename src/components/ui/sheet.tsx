"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A panel that rises over the screen and closes by its cross, Escape or a tap
 * outside. A native dialog: focus stays in it and comes back where it was.
 * Its content mounts when it opens, so what is inside starts fresh.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** The action, pinned under the scrolling body. */
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="sheet k-sheet flex-col bg-field text-on"
    >
      {open ? (
        <>
          <div className="flex flex-none items-start justify-between gap-2 pt-5 pr-2 pb-1.5 pl-[22px]">
            <h2 className="pt-1.5 text-[30px] leading-[1.05] font-extrabold tracking-[-0.03em]">
              {title}
            </h2>
            <button
              type="button"
              aria-label="Cerrar"
              onClick={onClose}
              className="flex h-12 w-12 flex-none items-center justify-center"
            >
              <X aria-hidden size={26} strokeWidth={2.5} />
            </button>
          </div>
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-[22px] pt-1 pb-[calc(22px+var(--safe-bottom))]">
            {children}
          </div>
          {footer ? (
            <div className="flex flex-none gap-2.5 px-[22px] pt-2 pb-[calc(16px+var(--safe-bottom))]">
              {footer}
            </div>
          ) : null}
        </>
      ) : null}
    </dialog>
  );
}

/** A button that opens a sheet — for a server page, whose content it carries. */
export function SheetButton({
  label,
  title,
  children,
  footer,
  className,
  "aria-label": ariaLabel,
}: {
  label: ReactNode;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen(true)}
        className={className}
      >
        {label}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        footer={footer}
      >
        {children}
      </Sheet>
    </>
  );
}
