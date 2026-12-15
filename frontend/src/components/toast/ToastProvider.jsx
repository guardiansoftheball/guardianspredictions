import React, { createContext, useState, useCallback, useEffect, useRef } from "react";
import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { createPortal } from "react-dom";

const ToastContext = createContext(null);
export { ToastContext };

let nextId = 0;
const AUTO_DISMISS_MS = 4000;

export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 300);
  }, []);

  // options.action = { label, onClick } renders an inline button (e.g. "View").
  const addToast = useCallback(
    (message, type = "info", options = {}) => {
      const id = ++nextId;
      setToasts((prev) => [...prev, { id, message, type, action: options.action, exiting: false }]);
      setTimeout(() => removeToast(id), AUTO_DISMISS_MS);
      return id;
    },
    [removeToast]
  );

  const api = useRef({ addToast, removeToast });
  api.current = { addToast, removeToast };

  const value = {
    success: (msg, options) => api.current.addToast(msg, "success", options),
    error: (msg, options) => api.current.addToast(msg, "error", options),
    info: (msg, options) => api.current.addToast(msg, "info", options),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          className="fixed bottom-20 left-4 right-4 z-[10100] mx-auto flex flex-col items-center gap-3 pointer-events-none lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0 lg:items-end"
          style={{ maxWidth: "400px" }}
        >
          {toasts.map((t) => (
            <Toast
              key={t.id}
              toast={t}
              onClose={() => removeToast(t.id)}
            />
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

// Neutral toasts: the icon carries the meaning, not the background color.
const ICON_CLASS = "shrink-0 mt-px text-white";
const STYLES = {
  success: {
    icon: (
      <CircleCheck size={18} className={ICON_CLASS} aria-hidden="true" />
    ),
  },
  error: {
    icon: (
      <TriangleAlert size={18} className={ICON_CLASS} aria-hidden="true" />
    ),
  },
  info: {
    icon: (
      <Info size={18} className={ICON_CLASS} aria-hidden="true" />
    ),
  },
};

function Toast({ toast, onClose }) {
  const style = STYLES[toast.type] || STYLES.info;

  return (
    <div
      className={`
        pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3
        text-sm text-white shadow-2xl
        transition-all duration-300 ease-out
        border-white/10 bg-[#34425F]
        ${toast.exiting
          ? "translate-x-full opacity-0"
          : "translate-x-0 opacity-100 animate-slide-in-right"
        }
      `}
    >
      <span role={toast.type === "error" ? "alert" : undefined} className="contents">{style.icon}</span>
      <p className="flex-1 leading-snug">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action.onClick?.();
            onClose();
          }}
          className="shrink-0 -my-0.5 rounded-full border border-white/25 px-3 py-0.5 text-[13px] font-semibold text-white hover:bg-white/10 transition-colors"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className="shrink-0 rounded p-0.5 text-white/50 hover:text-white transition-colors"
        aria-label="Close"
      >
        <X size={16} />
      </button>
    </div>
  );
}
