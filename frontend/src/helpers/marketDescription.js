// The backend appends this English note to the description of each answer of a
// grouped market. It explains the data model, not the market.
const ANSWER_NOTE = /\s*Answer choice: [^\n]*\s+This is a binary child market in a multiple-choice binary market group\. Each answer is traded independently as its own YES\/NO market\.\s*/g;

export const displayMarketDescription = (description) =>
  String(description ?? "").replace(ANSWER_NOTE, "\n\n").trim();
