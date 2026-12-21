import i18n from "../i18n";

// Answer labels are stored as typed by the market creator. A draw option is
// shown in the visitor's language whatever language it was stored in.
const DRAW_LABELS = new Set(["draw", "empate", "tie"]);

export const isDrawLabel = (label) =>
  DRAW_LABELS.has(String(label ?? "").trim().toLowerCase());

export const displayAnswerLabel = (label) =>
  isDrawLabel(label) ? i18n.t("markets.draw") : label;
