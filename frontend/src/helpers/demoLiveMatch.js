// DEMO (dev and localhost only): there are no live scores yet, so the first
// match in the market list always looks live, 30 minutes in and 0 - 0, to
// show the live UI. Remove once live matches are real (see MVP-PENDIENTES.md).

const STORAGE_KEY = "demoLiveMatchMarketIds";

const host = typeof window !== "undefined" ? window.location.hostname : "";
export const DEMO_LIVE_ENABLED = host === "localhost" || host === "127.0.0.1" || host.startsWith("dev-");

// Kick-off 30 minutes before the page loaded, so the clock runs from 30:00.
const DEMO_KICKOFF = new Date(Date.now() - 30 * 60 * 1000).toISOString();

// Start time shown in the header: the current hour on the dot ("Hoy 14:00"),
// which reads better than an odd minute. It need not match the clock.
const DEMO_SHOWN_START = (() => {
  const d = new Date(Date.now() - 60 * 1000);
  d.setMinutes(0, 0, 0);
  return d.toISOString();
})();

// Marks the first match card as live and remembers its markets, so the
// market page shows the same match as live.
export function withDemoLiveMatch(cards) {
  if (!DEMO_LIVE_ENABLED) return cards;
  // Boca vs River is the seeded live match (dev bootstrap); without it, the
  // most popular match, which the list shows first.
  let index = cards.findIndex((card) => card.type === "match" && /^boca vs\.? river$/i.test(card.question || ""));
  if (index < 0) {
    cards.forEach((card, i) => {
      if (card.type !== "match") return;
      if (index < 0 || (card.popularity || 0) > (cards[index].popularity || 0)) index = i;
    });
  }
  if (index < 0) return cards;
  const demo = cards[index];
  try {
    const ids = (demo.options || []).map((option) => option.marketId);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage may be unavailable; the card still shows as live.
  }
  // Top popularity so the default sort shows it first.
  const top = Math.max(0, ...cards.map((card) => card.popularity || 0)) + 1;
  return cards.map((card, i) => (
    i === index
      ? { ...card, popularity: top, page: { ...card.page, resolutionDateTime: DEMO_KICKOFF } }
      : card
  ));
}

// Kick-off to show for a market page: the demo one if it belongs to the demo match.
export function demoKickoffFor(marketId) {
  if (!DEMO_LIVE_ENABLED || marketId == null) return null;
  try {
    const ids = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return ids.map(String).includes(String(marketId)) ? DEMO_KICKOFF : null;
  } catch {
    return null;
  }
}

// Start time to show in the market header for the demo match.
export function demoShownStartFor(marketId) {
  return demoKickoffFor(marketId) ? DEMO_SHOWN_START : null;
}
