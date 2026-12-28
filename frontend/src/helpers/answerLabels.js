import i18n from "../i18n";

// Answer labels are stored as typed by the market creator. A draw option is
// shown in the visitor's language whatever language it was stored in.
const DRAW_LABELS = new Set(["draw", "empate", "tie"]);

export const isDrawLabel = (label) =>
  DRAW_LABELS.has(String(label ?? "").trim().toLowerCase());

export const displayAnswerLabel = (label) =>
  isDrawLabel(label) ? i18n.t("markets.draw") : label;

// Side names of a yes/no market: the creator's own labels, or the visitor's
// language when they are plain yes/no.
export const displaySideLabel = (side, label) => {
  const key = String(side).toLowerCase() === "yes" ? "yes" : "no";
  const custom = String(label ?? "").trim();
  return !custom || custom.toLowerCase() === key ? i18n.t(`activity.${key}`) : custom;
};
