import React, { createContext, useState, useCallback, useEffect, useRef } from "react";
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
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={ICON_CLASS} aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M8 12.5l2.5 2.5L16 9.5" />
      </svg>
    ),
  },
  error: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={ICON_CLASS} aria-hidden="true">
        <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
  },
  info: {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={ICON_CLASS} aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
      </svg>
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
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
}
