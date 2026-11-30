export const CURRENCY = "GOBx";
const toNumber = (n) => Number(n) || 0;

// formatMoney(1250) → "1,250 GOBx"; { signed: true } adds "+" to positives.
export function formatMoney(n, { signed = false, decimals = 0 } = {}) {
  const v = decimals ? toNumber(n) : Math.round(toNumber(n));
  const sign = v < 0 ? "-" : signed && v > 0 ? "+" : "";
  const digits = Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${digits} ${CURRENCY}`;
}

// Short form for tight spots like the navbar: 1250 → "1.3k GOBx".
export function formatMoneyCompact(n) {
  const v = Math.round(toNumber(n));
  const digits = Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v);
  return `${digits} ${CURRENCY}`;
}
