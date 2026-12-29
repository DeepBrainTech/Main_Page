"use client";

import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

interface ModalProps {
  children: ReactNode;
  labelledBy: string;
  describedBy?: string;
  busy?: boolean;
  fullScreen?: boolean;
  dismissOnBackdrop?: boolean;
  backdropClassName?: string;
  onClose: () => void;
  onEscape?: () => void;
  className?: string;
}

export default function Modal({
  children,
  labelledBy,
  describedBy,
  busy = false,
  fullScreen = false,
  dismissOnBackdrop = true,
  backdropClassName = "backdrop:bg-black/35",
  onClose,
  onEscape,
  className = "",
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    // React does not set the native autofocus attribute on client-mounted buttons.
    dialog?.querySelector("[data-modal-autofocus]")?.setAttribute("autofocus", "");
    dialog?.showModal();
    if (!fullScreen) document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      if (!fullScreen) document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [fullScreen]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) (onEscape ?? onClose)();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy && !fullScreen && dismissOnBackdrop) onClose();
      }}
      className={`fixed inset-0 m-auto overflow-y-auto overscroll-contain border-0 bg-white p-0 text-[#045E96] ${
        fullScreen
          ? "h-dvh max-h-none w-dvw max-w-none overflow-x-hidden backdrop:overflow-hidden backdrop:overscroll-contain"
          : "max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)]"
      } ${backdropClassName} ${className}`}
    >
      {children}
    </dialog>
  );
}
