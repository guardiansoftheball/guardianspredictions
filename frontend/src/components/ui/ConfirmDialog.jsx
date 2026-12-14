import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

// In-app replacement for window.confirm, styled like the site's modals.
export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, destructive = false, onConfirm, onCancel }) {
  const { t } = useTranslation();
  const confirmRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    confirmRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby={body ? "confirm-dialog-body" : undefined}
        className="w-full max-w-[380px] rounded-2xl border border-white/10 bg-[#0d1525] p-6 text-white shadow-2xl"
      >
        <h2 id="confirm-dialog-title" className="text-[17px] font-bold">{title}</h2>
        {body && <p id="confirm-dialog-body" className="mt-2 text-[14px] leading-relaxed text-white/60">{body}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-xl border border-white/10 px-4 text-[14px] font-semibold text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            {cancelLabel || t("confirmDialog.cancel")}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            className={`h-10 rounded-xl px-4 text-[14px] font-semibold transition-colors ${destructive ? "bg-[#fb8b96] text-[#0e121d] hover:bg-[#fb8b96]/90" : "bg-white text-[#0e121d] hover:bg-white/90"}`}
          >
            {confirmLabel || t("confirmDialog.confirm")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// const [confirm, confirmDialog] = useConfirm();
// if (!(await confirm({ title, body, confirmLabel, destructive }))) return;
// Render {confirmDialog} somewhere in the component.
export function useConfirm() {
  const [state, setState] = useState(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    setState({ ...options, resolve });
  }), []);

  const close = useCallback((result) => {
    setState((current) => {
      current?.resolve(result);
      return null;
    });
  }, []);

  const onConfirm = useCallback(() => close(true), [close]);
  const onCancel = useCallback(() => close(false), [close]);

  const dialog = (
    <ConfirmDialog
      open={!!state}
      title={state?.title}
      body={state?.body}
      confirmLabel={state?.confirmLabel}
      cancelLabel={state?.cancelLabel}
      destructive={state?.destructive}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );

  return [confirm, dialog];
}

export default ConfirmDialog;
