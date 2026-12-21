import React, { useRef, useCallback } from "react";
import { Copy, Link as LinkIcon, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../hooks/useToast";
import { FONT, FONT_HEAD, COLOR } from "../../../styles/darkTokens";
import logoSrc from "../../../assets/logo/logo.png";
import { formatMoney } from "../../../helpers/currency";
import { getFlag } from "../../../helpers/countryFlags";
import { displayAnswerLabel } from "../../../helpers/answerLabels";

const OPTION_COLORS = [
  "#BAD659", "#fb5b6b", "#6b7f96", "#a78bfa", "#f6ad55", "#4fd1c5",
];

function getColor(index, total) {
  if (total === 1) return OPTION_COLORS[0];
  if (index === 0) return OPTION_COLORS[0];
  if (index === total - 1) return OPTION_COLORS[1];
  return OPTION_COLORS[((index - 1) % (OPTION_COLORS.length - 2)) + 2];
}

function getAnswerProb(answer) {
  const raw = Array.isArray(answer?.probabilityChanges)
    ? answer.probabilityChanges
    : Array.isArray(answer?.summary?.probabilityChanges)
      ? answer.summary.probabilityChanges
      : [];
  if (raw.length > 0) {
    const last = raw[raw.length - 1];
    const p = Number(last.probability ?? last.Probability);
    if (Number.isFinite(p)) return Math.max(0.01, Math.min(0.99, p));
  }
  const fallbacks = [
    answer?.probability,
    answer?.market?.lastProbability,
    answer?.summary?.lastProbability,
  ];
  for (const f of fallbacks) {
    const p = Number(f);
    if (Number.isFinite(p)) return Math.max(0.01, Math.min(0.99, p));
  }
  return 0.5;
}

function getChanges(source) {
  const raw = Array.isArray(source?.probabilityChanges)
    ? source.probabilityChanges
    : Array.isArray(source?.summary?.probabilityChanges)
      ? source.summary.probabilityChanges
      : Array.isArray(source) ? source : [];
  return raw
    .map((c) => ({
      t: new Date(c.timestamp || c.Timestamp).getTime(),
      p: Number(c.probability ?? c.Probability),
    }))
    .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.p))
    .sort((x, y) => x.t - y.t);
}

// "San Lorenzo vs Huracán" -> both crests, only when both teams are known.
function getMatchCrests(title) {
  const parts = String(title || "").split(/\s+vs\.?\s+/i);
  if (parts.length !== 2) return null;
  const home = getFlag(parts[0].trim());
  const away = getFlag(parts[1].trim());
  return home && away ? [home, away] : null;
}

// One thin line: the leading option's history, like a price ticker.
function Sparkline({ changes, current }) {
  const W = 400, H = 90, PAD = 6;
  const pts = changes.length ? [...changes.map((c) => c.p), current] : [current, current];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(max - min, 0.08);
  const mid = (max + min) / 2;
  const lo = mid - span / 2 - span * 0.15;
  const hi = mid + span / 2 + span * 0.15;
  const coords = pts.map((p, i) => [
    (i / (pts.length - 1)) * (W - PAD * 2) + PAD,
    H - PAD - ((p - lo) / (hi - lo)) * (H - PAD * 2),
  ]);
  const d = coords.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = coords[coords.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" style={{ display: "block", overflow: "visible" }}>
      <path d={d} fill="none" stroke="#9CC9F1" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lx} cy={ly} r="3.5" fill="#9CC9F1" />
    </svg>
  );
}

export default function ShareModal({
  open,
  onClose,
  title,
  answers = [],
  totalVolume,
  numUsers,
  closesLabel,
  creatorUsername,
  currentProbability,
  probabilityChanges,
  marketId,
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const cardRef = useRef(null);

  const marketUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/markets/${marketId}`
      : "";

  const handleCopyLink = useCallback(() => {
    navigator.clipboard.writeText(marketUrl).then(
      () => toast.success(t('share.linkCopied')),
      () => toast.error(t('share.linkCopyFailed')),
    );
  }, [marketUrl, toast, t]);

  const handleCopyImage = useCallback(async () => {
    const el = cardRef.current;
    if (!el) return;
    try {
      const { default: html2canvas } = await import("html2canvas");
      const card = await html2canvas(el, {
        backgroundColor: "#050811",
        scale: 3,
        useCORS: true,
        // The clone restarts the modal's entrance animation (scale + translate),
        // which shifts everything down and crops the bottom of the card.
        onclone: (doc) => {
          doc.querySelectorAll(".share-modal-panel").forEach((node) => {
            node.style.animation = "none";
            node.style.transform = "none";
          });
          // html2canvas places single-line text a few px low inside the pills.
          // Swap each label for an SVG <text> centered on both axes instead.
          doc.querySelectorAll(".share-pill").forEach((node) => {
            const label = node.textContent;
            const { width, height } = node.getBoundingClientRect();
            const color = node.style.color;
            const svgNS = "http://www.w3.org/2000/svg";
            const svg = doc.createElementNS(svgNS, "svg");
            svg.setAttribute("width", String(width));
            svg.setAttribute("height", String(height));
            svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
            const text = doc.createElementNS(svgNS, "text");
            text.setAttribute("x", String(width / 2));
            text.setAttribute("y", String(height / 2));
            text.setAttribute("text-anchor", "middle");
            text.setAttribute("dominant-baseline", "central");
            text.setAttribute("fill", color);
            text.setAttribute("font-family", FONT);
            text.setAttribute("font-size", "12.5");
            text.setAttribute("font-weight", "600");
            text.textContent = label;
            svg.appendChild(text);
            node.textContent = "";
            node.style.padding = "0";
            node.style.lineHeight = "0";
            node.appendChild(svg);
          });
        },
      });
      // Center the card on a 16:9 canvas so X/WhatsApp previews don't crop it.
      const canvas = document.createElement("canvas");
      canvas.width = 1920;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#050811";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const margin = 0.07;
      const fit = Math.min(
        (canvas.width * (1 - margin * 2)) / card.width,
        (canvas.height * (1 - margin * 2)) / card.height,
      );
      const w = card.width * fit;
      const h = card.height * fit;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(card, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      canvas.toBlob(async (blob) => {
        if (!blob) { toast.error(t('share.imageFailed')); return; }
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": blob }),
          ]);
          toast.success(t('share.imageCopied'));
        } catch {
          toast.error(t('share.imageCopyFailed'));
        }
      }, "image/png");
    } catch {
      toast.error(t('share.imageFailed'));
    }
  }, [toast, t]);

  const handleShareX = useCallback(() => {
    const probText = answers.length > 0
      ? answers.map((a) => `${displayAnswerLabel(a.answerLabel)} ${Math.round((a.probability ?? getAnswerProb(a)) * 100)}%`).join(" · ")
      : currentProbability != null
        ? `${Math.round(currentProbability * 100)}%`
        : "";
    const text = `${title}\n${probText}\n\n`;
    const url = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(marketUrl)}`;
    window.open(url, "_blank", "noopener");
  }, [title, answers, currentProbability, marketUrl]);

  if (!open) return null;

  const crests = getMatchCrests(title);
  const isBinary = answers.length === 0 && currentProbability != null;
  const options = isBinary
    ? [
        { label: t('share.yes'), pct: Math.round(currentProbability * 100), color: OPTION_COLORS[0] },
        { label: t('share.no'), pct: 100 - Math.round(currentProbability * 100), color: OPTION_COLORS[1] },
      ]
    : answers.map((a, i) => ({
        label: displayAnswerLabel(a.answerLabel),
        pct: Math.round((a.probability ?? getAnswerProb(a)) * 100),
        color: getColor(i, answers.length),
        changes: getChanges(a),
      }));
  const leader = isBinary
    ? { ...options[0], changes: getChanges(probabilityChanges) }
    : options.reduce((best, o) => (!best || o.pct > best.pct ? o : best), null);

  return createPortal(
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 10000,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "rgba(0,0,0,0.65)", backdropFilter: "blur(8px)",
        fontFamily: FONT,
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          width: "min(95vw, 660px)",
          background: "#0d1525",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: "20px",
          overflow: "hidden",
          animation: "shareModalIn .2s ease-out",
        }}
        className="share-modal-panel"
      >
        {/* Header */}
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          padding: "18px 24px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}>
          <h2 style={{
            margin: 0,
            font: `700 18px ${FONT_HEAD}`,
            color: COLOR.text,
          }}>
            {t('share.title')}
          </h2>
          <button
            onClick={onClose}
            style={{
              background: "none", border: "none", cursor: "pointer",
              color: COLOR.muted, padding: "4px",
              display: "flex", alignItems: "center",
            }}
            onMouseEnter={(e) => e.currentTarget.style.color = COLOR.text}
            onMouseLeave={(e) => e.currentTarget.style.color = COLOR.muted}
          >
            <X size={20} />
          </button>
        </div>

        {/* Preview card */}
        <div style={{ padding: "20px 24px" }} className="share-modal-body">
          <div
            ref={cardRef}
            className="share-card"
            style={{
              display: "flex",
              borderRadius: "16px",
              overflow: "hidden",
              border: "1px solid rgba(255,255,255,0.08)",
              background: "radial-gradient(ellipse at 60% -30%, rgba(97,143,199,0.22), transparent 60%), #050811",
            }}
          >
            {/* Left — crests (or logo) */}
            <div className="share-side" style={{
              width: "150px", flexShrink: 0, background: "#0f1726",
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              gap: "8px", padding: "18px 12px",
            }}>
              {crests ? (
                <>
                  <img src={crests[0]} alt="" crossOrigin="anonymous" style={{ width: "84px", height: "84px", objectFit: "contain" }} />
                  <span style={{ font: `800 17px ${FONT_HEAD}`, color: COLOR.text, letterSpacing: "0.06em" }}>vs</span>
                  <img src={crests[1]} alt="" crossOrigin="anonymous" style={{ width: "84px", height: "84px", objectFit: "contain" }} />
                </>
              ) : (
                <img src={logoSrc} alt="Guardians Predictions" crossOrigin="anonymous" style={{ width: "100%", height: "auto", objectFit: "contain" }} />
              )}
            </div>

            {/* Right — market */}
            <div style={{ flex: 1, minWidth: 0, padding: "18px 20px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
                <span style={{ font: `500 11px ${FONT}`, color: COLOR.muted2 }}>
                  {totalVolume > 0 ? `Vol. ${formatMoney(totalVolume)}` : closesLabel || ""}
                </span>
                {crests && (
                  <img src={logoSrc} alt="Guardians Predictions" crossOrigin="anonymous" style={{ height: "18px", width: "auto", opacity: 0.85 }} />
                )}
              </div>

              <h3 className="share-card-title" style={{
                margin: 0, font: `700 19px/1.25 ${FONT_HEAD}`, color: COLOR.text, overflowWrap: "anywhere",
              }}>
                {title}
              </h3>

              {leader && (
                <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
                  <span style={{ font: `800 22px ${FONT_HEAD}`, color: COLOR.text }}>{leader.pct}%</span>
                  <span style={{ font: `500 13px ${FONT}`, color: COLOR.muted }}>{leader.label}</span>
                </div>
              )}

              {leader && <Sparkline changes={leader.changes} current={leader.pct / 100} />}

              <div className="share-card-options" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {options.map((o) => (
                  <div key={o.label} className="share-pill" style={{
                    flex: "1 1 0", minWidth: "fit-content", whiteSpace: "nowrap",
                    textAlign: "center", height: "32px", lineHeight: "32px",
                    padding: "0 10px", borderRadius: "10px",
                    background: `${o.color}1f`, color: o.color, fontFamily: FONT, fontSize: "12.5px", fontWeight: 600,
                  }}>
                    {`${o.label} ${o.pct}%`}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="share-actions" style={{
          display: "flex", gap: "10px",
          padding: "0 24px 22px",
          justifyContent: "center",
        }}>
          <ShareButton onClick={handleCopyLink} variant="secondary">
            <LinkIcon size={15} />
            {t('share.copyLink')}
          </ShareButton>
          <ShareButton onClick={handleCopyImage} variant="secondary">
            <Copy size={15} />
            {t('share.copyImage')}
          </ShareButton>
          <ShareButton onClick={handleShareX} variant="primary">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            {t('share.share')}
          </ShareButton>
        </div>
      </div>

      <style>{`
        @keyframes shareModalIn {
          from { opacity: 0; transform: scale(0.95) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @media (max-width: 520px) {
          .share-modal-body {
            padding: 14px !important;
          }
          .share-side {
            width: 110px !important;
          }
          .share-side img {
            width: 64px !important;
            height: 64px !important;
          }
          .share-card-title {
            font-size: 16px !important;
          }
          .share-actions {
            flex-wrap: wrap !important;
            padding: 0 14px 16px !important;
          }
          .share-actions button {
            flex: 1 1 auto !important;
            justify-content: center !important;
            padding: 10px 14px !important;
            font-size: 13px !important;
          }
        }
      `}</style>
    </div>,
    document.body,
  );
}

function ShareButton({ children, onClick, variant }) {
  const isPrimary = variant === "primary";
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: "8px",
        padding: "10px 20px",
        borderRadius: "12px",
        border: isPrimary ? "none" : "1px solid rgba(255,255,255,0.12)",
        background: isPrimary ? "#fff" : "rgba(255,255,255,0.05)",
        color: isPrimary ? "#0e121d" : COLOR.muted,
        font: `600 13px ${FONT}`,
        cursor: "pointer",
        transition: "all .15s",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-1px)";
        if (!isPrimary) e.currentTarget.style.color = COLOR.text;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        if (!isPrimary) e.currentTarget.style.color = COLOR.muted;
      }}
    >
      {children}
    </button>
  );
}
