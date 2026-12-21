"use client";

import { useEffect, useState } from "react";

export interface Toast {
  id: string;
  message: string;
  icon?: string;
}

const toastEmitter = typeof window !== "undefined" ? new EventTarget() : null;

export function useToast() {
  const showToast = (message: string, icon = "OK") => {
    if (!toastEmitter) return;
    const event = new CustomEvent("toast", {
      detail: { message, icon, id: Date.now().toString() },
    });
    toastEmitter.dispatchEvent(event);
  };

  return { showToast };
}

export default function Toast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    if (!toastEmitter) return;

    const handleToast = (event: Event) => {
      const customEvent = event as CustomEvent;
      const { message, icon, id } = customEvent.detail;
      const toast = { id, message, icon };

      setToasts((prev) => [...prev, toast]);

      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 2500);
    };

    toastEmitter.addEventListener("toast", handleToast);
    return () => {
      toastEmitter.removeEventListener("toast", handleToast);
    };
  }, []);

  return (
    <div className="fixed bottom-24 right-4 z-50 space-y-2 lg:bottom-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-center gap-3 rounded-xl border border-[var(--lj-border)] bg-white/95 px-4 py-3 text-[var(--lj-text)] shadow-2xl shadow-black/30 backdrop-blur animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <span className="rounded-md bg-[#3EE0A0]/10 px-2 py-1 text-xs font-semibold text-[#23754F]">
            {toast.icon || "OK"}
          </span>
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

declare global {
  interface Window {
    showToast?: (message: string, icon?: string) => void;
  }
}

if (typeof window !== "undefined") {
  window.showToast = (message: string, icon = "OK") => {
    if (!toastEmitter) return;
    const event = new CustomEvent("toast", {
      detail: { message, icon, id: Date.now().toString() },
    });
    toastEmitter.dispatchEvent(event);
  };
}
