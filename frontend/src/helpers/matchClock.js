import i18n from "../i18n";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const pad = (n) => String(n).padStart(2, "0");
const clock = (ms) => `${pad(Math.floor(ms / MINUTE))}:${pad(Math.floor((ms % MINUTE) / SECOND))}`;

// Estimated match clock from kick-off: { period: "PT", time: "33:12" }. We
// only know the start time, so halftime and added time are assumed: 45' first
// half + ~3' added, 15' break, 45' second half + ~5' added. Returns null
// before kick-off and once the match should be over.
export function matchClock(startsAt, now = Date.now()) {
  const start = new Date(startsAt).getTime();
  if (!Number.isFinite(start)) return null;
  const elapsed = now - start;
  if (elapsed < 0) return null;

  if (elapsed < 48 * MINUTE) return { period: i18n.t("markets.firstHalf"), time: clock(elapsed) };
  if (elapsed < 63 * MINUTE) return { period: i18n.t("markets.halfTime"), time: "" };
  if (elapsed < 113 * MINUTE) {
    return { period: i18n.t("markets.secondHalf"), time: clock(elapsed - 63 * MINUTE + 45 * MINUTE) };
  }
  return null;
}
