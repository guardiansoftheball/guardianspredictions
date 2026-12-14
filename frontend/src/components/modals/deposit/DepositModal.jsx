import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { CURRENCY, formatMoney } from "../../../helpers/currency";

const QUICK_AMOUNTS = [100, 500, 1000];
const MAX_DIGITS = 9;

// Deposit sheet. Funding isn't wired to a backend yet, so the confirm button
// stays disabled; the amount and preview already work against the real balance.
export default function DepositModal({ open, onClose, balance }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setAmount("");
    const focus = setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(focus);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  // Amounts are whole GOBx: digits only.
  const value = Number(amount) || 0;
  const current = Number(balance) || 0;
  const setDigits = (raw) => setAmount(raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, MAX_DIGITS));
  const addQuick = (n) => setDigits(String(value + n));

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deposit-title"
        className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-white/10 bg-[#0d1525] text-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <h2 id="deposit-title" className="text-[18px] font-bold">{t("deposit.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("deposit.close")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Source */}
        <div className="border-b border-white/[0.08] p-6">
          <p className="mb-2 text-[12px] font-medium uppercase tracking-wide text-white/40">{t("deposit.from")}</p>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-white/80" aria-hidden="true">
                <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" />
                <path d="M21 9h-5a3 3 0 0 0 0 6h5V9z" />
                <path d="M16.5 12h.01" />
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">{t("deposit.sourceName")}</p>
              <p className="text-[12px] text-white/45">{t("deposit.sourceHint")}</p>
            </div>
            <span className="shrink-0 rounded-full border border-white/10 px-2.5 py-1 text-[11px] font-medium text-white/55">
              {t("deposit.soonBadge")}
            </span>
          </div>
          <p className="mt-3 text-[26px] font-bold leading-none tabular-nums">
            {balance == null ? "—" : formatMoney(current)}
          </p>
          </div>
        </div>

        {/* Amount */}
        <div className="border-b border-white/[0.08] p-6">
          <div className="mb-2 flex items-center justify-between text-[13px]">
            <label htmlFor="deposit-amount" className="text-white/55">{t("deposit.amount")}</label>
          </div>
          <div className="flex h-12 items-center rounded-xl border border-white/10 bg-white/[0.04] px-4 transition-colors focus-within:border-white/30">
            <input
              ref={inputRef}
              id="deposit-amount"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={amount}
              onChange={(e) => setDigits(e.target.value)}
              className="w-full bg-transparent text-[18px] font-semibold tabular-nums text-white placeholder-white/25 outline-none"
            />
            <span className="ml-3 text-[14px] font-medium text-white/45">{CURRENCY}</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {QUICK_AMOUNTS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => addQuick(n)}
                className="h-9 rounded-lg border border-white/[0.08] bg-white/[0.03] text-[13px] font-semibold tabular-nums text-white/80 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                +{n.toLocaleString("en-US")}
              </button>
            ))}
          </div>
        </div>

        {/* Summary + action */}
        <div className="p-6">
          <dl className="mb-5 space-y-2 text-[13px]">
            <div className="flex items-center justify-between">
              <dt className="text-white/55">{t("deposit.currentBalance")}</dt>
              <dd className="tabular-nums text-white/80">{balance == null ? "—" : formatMoney(current)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-white/55">{t("deposit.afterDeposit")}</dt>
              <dd className="text-[20px] font-bold tabular-nums">{balance == null ? "—" : formatMoney(current + value)}</dd>
            </div>
          </dl>

          <button
            type="button"
            disabled
            className="h-12 w-full rounded-xl bg-white text-[15px] font-semibold text-[#0e121d] transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("deposit.confirmSoon")}
          </button>

          <p className="mt-4 flex items-start gap-2 text-[12px] leading-snug text-white/45">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="mt-px shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 16v-4M12 8h.01" />
            </svg>
            {t("deposit.note")}
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
