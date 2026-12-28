import React, { useState, useEffect, useRef, useMemo } from "react";
import LoadingSpinner from '../loaders/LoadingSpinner';
import { Bookmark, ChartNoAxesColumn, Check, ChevronDown, ChevronLeft, Clock, Flag, Globe, Info, MessageSquare, Pencil, Share, TriangleAlert, User, Users, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip as RTooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import Navbar from "../navbar/Navbar";
import Footer from "../footer/Footer";
import { TopGlow } from "../ui/BlueGlow";
import NewMarketChart from "../charts/NewMarketChart";
import {
  useChartDateFormat,
  useRangeLabel,
  chartTouchHandlers,
  rangeButtonStyle,
  useElementWidth,
  thinXLabels,
} from "../charts/chartUtils";
import ActivityTabs from "../tabs/ActivityTabs";
import ResolveModalButton from "../modals/resolution/ResolveModalDark";
import { stewardUsernameFor } from "../markets/StewardTag";
import { displayAnswerLabel, displaySideLabel } from "../../helpers/answerLabels";
import { matchClock } from "../../helpers/matchClock";
import { displayMarketDescription } from "../../helpers/marketDescription";
import { demoKickoffFor, demoShownStartFor } from "../../helpers/demoLiveMatch";
import formatResolutionDate from "../../helpers/formatResolutionDate";
import { FONT, FONT_HEAD, COLOR, DETAIL_MAX_WIDTH } from "../../styles/darkTokens";
import { getMarketGroupDetails, updateMarketGroupScore } from "../../api/marketsApi";
import {
  submitBet,
  fetchUserShares,
  fetchSaleQuote,
  submitSale,
} from "../layouts/trade/TradeUtils";
import { USER_CREDIT_REFRESH_EVENT } from "../utils/userFinanceTools/FetchUserCredit";
import { API_URL } from "../../config";
import { useToast } from "../../hooks/useToast";
import ShareModal from "../modals/share/ShareModal";
import { useWatchToggle } from "../../hooks/useWatchToggle";
import { usePollWhileVisible } from "../../hooks/usePollWhileVisible";
import LoginModal from "../modals/login/LoginModal";
import ForgotPasswordModal from "../modals/forgotpassword/ForgotPasswordModal";
import { useAuth } from "../../helpers/AuthContent";
import { listMarketTags } from "../../api/marketTagsApi";
import { SkeletonRows } from "../layouts/activity/dark/activityKit";
import { YES_THEME, NO_THEME, getOptionTheme } from "../../styles/optionThemes";
import PositionSummary, { normalizePosition } from "./PositionSummary";
import RelatedMarkets from "./RelatedMarkets";
import { getFlag, isCrest } from "../../helpers/countryFlags";
import AmountInput from "./AmountInput";
import { formatMoney, formatMoneyCompact } from "../../helpers/currency";

// ─── design tokens ────────────────────────────────────────────────────────────

// Lays out chart end labels (sorted by y) so none overlap and all stay inside
// the chart: push down where they collide, then push back up from the bottom
// edge, so labels near 0% stack upwards instead of collapsing onto each other.
const spreadChartLabels = (sorted, labelH, chartH) => {
  sorted.forEach((s) => { s.y -= labelH / 2; });
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].y - sorted[i - 1].y < labelH) sorted[i].y = sorted[i - 1].y + labelH;
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    const max = i === sorted.length - 1 ? chartH - labelH : sorted[i + 1].y - labelH;
    if (sorted[i].y > max) sorted[i].y = max;
  }
  sorted.forEach((s) => { s.y = Math.max(0, s.y); });
};

const FONT_BODY = FONT;
const YES_GREEN = COLOR.yes;
const YES_TEXT = COLOR.yesText;
const NO_RED = COLOR.no;
const NO_TEXT = COLOR.noText;
const MUTED = COLOR.muted;
const MUTED2 = COLOR.muted2;
const MUTED3 = COLOR.muted3;
const TEXT = COLOR.text;
// Panels have no surface of their own: content sits directly on the page background.
const MARKET_CARD = { borderRadius: "24px" };

// Tags rarely change; keep the last list so later market pages render the
// sidebar immediately instead of popping it in after a fetch.
let tagsCache = null;

// ─── Skeleton placeholders (page renders before its data arrives) ────────────
const SKEL_BG = "rgba(255,255,255,0.07)";

function SkelBar({ w = "100%", h = 12, r = 6, style }) {
  return (
    <span
      aria-hidden="true"
      className="animate-pulse"
      style={{ display: "block", width: w, height: h, borderRadius: r, background: SKEL_BG, ...style }}
    />
  );
}

const TRADE_KEYFRAMES = `
      @keyframes gp-pulse { 0%,100%{opacity:.7;transform:scale(.9)} 50%{opacity:1;transform:scale(1)} }
      @keyframes gp-pulse-ring { 0%{opacity:.6;transform:scale(.8)} 100%{opacity:0;transform:scale(2)} }
      @keyframes mcPulse { 0%,100%{width:10px;height:10px;opacity:0.55} 50%{width:30px;height:30px;opacity:0} }
      @keyframes btn-shine{0%{transform:translateX(-160%) skewX(-18deg)}100%{transform:translateX(220%) skewX(-18deg)}}
      @keyframes btn-ripple{0%{transform:scale(0);opacity:.55}100%{transform:scale(1);opacity:0}}
      @keyframes btn-bounce{0%{transform:scale(.96)}60%{transform:scale(1.03)}100%{transform:scale(1)}}
      @keyframes btn-check-draw{0%{stroke-dashoffset:26}100%{stroke-dashoffset:0}}
      @keyframes btn-circle-draw{0%{stroke-dashoffset:63}100%{stroke-dashoffset:0}}
      @keyframes btn-label-in{0%{transform:translateY(8px);opacity:0}100%{transform:translateY(0);opacity:1}}
      @keyframes btn-success-pop{0%{transform:scale(.97)}45%{transform:scale(1.03)}100%{transform:scale(1)}}
`;

// Entry animation for a chart: progress 0 → 1 over `ms`, eased out. Lines are
// revealed left to right and the end percentages count up with it; hover is
// off until it finishes. Reduced motion skips straight to the end. It only
// plays once per market: refetches that remount the chart don't replay it.
let revealedChartKey = null;
function useChartReveal(key, ms = 900) {
  const [progress, setProgress] = useState(() =>
    (key != null && revealedChartKey === key) ||
    (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) ? 1 : 0,
  );
  useEffect(() => {
    if (progress === 1) return undefined;
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const x = Math.min(1, (now - start) / ms);
      setProgress(1 - Math.pow(1 - x, 3));
      if (x < 1) raf = requestAnimationFrame(tick);
      else revealedChartKey = key;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return progress;
}

// Clip that grows with the reveal; children outside it aren't drawn yet.
function RevealClip({ id, progress, width, height, children }) {
  if (progress >= 1) return children;
  return (
    <>
      <defs>
        <clipPath id={id}>
          <rect x="0" y="-10" width={Math.max(0, width * progress)} height={height + 20} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>{children}</g>
    </>
  );
}

// Soft fill under a chart line: its color fading out toward the baseline.
// Kept faint so it reads as depth, not as a second shape.
function AreaFill({ id, d, color, height, clipPath, opacity = 0.14 }) {
  if (!d) return null;
  // Step paths start with "M{x},{y}"; close the shape down to the baseline.
  const startX = d.slice(1).split(",")[0];
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={opacity} />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} V${height} H${startX} Z`} fill={`url(#${id})`} clipPath={clipPath} />
    </>
  );
}

// Skeleton heights match the real blocks they stand in for (measured on the
// binary, multi-option and match layouts), so nothing below them moves when
// the data swaps in.
const SKEL_H = {
  chart: 327,
  activity: 303, // tabs + rows; the option picker above it is real
  tradeBinary: 343,
  tradeMultiBase: 410,
  tradeMultiOption: 53,
};

// Text-shaped placeholder: transparent text on a pulsing bar, so it takes
// exactly the line box the real text will.
function SkelText({ children, style }) {
  return (
    <span
      aria-hidden="true"
      className="animate-pulse"
      style={{ color: "transparent", background: SKEL_BG, borderRadius: 6, userSelect: "none", ...style }}
    >
      {children}
    </span>
  );
}

// Same footprint and chrome as the real chart: the same range buttons (ALL
// active, as the chart starts), the volume on binary charts, then plot and
// axis placeholders.
function ChartSkeleton({ isMobile, volume }) {
  const { t } = useTranslation();
  const rangeLabel = useRangeLabel();
  const showVolume = volume != null;
  return (
    <div aria-busy="true" style={{ height: SKEL_H.chart, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: showVolume ? "space-between" : "flex-end", marginBottom: "12px" }}>
        {showVolume && (
          <span style={{ font: `600 13px ${FONT_BODY}`, color: "#5d7189" }}>
            + {formatMoney(volume)}
          </span>
        )}
        <div role="group" aria-label={t("chart.rangeSelector")} style={{ display: "flex", gap: "0" }}>
          {MC_RANGES.map((r) => (
            <button
              key={r}
              type="button"
              disabled
              tabIndex={-1}
              style={{ ...rangeButtonStyle({ active: r === "ALL", isMobile, font: FONT_BODY }), cursor: "default" }}
            >
              {rangeLabel(r)}
            </button>
          ))}
        </div>
      </div>
      <SkelBar h="auto" r={14} style={{ flex: 1, background: "rgba(255,255,255,0.04)" }} />
      <div style={{ display: "flex", justifyContent: "space-around", marginTop: 10 }}>
        {[0, 1, 2, 3, 4, 5].map((i) => <SkelBar key={i} w={34} h={9} />)}
      </div>
    </div>
  );
}

// Binary markets get the plain buy/sell panel; groups list their options on
// top of it, one row per option.
function TradePanelSkeleton({ options, binary }) {
  const showOptions = !binary && options?.length > 0;
  const height = showOptions
    ? SKEL_H.tradeMultiBase + SKEL_H.tradeMultiOption * options.length
    : SKEL_H.tradeBinary;
  return (
    <div aria-busy="true" style={{ height, overflow: "hidden", display: "flex", flexDirection: "column", gap: 12 }}>
      {showOptions && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {options.map((o, i) => {
            const theme = getOptionTheme(i, options.length);
            return (
              <div key={i} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                height: 45, boxSizing: "border-box", padding: "0 14px", borderRadius: 999,
                border: `1px solid ${i === 0 ? theme.border : "rgba(255,255,255,0.08)"}`,
                background: i === 0 ? theme.bg : "transparent",
                font: `600 13px ${FONT_BODY}`, color: TEXT,
              }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 999, background: theme.color }} />
                  {o.label}
                </span>
                <span style={{ color: theme.text }}>{o.pct}%</span>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <SkelBar h={30} r={8} />
        <SkelBar h={30} r={8} />
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <SkelBar h={38} r={999} />
        <SkelBar h={38} r={999} />
      </div>
      <SkelBar h={44} r={12} />
      <div style={{ display: "flex", gap: 8 }}>
        {[0, 1, 2].map((i) => <SkelBar key={i} h={28} r={8} />)}
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between" }}>
          <SkelBar w={90} h={10} />
          <SkelBar w={40} h={10} />
        </div>
      ))}
      <SkelBar h={46} r={999} style={{ marginTop: 4 }} />
    </div>
  );
}
// Borderless layout: sections are separated by spacing + hairlines instead of boxes.
const HAIRLINE = { height: "1px", background: "rgba(255,255,255,0.07)", flexShrink: 0 };

const PRESETS = [10, 50, 100];

// ─── helpers ──────────────────────────────────────────────────────────────────
const fmt = (n) => {
  if (n >= 1000) return (n / 1000).toFixed(1) + "k";
  return String(Math.round(n));
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
function formatTick(ts) {
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
function formatTooltipDate(ts) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${hh}:${mm}`;
}

function getAnswerProb(answer) {
  const raw = Array.isArray(answer?.probabilityChanges)
    ? answer.probabilityChanges
    : Array.isArray(answer?.summary?.probabilityChanges)
      ? answer.summary.probabilityChanges
      : [];
  if (raw.length > 0) {
    // Sort by timestamp to guarantee we get the most recent value
    const sorted = [...raw].sort((a, b) => {
      const ta = new Date(a.timestamp || a.Timestamp).getTime();
      const tb = new Date(b.timestamp || b.Timestamp).getTime();
      return ta - tb;
    });
    const last = sorted[sorted.length - 1];
    const p = Number(last.probability ?? last.Probability);
    if (Number.isFinite(p)) return p;
  }
  const fallback =
    answer?.market?.lastProbability ??
    answer?.summary?.lastProbability ??
    answer?.market?.market?.initialProbability ??
    0.5;
  return Number.isFinite(Number(fallback)) ? Number(fallback) : 0.5;
}

function buildChartData(answers, timeFilter, now = Date.now()) {
  const cutoffMs = {
    LIVE: 7_200_000,
    "1H": 3_600_000,
    "1D": 86_400_000,
    "1W": 604_800_000,
  };
  const cutoff = timeFilter === "ALL" ? 0 : now - (cutoffMs[timeFilter] || 0);

  const series = answers.map((a) => {
    const changes = Array.isArray(a.probabilityChanges)
      ? a.probabilityChanges
      : Array.isArray(a.summary?.probabilityChanges)
        ? a.summary.probabilityChanges
        : [];
    return changes
      .map((c) => ({
        t: new Date(c.timestamp || c.Timestamp).getTime(),
        p: Number(c.probability ?? c.Probability),
      }))
      .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.p))
      .sort((a, b) => a.t - b.t);
  });

  // For each series, find the last known value before cutoff to use as anchor
  const anchors = series.map((s, i) => {
    if (cutoff === 0) return null;
    const before = s.filter((c) => c.t < cutoff);
    if (!before.length) return null;
    return { t: cutoff, p: before[before.length - 1].p };
  });

  const initialProbs = answers.map((a) => getAnswerProb(a));

  const getValAt = (s, init, t) => {
    for (let j = s.length - 1; j >= 0; j--) {
      if (s[j].t <= t) return s[j].p;
    }
    return init;
  };

  // Build series augmented with anchor points
  const augmented = series.map((s, i) =>
    anchors[i]
      ? [anchors[i], ...s.filter((c) => c.t >= cutoff)]
      : s.filter((c) => cutoff === 0 || c.t >= cutoff),
  );

  const tsSet = new Set();
  augmented.forEach((s) => s.forEach((p) => tsSet.add(p.t)));
  tsSet.add(now);
  const sortedTs = [...tsSet].sort((a, b) => a - b);

  return sortedTs.map((t) => {
    const point = { t };
    augmented.forEach((s, i) => {
      point[`o${i}`] = Math.round(getValAt(s, initialProbs[i], t) * 1000) / 10;
    });
    return point;
  });
}

// ─── responsive hook ─────────────────────────────────────────────────────────
function useIsMobile(bp = 768) {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < bp);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${bp - 1}px)`);
    const h = (e) => setIsMobile(e.matches);
    mq.addEventListener("change", h);
    setIsMobile(mq.matches);
    return () => mq.removeEventListener("change", h);
  }, [bp]);
  return isMobile;
}

// ─── Live pulse dot ──────────────────────────────────────────────────────────
const LivePulse = () => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
    <span style={{ position: "relative", width: "8px", height: "8px" }}>
      <span style={{
        position: "absolute", inset: 0, borderRadius: "50%",
        background: "#4ade80", animation: "gp-pulse 2s ease-in-out infinite",
      }} />
      <span style={{
        position: "absolute", inset: "-3px", borderRadius: "50%",
        border: "1.5px solid #4ade80", opacity: 0,
        animation: "gp-pulse-ring 2s ease-out infinite",
      }} />
    </span>
    <span style={{ font: `600 11px ${FONT_BODY}`, color: "#4ade80", letterSpacing: ".04em" }}>LIVE</span>
    <style>{TRADE_KEYFRAMES}</style>
  </span>
);

// ─── Chart tooltip (all options) ─────────────────────────────────────────────
const MultiAllTooltip = ({ active, payload, label, answers, timeFilter }) => {
  if (!active || !payload?.length) return null;
  const d = new Date(label);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const timeStr = timeFilter === "LIVE" ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  return (
    <div
      style={{
        background: "rgba(10,20,36,0.97)",
        border: "1px solid rgba(255,255,255,0.12)",
        borderRadius: "12px",
        padding: "12px 16px",
        fontFamily: FONT_BODY,
        minWidth: "160px",
      }}
    >
      <div
        style={{
          font: `600 11px ${FONT_BODY}`,
          color: MUTED2,
          marginBottom: "10px",
        }}
      >
        {timeStr}
      </div>
      {answers.map((a, i) => {
        const t = getOptionTheme(i, answers.length);
        const entry = payload.find((p) => p.dataKey === `o${i}`);
        const val = entry?.value;
        return (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: i < answers.length - 1 ? "7px" : 0,
            }}
          >
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: t.color,
                flexShrink: 0,
              }}
            />
            <span
              style={{
                font: `500 12px ${FONT_BODY}`,
                color: "#b7c6d6",
                flex: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: "110px",
              }}
            >
              {displayAnswerLabel(a.answerLabel)}
            </span>
            <span
              style={{
                font: `800 13px ${FONT_HEAD}`,
                color: t.color,
                marginLeft: "auto",
              }}
            >
              {val != null ? `${val.toFixed(1)}%` : "—"}
            </span>
          </div>
        );
      })}
    </div>
  );
};

// ─── Multi-option chart (pure SVG, real data) ────────────────────────────────
const MC_RANGES = ["1H", "6H", "1D", "1W", "1M", "ALL"];
const MC_WINDOW_MS = {
  "1H": 3600_000,
  "6H": 6 * 3600_000,
  "1D": 86400_000,
  "1W": 7 * 86400_000,
  "1M": 30 * 86400_000,
  ALL: 0,
};
const MC_LABEL_STEP = {
  "1H": 15 * 60_000,
  "6H": 60 * 60_000,
  "1D": 4 * 3600_000,
  "1W": 86400_000,
  "1M": 5 * 86400_000,
  ALL: 7 * 86400_000,
};

function mcAvoidCollisions(rawTops, minGap = 20, maxTop = 82) {
  const arr = rawTops.map((t, i) => ({ t, i })).sort((a, b) => a.t - b.t);
  for (let iter = 0; iter < 60; iter++) {
    let moved = false;
    for (let j = 1; j < arr.length; j++) {
      if (arr[j].t - arr[j - 1].t < minGap) {
        const mid = (arr[j].t + arr[j - 1].t) / 2;
        arr[j - 1].t = mid - minGap / 2;
        arr[j].t = mid + minGap / 2;
        moved = true;
      }
    }
    if (!moved) break;
  }
  if (arr[arr.length - 1].t > maxTop) {
    const excess = arr[arr.length - 1].t - maxTop;
    arr.forEach((a) => {
      a.t -= excess;
    });
  }
  const out = new Array(rawTops.length);
  arr.forEach(({ t, i }) => {
    out[i] = t;
  });
  return out;
}

function MultiOptionChart({ answers, selectedIdx, onSelectIdx }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [range, setRange] = useState("ALL");
  const [hoverT, setHoverT] = useState(null);
  const chartRef = useRef(null);
  const { fmtX, fmtTip, fmtDay } = useChartDateFormat(range);
  const rangeLabel = useRangeLabel();
  const chartWidth = useElementWidth(chartRef);

  const [liveNow, setLiveNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setLiveNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  // Fixed Y-axis 0-100%
  const CHART_H = 280;
  const W = 1000;
  const yOf = (p) => CHART_H - p * CHART_H;
  const Y_TICKS = [1, 0.75, 0.5, 0.25, 0];

  // Parse all series
  const allSeriesChanges = useMemo(() =>
    answers.map((a) => {
      const raw = Array.isArray(a.probabilityChanges)
        ? a.probabilityChanges
        : Array.isArray(a.summary?.probabilityChanges)
          ? a.summary.probabilityChanges
          : [];
      return raw
        .map((c) => ({
          t: new Date(c.timestamp || c.Timestamp).getTime(),
          p: Number(c.probability ?? c.Probability),
        }))
        .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.p))
        .sort((a, b) => a.t - b.t);
    }),
    [answers],
  );

  // Compute window
  const allTimestamps = useMemo(() => {
    const ts = [];
    allSeriesChanges.forEach(s => s.forEach(c => ts.push(c.t)));
    return ts.sort((a, b) => a - b);
  }, [allSeriesChanges]);

  const windowMs = range === "ALL"
    ? (allTimestamps.length > 1 ? liveNow - allTimestamps[0] + 3600_000 : 7 * 86400_000)
    : MC_WINDOW_MS[range];
  const winStart = liveNow - windowMs;

  const seriesData = useMemo(() =>
    answers.map((a, i) => {
      const changes = allSeriesChanges[i];
      const curP = Math.max(0.001, Math.min(0.999, getAnswerProb(a)));
      const before = changes.filter((c) => c.t < winStart);
      const within = changes.filter((c) => c.t >= winStart && c.t < liveNow);
      const anchorP = before.length
        ? before[before.length - 1].p
        : within.length ? within[0].p : curP;
      return [{ t: winStart, p: anchorP }, ...within, { t: liveNow, p: curP }];
    }),
    [answers, allSeriesChanges, winStart, liveNow],
  );

  const lastProbs = seriesData.map((s) => s[s.length - 1]?.p ?? 0.5);

  const xOf = (t) => Math.min(W, Math.max(0, ((t - winStart) / windowMs) * W));

  const getValAt = (series, t) => {
    let v = series[0]?.p ?? 0.5;
    for (const c of series) {
      if (c.t <= t) v = c.p;
      else break;
    }
    return v;
  };

  // Step path builder
  const ptsToD = (pts) => {
    if (pts.length < 2) return "";
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++)
      d += ` H${pts[i][0].toFixed(1)} V${pts[i][1].toFixed(1)}`;
    return d;
  };

  const paths = seriesData.map((series) => {
    const pts = series.map((c) => [xOf(c.t), yOf(c.p)]);
    return { d: ptsToD(pts), last: pts[pts.length - 1] };
  });

  // Hover + drag-select
  const [dragState, setDragState] = useState(null);
  const [rangeSelect, setRangeSelect] = useState(null);
  const dragStartRef = useRef(null);

  useEffect(() => { setRangeSelect(null); setDragState(null); }, [range]);

  const getFrac = (e) => {
    const el = chartRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const reveal = useChartReveal(answers.map((a) => a.marketId).join(","));
  const revealing = reveal < 1;

  const onMove = (e) => {
    if (revealing) return;
    const frac = getFrac(e);
    if (dragStartRef.current != null) {
      setDragState({ f1: dragStartRef.current, f2: frac });
      setHoverT(null);
      return;
    }
    if (!rangeSelect) setHoverT(winStart + frac * windowMs);
  };
  const touchHandlers = chartTouchHandlers({
    getFrac, disabled: !!rangeSelect || revealing, winStart, windowMs, setHoverT,
  });
  const onLeave = () => { if (!dragStartRef.current) setHoverT(null); };

  const onDown = (e) => {
    if (e.button !== 0 || revealing) return;
    const frac = getFrac(e);
    dragStartRef.current = frac;
    setDragState({ f1: frac, f2: frac });
    setRangeSelect(null);
    setHoverT(null);
    e.preventDefault();
    const moveG = (ev) => setDragState({ f1: dragStartRef.current, f2: getFrac(ev) });
    const upG = (ev) => {
      const f = getFrac(ev);
      const s = dragStartRef.current;
      dragStartRef.current = null;
      const lo = Math.min(s, f), hi = Math.max(s, f);
      if (hi - lo < 0.01) { setDragState(null); setRangeSelect(null); }
      else { setDragState(null); setRangeSelect({ f1: lo, f2: hi }); }
      window.removeEventListener("mousemove", moveG);
      window.removeEventListener("mouseup", upG);
    };
    window.addEventListener("mousemove", moveG);
    window.addEventListener("mouseup", upG);
  };

  const activeRange = dragState || rangeSelect;
  const rangeInfo = activeRange ? (() => {
    const lo = Math.min(activeRange.f1, activeRange.f2);
    const hi = Math.max(activeRange.f1, activeRange.f2);
    const t1 = winStart + lo * windowMs;
    const t2 = winStart + hi * windowMs;
    return {
      t1, t2, x1: lo * W, x2: hi * W,
      deltas: seriesData.map((s) => {
        const p1 = getValAt(s, t1), p2 = getValAt(s, t2);
        return { pEnd: p2, delta: p2 - p1 };
      }),
    };
  })() : null;

  const hover = hoverT == null ? null : (() => {
    const hx = xOf(hoverT);
    const hProbs = seriesData.map((s) => getValAt(s, hoverT));
    return { x: hx, frac: hx / W, probs: hProbs, ys: hProbs.map(yOf), time: hoverT };
  })();

  const labelStepMs = range === "ALL"
    ? (windowMs > 60 * 86400_000 ? 30 * 86400_000 : windowMs > 14 * 86400_000 ? 7 * 86400_000 : 86400_000)
    : MC_LABEL_STEP[range];
  const firstT = Math.ceil(winStart / labelStepMs) * labelStepMs;
  const rawXLabels = [];
  for (let t = firstT; t <= liveNow + labelStepMs * 0.1; t += labelStepMs) {
    const frac = (t - winStart) / windowMs;
    if (frac >= 0 && frac <= 1) rawXLabels.push({ t, leftPct: frac * 100 });
  }
  const xLabels = thinXLabels(rawXLabels, chartWidth, fmtX);

  // End label collision avoidance — big enough gap so 24px number doesn't cover neighbor's name
  const labelH = 52;
  const endItems = answers.map((a, i) => ({
    idx: i,
    label: displayAnswerLabel(a.answerLabel).length > 16 ? displayAnswerLabel(a.answerLabel).slice(0, 15) + "…" : displayAnswerLabel(a.answerLabel),
    prob: lastProbs[i],
    y: yOf(lastProbs[i]),
    theme: getOptionTheme(i, answers.length),
  }));
  const sortedEnd = [...endItems].sort((a, b) => a.y - b.y);
  spreadChartLabels(sortedEnd, labelH, CHART_H);

  return (
    <div style={{ userSelect: "none", WebkitUserSelect: "none" }}>
      <style>{`
        @keyframes mcPulse2{0%,100%{transform:translate(-50%,-50%) scale(1);opacity:.7}50%{transform:translate(-50%,-50%) scale(2.2);opacity:0}}
      `}</style>

      {/* Range selector */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "flex-end",
        marginBottom: "12px",
      }}>
        <div role="group" aria-label={t("chart.rangeSelector")} style={{ display: "flex", gap: "0" }}>
          {MC_RANGES.map((r) => (
            <button key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => { setRange(r); setHoverT(null); }}
              style={rangeButtonStyle({ active: r === range, isMobile, font: FONT_BODY })}
            >
              {rangeLabel(r)}
            </button>
          ))}
        </div>
      </div>

      {/* Chart area */}
      <div style={{ display: "flex", position: "relative" }}>
        <div
          style={{ flex: 1, minWidth: 0, position: "relative", touchAction: "pan-y", cursor: revealing ? "default" : "crosshair" }}
          ref={chartRef}
          onMouseMove={onMove}
          onMouseDown={onDown}
          onMouseLeave={onLeave}
          {...touchHandlers}
        >
          <svg
            viewBox={`0 0 ${W} ${CHART_H}`}
            preserveAspectRatio="none"
            style={{ width: "100%", height: isMobile ? "200px" : "260px", display: "block", overflow: "visible" }}
          >
            {/* Range highlight */}
            {rangeInfo && (
              <rect x={rangeInfo.x1} y="0" width={rangeInfo.x2 - rangeInfo.x1} height={CHART_H}
                fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
            )}

            {/* Grid */}
            {Y_TICKS.map((tick) => (
              <line key={tick} x1="0" y1={yOf(tick)} x2={W} y2={yOf(tick)}
                stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            ))}

            <defs>
              {hover && (
                <clipPath id="mc-left-clip">
                  <rect x="0" y="0" width={hover.x} height={CHART_H} />
                </clipPath>
              )}
              {rangeInfo && (
                <clipPath id="mc-range-clip">
                  <rect x={rangeInfo.x1} y="0" width={rangeInfo.x2 - rangeInfo.x1} height={CHART_H} />
                </clipPath>
              )}
            </defs>

            <RevealClip id="mc-reveal" progress={reveal} width={W} height={CHART_H}>
            {/* Fainter than the binary chart's: with several lines, filling
                one should only hint which option is selected. */}
            <AreaFill
              id="mc-area"
              d={paths[selectedIdx]?.d}
              color={getOptionTheme(selectedIdx, answers.length).color}
              height={CHART_H}
              opacity={0.08}
              clipPath={hover ? "url(#mc-left-clip)" : rangeInfo ? "url(#mc-range-clip)" : undefined}
            />

            {/* Lines */}
            {paths.map((p, i) => {
              const theme = getOptionTheme(i, answers.length);
              const isSel = i === selectedIdx;
              const sw = isSel ? 2.8 : 2;
              const isGreyed = hover || !!rangeInfo;
              const clipId = hover ? "url(#mc-left-clip)" : rangeInfo ? "url(#mc-range-clip)" : undefined;
              return (
                <g key={i} style={{ cursor: "pointer" }} onClick={() => onSelectIdx(i)}>
                  <path d={p.d} fill="none" strokeLinejoin="round"
                    stroke={isGreyed ? "rgba(255,255,255,0.12)" : theme.color}
                    strokeWidth={sw} strokeOpacity={isGreyed ? 1 : isSel ? 1 : 0.7} />
                  {clipId && (
                    <path d={p.d} fill="none" strokeLinejoin="round"
                      stroke={theme.color} strokeWidth={sw + 0.5}
                      strokeOpacity={isSel ? 1 : 0.85} clipPath={clipId} />
                  )}
                </g>
              );
            })}
            </RevealClip>

            {/* Hover crosshair */}
            {hover && (
              <line x1={hover.x} y1="0" x2={hover.x} y2={CHART_H}
                stroke="rgba(255,255,255,0.25)" strokeWidth="1" strokeDasharray="4 4" />
            )}
          </svg>

          {/* Pulsing end dots */}
          {!revealing && !hover && !rangeInfo && paths.map((p, i) => {
            const theme = getOptionTheme(i, answers.length);
            if (!p.last) return null;
            const leftPct = (p.last[0] / W) * 100;
            const topPct = (p.last[1] / CHART_H) * 100;
            return (
              <div key={`mc-pulse-${i}`} style={{
                position: "absolute", left: `${leftPct}%`, top: `${topPct}%`,
                transform: "translate(-50%, -50%)", pointerEvents: "none",
              }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: theme.color }} />
                <div style={{
                  position: "absolute", top: "50%", left: "50%",
                  width: 8, height: 8, borderRadius: "50%",
                  border: `2px solid ${theme.color}`,
                  animation: "mcPulse2 2s infinite",
                }} />
              </div>
            );
          })}

          {/* Hover dots */}
          {hover && hover.probs.map((prob, i) => {
            const theme = getOptionTheme(i, answers.length);
            return (
              <div key={`hdot-${i}`} style={{
                position: "absolute",
                left: `${(hover.x / W) * 100}%`,
                top: `${(hover.ys[i] / CHART_H) * 100}%`,
                transform: "translate(-50%, -50%)",
                width: i === selectedIdx ? 10 : 8,
                height: i === selectedIdx ? 10 : 8,
                borderRadius: "50%",
                background: "#0e121d",
                border: `2.5px solid ${theme.color}`,
                pointerEvents: "none",
              }} />
            );
          })}

          {/* Hover tooltip */}
          {hover && (
            <div style={{
              position: "absolute", top: -24,
              left: hover.frac > 0.6 ? "auto" : `${(hover.x / W) * 100}%`,
              right: hover.frac > 0.6 ? `${(1 - hover.x / W) * 100}%` : "auto",
              transform: hover.frac > 0.6 ? "none" : "translateX(-50%)",
              font: `600 12px ${FONT_BODY}`, color: "#8ca0b6",
              whiteSpace: "nowrap", pointerEvents: "none",
              background: "rgba(14,18,29,0.85)", padding: "3px 8px",
              borderRadius: "6px", zIndex: 20,
            }}>
              {fmtTip(new Date(hover.time))}
            </div>
          )}

          {/* Range date + close button */}
          {rangeInfo && !dragState && (() => {
            const midPct = ((rangeInfo.x1 + rangeInfo.x2) / 2 / W) * 100;
            return (
              <div style={{
                position: "absolute", top: "-24px",
                left: `${midPct}%`, transform: "translateX(-50%)",
                display: "flex", alignItems: "center", gap: "6px",
                pointerEvents: "auto", zIndex: 20,
                background: "rgba(14,18,29,0.85)", padding: "3px 8px",
                borderRadius: "6px", whiteSpace: "nowrap",
              }}>
                <span style={{ font: `600 12px ${FONT_BODY}`, color: "#8ca0b6" }}>
                  {fmtDay(new Date(rangeInfo.t1))}
                  {" – "}
                  {fmtDay(new Date(rangeInfo.t2))}
                </span>
                <button onClick={() => { setRangeSelect(null); setDragState(null); }}
                  style={{ background: "none", border: "none", color: "#5d7189",
                    font: `700 12px ${FONT_BODY}`, cursor: "pointer", padding: "0 2px", lineHeight: 1, display: "flex" }}>
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            );
          })()}

          {/* Labels — follow hover/range or stick to end */}
          {(() => {
            const useRange = rangeInfo && !hover;
            // Compute probs and position
            const probs = hover
              ? hover.probs
              : useRange
                ? rangeInfo.deltas.map(d => d.pEnd)
                : lastProbs;
            const yPositions = probs.map(p => yOf(p));

            // Collision avoidance
            const items = answers.map((a, i) => ({
              idx: i, y: yPositions[i],
              label: displayAnswerLabel(a.answerLabel).length > 16 ? displayAnswerLabel(a.answerLabel).slice(0, 15) + "…" : displayAnswerLabel(a.answerLabel),
              theme: getOptionTheme(i, answers.length),
            }));
            const sorted = [...items].sort((a, b) => a.y - b.y);
            const lblH = 56;
            spreadChartLabels(sorted, lblH, CHART_H);

            // Left position
            const leftPos = hover
              ? `calc(${(hover.x / W) * 100}% + 14px)`
              : useRange
                ? `calc(${(rangeInfo.x2 / W) * 100}% + 14px)`
                : undefined; // right-aligned

            return items.map((item) => {
              const adj = sorted.find(s => s.idx === item.idx);
              const yPos = adj ? adj.y : item.y;
              const prob = probs[item.idx];
              // Counts up with the entry animation (hover is off until then).
              const shown = prob * reveal;
              const pctStr = reveal < 1 || shown >= 0.01 ? `${Math.round(shown * 100)}%` : `${(shown * 100).toFixed(1)}%`;
              const delta = useRange ? rangeInfo.deltas[item.idx].delta : null;
              const deltaPct = delta != null ? Math.round(delta * 1000) / 10 : null;
              return (
                <div key={item.idx} style={{
                  position: "absolute",
                  ...(leftPos
                    ? { left: leftPos }
                    : { right: 0, transform: "translateX(calc(100% + 14px))" }),
                  top: `${(yPos / CHART_H) * 100}%`,
                  whiteSpace: "nowrap", pointerEvents: "none", zIndex: 5,
                  transition: hover ? "none" : "top 0.3s ease, left 0.3s ease",
                }}>
                  <div style={{ font: `600 12px ${FONT_BODY}`, color: item.theme.color, lineHeight: 1.2 }}>
                    {item.label}
                  </div>
                  <div style={{ font: `800 24px ${FONT_HEAD}`, color: item.theme.color, lineHeight: 1.1 }}>
                    {pctStr}
                  </div>
                  {deltaPct != null && (
                    <div style={{
                      font: `700 11px ${FONT_BODY}`,
                      color: deltaPct >= 0 ? "rgba(255,255,255,0.9)" : "#ff6b7a",
                    }}>
                      {deltaPct >= 0 ? "▲" : "▼"} {Math.abs(deltaPct)}%
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </div>

        {/* Y-axis */}
        <div style={{
          flexShrink: 0, width: "44px",
          height: isMobile ? "200px" : "260px",
          display: "flex", flexDirection: "column", justifyContent: "space-between",
          paddingLeft: "10px",
          marginLeft: isMobile ? "60px" : "80px",
        }}>
          {Y_TICKS.map((tick) => (
            <span key={tick} style={{
              font: `500 11px ${FONT_BODY}`,
              color: "rgba(255,255,255,0.28)",
              lineHeight: 1,
            }}>
              {Math.round(tick * 100)}%
            </span>
          ))}
        </div>
      </div>

      {/* X-axis */}
      <div style={{
        position: "relative", height: "22px", marginTop: "8px",
        marginRight: isMobile ? "104px" : "124px",
      }}>
        {xLabels.map(({ t, leftPct }) => (
          <span key={t} style={{
            position: "absolute", left: `${leftPct}%`,
            transform: "translateX(-50%)",
            font: `500 11px ${FONT_BODY}`, color: "rgba(255,255,255,0.3)",
            whiteSpace: "nowrap",
          }}>
            {fmtX(new Date(t))}
          </span>
        ))}
      </div>

    </div>
  );
}

// ─── sell helpers ─────────────────────────────────────────────────────────────
function buildMCSaleSuccessMessage(data, t) {
  const dust = Number(data?.dust) || 0;
  const netProceeds = Number(data?.netProceeds ?? data?.saleValue) || 0;
  const base = t('marketDetails.saleDone', { shares: data.sharesSold, credits: netProceeds });
  return dust > 0 ? `${base} ${t('marketDetails.saleDust', { credits: dust })}` : base;
}

const EMPTY_MC_SHARES = { yesSharesOwned: 0, noSharesOwned: 0, value: 0, yesSellableValue: 0, noSellableValue: 0 };

function MCNormalizeShares(data) {
  if (!data) return EMPTY_MC_SHARES;
  if (Array.isArray(data)) return MCNormalizeShares(data[0]);
  return {
    yesSharesOwned: data.yesSharesOwned ?? data.YesSharesOwned ?? 0,
    noSharesOwned: data.noSharesOwned ?? data.NoSharesOwned ?? 0,
    value: data.value ?? data.Value ?? 0,
    yesSellableValue: data.yesSellableValue ?? 0,
    noSellableValue: data.noSellableValue ?? 0,
  };
}

function MCSellQuotePanel({ quote, quoteError, isLoading, onSelectAmount }) {
  const { t } = useTranslation();
  if (isLoading)
    return (
      <div
        style={{
          padding: "10px 12px",
          borderRadius: "10px",
          border: "1px solid rgba(255,255,255,0.1)",
          background: "rgba(255,255,255,0.04)",
          font: `500 12px ${FONT_BODY}`,
          color: MUTED2,
        }}
      >
        {t('marketDetails.saleCalculating')}
      </div>
    );
  if (quoteError)
    return (
      <div
        style={{
          background: "rgba(251,91,107,0.12)",
          border: "1px solid rgba(251,91,107,0.3)",
          borderRadius: "8px",
          padding: "10px 12px",
          font: `500 12px ${FONT_BODY}`,
          color: "#fb8b96",
        }}
      >
        {quoteError}
      </div>
    );
  if (!quote) return null;

  const dust = Number(quote.dust) || 0;
  const note = quote.allowed
    ? (dust > 0 ? t('marketDetails.saleDust', { credits: dust }) : '')
    : t('marketDetails.saleDustTooHigh', { credits: dust });

  const panelColor = quote.allowed
    ? { border: "rgba(186,214,89,0.3)", bg: "rgba(186,214,89,0.07)" }
    : { border: "rgba(255,193,7,0.35)", bg: "rgba(255,193,7,0.07)" };

  return (
    <div
      style={{
        borderRadius: "10px",
        border: `1px solid ${panelColor.border}`,
        background: panelColor.bg,
        padding: "12px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span style={{ font: `700 13px ${FONT_BODY}`, color: TEXT }}>
          {t('marketDetails.salePreview')}
        </span>
        <span
          style={{
            font: `600 11px ${FONT_BODY}`,
            color: quote.allowed ? "#C6E06C" : "#ffc107",
            background: "rgba(255,255,255,0.07)",
            borderRadius: "6px",
            padding: "2px 8px",
          }}
        >
          {t(quote.allowed ? 'marketDetails.saleAllowed' : 'marketDetails.saleAdjust')}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          font: `600 12px ${FONT_BODY}`,
        }}
      >
        <span style={{ color: MUTED2 }}>{t('marketDetails.saleOrder')}</span>
        <span style={{ color: TEXT }}>{quote.requestedCredits}</span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          font: `600 12px ${FONT_BODY}`,
        }}
      >
        <span style={{ color: MUTED2 }}>{t('marketDetails.saleCredits')}</span>
        <span style={{ color: "#C6E06C" }}>
          {quote.netProceeds ?? quote.saleValue}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          font: `600 12px ${FONT_BODY}`,
        }}
      >
        <span style={{ color: MUTED2 }}>{t('marketDetails.sharesSold')}</span>
        <span style={{ color: TEXT }}>{quote.sharesSold}</span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          font: `600 12px ${FONT_BODY}`,
        }}
      >
        <span style={{ color: MUTED2 }}>{t('marketDetails.saleValuePerShare')}</span>
        <span style={{ color: TEXT }}>{quote.valuePerShare}</span>
      </div>
      {note && (
        <div style={{ font: `500 11px ${FONT_BODY}`, color: MUTED2 }}>
          {note}
        </div>
      )}
      {!quote.allowed && quote.suggestedAmounts?.length > 0 && (
        <div>
          <div
            style={{
              font: `600 11px ${FONT_BODY}`,
              color: MUTED2,
              marginBottom: "6px",
            }}
          >
            {t('marketDetails.saleTryAmount')}
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {quote.suggestedAmounts.map((s) => (
              <button
                key={s}
                onClick={() => onSelectAmount(s)}
                style={{
                  padding: "4px 10px",
                  borderRadius: "6px",
                  background: "rgba(255,255,255,0.10)",
                  border: "none",
                  color: TEXT,
                  font: `600 12px ${FONT_BODY}`,
                  cursor: "pointer",
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MCYesNoButton({ outcome, label, price, active, onClick }) {
  const isYes = outcome === "YES";
  const accentText = isYes ? "#C6E06C" : "#fb8b96";

  return (
    <button
      onClick={onClick}
      style={{
        flex: 1,
        padding: "11px 16px",
        cursor: "pointer",
        font: `700 14px ${FONT_BODY}`,
        transition: "all .15s",
        border: "none",
        borderRadius: "999px",
        background: active
          ? isYes
            ? "linear-gradient(180deg,#BAD659,#AABA49)"
            : "linear-gradient(180deg,#fb5b6b,#e11d48)"
          : isYes
            ? "rgba(186,214,89,0.08)"
            : "rgba(244,63,94,0.08)",
        color: active ? "#000" : accentText,
      }}
    >
      {label}{price != null && ` ${price}%`}
    </button>
  );
}

// ─── Multi-choice trade panel ─────────────────────────────────────────────────
function MultiChoiceTradePanel({
  answers,
  selectedIdx,
  onSelectIdx,
  token,
  isLoggedIn,
  isMarketOpen,
  onSuccess,
  binary = false,
  yesLabel,
  noLabel,
  onSideChange,
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const sideLabel = (o) => displaySideLabel(o, o === "YES" ? yesLabel : noLabel);
  const { login } = useAuth();
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [tab, setTab] = useState("buy");
  const [buyOutcome, setBuyOutcome] = useState("YES");
  const [amount, setAmount] = useState(10);
  const [projection, setProjection] = useState(null);
  const [projLoading, setProjLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const debounceRef = useRef(null);
  const [buyPhase, setBuyPhase] = useState("idle"); // 'idle' | 'success'
  const [buyRipple, setBuyRipple] = useState(null);
  const [buyBouncing, setBuyBouncing] = useState(false);
  const [buyHover, setBuyHover] = useState(false);
  const buyTimers = useRef({});

  // sell state
  const [sellShares, setSellShares] = useState(EMPTY_MC_SHARES);
  const [sellOutcome, setSellOutcome] = useState("YES");
  const [sellSharesLoading, setSellSharesLoading] = useState(false);
  const [position, setPosition] = useState(null);
  const [positionTick, setPositionTick] = useState(0);
  const [sellAmount, setSellAmount] = useState(1);
  const [saleQuote, setSaleQuote] = useState(null);
  const [quoteError, setQuoteError] = useState("");
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [isSellSubmitting, setIsSellSubmitting] = useState(false);

  const selectedAnswer = answers[selectedIdx];
  // Answer objects are replaced on every live poll; effects key off the id so
  // a poll alone doesn't reset what the user typed.
  const selectedMarketId = selectedAnswer?.marketId;
  const optionSuffix = binary ? "" : ` — ${displayAnswerLabel(selectedAnswer?.answerLabel) || "Option"}`;

  useEffect(() => { onSideChange?.(buyOutcome); }, [buyOutcome, onSideChange]);
  const currentProb = selectedAnswer ? getAnswerProb(selectedAnswer) : 0.5;
  const priceCents = Math.round(currentProb * 100);

  useEffect(() => {
    if (!token || !selectedMarketId) {
      setPosition(null);
      return undefined;
    }
    let cancelled = false;
    fetchUserShares(selectedMarketId, token)
      .then((data) => { if (!cancelled) setPosition(normalizePosition(data)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, selectedMarketId, positionTick]);

  // Fetch projection on answer, amount or live price change
  useEffect(() => {
    if (!selectedMarketId || !amount || amount < 1) {
      setProjection(null);
      return;
    }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setProjLoading(true);
      try {
        const res = await fetch(
          `${API_URL}/v0/marketprojection/${selectedMarketId}/${amount}/${buyOutcome}/`,
        );
        if (res.ok) setProjection(await res.json());
        else setProjection(null);
      } catch {
        setProjection(null);
      } finally {
        setProjLoading(false);
      }
    }, 400);
    return () => clearTimeout(debounceRef.current);
  }, [selectedMarketId, amount, buyOutcome, currentProb]);

  // Load shares for selected answer when switching to sell tab
  useEffect(() => {
    if (tab !== "sell" || !token || !selectedMarketId) {
      setSellShares(EMPTY_MC_SHARES);
      setSaleQuote(null);
      setQuoteError("");
      return;
    }
    setSellSharesLoading(true);
    fetchUserShares(selectedMarketId, token)
      .then((data) => {
        const normalized = MCNormalizeShares(data);
        const outcome = normalized.yesSharesOwned >= 1 || normalized.noSharesOwned < 1 ? "YES" : "NO";
        setSellShares(normalized);
        setSellOutcome(outcome);
        const sellable = outcome === "YES" ? normalized.yesSellableValue : normalized.noSellableValue;
        setSellAmount(Math.max(1, Number(sellable || normalized.value) || 1));
        setSaleQuote(null);
        setQuoteError("");
      })
      .catch(() => {
        setSellShares(EMPTY_MC_SHARES);
      })
      .finally(() => setSellSharesLoading(false));
  }, [tab, selectedMarketId, token]);

  // When the live price moves, refresh the shares' value and any quote on
  // screen without resetting the amount.
  const priceRef = useRef({ id: selectedMarketId, p: currentProb });
  useEffect(() => {
    const prev = priceRef.current;
    priceRef.current = { id: selectedMarketId, p: currentProb };
    // Switching options is handled by the load effect above.
    if (prev.id !== selectedMarketId || prev.p === currentProb) return undefined;
    if (tab !== "sell" || !token || !selectedMarketId) return undefined;
    let cancelled = false;
    fetchUserShares(selectedMarketId, token)
      .then((data) => { if (!cancelled) setSellShares(MCNormalizeShares(data)); })
      .catch(() => {});
    if (saleQuote && !isSellSubmitting) {
      fetchSaleQuote({ marketId: selectedMarketId, outcome: sellOutcome, amount: sellAmount }, token)
        .then((q) => { if (!cancelled) setSaleQuote(q); })
        .catch(() => {});
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMarketId, currentProb]);

  const handleRequestQuote = () => {
    if (!selectedAnswer) return;
    setIsQuoteLoading(true);
    setQuoteError("");
    fetchSaleQuote(
      { marketId: selectedAnswer.marketId, outcome: sellOutcome, amount: sellAmount },
      token,
    )
      .then((q) => setSaleQuote(q))
      .catch((err) => {
        setSaleQuote(null);
        setQuoteError(err.message);
      })
      .finally(() => setIsQuoteLoading(false));
  };

  const handleSell = () => {
    if (!selectedAnswer) return;
    setIsSellSubmitting(true);
    const saleData = {
      marketId: selectedAnswer.marketId,
      outcome: sellOutcome,
      amount: sellAmount,
    };
    fetchSaleQuote(saleData, token)
      .then((quote) => {
        setSaleQuote(quote);
        if (!quote.allowed) {
          toast.error(quote.message || t("marketDetails.saleNotAllowed"));
          setIsSellSubmitting(false);
          return;
        }
        submitSale(
          saleData,
          token,
          (data) => {
            toast.success(buildMCSaleSuccessMessage(data, t));
            setSellShares(EMPTY_MC_SHARES);
            setPositionTick((n) => n + 1);
            setSellAmount(1);
            setSaleQuote(null);
            setIsSellSubmitting(false);
            window.dispatchEvent(new Event(USER_CREDIT_REFRESH_EVENT));
            onSuccess?.();
          },
          (err) => {
            toast.error(t("marketDetails.saleFailed", { message: err.message }));
            setIsSellSubmitting(false);
          },
        );
      })
      .catch((err) => {
        toast.error(t("marketDetails.saleQuoteFailed", { message: err.message }));
        setIsSellSubmitting(false);
      });
  };

  const handleSelect = (idx) => {
    onSelectIdx(idx);
    setProjection(null);
    setError("");
    setSuccess("");
    setSaleQuote(null);
    setQuoteError("");
  };

  const handleBuy = (e) => {
    if (!selectedAnswer) return;
    // Ripple + bounce
    if (e?.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.6;
      setBuyRipple({ x: e.clientX - rect.left, y: e.clientY - rect.top, size });
      setBuyBouncing(true);
      clearTimeout(buyTimers.current.ripple);
      clearTimeout(buyTimers.current.bounce);
      buyTimers.current.ripple = setTimeout(() => setBuyRipple(null), 500);
      buyTimers.current.bounce = setTimeout(() => setBuyBouncing(false), 320);
    }
    setError("");
    setSuccess("");
    setSubmitting(true);
    submitBet(
      { marketId: selectedAnswer.marketId, amount, outcome: buyOutcome },
      token,
      (data) => {
        setSubmitting(false);
        // Success animation
        setBuyPhase("success");
        clearTimeout(buyTimers.current.reset);
        buyTimers.current.reset = setTimeout(() => setBuyPhase("idle"), 2800);
        setPositionTick((n) => n + 1);
        window.dispatchEvent(new Event(USER_CREDIT_REFRESH_EVENT));
        onSuccess?.();
      },
      (err) => {
        setSubmitting(false);
        const msg = err.reason === "INSUFFICIENT_BALANCE"
          ? t("marketDetails.insufficientBalance", "Not enough credits for this bet.")
          : err.message || t("marketDetails.betError");
        setError(msg);
      },
    );
  };

  const selectedTheme = getOptionTheme(selectedIdx, answers.length);

  // Stats — adjust for YES vs NO
  const outcomeProb = buyOutcome === "YES" ? currentProb : 1 - currentProb;
  const priceCentsOutcome = Math.round(outcomeProb * 100);

  if (answers.some((a) => a.market?.market?.isResolved)) {
    return <GroupResolvedPanel answers={answers} t={t} />;
  }

  if (!isLoggedIn) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {answers.map((a, i) => (
          <OptionRow
            key={a.marketId || i}
            answer={a}
            index={i}
            total={answers.length}
            selected={false}
            onClick={() => setIsLoginModalOpen(true)}
          />
        ))}
        <div
          onClick={() => setIsLoginModalOpen(true)}
          style={{
            marginTop: "8px",
            padding: "18px 16px",
            borderRadius: "14px",
            background: "rgba(255,255,255,0.04)",
            border: "none",
            textAlign: "center",
            cursor: "pointer",
            transition: "all .15s",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "rgba(255,255,255,0.08)";
            e.currentTarget.querySelector("[data-sign]").style.color = "#fff";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "rgba(255,255,255,0.04)";
            e.currentTarget.querySelector("[data-sign]").style.color = TEXT;
          }}
        >
          <div
            data-sign=""
            style={{
              font: `700 14px ${FONT_BODY}`,
              color: TEXT,
              marginBottom: "4px",
              transition: "color .15s",
            }}
          >
            {t('marketDetails.signInToTrade')}
          </div>
          <div style={{ font: `500 12px ${FONT_BODY}`, color: MUTED3 }}>
            {t('marketDetails.needAccount')}
          </div>
        </div>
        <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} onLogin={login} onForgotPassword={() => { setIsLoginModalOpen(false); setIsForgotPasswordOpen(true); }} />
        <ForgotPasswordModal isOpen={isForgotPasswordOpen} onClose={() => setIsForgotPasswordOpen(false)} onSwitchToLogin={() => { setIsForgotPasswordOpen(false); setIsLoginModalOpen(true); }} />
      </div>
    );
  }

  if (!isMarketOpen) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {answers.map((a, i) => (
          <OptionRow
            key={a.marketId || i}
            answer={a}
            index={i}
            total={answers.length}
            selected={false}
            onClick={() => {}}
          />
        ))}
        <ClosedNotice />
      </div>
    );
  }

  const sideSellable = sellOutcome === "YES" ? sellShares.yesSellableValue : sellShares.noSellableValue;
  const maxSellCredits = Math.max(0, Number(sideSellable || sellShares.value) || 0);
  const sideShares = sellOutcome === "YES" ? sellShares.yesSharesOwned : sellShares.noSharesOwned;
  const isSellActionDisabled =
    sellSharesLoading || isSellSubmitting || isQuoteLoading;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      {/* Option rows */}
      {!binary && answers.map((a, i) => (
        <OptionRow
          key={a.marketId || i}
          answer={a}
          index={i}
          total={answers.length}
          selected={selectedIdx === i}
          onClick={() => handleSelect(i)}
        />
      ))}

      <PositionSummary position={position} optionLabel={binary ? undefined : displayAnswerLabel(selectedAnswer?.answerLabel)} yesLabel={sideLabel("YES")} noLabel={sideLabel("NO")} dotColor={selectedTheme.color} />

      {/* Buy / Sell tab bar */}
      <div
        style={{
          position: "relative",
          display: "flex",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          marginTop: "10px",
        }}
      >
        {[
          ["buy", t('marketDetails.buy')],
          ["sell", t('marketDetails.sell')],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            style={{
              flex: 1,
              padding: "10px 0",
              border: "none",
              cursor: "pointer",
              background: "transparent",
              font: `700 13px ${FONT_BODY}`,
              color: tab === key ? TEXT : MUTED2,
              transition: "color .15s",
            }}
            onMouseEnter={(e) => { if (tab !== key) e.currentTarget.style.color = TEXT; }}
            onMouseLeave={(e) => { if (tab !== key) e.currentTarget.style.color = MUTED2; }}
          >
            {label}
          </button>
        ))}
        {/* Sliding underline */}
        <div style={{
          position: "absolute",
          bottom: "-1px",
          left: tab === "buy" ? "0%" : "50%",
          width: "50%",
          height: "2px",
          background: "rgba(255,255,255,0.85)",
          borderRadius: "2px",
          transition: "left .25s cubic-bezier(.4,0,.2,1)",
        }} />
      </div>

      {tab === "buy" ? (
        <>
          {/* YES / NO toggle */}
          <div style={{ display: "flex", gap: "6px", marginTop: "10px" }}>
            {["YES", "NO"].map((o) => (
              <MCYesNoButton
                key={o}
                outcome={o}
                label={sideLabel(o)}
                price={o === "YES" ? priceCents : 100 - priceCents}
                active={buyOutcome === o}
                onClick={() => setBuyOutcome(o)}
              />
            ))}
          </div>

          <div style={{ marginTop: "10px" }}>
            <div
              style={{
                font: `600 12px ${FONT_BODY}`,
                color: MUTED2,
                marginBottom: "7px",
              }}
            >
              {t('marketDetails.amount')}
            </div>
            <AmountInput
              value={amount}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setAmount(isNaN(v) ? "" : v);
              }}
              onMinus={() => setAmount((v) => clamp((parseInt(v) || 0) - 10, 1, 99999))}
              onPlus={() => setAmount((v) => (parseInt(v) || 0) + 10)}
            />
            <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
              {PRESETS.map((p) => (
                <button
                  key={p}
                  onClick={() => setAmount((v) => (parseInt(v) || 0) + p)}
                  style={{
                    flex: 1,
                    padding: "7px 0",
                    borderRadius: "999px",
                    border: "none",
                    background: "rgba(255,255,255,0.06)",
                    color: "#b7c6d6",
                    font: `700 12px ${FONT_BODY}`,
                    cursor: "pointer",
                    transition: "all .15s",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.12)"; e.currentTarget.style.color = TEXT; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.color = "#b7c6d6"; }}
                >
                  +{p}
                </button>
              ))}
            </div>
          </div>

          <div
            style={{
              borderTop: "1px solid rgba(255,255,255,0.08)",
              paddingTop: "12px",
              marginTop: "4px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <StatRow label={t('marketDetails.avgPrice')} value={`${priceCentsOutcome}%`} />
            <StatRow
              label={t('marketDetails.newProbability')}
              value={
                projLoading && !projection
                  ? "..."
                  : projection?.projectedProbability != null
                    ? `${Math.round(projection.projectedProbability * 100)}%`
                    : "—"
              }
            />
          </div>

          {error && (
            <div
              style={{
                background: "rgba(251,91,107,0.12)",
                border: "1px solid rgba(251,91,107,0.3)",
                borderRadius: "8px",
                padding: "10px 12px",
                font: `500 12px ${FONT_BODY}`,
                color: NO_TEXT,
              }}
            >
              {error}
            </div>
          )}
          {success && (
            <div
              style={{
                background: "rgba(186,214,89,0.12)",
                border: "1px solid rgba(186,214,89,0.3)",
                borderRadius: "8px",
                padding: "10px 12px",
                font: `600 13px ${FONT_BODY}`,
                color: YES_TEXT,
              }}
            >
              {success}
            </div>
          )}

          <button
            onClick={handleBuy}
            disabled={(submitting || !amount || amount < 1) && buyPhase !== "success"}
            onMouseEnter={() => setBuyHover(true)}
            onMouseLeave={() => setBuyHover(false)}
            style={{
              position: "relative",
              width: "100%",
              padding: "15px 20px",
              borderRadius: "999px",
              border: "none",
              font: `800 15px ${FONT_HEAD}`,
              letterSpacing: ".01em",
              cursor: submitting || !amount ? "not-allowed" : "pointer",
              background:
                buyPhase === "success"
                  ? buyOutcome === "NO"
                    ? "linear-gradient(135deg, #fb5b6b 0%, #e11d48 100%)"
                    : "linear-gradient(135deg, #BAD659 0%, #a3c24a 100%)"
                  : submitting || !amount
                    ? "rgba(255,255,255,0.06)"
                    : "#fff",
              color:
                buyPhase === "success"
                  ? buyOutcome === "NO" ? "#1f0508" : "#1a2e05"
                  : submitting || !amount
                    ? MUTED2
                    : "#0b0f1a",
              marginTop: "4px",
              opacity: submitting ? 0.7 : 1,
              overflow: "hidden",
              whiteSpace: "nowrap",
              transition: "transform 0.18s ease, box-shadow 0.25s ease, background 0.3s ease",
              transform: buyPhase === "success" ? "none" : buyHover && !(submitting || !amount) ? "translateY(-1px) scale(1.01)" : "none",
              boxShadow: "none",
              animation: buyPhase === "success"
                ? "btn-success-pop 0.4s cubic-bezier(0.34,1.4,0.64,1)"
                : buyBouncing
                  ? "btn-bounce 0.32s ease"
                  : "none",
              filter: buyHover && !(submitting || !amount) && buyPhase !== "success" ? "brightness(0.93)" : "",
            }}
            title={submitting ? undefined : `${t('marketDetails.buy')} ${sideLabel(buyOutcome)}${optionSuffix}`}
          >
            {/* Shine sweep */}
            <span style={{
              position: "absolute", top: 0, left: 0, width: "35%", height: "100%",
              background: "linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.35) 50%, rgba(255,255,255,0) 100%)",
              transform: "translateX(-160%) skewX(-18deg)",
              opacity: buyHover && !(submitting || !amount) && buyPhase !== "success" ? 1 : 0,
              animation: buyHover && !(submitting || !amount) && buyPhase !== "success" ? "btn-shine 0.9s ease forwards" : "none",
              pointerEvents: "none",
            }} />
            {/* Ripple */}
            {buyRipple && (
              <span style={{
                position: "absolute",
                left: buyRipple.x - buyRipple.size / 2,
                top: buyRipple.y - buyRipple.size / 2,
                width: buyRipple.size, height: buyRipple.size,
                borderRadius: "50%",
                background: "radial-gradient(circle, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0) 70%)",
                animation: "btn-ripple 0.5s ease-out",
                pointerEvents: "none",
              }} />
            )}
            {/* Content */}
            {buyPhase === "success" ? (
              <span style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", maxWidth: "100%", overflow: "hidden" }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ minWidth: 22 }}>
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.2"
                    strokeDasharray="63" transform="rotate(-90 12 12)"
                    style={{ animation: "btn-circle-draw 0.45s cubic-bezier(.65,0,.35,1) both" }} />
                  <path d="M7.5 12.5L10.8 15.8L16.8 9" stroke="currentColor" strokeWidth="2.4"
                    strokeLinecap="round" strokeLinejoin="round"
                    strokeDasharray="26"
                    style={{ animation: "btn-check-draw 0.3s ease-out 0.38s both" }} />
                </svg>
                <span style={{
                  animation: "btn-label-in 0.3s ease-out 0.1s both",
                  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                }}>
                  {t('marketDetails.purchased')} {sideLabel(buyOutcome)}{optionSuffix}
                </span>
              </span>
            ) : (
              <span style={{ position: "relative", zIndex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block" }}>
                {submitting
                  ? t('marketDetails.processing')
                  : `${t('marketDetails.buy')} ${sideLabel(buyOutcome)}${optionSuffix}`}
              </span>
            )}
          </button>
        </>
      ) : (
        /* ── SELL TAB ── */
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            marginTop: "10px",
          }}
        >
          {!selectedAnswer ? (
            <div
              style={{
                textAlign: "center",
                font: `500 13px ${FONT_BODY}`,
                color: MUTED2,
                padding: "16px 0",
              }}
            >
              {t('marketDetails.selectOption')}
            </div>
          ) : sellSharesLoading ? (
            <LoadingSpinner size={32} className="py-4" />
          ) : sellShares.yesSharesOwned < 1 && sellShares.noSharesOwned < 1 ? (
            <div
              style={{
                textAlign: "center",
                font: `500 13px ${FONT_BODY}`,
                color: MUTED2,
                padding: "16px 0",
              }}
            >
              {t('marketDetails.noSellableShares')}
            </div>
          ) : (
            <>
              {sellShares.yesSharesOwned >= 1 && sellShares.noSharesOwned >= 1 && (
                <div style={{ display: "flex", gap: "8px" }}>
                  {["YES", "NO"].map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => {
                        setSellOutcome(side);
                        setSaleQuote(null);
                        setQuoteError("");
                        setSellAmount(1);
                      }}
                      style={{
                        flex: 1,
                        padding: "9px",
                        borderRadius: "999px",
                        font: `700 13px ${FONT_BODY}`,
                        cursor: "pointer",
                        border: `1px solid ${sellOutcome === side ? (side === "YES" ? "rgba(186,214,89,0.55)" : "rgba(251,91,107,0.55)") : "rgba(255,255,255,0.08)"}`,
                        background: sellOutcome === side ? (side === "YES" ? "rgba(186,214,89,0.10)" : "rgba(251,91,107,0.10)") : "transparent",
                        color: sellOutcome === side ? (side === "YES" ? YES_TEXT : NO_TEXT) : MUTED,
                      }}
                    >
                      {sideLabel(side)}
                    </button>
                  ))}
                </div>
              )}

              {/* Shares badge */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 16px",
                  borderRadius: "12px",
                  background: sellOutcome === "YES" ? "rgba(186,214,89,0.08)" : "rgba(251,91,107,0.08)",
                  border: sellOutcome === "YES" ? "1px solid rgba(186,214,89,0.20)" : "1px solid rgba(251,91,107,0.20)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span
                    style={{
                      width: "8px",
                      height: "8px",
                      borderRadius: "50%",
                      background: sellOutcome === "YES" ? YES_GREEN : NO_RED,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ font: `600 14px ${FONT_BODY}`, color: TEXT }}>
                    {binary ? sideLabel(sellOutcome) : `${displayAnswerLabel(selectedAnswer.answerLabel)} · ${sideLabel(sellOutcome)}`}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ font: `800 16px ${FONT_HEAD}`, color: TEXT }}>
                      {sideShares} <span style={{ font: `500 11px ${FONT_BODY}`, color: MUTED }}>{t("marketDetails.shares").toLowerCase()}</span>
                    </div>
                  </div>
                  <div style={{ width: "1px", height: "24px", background: "rgba(255,255,255,0.10)" }} />
                  <div style={{ textAlign: "right" }}>
                    <div style={{ font: `800 16px ${FONT_HEAD}`, color: YES_TEXT }}>
                      {formatMoney(maxSellCredits)} <span style={{ font: `500 11px ${FONT_BODY}`, color: MUTED }}>{t("marketDetails.sellable")}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sale order input */}
              <div>
                <div
                  style={{
                    font: `600 12px ${FONT_BODY}`,
                    color: MUTED2,
                    marginBottom: "7px",
                  }}
                >
                  {t('marketDetails.saleOrder')}
                </div>
                <AmountInput
                  value={sellAmount}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10) || 0;
                    setSaleQuote(null);
                    setQuoteError("");
                    setSellAmount(maxSellCredits > 0 ? Math.min(v, maxSellCredits) : v);
                  }}
                  onMinus={() => setSellAmount((v) => Math.max(1, (parseInt(v) || 0) - 1))}
                  onPlus={() =>
                    setSellAmount((v) =>
                      maxSellCredits > 0
                        ? Math.min((parseInt(v) || 0) + 1, maxSellCredits)
                        : (parseInt(v) || 0) + 1,
                    )
                  }
                />
              </div>

              <MCSellQuotePanel
                quote={saleQuote}
                quoteError={quoteError}
                isLoading={isQuoteLoading}
                onSelectAmount={(a) => {
                  setSellAmount(a);
                  setSaleQuote(null);
                }}
              />

              {/* Action buttons */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <button
                  onClick={handleSell}
                  disabled={isSellActionDisabled}
                  style={{
                    width: "100%",
                    padding: "14px",
                    borderRadius: "999px",
                    border: "none",
                    font: `800 16px ${FONT_HEAD}`,
                    cursor: isSellActionDisabled ? "not-allowed" : "pointer",
                    background: isSellActionDisabled
                      ? "rgba(255,255,255,0.08)"
                      : "linear-gradient(180deg,#BAD659,#AABA49)",
                    color: isSellActionDisabled ? MUTED2 : "#1a1a00",
                    boxShadow: "none",
                    transition: "all .15s",
                    opacity: isSellSubmitting ? 0.7 : 1,
                  }}
                >
                  {isSellSubmitting
                    ? t('marketDetails.processing')
                    : t('marketDetails.confirmSale', { label: binary ? sideLabel(sellOutcome) : displayAnswerLabel(selectedAnswer.answerLabel) })}
                </button>
                <button
                  onClick={handleRequestQuote}
                  disabled={isSellActionDisabled}
                  style={{
                    width: "100%",
                    padding: "10px",
                    borderRadius: "999px",
                    border: "1px solid rgba(186,214,89,0.40)",
                    background: "transparent",
                    color: isSellActionDisabled ? MUTED2 : YES_TEXT,
                    font: `700 13px ${FONT_HEAD}`,
                    cursor: isSellActionDisabled ? "not-allowed" : "pointer",
                    opacity: isSellActionDisabled ? 0.5 : 1,
                    transition: "all .15s",
                  }}
                >
                  {isQuoteLoading ? t('marketDetails.loadingTerms') : t('marketDetails.terms')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function GroupResolvedPanel({ answers, t }) {
  const isWinner = (a) =>
    a.market?.market?.isResolved &&
    String(a.market?.market?.resolutionResult || "").toUpperCase() === "YES";
  const winner = answers.find(isWinner);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {answers.map((a, i) => {
        const won = isWinner(a);
        const theme = getOptionTheme(i, answers.length);
        return (
          <div
            key={a.marketId || i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "13px 20px",
              borderRadius: "999px",
              border: won ? `1px solid ${theme.activeBorder}` : "1px solid rgba(255,255,255,0.06)",
              background: won ? theme.bg : "transparent",
              font: `600 14px ${FONT_BODY}`,
              color: won ? TEXT : MUTED3,
            }}
          >
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {displayAnswerLabel(a.answerLabel)}
            </span>
            {won ? (
              <Check size={16} color={theme.color} aria-hidden="true" />
            ) : null}
          </div>
        );
      })}
      <div
        style={{
          marginTop: "8px",
          padding: "16px",
          borderRadius: "14px",
          background: "rgba(255,255,255,0.04)",
          textAlign: "center",
        }}
      >
        <div style={{ font: `700 14px ${FONT_BODY}`, color: TEXT, marginBottom: "4px" }}>
          {t("marketDetails.groupResolvedTitle")}
        </div>
        <div style={{ font: `500 12px ${FONT_BODY}`, color: MUTED3 }}>
          {winner ? `${t("marketDetails.groupWinner")} ${displayAnswerLabel(winner.answerLabel)}` : t("marketDetails.groupNoWinner")}
        </div>
      </div>
    </div>
  );
}

function OptionRow({ answer, index, total, selected, onClick }) {
  const prob = getAnswerProb(answer);
  const priceCents = Math.round(prob * 100);
  const theme = getOptionTheme(index, total);

  return (
    <button
      onClick={onClick}
      onMouseEnter={(e) => {
        if (!selected) e.currentTarget.style.background = "rgba(255,255,255,0.04)";
      }}
      onMouseLeave={(e) => {
        if (!selected) e.currentTarget.style.background = "transparent";
      }}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        padding: "13px 20px",
        borderRadius: "999px",
        border: `1px solid ${selected ? theme.activeBorder : "rgba(255,255,255,0.07)"}`,
        background: selected ? `${theme.color}59` : "transparent",
        cursor: "pointer",
        transition: "all .2s cubic-bezier(.4,0,.2,1)",
        textAlign: "left",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px", overflow: "hidden", minWidth: 0, flex: 1 }}>
        <span
          style={{
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: theme.color,
            flexShrink: 0,
          }}
        />
        <span
          title={displayAnswerLabel(answer.answerLabel)}
          style={{
            font: `600 14px ${FONT_BODY}`,
            color: selected ? TEXT : MUTED,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            minWidth: 0,
          }}
        >
          {displayAnswerLabel(answer.answerLabel)}
        </span>
      </div>
      <span
        style={{
          font: `700 14px ${FONT_HEAD}`,
          color: selected ? theme.text : MUTED,
        }}
      >
        {priceCents}%
      </span>
    </button>
  );
}

// ─── Match Banner ────────────────────────────────────────────────────────────
function parseMatchTeams(title, answers) {
  // Try "X vs Y" pattern from title
  const vsMatch = title?.match(/^(.+?)\s+vs\.?\s+(.+)$/i);
  if (vsMatch) return [vsMatch[1].trim(), vsMatch[2].trim()];

  // Fallback: only a real match (two sides + Draw). Open questions like
  // "¿Quién gana el Clausura?" list teams too but are not a match.
  if (Array.isArray(answers)) {
    const labels = answers.map((a) => a.answerLabel || a.market?.yesLabel || a.label).filter(Boolean);
    const hasDraw = labels.some((l) => l.toLowerCase() === "draw");
    const teams = labels.filter((l) => l.toLowerCase() !== "draw");
    if (hasDraw && teams.length === 2) return [teams[0], teams[1]];
  }
  return null;
}

/** Goals inputs shown in the banner to whoever can load the score. */
function ScoreEditor({ teams, match, isMobile, onDone }) {
  const { t } = useTranslation();
  const [home, setHome] = useState(String(match.homeScore ?? 0));
  const [away, setAway] = useState(String(match.awayScore ?? 0));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFailed(false);
    try {
      const group = await updateMarketGroupScore({
        groupId: match.groupId,
        token: match.token,
        homeScore: Number(home),
        awayScore: Number(away),
      });
      match.onSaved(group);
      onDone();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  const goalsInput = (team, value, setValue, autoFocus) => (
    <input
      type="text"
      inputMode="numeric"
      required
      autoFocus={autoFocus}
      aria-label={t("marketDetails.goalsOf", { team })}
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 2))}
      className="h-10 w-12 rounded-lg border border-white/15 bg-white/[0.04] text-center text-white focus:border-white/40 focus:outline-none"
      style={{ font: `700 ${isMobile ? "18px" : "20px"} ${FONT_HEAD}` }}
    />
  );

  return (
    <form onSubmit={save} className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-2">
        {goalsInput(teams[0], home, setHome, true)}
        <span style={{ color: MUTED }}>-</span>
        {goalsInput(teams[1], away, setAway, false)}
      </div>
      <div className="flex items-center gap-1" style={{ font: `600 12px ${FONT_BODY}` }}>
        <button type="submit" disabled={saving} className="rounded-full bg-white px-3 py-1.5 text-[#0b0f1a] disabled:opacity-50">
          {t("marketDetails.saveScore")}
        </button>
        <button type="button" onClick={onDone} disabled={saving} className="rounded-full px-3 py-1.5 text-white/70 hover:text-white">
          {t("marketDetails.cancelScore")}
        </button>
      </div>
      {failed && (
        <span role="alert" style={{ font: `500 11px ${FONT_BODY}`, color: "#FF5A5F" }}>
          {t("marketDetails.scoreError")}
        </span>
      )}
    </form>
  );
}

function MatchBanner({ title, answers, startsAt, isMobile, match }) {
  const { t } = useTranslation();
  // Re-render every second so the estimated match clock keeps moving.
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setClockNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const [editingScore, setEditingScore] = useState(false);
  const teams = parseMatchTeams(title, answers);
  if (!teams) return null;

  const [teamA, teamB] = teams;
  const codeA = getFlag(teamA);
  const codeB = getFlag(teamB);

  // Only show banner if at least one team has a flag
  if (!codeA && !codeB) return null;

  // A match trades until kick-off, so the close time is the start time.
  const matchDay = startsAt ? new Date(startsAt) : null;
  const hasDate = matchDay && !Number.isNaN(matchDay.getTime());
  const dayNames = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
  const monthNames = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
  const dayLabel = hasDate ? `${dayNames[matchDay.getDay()]} ${matchDay.getDate()} ${monthNames[matchDay.getMonth()]}` : "";
  const timeLabel = hasDate
    ? `${String(matchDay.getHours()).padStart(2, "0")}:${String(matchDay.getMinutes()).padStart(2, "0")}`
    : "";

  const flagSize = isMobile ? 40 : 48;

  const isFinal = (answers || []).some((a) => a.market?.market?.isResolved);
  const isLive = !isFinal && hasDate && matchDay.getTime() <= clockNow;
  const liveClock = isLive ? matchClock(matchDay, clockNow) : null;
  const hasScore = match?.homeScore != null && match?.awayScore != null;
  const canScore = !!match?.canEdit && new Date(match.startsAt).getTime() <= clockNow;
  const scoreLine = (
    <span key="score" style={{
      font: `700 ${isMobile ? "20px" : "24px"} ${FONT_HEAD}`,
      color: TEXT,
      letterSpacing: ".02em",
      fontVariantNumeric: "tabular-nums",
    }}>
      {match?.homeScore ?? 0} - {match?.awayScore ?? 0}
    </span>
  );
  const winnerLabel = (answers || []).find(
    (a) => a.market?.market?.isResolved && String(a.market?.market?.resolutionResult || "").toUpperCase() === "YES",
  )?.answerLabel;
  const lostTeam = (name) => isFinal && (winnerLabel === teamA || winnerLabel === teamB) && winnerLabel !== name;

  const TeamBadge = ({ name, code, align }) => (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: isMobile ? "8px" : "12px",
      flexDirection: align === "left" ? "row" : "row-reverse",
      flex: "1 1 0px",
      minWidth: 0,
      justifyContent: "center",
      opacity: lostTeam(name) ? 0.45 : 1,
    }}>
      {code ? (
        <img
          src={code}
          alt={name}
          style={{
            width: flagSize,
            height: flagSize,
            borderRadius: isCrest(code) ? 0 : "50%",
            objectFit: isCrest(code) ? "contain" : "cover",
            flexShrink: 0,
          }}
        />
      ) : (
        <div style={{
          width: flagSize,
          height: flagSize,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.06)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}>
          <span style={{ font: `700 ${flagSize * 0.35}px ${FONT_HEAD}`, color: "rgba(255,255,255,0.3)" }}>
            {name.charAt(0)}
          </span>
        </div>
      )}
      <span style={{
        font: `700 ${isMobile ? "13px" : "15px"} ${FONT_BODY}`,
        color: TEXT,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}>
        {name}
      </span>
    </div>
  );

  return (
    <div style={{
      ...MARKET_CARD,
      position: "relative",
      padding: isMobile ? "14px" : "20px 22px",
      paddingTop: isLive ? (isMobile ? "32px" : "36px") : undefined,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: isMobile ? "16px" : "32px",
    }}>
      {isLive && (
        <span style={{
          position: "absolute",
          top: isMobile ? "8px" : "10px",
          right: isMobile ? "12px" : "16px",
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          font: `600 ${isMobile ? "11px" : "12px"} ${FONT_BODY}`,
          color: "#FF5A5F",
        }}>
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#FF5A5F] opacity-60 animate-ping motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF5A5F]" />
          </span>
          {t("markets.live")}
        </span>
      )}
      <TeamBadge name={teamA} code={codeA} align="left" />

      {/* Date + time */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "2px",
        flexShrink: 0,
      }}>
        {canScore && editingScore ? (
          <ScoreEditor teams={teams} match={match} isMobile={isMobile} onDone={() => setEditingScore(false)} />
        ) : isFinal ? (
          <>
            {hasScore && scoreLine}
            <span style={{
              font: `600 ${hasScore ? "11px" : isMobile ? "13px" : "15px"} ${FONT_BODY}`,
              color: hasScore ? MUTED : TEXT,
            }}>
              {t("marketDetails.matchFinished")}
            </span>
          </>
        ) : isLive ? (
          <>
            {scoreLine}
            {liveClock ? (
              <span style={{
                font: `600 ${isMobile ? "10px" : "11px"} ${FONT_BODY}`,
                color: MUTED,
                letterSpacing: ".04em",
                fontVariantNumeric: "tabular-nums",
              }}>
                {[liveClock.period, liveClock.time].filter(Boolean).join(" ")}
              </span>
            ) : null}
          </>
        ) : hasDate ? (
          <>
            <span style={{
              font: `600 ${isMobile ? "10px" : "11px"} ${FONT_BODY}`,
              color: MUTED,
              letterSpacing: ".06em",
              textTransform: "uppercase",
            }}>
              {dayLabel}
            </span>
            <span style={{ font: `600 ${isMobile ? "13px" : "15px"} ${FONT_BODY}`, color: TEXT }}>
              {timeLabel}
            </span>
          </>
        ) : (
          <span style={{ font: `700 ${isMobile ? "13px" : "15px"} ${FONT_BODY}`, color: MUTED }}>VS</span>
        )}
        {canScore && !editingScore && (
          <button
            type="button"
            onClick={() => setEditingScore(true)}
            className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-white/80 transition hover:border-white/30 hover:text-white"
            style={{ font: `600 11px ${FONT_BODY}` }}
          >
            <Pencil size={11} aria-hidden="true" />
            {t("marketDetails.editScore")}
          </button>
        )}
      </div>

      <TeamBadge name={teamB} code={codeB} align="right" />
    </div>
  );
}

function StatRow({ label, value, valueColor }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        font: `600 13px ${FONT_BODY}`,
      }}
    >
      <span style={{ color: MUTED }}>{label}</span>
      <span style={{ color: valueColor || TEXT }}>{value}</span>
    </div>
  );
}

// ─── Multi-choice full layout ─────────────────────────────────────────────────
// ─── Shared layout for both binary and multi-choice markets ─────────────────
// Resolution banner for grouped markets. Each option is its own child market,
// so the per-market "resolved as YES/NO" banner reads differently on every
// option URL. This summarises the whole group instead: which option won.
function GroupResolutionAlert({ options }) {
  const { t } = useTranslation();
  const resolved = options.filter((o) => o.isResolved);
  if (resolved.length === 0) return null;

  const results = resolved.map((o) => String(o.resolutionResult || "").toUpperCase());
  const allResolved = resolved.length === options.length;
  const winners = resolved.filter((o) => String(o.resolutionResult || "").toUpperCase() === "YES");
  const cancelled = allResolved && results.every((r) => r === "N/A");

  let tone = "neutral";
  let title = t("marketDetails.groupResolvedTitle");
  let body;
  if (!allResolved) {
    tone = "partial";
    title = t("marketDetails.groupPartialTitle");
    body = t("marketDetails.groupPartial");
  } else if (cancelled) {
    body = t("marketDetails.groupCancelled");
  } else if (winners.length > 0) {
    const theme = getOptionTheme(options.indexOf(winners[0]), options.length);
    return (
      <div
        role="status"
        className="mb-4 inline-flex w-fit self-start items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium"
        style={{ background: theme.bg, border: `1px solid ${theme.activeBorder}`, color: theme.text }}
      >
        <Check size={14} aria-hidden="true" />
        {title} · {t("marketDetails.groupWinner")} {winners.map((w) => w.label).join(", ")}
      </div>
    );
  } else {
    body = t("marketDetails.groupNoWinner");
  }

  // Neutral panel for every tone; the icon tells them apart.
  const ToneIcon = { winner: Flag, partial: TriangleAlert, neutral: Info }[tone];

  return (
    <div role="status" className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-white/70">
      <div className="flex items-center">
        <ToneIcon className="mr-3 h-5 w-5 shrink-0 text-white/70" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-white">{title}</p>
          <p className="text-sm">{body}</p>
        </div>
      </div>
    </div>
  );
}

// Compact option picker for the activity card of grouped markets. The menu is
// fixed-positioned so the card's overflow:hidden can't clip it.
function ActivityOptionPicker({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(value);
  const [menuPos, setMenuPos] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const current = options[value];

  const openMenu = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setMenuPos({ top: rect.bottom + 6, left: rect.left, minWidth: rect.width });
    setFocusIdx(value);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const choose = (i) => {
    onChange(i);
    close();
  };

  useEffect(() => {
    if (!open) return undefined;
    menuRef.current?.focus();
    const onPointer = (e) => {
      if (!menuRef.current?.contains(e.target) && !triggerRef.current?.contains(e.target)) close(false);
    };
    const onViewportChange = () => close(false);
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [open]);

  const onMenuKeyDown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setFocusIdx((i) => (i + 1) % options.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setFocusIdx((i) => (i - 1 + options.length) % options.length); }
    else if (e.key === "Home") { e.preventDefault(); setFocusIdx(0); }
    else if (e.key === "End") { e.preventDefault(); setFocusIdx(options.length - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(focusIdx); }
    else if (e.key === "Escape" || e.key === "Tab") { close(e.key === "Escape"); }
  };

  const dot = (color) => (
    <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: color, flexShrink: 0 }} />
  );

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "14px 18px 0", fontFamily: FONT_BODY }}>
      <span id="activity-option-label" style={{ fontSize: "12px", color: MUTED }}>{label}</span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby="activity-option-label activity-option-value"
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openMenu(); }
        }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          padding: "5px 10px",
          borderRadius: "8px",
          background: open ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.035)",
          border: `1px solid ${open ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.09)"}`,
          color: TEXT,
          fontSize: "12.5px",
          fontWeight: 700,
          fontFamily: FONT_BODY,
          cursor: "pointer",
          transition: "background .15s, border-color .15s",
        }}
      >
        {current && dot(current.color)}
        <span id="activity-option-value">{current?.label}</span>
        <ChevronDown aria-hidden="true" size={10} color={MUTED} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </button>

      {open && menuPos && (
        <ul
          ref={menuRef}
          role="listbox"
          tabIndex={-1}
          aria-labelledby="activity-option-label"
          aria-activedescendant={`activity-option-${focusIdx}`}
          onKeyDown={onMenuKeyDown}
          style={{
            position: "fixed",
            top: menuPos.top,
            left: menuPos.left,
            minWidth: Math.max(menuPos.minWidth, 200),
            maxHeight: "280px",
            overflowY: "auto",
            zIndex: 50,
            margin: 0,
            padding: "4px",
            listStyle: "none",
            background: "#0f1b2b",
            border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: "10px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
            outline: "none",
          }}
        >
          {options.map((opt, i) => {
            const selected = i === value;
            const focused = i === focusIdx;
            return (
              <li
                key={opt.key}
                id={`activity-option-${i}`}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setFocusIdx(i)}
                onClick={() => choose(i)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "8px 10px",
                  borderRadius: "7px",
                  cursor: "pointer",
                  background: focused ? "rgba(255,255,255,0.06)" : "transparent",
                  color: selected ? TEXT : MUTED,
                  fontSize: "13px",
                  fontWeight: selected ? 700 : 600,
                }}
              >
                {dot(opt.color)}
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {opt.label}
                </span>
                {opt.pct != null && (
                  <span style={{ fontFamily: FONT_HEAD, fontSize: "12px", color: MUTED2, fontVariantNumeric: "tabular-nums" }}>
                    {opt.pct}%
                  </span>
                )}
                <Check aria-hidden="true" size={12} color={TEXT} style={{ visibility: selected ? "visible" : "hidden" }} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// Header close info. A closed market is not necessarily resolved: a match
// stops trading at kick-off, so closed and unresolved means it is being played.
function headerCloseLabel(closesLabel, market, t) {
  if (market?.isResolved) return t("marketDetails.groupResolvedTitle");
  const closeAt = demoShownStartFor(market?.id) || market?.resolutionDateTime;
  const close = closeAt ? new Date(closeAt) : null;
  if (close && !Number.isNaN(close.getTime()) && close <= new Date()) {
    const time = `${String(close.getHours()).padStart(2, "0")}:${String(close.getMinutes()).padStart(2, "0")}`;
    return close.toDateString() === new Date().toDateString()
      ? t("markets.todayAt", { time })
      : t("marketDetails.closedOn", { date: close.toLocaleDateString() });
  }
  return closesLabel === "Closed"
    ? t("marketDetails.groupResolvedTitle")
    : `${t("marketDetails.closes")} ${closesLabel}`;
}

function MarketLayout({
  title,
  market,
  creatorUsername,
  closesLabel,
  isMarketOpen,
  canResolve,
  marketId,
  token,
  numUsers,
  totalVolume,
  isMobile,
  refreshTrigger,
  onResolved,
  chartContent,
  tradePanelContent,
  loading,
  answers,
  currentProbability,
  probabilityChanges,
  activityMarketId,
  activityMarket,
  activityOptions,
  activityIdx,
  onActivityIdx,
  resolveAnswers,
  resolveGroupId,
  match,
  skeleton = false,
  previewVolume,
  previewOptions,
  previewBinary = false,
  previewTradePanel,
}) {
  const { t } = useTranslation();
  const [showShareModal, setShowShareModal] = useState(false);
  const [allTags, setAllTags] = useState(() => tagsCache || []);
  const [tagsLoaded, setTagsLoaded] = useState(() => tagsCache != null);
  // Tablets / small laptops (<1280px) can't fit three columns: the tag sidebar
  // becomes a horizontal chip row and the trade panel narrows. Its column is
  // reserved while tags load so the layout doesn't shift when they arrive.
  const isCompact = useIsMobile(1280);
  const showTagSidebar = !isMobile && !isCompact && (allTags.length > 0 || !tagsLoaded);
  const [activityTab, setActivityTab] = useState(null);
  const activityRef = useRef(null);
  const { isWatched, toggle: toggleWatch } = useWatchToggle();
  const bookmarked = isWatched(marketId);

  // Keep bets / positions / leaderboard live with other users' trades.
  const [liveTick, setLiveTick] = useState(0);
  usePollWhileVisible(() => setLiveTick((p) => p + 1), 10000);

  useEffect(() => {
    listMarketTags().then((res) => {
      const tags = res?.tags || res;
      if (Array.isArray(tags)) {
        tagsCache = tags;
        setAllTags(tags);
      }
    }).catch(() => {}).finally(() => setTagsLoaded(true));
  }, []);

  const marketTagSlugs = (market?.tags || []).map((t) => t.slug);

  return (
    <div style={isMobile ? {} : { display: "flex", flexDirection: "column", gap: "20px" }}>
      <style>{TRADE_KEYFRAMES}</style>
      {/* Breadcrumb */}
      <div
        style={{
          font: `600 12px ${FONT_BODY}`,
          color: MUTED2,
          marginBottom: "20px",
          display: "flex",
          alignItems: "center",
          gap: "6px",
        }}
      >
        <Link
          to="/markets"
          style={{
            color: COLOR.accent,
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.textDecoration = "underline")
          }
          onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
        >
          <ChevronLeft size={12} />
          {t('nav.markets')}
        </Link>
      </div>

      {/* A yes/no market shows its result in the trade panel instead. */}
      {resolveAnswers && <GroupResolutionAlert options={resolveAnswers} />}

      {/* ── Header ── */}
      <div style={{ marginBottom: isMobile ? "20px" : "24px" }}>
        <div style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: isMobile ? "14px" : "16px",
          marginBottom: isMobile ? "16px" : "12px",
        }}>
          <div style={{ flex: 1, minWidth: 0, width: isMobile ? "100%" : undefined }}>
            <h1
              style={{
                margin: 0,
                font: `800 ${isMobile ? "20px" : "26px"}/1.25 ${FONT_HEAD}`,
                letterSpacing: "-.01em",
                color: TEXT,
                wordBreak: "break-word",
              }}
            >
              {title || <SkelText>Loading market question title</SkelText>}
            </h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "14px", flexShrink: 0 }}>
            {/* Comment */}
            <button
              onClick={() => {
                setActivityTab('comments');
                setTimeout(() => activityRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
              }}
              aria-label={t('activity.comments')}
              title={t('activity.comments')}
              style={{ background: "none", border: "none", padding: "4px", cursor: "pointer", display: "flex", opacity: 0.7 }}
              onMouseEnter={(e) => e.currentTarget.style.opacity = "1"}
              onMouseLeave={(e) => e.currentTarget.style.opacity = "0.7"}
            >
              <MessageSquare size={18} color={MUTED} />
            </button>
            {/* Share */}
            <button
              onClick={() => setShowShareModal(true)}
              aria-label={t('share.share')}
              title={t('share.share')}
              style={{ background: "none", border: "none", padding: "4px", cursor: "pointer", display: "flex", opacity: 0.7 }}
              onMouseEnter={(e) => e.currentTarget.style.opacity = "1"}
              onMouseLeave={(e) => e.currentTarget.style.opacity = "0.7"}
            >
              <Share size={18} color={MUTED} />
            </button>
            {/* Bookmark */}
            <button
              onClick={() => {
                toggleWatch(marketId);
              }}
              aria-pressed={bookmarked}
              aria-label={bookmarked ? t('watchlist.remove') : t('watchlist.add')}
              title={bookmarked ? t('watchlist.remove') : t('watchlist.add')}
              style={{ background: "none", border: "none", padding: "4px", cursor: "pointer", display: "flex", opacity: bookmarked ? 1 : 0.7, transition: "opacity .15s" }}
              onMouseEnter={(e) => e.currentTarget.style.opacity = "1"}
              onMouseLeave={(e) => { if (!bookmarked) e.currentTarget.style.opacity = "0.7"; }}
            >
              <Bookmark size={18} fill={bookmarked ? COLOR.yesText : "none"} color={bookmarked ? COLOR.yesText : MUTED} />
            </button>
            {canResolve && (
              <ResolveModalButton
                marketId={marketId}
                token={token}
                market={market}
                answers={resolveAnswers}
                groupId={resolveGroupId}
                defaultMarketId={activityMarketId}
                onResolved={onResolved}
                disabled={!token}
              />
            )}
          </div>
        </div>

        {/* Metadata row */}
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: isMobile ? "12px" : "20px",
          flexWrap: "wrap",
          font: `500 12.5px ${FONT_BODY}`,
          color: MUTED,
        }}>
          {skeleton && !creatorUsername ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <User size={13} />
              <SkelText>@username</SkelText>
            </span>
          ) : (
            <Link to={`/users/${creatorUsername}`} style={{
              color: MUTED, textDecoration: "none",
              display: "inline-flex", alignItems: "center", gap: "4px",
            }}
              onMouseEnter={(e) => e.currentTarget.style.color = TEXT}
              onMouseLeave={(e) => e.currentTarget.style.color = MUTED}
            >
              <User size={13} />
              @{creatorUsername}
            </Link>
          )}
          <span style={{ opacity: 0.3 }}>·</span>
          {skeleton && !closesLabel ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Clock size={13} />
              <SkelText>{t('marketDetails.closes')} 00/00/0000</SkelText>
            </span>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Clock size={13} />
              {headerCloseLabel(closesLabel, market, t)}
            </span>
          )}
          <span style={{ opacity: 0.3 }}>·</span>
          {skeleton && previewVolume == null ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <ChartNoAxesColumn size={13} />
              <SkelText>0.0k {t('marketDetails.vol')}</SkelText>
            </span>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <ChartNoAxesColumn size={13} />
              {formatMoneyCompact(skeleton ? previewVolume : totalVolume)} {t('marketDetails.vol')}
            </span>
          )}
          {numUsers != null && (
            <>
              <span style={{ opacity: 0.3 }}>·</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Users size={13} />
                {t('marketDetails.tradersCount', { count: numUsers, value: fmt(numUsers) })}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Tags as a horizontal chip row when there's no room for the sidebar */}
      {!showTagSidebar && allTags.length > 0 && (
        <nav
          aria-label={t('filters.allEvents', 'All Events')}
          style={{
            display: "flex",
            gap: "8px",
            overflowX: "auto",
            scrollbarWidth: "none",
            margin: isMobile ? "0 0 28px" : "0 0 24px",
            paddingBottom: "2px",
          }}
        >
          {[{ slug: null, name: t('filters.allEvents', 'All Events'), to: "/markets" }]
            .concat(allTags.map((tag) => {
              const slug = tag.slug || tag.Slug;
              const name = tag.displayName || tag.DisplayName || slug;
              return { slug, name, to: `/markets?league=${encodeURIComponent(name)}` };
            }))
            .map(({ slug, name, to }) => {
              const isActive = slug != null && marketTagSlugs.includes(slug);
              return (
                <Link
                  key={slug ?? "all"}
                  to={to}
                  style={{
                    flexShrink: 0,
                    padding: "7px 14px",
                    borderRadius: "999px",
                    border: `1px solid ${isActive ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)"}`,
                    background: isActive ? "rgba(255,255,255,0.06)" : "transparent",
                    font: `${isActive ? "600" : "500"} 13px ${FONT_BODY}`,
                    color: isActive ? TEXT : MUTED,
                    textDecoration: "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  {name}
                </Link>
              );
            })}
        </nav>
      )}

      {/* ── 3-col layout (2-col on tablets, 1-col on mobile) ── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile
            ? "minmax(0, 1fr)"
            : showTagSidebar
              ? "200px minmax(0, 1fr) 340px"
              : "minmax(0, 1fr) 320px",
          gap: isMobile ? "16px" : isCompact ? "32px" : "48px",
          alignItems: "start",
        }}
      >
        {/* LEFT — tags sidebar (wide screens) */}
        {showTagSidebar && (
          <div
            style={{
              position: "sticky",
              top: "100px",
              display: "flex",
              flexDirection: "column",
              paddingRight: "24px",
              borderRight: "1px solid rgba(255,255,255,0.07)",
            }}
          >
            {/* All Events link */}
            <Link
              to="/markets"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 12px",
                font: `600 13.5px ${FONT_BODY}`,
                color: TEXT,
                textDecoration: "none",
                borderRadius: "8px",
                transition: "background .15s",
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.05)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
              onFocus={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.05)"}
              onBlur={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Globe size={15} />
                {t('filters.allEvents', 'All Events')}
              </span>
            </Link>

            <div style={{ height: "1px", background: "rgba(255,255,255,0.08)", margin: "6px 0" }} />

            {!tagsLoaded && allTags.length === 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "10px 12px" }}>
                {[86, 64, 92, 58, 74].map((w, i) => <SkelBar key={i} w={w} h={11} />)}
              </div>
            )}

            {/* Tag list */}
            {allTags.map((tag) => {
              const slug = tag.slug || tag.Slug;
              const name = tag.displayName || tag.DisplayName || slug;
              const isActive = marketTagSlugs.includes(slug);
              return (
                <Link
                  key={slug}
                  to={`/markets?league=${encodeURIComponent(name)}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    padding: "9px 12px",
                    font: `${isActive ? "600" : "500"} 13px ${FONT_BODY}`,
                    color: isActive ? TEXT : MUTED,
                    background: isActive ? "rgba(255,255,255,0.05)" : "transparent",
                    textDecoration: "none",
                    borderRadius: "8px",
                    transition: "all .15s",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                    if (!isActive) e.currentTarget.style.color = TEXT;
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.background = "transparent";
                    if (!isActive) e.currentTarget.style.color = MUTED;
                  }}
                >
                  {name}
                </Link>
              );
            })}
          </div>
        )}

        {/* CENTER */}
        <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? "36px" : "30px" }}>
          {/* Trade panel on mobile */}
          {isMobile && (
            <div style={{ ...MARKET_CARD, padding: 0 }}>
              {loading ? (previewTradePanel ?? <TradePanelSkeleton options={previewOptions} binary={previewBinary} />) : tradePanelContent}
            </div>
          )}

          {/* Match banner (shows for "X vs Y" markets) */}
          <MatchBanner
            title={title}
            answers={answers}
            startsAt={demoKickoffFor(market?.id) || match?.startsAt || market?.resolutionDateTime}
            isMobile={isMobile}
            match={match}
          />

          <div style={HAIRLINE} />

          {/* Chart card */}
          <div style={{ ...MARKET_CARD, padding: isMobile ? "14px" : "20px 22px" }}>
            {loading ? (
              <ChartSkeleton isMobile={isMobile} volume={previewBinary ? previewVolume : undefined} />
            ) : chartContent}
          </div>

          {/* Description — editorial style */}
          {displayMarketDescription(market?.description) ? (
            <div style={{ padding: isMobile ? "0" : "0 4px" }}>
              <div style={{
                font: `700 11px ${FONT_BODY}`,
                letterSpacing: ".08em",
                color: MUTED2,
                marginBottom: "10px",
              }}>
                {t('marketDetails.resolutionCriteria')}
              </div>
              <p style={{
                margin: 0,
                font: `400 14px/1.7 ${FONT_BODY}`,
                color: "#b7c6d6",
                maxWidth: "65ch",
              }}>
                {displayMarketDescription(market.description)}
              </p>
            </div>
          ) : skeleton && market?.description === undefined ? (
            // Real heading + one text-shaped line: same box as a one-line
            // description in any language.
            <div aria-busy="true" style={{ padding: isMobile ? "0" : "0 4px" }}>
              <div style={{
                font: `700 11px ${FONT_BODY}`,
                letterSpacing: ".08em",
                color: MUTED2,
                marginBottom: "10px",
              }}>
                {t('marketDetails.resolutionCriteria')}
              </div>
              <p style={{ margin: 0, font: `400 14px/1.7 ${FONT_BODY}` }}>
                <SkelText>Resolves according to the official result of the event.</SkelText>
              </p>
            </div>
          ) : null}

          <div style={HAIRLINE} />

          {/* Activity */}
          <div ref={activityRef} style={{ ...MARKET_CARD, overflow: "hidden" }}>
            {activityOptions?.length > 1 && (
              <ActivityOptionPicker
                label={t("marketDetails.activityFor")}
                options={activityOptions}
                value={activityIdx}
                onChange={onActivityIdx}
              />
            )}
            {skeleton ? <div style={{ height: SKEL_H.activity, overflow: "hidden" }}><SkeletonRows count={5} /></div> : <ActivityTabs
              marketId={activityMarketId ?? marketId}
              market={activityMarket ?? market}
              refreshTrigger={refreshTrigger}
              liveTick={liveTick}
              variant="dark"
              activeTab={activityTab}
              onTabChange={setActivityTab}
            />}
          </div>

          {!skeleton && isMobile && <RelatedMarkets marketId={marketId} />}
        </div>

        {/* MIDDLE — trade panel (desktop) */}
        {!isMobile && (
          <div
            style={{
              ...MARKET_CARD,
              border: "none",
              padding: "0",
            }}
          >
            {loading ? (previewTradePanel ?? <TradePanelSkeleton options={previewOptions} binary={previewBinary} />) : tradePanelContent}
            {!skeleton && <div style={{ marginTop: "48px" }}><RelatedMarkets marketId={marketId} /></div>}
          </div>
        )}

      </div>

      <ShareModal
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={title}
        answers={answers}
        currentProbability={currentProbability}
        probabilityChanges={probabilityChanges}
        totalVolume={totalVolume}
        numUsers={numUsers}
        closesLabel={closesLabel}
        creatorUsername={creatorUsername}
        marketId={marketId}
      />
    </div>
  );
}

function MultiChoiceLayout({
  market,
  creator,
  numUsers,
  totalVolume,
  probabilityChanges,
  marketId,
  username,
  token,
  isLoggedIn,
  refetchData,
  isMobile,
  preview,
}) {
  const { usertype } = useAuth();
  const [groupData, setGroupData] = useState(null);
  const [groupLoading, setGroupLoading] = useState(true);
  const loadedGroupRef = useRef(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activityIdx, setActivityIdx] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [pollTick, setPollTick] = useState(0);

  const groupId = market?.marketGroup?.id;

  // Keep every option's chart line live while the page is open.
  usePollWhileVisible(() => setPollTick((p) => p + 1), groupId ? 10000 : 0);
  useEffect(() => {
    if (!pollTick || !groupId) return undefined;
    let cancelled = false;
    getMarketGroupDetails(groupId)
      .then((data) => {
        if (!cancelled && data) setGroupData(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pollTick, groupId]);
  const groupTitle =
    market?.marketGroup?.questionTitle || market?.questionTitle;
  const stewardUsername = stewardUsernameFor(market, market?.creatorUsername);
  const canResolve =
    !market?.isResolved &&
    String(username || "").trim() === String(stewardUsername || "").trim();
  const closesLabel = market?.isResolved
    ? "Closed"
    : formatResolutionDate(market?.resolutionDateTime);
  const isMarketOpen =
    !market?.isResolved &&
    market?.resolutionDateTime &&
    new Date(market.resolutionDateTime) > new Date();

  useEffect(() => {
    if (!groupId) {
      setGroupLoading(false);
      return;
    }
    let cancelled = false;
    // Refreshes after a trade keep the current data on screen.
    if (loadedGroupRef.current !== groupId) setGroupLoading(true);
    getMarketGroupDetails(groupId)
      .then((data) => {
        if (cancelled) return;
        setGroupData(data);
        loadedGroupRef.current = groupId;
      })
      .catch(() => {
        if (!cancelled && loadedGroupRef.current !== groupId) setGroupData(null);
      })
      .finally(() => {
        if (!cancelled) setGroupLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [groupId, refreshTrigger]);

  const answers = [...(groupData?.answers || [])].sort(
    (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0),
  );

  // Every option of a group is its own market with its own URL, but they all
  // render this same page. The URL only preselects the option; the activity
  // filter then picks which option's bets/positions/leaderboard are shown.
  const urlAnswerIdx = answers.findIndex(
    (a) => String(a.marketId) === String(marketId),
  );
  useEffect(() => {
    if (urlAnswerIdx >= 0) {
      setSelectedIdx(urlAnswerIdx);
      setActivityIdx(urlAnswerIdx);
    }
  }, [urlAnswerIdx]);

  const activityAnswer = answers[activityIdx];

  // Group-level header/resolve data. Volume sums cleanly across options;
  // trader counts don't (one user can trade several options), so the header
  // hides them for groups instead of showing a double-counted number.
  // Until the group loads, the card says whether this is a group and what
  // its total volume is, so the header doesn't show one option's numbers
  // first and then switch.
  const previewOptionCount = answers.length ? 0 : preview?.options?.length ?? 0;
  const isGrouped = answers.length > 1 || previewOptionCount > 1;
  const groupVolume = answers.length
    ? answers.reduce((sum, a) => sum + Number(a.market?.totalVolume || 0), 0)
    : preview?.volume ?? totalVolume;
  const resolveAnswers = answers.map((a) => ({
    marketId: a.marketId,
    label: a.answerLabel,
    market: a.market?.market,
    isResolved: !!a.market?.market?.isResolved,
    resolutionResult: a.market?.market?.resolutionResult,
  }));
  // Only groups with a kick-off are matches and carry a score.
  const group = groupData?.group;
  const match = group?.startsAt
    ? {
        groupId: group.id,
        token,
        startsAt: group.startsAt,
        homeScore: group.homeScore,
        awayScore: group.awayScore,
        canEdit:
          !!token &&
          (String(usertype || "").toUpperCase() === "ADMIN" ||
            String(username || "").trim() === String(stewardUsername || "").trim()),
        onSaved: (saved) => setGroupData((current) => (current ? { ...current, group: saved } : current)),
      }
    : undefined;
  const groupCanResolve = isGrouped
    ? String(username || "").trim() === String(stewardUsername || "").trim() &&
      resolveAnswers.some((a) => !a.isResolved)
    : canResolve;
  const activityOptions = answers.map((a, i) => ({
    key: a.marketId || i,
    label: displayAnswerLabel(a.answerLabel),
    color: getOptionTheme(i, answers.length).color,
    pct: Math.round(getAnswerProb(a) * 100),
  }));
  const handleSelectIdx = (idx) => {
    setSelectedIdx(idx);
    setActivityIdx(idx);
    const nextId = answers[idx]?.marketId;
    // replaceState keeps the address shareable without remounting the route.
    if (nextId && typeof window !== "undefined") {
      window.history.replaceState(window.history.state, "", `/markets/${nextId}`);
    }
  };

  const handleSuccess = () => {
    setTimeout(() => {
      if (refetchData) refetchData();
      setRefreshTrigger((p) => p + 1);
    }, 2000);
  };

  const creatorUsername =
    market?.creatorUsername || creator?.username || "unknown";

  const tradePanelContent = answers.length > 0 ? (
    <MultiChoiceTradePanel
      answers={answers}
      selectedIdx={selectedIdx}
      onSelectIdx={handleSelectIdx}
      token={token}
      isLoggedIn={isLoggedIn}
      isMarketOpen={isMarketOpen}
      onSuccess={handleSuccess}
    />
  ) : null;

  const chartContent = answers.length > 0 ? (
    <MultiOptionChart
      answers={answers}
      selectedIdx={selectedIdx}
      onSelectIdx={handleSelectIdx}
    />
  ) : (
    <NewMarketChart
      data={probabilityChanges}
      currentProbability={0.5}
      closeDateTime={market?.resolutionDateTime}
      yesLabel={displaySideLabel("yes", market?.yesLabel)}
      noLabel={displaySideLabel("no", market?.noLabel)}
    />
  );

  return (
    <MarketLayout
      title={groupTitle}
      market={market}
      creatorUsername={creatorUsername}
      closesLabel={closesLabel}
      isMarketOpen={isMarketOpen}
      canResolve={groupCanResolve}
      marketId={marketId}
      token={token}
      numUsers={isGrouped ? null : numUsers}
      totalVolume={isGrouped ? groupVolume : totalVolume}
      isMobile={isMobile}
      refreshTrigger={refreshTrigger}
      onResolved={handleSuccess}
      loading={groupLoading}
      resolveAnswers={isGrouped ? resolveAnswers : undefined}
      resolveGroupId={isGrouped ? groupId : undefined}
      match={match}
      chartContent={chartContent}
      tradePanelContent={tradePanelContent}
      // Until the group loads, the card's options keep the banner and
      // trade panel filled so nothing pops in.
      answers={answers.length
        ? answers.map((a) => ({ ...a, probability: getAnswerProb(a) }))
        : previewAnswersOf(preview)}
      previewOptions={preview?.options}
      previewTradePanel={
        <TradePanelPreview preview={preview} marketId={marketId} token={token} isLoggedIn={isLoggedIn} username={username} />
      }
      activityMarketId={activityAnswer?.marketId}
      activityMarket={activityAnswer?.market?.market}
      activityOptions={activityOptions.length ? activityOptions : previewActivityOptionsOf(preview)}
      activityIdx={activityIdx}
      onActivityIdx={setActivityIdx}
    />
  );
}

// ─── Binary chart (real data, always full-width) ──────────────────────────────
const BC_RANGES = ["1H", "6H", "1D", "1W", "1M", "ALL"];
const BC_WINDOW_MS = {
  "1H": 3600_000,
  "6H": 6 * 3600_000,
  "1D": 86400_000,
  "1W": 7 * 86400_000,
  "1M": 30 * 86400_000,
  ALL: 0,
};
const BC_LABEL_STEP = {
  "1H": 15 * 60_000,
  "6H": 60 * 60_000,
  "1D": 4 * 3600_000,
  "1W": 86400_000,
  "1M": 5 * 86400_000,
  ALL: 7 * 86400_000,
};

function BinaryChart({
  probabilityChanges,
  currentProbability: rawProb,
  yesLabel = "Yes",
  noLabel = "No",
  totalVolume = 0,
  selectedSide = null,
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const curP = Math.max(0.001, Math.min(0.999, Number(rawProb) || 0.5));
  const [range, setRange] = useState("ALL");
  const [hoverT, setHoverT] = useState(null);
  const chartRef = useRef(null);
  const { fmtX, fmtTip, fmtDay } = useChartDateFormat(range);
  const rangeLabel = useRangeLabel();
  const chartWidth = useElementWidth(chartRef);

  const [liveNow, setLiveNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setLiveNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  // Fixed Y-axis: always 0-100%
  const CHART_H = 280;
  const W = 1000;
  const TOP = 0;
  const BOT = CHART_H;
  const yOf = (p) => BOT - p * (BOT - TOP);
  const Y_TICKS = [1, 0.75, 0.5, 0.25, 0];

  const allChanges = useMemo(() => {
    const arr = Array.isArray(probabilityChanges) ? probabilityChanges : [];
    return arr
      .map((c) => ({
        t: new Date(c.timestamp || c.Timestamp).getTime(),
        p: Number(c.probability ?? c.Probability),
      }))
      .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.p))
      .sort((a, b) => a.t - b.t);
  }, [probabilityChanges]);

  const windowMs = range === "ALL"
    ? (allChanges.length > 1 ? liveNow - allChanges[0].t + 3600_000 : 7 * 86400_000)
    : BC_WINDOW_MS[range];
  const winStart = liveNow - windowMs;

  const yesData = useMemo(() => {
    const before = allChanges.filter((c) => c.t < winStart);
    const within = allChanges.filter((c) => c.t >= winStart && c.t < liveNow);
    const anchorP = before.length
      ? before[before.length - 1].p
      : within.length ? within[0].p : curP;
    return [{ t: winStart, p: anchorP }, ...within, { t: liveNow, p: curP }];
  }, [allChanges, winStart, liveNow, curP]);

  const noData = useMemo(
    () => yesData.map((c) => ({ t: c.t, p: 1 - c.p })),
    [yesData],
  );

  const xOf = (t) => Math.min(W, Math.max(0, ((t - winStart) / windowMs) * W));

  // Step path builder
  const ptsToD = (pts) => {
    if (pts.length < 2) return "";
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++)
      d += ` H${pts[i][0].toFixed(1)} V${pts[i][1].toFixed(1)}`;
    return d;
  };

  const yesPath = ptsToD(yesData.map((c) => [xOf(c.t), yOf(c.p)]));
  const noPath = ptsToD(noData.map((c) => [xOf(c.t), yOf(c.p)]));
  const yesLast = [xOf(liveNow), yOf(curP)];
  const noLast = [xOf(liveNow), yOf(1 - curP)];

  const themes = [YES_THEME, NO_THEME];

  // Hover + drag-select
  const getValAt = (series, t) => {
    let v = series[0]?.p ?? 0.5;
    for (const c of series) {
      if (c.t <= t) v = c.p;
      else break;
    }
    return v;
  };

  const [bcDragState, setBcDragState] = useState(null);
  const [bcRangeSelect, setBcRangeSelect] = useState(null);
  const bcDragStartRef = useRef(null);

  useEffect(() => { setBcRangeSelect(null); setBcDragState(null); }, [range]);

  const getFrac = (e) => {
    const el = chartRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const reveal = useChartReveal(typeof window !== "undefined" ? window.location.pathname : null);
  const revealing = reveal < 1;

  const onMove = (e) => {
    if (revealing) return;
    const frac = getFrac(e);
    if (bcDragStartRef.current != null) {
      setBcDragState({ f1: bcDragStartRef.current, f2: frac });
      setHoverT(null);
      return;
    }
    if (!bcRangeSelect) setHoverT(winStart + frac * windowMs);
  };
  const bcTouchHandlers = chartTouchHandlers({
    getFrac, disabled: !!bcRangeSelect || revealing, winStart, windowMs, setHoverT,
  });
  const onLeave = () => { if (!bcDragStartRef.current) setHoverT(null); };

  const bcOnDown = (e) => {
    if (e.button !== 0 || revealing) return;
    const frac = getFrac(e);
    bcDragStartRef.current = frac;
    setBcDragState({ f1: frac, f2: frac });
    setBcRangeSelect(null);
    setHoverT(null);
    e.preventDefault();
    const moveG = (ev) => setBcDragState({ f1: bcDragStartRef.current, f2: getFrac(ev) });
    const upG = (ev) => {
      const f = getFrac(ev);
      const s = bcDragStartRef.current;
      bcDragStartRef.current = null;
      const lo = Math.min(s, f), hi = Math.max(s, f);
      if (hi - lo < 0.01) { setBcDragState(null); setBcRangeSelect(null); }
      else { setBcDragState(null); setBcRangeSelect({ f1: lo, f2: hi }); }
      window.removeEventListener("mousemove", moveG);
      window.removeEventListener("mouseup", upG);
    };
    window.addEventListener("mousemove", moveG);
    window.addEventListener("mouseup", upG);
  };

  const bcActiveRange = bcDragState || bcRangeSelect;
  const bcRangeInfo = bcActiveRange ? (() => {
    const lo = Math.min(bcActiveRange.f1, bcActiveRange.f2);
    const hi = Math.max(bcActiveRange.f1, bcActiveRange.f2);
    const t1 = winStart + lo * windowMs;
    const t2 = winStart + hi * windowMs;
    const p1 = getValAt(yesData, t1), p2 = getValAt(yesData, t2);
    return {
      t1, t2, x1: lo * W, x2: hi * W,
      yesEnd: p2, noEnd: 1 - p2,
      yesDelta: p2 - p1, noDelta: -(p2 - p1),
    };
  })() : null;

  const hover = hoverT == null ? null : (() => {
    const yp = getValAt(yesData, hoverT);
    const hx = xOf(hoverT);
    const frac = hx / W;
    return {
      x: hx, frac,
      yesP: yp, noP: 1 - yp,
      yesY: yOf(yp), noY: yOf(1 - yp),
      time: hoverT,
    };
  })();

  const labelStepMs = range === "ALL"
    ? (windowMs > 60 * 86400_000 ? 30 * 86400_000 : windowMs > 14 * 86400_000 ? 7 * 86400_000 : 86400_000)
    : BC_LABEL_STEP[range];
  const firstT = Math.ceil(winStart / labelStepMs) * labelStepMs;
  const rawXLabels = [];
  for (let t = firstT; t <= liveNow + labelStepMs * 0.1; t += labelStepMs) {
    const frac = (t - winStart) / windowMs;
    if (frac >= 0 && frac <= 1) rawXLabels.push({ t, leftPct: frac * 100 });
  }
  const xLabels = thinXLabels(rawXLabels, chartWidth, fmtX);

  // End labels positioning
  const lastYesP = curP;
  const lastNoP = 1 - curP;
  const endLabels = [
    { label: yesLabel, prob: lastYesP, theme: themes[0], y: yOf(lastYesP) },
    { label: noLabel, prob: lastNoP, theme: themes[1], y: yOf(lastNoP) },
  ];
  // Collision avoidance for end labels — 56px gap so 26px number doesn't cover neighbor's name
  const labelH = 56;
  const sortedLabels = [...endLabels].sort((a, b) => a.y - b.y);
  if (sortedLabels.length === 2 && Math.abs(sortedLabels[0].y - sortedLabels[1].y) < labelH) {
    const mid = (sortedLabels[0].y + sortedLabels[1].y) / 2;
    sortedLabels[0].y = mid - labelH / 2;
    sortedLabels[1].y = mid + labelH / 2;
  }
  sortedLabels.forEach(s => { s.y = Math.max(0, Math.min(CHART_H - labelH, s.y - labelH / 2)); });

  return (
    <div style={{ userSelect: "none", WebkitUserSelect: "none" }}>
      <style>{`
        @keyframes bcPulse{0%,100%{transform:translate(-50%,-50%) scale(1);opacity:.7}50%{transform:translate(-50%,-50%) scale(2.2);opacity:0}}
      `}</style>

      {/* Range selector + volume */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: "12px",
      }}>
        <span style={{ font: `600 13px ${FONT_BODY}`, color: "#5d7189" }}>
          + {formatMoney(totalVolume)}
        </span>
        <div role="group" aria-label={t("chart.rangeSelector")} style={{ display: "flex", gap: "0" }}>
          {BC_RANGES.map((r) => (
            <button key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => { setRange(r); setHoverT(null); }}
              style={rangeButtonStyle({ active: r === range, isMobile, font: FONT_BODY })}
            >
              {rangeLabel(r)}
            </button>
          ))}
        </div>
      </div>

      {/* Chart area */}
      <div style={{ display: "flex", position: "relative" }}>
        {/* Main chart */}
        <div
          style={{ flex: 1, minWidth: 0, position: "relative", touchAction: "pan-y", cursor: revealing ? "default" : "crosshair" }}
          ref={chartRef}
          onMouseMove={onMove}
          onMouseDown={bcOnDown}
          onMouseLeave={onLeave}
          {...bcTouchHandlers}
        >
          <svg
            viewBox={`0 0 ${W} ${CHART_H}`}
            preserveAspectRatio="none"
            style={{ width: "100%", height: isMobile ? "200px" : "260px", display: "block", overflow: "visible" }}
          >
            {/* Range highlight */}
            {bcRangeInfo && (
              <rect x={bcRangeInfo.x1} y="0" width={bcRangeInfo.x2 - bcRangeInfo.x1} height={CHART_H}
                fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
            )}

            {/* Grid lines */}
            {Y_TICKS.map((tick) => (
              <line key={tick} x1="0" y1={yOf(tick)} x2={W} y2={yOf(tick)}
                stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            ))}

            <defs>
              {hover && (
                <clipPath id="bc-left-clip">
                  <rect x="0" y="0" width={hover.x} height={CHART_H} />
                </clipPath>
              )}
              {bcRangeInfo && (
                <clipPath id="bc-range-clip">
                  <rect x={bcRangeInfo.x1} y="0" width={bcRangeInfo.x2 - bcRangeInfo.x1} height={CHART_H} />
                </clipPath>
              )}
            </defs>

            <RevealClip id="bc-reveal" progress={reveal} width={W} height={CHART_H}>
            {/* Fill under the side picked in the trade panel (YES until one is). */}
            <AreaFill
              id="bc-area"
              d={selectedSide === "NO" ? noPath : yesPath}
              color={themes[selectedSide === "NO" ? 1 : 0].color}
              height={CHART_H}
              clipPath={hover ? "url(#bc-left-clip)" : bcRangeInfo ? "url(#bc-range-clip)" : undefined}
            />

            {/* Lines — grey when hovering/range, colored inside clip */}
            {[
              { path: yesPath, theme: themes[0] },
              { path: noPath, theme: themes[1] },
            ].map(({ path, theme }, i) => {
              const isGreyed = hover || !!bcRangeInfo;
              const clipId = hover ? "url(#bc-left-clip)" : bcRangeInfo ? "url(#bc-range-clip)" : undefined;
              return (
                <g key={i}>
                  <path d={path} fill="none" strokeLinejoin="round"
                    stroke={isGreyed ? "rgba(255,255,255,0.12)" : theme.color} strokeWidth="2.5" />
                  {clipId && (
                    <path d={path} fill="none" strokeLinejoin="round"
                      stroke={theme.color} strokeWidth="3" clipPath={clipId} />
                  )}
                </g>
              );
            })}
            </RevealClip>

            {/* Hover crosshair */}
            {hover && (
              <line x1={hover.x} y1="0" x2={hover.x} y2={CHART_H}
                stroke="rgba(255,255,255,0.25)" strokeWidth="1" strokeDasharray="4 4" />
            )}
          </svg>

          {/* Pulsing end dots */}
          {!revealing && !hover && !bcRangeInfo && [
            { pos: yesLast, theme: themes[0] },
            { pos: noLast, theme: themes[1] },
          ].map(({ pos, theme }, i) => {
            const leftPct = (pos[0] / W) * 100;
            const topPct = (pos[1] / CHART_H) * 100;
            return (
              <div key={`pulse-${i}`} style={{
                position: "absolute", left: `${leftPct}%`, top: `${topPct}%`,
                transform: "translate(-50%, -50%)", pointerEvents: "none",
              }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: theme.color }} />
                <div style={{
                  position: "absolute", top: "50%", left: "50%",
                  width: 8, height: 8, borderRadius: "50%",
                  border: `2px solid ${theme.color}`,
                  animation: "bcPulse 2s infinite",
                }} />
              </div>
            );
          })}

          {/* Hover dots */}
          {hover && [
            { y: hover.yesY, theme: themes[0] },
            { y: hover.noY, theme: themes[1] },
          ].map(({ y, theme }, i) => (
            <div key={`hdot-${i}`} style={{
              position: "absolute",
              left: `${(hover.x / W) * 100}%`,
              top: `${(y / CHART_H) * 100}%`,
              transform: "translate(-50%, -50%)",
              width: 10, height: 10, borderRadius: "50%",
              background: "#0e121d", border: `2.5px solid ${theme.color}`,
              pointerEvents: "none",
            }} />
          ))}

          {/* Hover tooltip */}
          {hover && (
            <div style={{
              position: "absolute", top: -24,
              left: hover.frac > 0.6 ? "auto" : `${(hover.x / W) * 100}%`,
              right: hover.frac > 0.6 ? `${(1 - hover.x / W) * 100}%` : "auto",
              transform: hover.frac > 0.6 ? "none" : "translateX(-50%)",
              font: `600 12px ${FONT_BODY}`, color: "#8ca0b6",
              whiteSpace: "nowrap", pointerEvents: "none",
              background: "rgba(14,18,29,0.85)", padding: "3px 8px",
              borderRadius: "6px", zIndex: 20,
            }}>
              {fmtTip(new Date(hover.time))}
            </div>
          )}

          {/* Range date + close */}
          {bcRangeInfo && !bcDragState && (() => {
            const midPct = ((bcRangeInfo.x1 + bcRangeInfo.x2) / 2 / W) * 100;
            return (
              <div style={{
                position: "absolute", top: "-24px",
                left: `${midPct}%`, transform: "translateX(-50%)",
                display: "flex", alignItems: "center", gap: "6px",
                pointerEvents: "auto", zIndex: 20,
                background: "rgba(14,18,29,0.85)", padding: "3px 8px",
                borderRadius: "6px", whiteSpace: "nowrap",
              }}>
                <span style={{ font: `600 12px ${FONT_BODY}`, color: "#8ca0b6" }}>
                  {fmtDay(new Date(bcRangeInfo.t1))}
                  {" – "}
                  {fmtDay(new Date(bcRangeInfo.t2))}
                </span>
                <button onClick={() => { setBcRangeSelect(null); setBcDragState(null); }}
                  style={{ background: "none", border: "none", color: "#5d7189",
                    font: `700 12px ${FONT_BODY}`, cursor: "pointer", padding: "0 2px", lineHeight: 1, display: "flex" }}>
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            );
          })()}

          {/* Labels — follow hover/range or stick to end */}
          {(() => {
            const useRange = bcRangeInfo && !hover;
            const probs = hover
              ? [hover.yesP, hover.noP]
              : useRange
                ? [bcRangeInfo.yesEnd, bcRangeInfo.noEnd]
                : [lastYesP, lastNoP];
            const deltas = useRange ? [bcRangeInfo.yesDelta, bcRangeInfo.noDelta] : null;
            const yPositions = probs.map(p => yOf(p));

            // Collision avoidance
            const lblH = 60;
            const items = [
              { idx: 0, label: yesLabel, y: yPositions[0], theme: themes[0] },
              { idx: 1, label: noLabel, y: yPositions[1], theme: themes[1] },
            ];
            const sorted = [...items].sort((a, b) => a.y - b.y);
            if (Math.abs(sorted[0].y - sorted[1].y) < lblH) {
              const mid = (sorted[0].y + sorted[1].y) / 2;
              sorted[0].y = mid - lblH / 2;
              sorted[1].y = mid + lblH / 2;
            }
            sorted.forEach(s => { s.y = Math.max(0, Math.min(CHART_H - lblH, s.y - lblH / 2)); });

            const leftPos = hover
              ? `calc(${(hover.x / W) * 100}% + 14px)`
              : useRange
                ? `calc(${(bcRangeInfo.x2 / W) * 100}% + 14px)`
                : undefined;

            return items.map((item) => {
              const adj = sorted.find(s => s.idx === item.idx);
              const yPos = adj ? adj.y : item.y;
              const prob = probs[item.idx];
              // Counts up with the entry animation (hover is off until then).
              const shown = prob * reveal;
              const pctStr = reveal < 1 || shown >= 0.01 ? `${Math.round(shown * 100)}%` : `${(shown * 100).toFixed(1)}%`;
              const deltaPct = deltas ? Math.round(deltas[item.idx] * 1000) / 10 : null;
              return (
                <div key={item.idx} style={{
                  position: "absolute",
                  ...(leftPos
                    ? { left: leftPos }
                    : { right: 0, transform: "translateX(calc(100% + 14px))" }),
                  top: `${(yPos / CHART_H) * 100}%`,
                  whiteSpace: "nowrap", pointerEvents: "none", zIndex: 5,
                  transition: hover ? "none" : "top 0.3s ease, left 0.3s ease",
                }}>
                  <div style={{ font: `600 12px ${FONT_BODY}`, color: item.theme.color, lineHeight: 1.2 }}>
                    {item.label}
                  </div>
                  <div style={{ font: `800 26px ${FONT_HEAD}`, color: item.theme.color, lineHeight: 1.1 }}>
                    {pctStr}
                  </div>
                  {deltaPct != null && (
                    <div style={{
                      font: `700 12px ${FONT_BODY}`,
                      color: deltaPct >= 0 ? "rgba(255,255,255,0.9)" : "#ff6b7a",
                    }}>
                      {deltaPct >= 0 ? "▲" : "▼"} {Math.abs(deltaPct)}%
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </div>

        {/* Y-axis — fixed right */}
        <div style={{
          flexShrink: 0,
          width: "44px",
          height: isMobile ? "200px" : "260px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          paddingLeft: "10px",
          marginLeft: isMobile ? "60px" : "80px",
        }}>
          {Y_TICKS.map((tick) => (
            <span key={tick} style={{
              font: `500 11px ${FONT_BODY}`,
              color: "rgba(255,255,255,0.28)",
              lineHeight: 1,
            }}>
              {Math.round(tick * 100)}%
            </span>
          ))}
        </div>
      </div>

      {/* X-axis labels */}
      <div style={{
        position: "relative",
        height: "22px",
        marginTop: "8px",
        marginRight: isMobile ? "104px" : "124px",
      }}>
        {xLabels.map(({ t, leftPct }) => (
          <span key={t} style={{
            position: "absolute",
            left: `${leftPct}%`,
            transform: "translateX(-50%)",
            font: `500 11px ${FONT_BODY}`,
            color: "rgba(255,255,255,0.3)",
            whiteSpace: "nowrap",
          }}>
            {fmtX(new Date(t))}
          </span>
        ))}
      </div>

    </div>
  );
}

// ─── Binary layout (existing layout, unchanged) ───────────────────────────────
function BinaryLayout({
  market,
  creator,
  numUsers,
  totalVolume,
  currentProbability,
  probabilityChanges,
  marketId,
  username,
  token,
  isLoggedIn,
  refetchData,
  isMobile,
}) {
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  // Side picked in the trade panel; the chart fills under that line.
  const [selectedSide, setSelectedSide] = useState(null);

  const safeMarket = market ?? {};
  const creatorUsername =
    safeMarket.creatorUsername ?? creator?.username ?? "unknown";
  const stewardUsername = stewardUsernameFor(safeMarket, creatorUsername);
  const yesPct = Math.round(currentProbability * 100);
  const noPct = 100 - yesPct;
  const yesLabel = displaySideLabel("yes", safeMarket.yesLabel);
  const noLabel = displaySideLabel("no", safeMarket.noLabel);
  const isMarketOpen =
    !safeMarket.isResolved &&
    safeMarket.resolutionDateTime &&
    new Date(safeMarket.resolutionDateTime) > new Date();
  const canResolve =
    !safeMarket.isResolved &&
    String(username || "").trim() === String(stewardUsername || "").trim();
  const closesLabel = safeMarket.isResolved
    ? "Closed"
    : formatResolutionDate(safeMarket.resolutionDateTime);

  const handleSuccess = () => {
    // Delay refresh so the buy-button success animation plays (~2s)
    setTimeout(() => {
      if (refetchData) refetchData();
      setRefreshTrigger((p) => p + 1);
    }, 2000);
  };

  const tradePanelContent = (
    <BinaryTradePanelContent
      safeMarket={safeMarket}
      yesLabel={yesLabel}
      noLabel={noLabel}
      yesPct={yesPct}
      noPct={noPct}
      isMarketOpen={isMarketOpen}
      isLoggedIn={isLoggedIn}
      marketId={marketId}
      token={token}
      currentProbability={currentProbability}
      username={username}
      onSuccess={handleSuccess}
      onSideChange={setSelectedSide}
    />
  );

  const chartContent = (
    <BinaryChart
      probabilityChanges={probabilityChanges}
      currentProbability={currentProbability}
      yesLabel={yesLabel}
      noLabel={noLabel}
      totalVolume={totalVolume}
      selectedSide={selectedSide}
    />
  );

  return (
    <MarketLayout
      title={safeMarket.questionTitle}
      market={safeMarket}
      creatorUsername={creatorUsername}
      closesLabel={closesLabel}
      isMarketOpen={isMarketOpen}
      canResolve={canResolve}
      marketId={marketId}
      token={token}
      numUsers={numUsers}
      totalVolume={totalVolume}
      isMobile={isMobile}
      refreshTrigger={refreshTrigger}
      onResolved={handleSuccess}
      loading={false}
      chartContent={chartContent}
      tradePanelContent={tradePanelContent}
      currentProbability={currentProbability}
      probabilityChanges={probabilityChanges}
    />
  );
}

// ─── Binary trade panel ───────────────────────────────────────────────────────
function BinaryTradePanelContent({
  safeMarket,
  yesLabel,
  noLabel,
  yesPct,
  noPct,
  isMarketOpen,
  isLoggedIn,
  marketId,
  token,
  currentProbability,
  username,
  onSuccess,
  onSideChange,
}) {
  const { login } = useAuth();
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  if (safeMarket.isResolved) {
    return (
      <ResolvedPanel
        result={safeMarket.resolutionResult}
        yesLabel={yesLabel}
        noLabel={noLabel}
        yesPct={yesPct}
        noPct={noPct}
      />
    );
  }
  if (!isMarketOpen) {
    return (
      <ClosedPanel
        yesLabel={yesLabel}
        noLabel={noLabel}
        yesPct={yesPct}
        noPct={noPct}
      />
    );
  }
  if (isLoggedIn) {
    return (
      <MultiChoiceTradePanel
        binary
        answers={[{
          marketId,
          answerLabel: safeMarket.questionTitle,
          market: { lastProbability: currentProbability, market: safeMarket },
        }]}
        selectedIdx={0}
        onSelectIdx={() => {}}
        token={token}
        isLoggedIn={isLoggedIn}
        isMarketOpen={isMarketOpen}
        onSuccess={onSuccess}
        yesLabel={yesLabel}
        noLabel={noLabel}
        onSideChange={onSideChange}
      />
    );
  }
  return (
    <NotLoggedInPanel
      yesLabel={yesLabel}
      noLabel={noLabel}
      yesPct={yesPct}
      noPct={noPct}
    />
  );
}

// ─── Resolved panel ───────────────────────────────────────────────────────────
function ResolvedPanel({ result, yesLabel, noLabel, yesPct, noPct }) {
  const { t } = useTranslation();
  const isYes = result?.toUpperCase() === "YES";
  const isNA =
    result?.toUpperCase() === "N/A" || result?.toUpperCase() === "NA";
  const winLabel = isNA ? "N/A" : isYes ? yesLabel : noLabel;
  const winColor = isNA ? "#8ca0b6" : isYes ? "#BAD659" : "#fb5b6b";
  const winBg = isNA
    ? "rgba(140,160,182,0.10)"
    : isYes
      ? "rgba(186,214,89,0.10)"
      : "rgba(251,91,107,0.10)";
  const winBorder = isNA
    ? "rgba(140,160,182,0.25)"
    : isYes
      ? "rgba(186,214,89,0.30)"
      : "rgba(251,91,107,0.30)";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div
        style={{
          borderRadius: "14px",
          padding: "20px 16px",
          background: winBg,
          border: `1px solid ${winBorder}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "6px",
        }}
      >
        <span
          style={{
            font: `700 11px ${FONT_BODY}`,
            letterSpacing: ".1em",
            color: winColor,
          }}
        >
          {t(isNA ? 'marketDetails.resolvedTitle' : 'marketDetails.resolvedWinnerIs')}
        </span>
        <span style={{ font: `800 32px ${FONT_HEAD}`, color: winColor }}>
          {winLabel}
        </span>
        {isNA && (
          <span style={{ font: `500 13px ${FONT_BODY}`, color: MUTED2 }}>{t('marketDetails.resolvedRefunded')}</span>
        )}
      </div>
      <div style={{ display: "flex", gap: "9px" }}>
        {[
          {
            label: yesLabel,
            pct: yesPct,
            active: isYes,
            color: YES_TEXT,
            bg: isYes ? "rgba(186,214,89,0.12)" : "rgba(255,255,255,0.04)",
            border: isYes ? "rgba(186,214,89,0.30)" : "rgba(255,255,255,0.08)",
          },
          {
            label: noLabel,
            pct: noPct,
            active: !isYes && !isNA,
            color: NO_TEXT,
            bg:
              !isYes && !isNA
                ? "rgba(251,91,107,0.12)"
                : "rgba(255,255,255,0.04)",
            border:
              !isYes && !isNA
                ? "rgba(251,91,107,0.30)"
                : "rgba(255,255,255,0.08)",
          },
        ].map(({ label, pct, color, bg, border }) => (
          <div
            key={label}
            style={{
              flex: 1,
              padding: "11px 8px",
              borderRadius: "12px",
              textAlign: "center",
              background: bg,
              border: `1px solid ${border}`,
            }}
          >
            <div style={{ font: `700 13px ${FONT_BODY}`, color }}>{label}</div>
            <div style={{ font: `800 17px ${FONT_HEAD}`, color }}>{pct}%</div>
          </div>
        ))}
      </div>
      <div
        style={{
          textAlign: "center",
          font: `500 11px ${FONT_BODY}`,
          color: MUTED3,
        }}
      >
        {t('marketDetails.resolvedPayouts')}
      </div>
    </div>
  );
}

// Shown in place of the trade form between the close and the result.
function ClosedNotice() {
  const { t } = useTranslation();
  return (
    <div style={{ padding: "16px 0", textAlign: "center" }}>
      <div style={{ font: `600 15px ${FONT_BODY}`, color: TEXT }}>{t('marketDetails.closedTitle')}</div>
      <div style={{ marginTop: "4px", font: `400 13px/1.5 ${FONT_BODY}`, color: MUTED2 }}>{t('marketDetails.closedBody')}</div>
    </div>
  );
}

// ─── Closed panel ─────────────────────────────────────────────────────────────
function ClosedPanel({ yesLabel, noLabel, yesPct, noPct }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <ClosedNotice />
      <div style={{ display: "flex", gap: "9px" }}>
        {[
          { label: yesLabel, pct: yesPct, color: YES_TEXT },
          { label: noLabel, pct: noPct, color: NO_TEXT },
        ].map(({ label, pct, color }) => (
          <div
            key={label}
            style={{
              flex: 1,
              padding: "11px 8px",
              borderRadius: "12px",
              textAlign: "center",
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div style={{ font: `700 13px ${FONT_BODY}`, color }}>{label}</div>
            <div style={{ font: `800 17px ${FONT_HEAD}`, color }}>{pct}%</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Not logged in panel ──────────────────────────────────────────────────────
function NotLoggedInPanel({ yesLabel, noLabel, yesPct, noPct }) {
  const { t } = useTranslation();
  const { login } = useAuth();
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", gap: "9px" }}>
        {[
          {
            label: yesLabel,
            pct: yesPct,
            color: YES_TEXT,
            bg: "rgba(186,214,89,0.08)",
            border: "rgba(186,214,89,0.22)",
          },
          {
            label: noLabel,
            pct: noPct,
            color: NO_TEXT,
            bg: "rgba(244,63,94,0.08)",
            border: "rgba(244,63,94,0.18)",
          },
        ].map(({ label, pct, color, bg, border }) => (
          <div
            key={label}
            onClick={() => setIsLoginModalOpen(true)}
            style={{
              flex: 1,
              padding: "11px 8px",
              borderRadius: "12px",
              textAlign: "center",
              background: bg,
              border: `1px solid ${border}`,
              cursor: "pointer",
              transition: "all .15s",
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.06)"}
            onMouseLeave={(e) => e.currentTarget.style.background = bg}
          >
            <div style={{ font: `700 13px ${FONT_BODY}`, color }}>{label}</div>
            <div style={{ font: `800 17px ${FONT_HEAD}`, color }}>{pct}%</div>
          </div>
        ))}
      </div>
      <div
        onClick={() => setIsLoginModalOpen(true)}
        style={{
          borderRadius: "14px",
          padding: "20px 16px",
          background: "rgba(255,255,255,0.04)",
          border: "none",
          textAlign: "center",
          cursor: "pointer",
          transition: "all .15s",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(255,255,255,0.08)";
          e.currentTarget.querySelector("[data-sign]").style.color = "#fff";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(255,255,255,0.04)";
          e.currentTarget.querySelector("[data-sign]").style.color = TEXT;
        }}
      >
        <div
          data-sign=""
          style={{
            font: `700 14px ${FONT_BODY}`,
            color: TEXT,
            marginBottom: "6px",
            transition: "color .15s",
          }}
        >
          {t('marketDetails.signInToTrade')}
        </div>
        <div style={{ font: `500 12px ${FONT_BODY}`, color: MUTED3 }}>
          {t('marketDetails.needAccount')}
        </div>
      </div>
      <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} onLogin={login} onForgotPassword={() => { setIsLoginModalOpen(false); setIsForgotPasswordOpen(true); }} />
      <ForgotPasswordModal isOpen={isForgotPasswordOpen} onClose={() => setIsForgotPasswordOpen(false)} onSwitchToLogin={() => { setIsForgotPasswordOpen(false); setIsLoginModalOpen(true); }} />
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
// The option picker above the activity tabs, built from the card so it is
// already in place while the group loads.
const previewActivityOptionsOf = (preview) => {
  const options = preview?.options ?? [];
  return options.map((o, i) => ({
    key: i,
    label: o.label,
    color: getOptionTheme(i, options.length).color,
    pct: o.pct,
  }));
};

// Answers shaped like the group API's, from the card, so the real banner and
// trade panel can render while the market loads.
const previewAnswersOf = (preview) =>
  (preview?.options ?? []).map((o) => ({
    answerLabel: o.label,
    marketId: o.marketId,
    probability: o.pct / 100,
    market: { lastProbability: o.pct / 100 },
  }));

const noop = () => {};

// Same rule the real layouts use; markets listed as active are open.
const previewIsOpen = (preview) => {
  const m = preview?.market;
  if (!m?.resolutionDateTime) return true;
  return !m.isResolved && new Date(m.resolutionDateTime) > new Date();
};

// The real trade panel, filled from the card and inert until the market
// loads, so nothing in it changes look when the data arrives — only values.
function TradePanelPreview({ preview, marketId, token, isLoggedIn, username }) {
  if (!preview?.options?.length) return null;
  let panel;
  if (preview.type === "question") {
    const yesPct = preview.options[0].pct;
    panel = (
      <BinaryTradePanelContent
        safeMarket={preview.market}
        yesLabel={displaySideLabel("yes", preview.market?.yesLabel)}
        noLabel={displaySideLabel("no", preview.market?.noLabel)}
        yesPct={yesPct}
        noPct={100 - yesPct}
        isMarketOpen={previewIsOpen(preview)}
        isLoggedIn={isLoggedIn}
        marketId={marketId}
        token={token}
        currentProbability={yesPct / 100}
        username={username}
        onSuccess={noop}
      />
    );
  } else {
    const answers = previewAnswersOf(preview);
    const idx = answers.findIndex((a) => String(a.marketId) === String(marketId));
    panel = (
      <MultiChoiceTradePanel
        answers={answers}
        selectedIdx={Math.max(0, idx)}
        onSelectIdx={noop}
        token={token}
        isLoggedIn={isLoggedIn}
        isMarketOpen={previewIsOpen(preview)}
        onSuccess={noop}
      />
    );
  }
  return <div inert="" aria-busy="true">{panel}</div>;
}

// The market page drawn before its data arrives: what the card already
// showed (title, volume, options, flags) plus skeletons for the rest.
function SkeletonMarket({ marketId, preview, isMobile, token, isLoggedIn, username }) {
  const market = { ...preview?.market, id: marketId };
  // Same labels the real layouts derive from the market.
  const closesLabel = !preview?.market?.resolutionDateTime
    ? null
    : market.isResolved
      ? "Closed"
      : formatResolutionDate(market.resolutionDateTime);
  return (
    <MarketLayout
      skeleton
      loading
      title={preview?.title ?? ""}
      market={market}
      creatorUsername={market.creatorUsername}
      closesLabel={closesLabel}
      marketId={marketId}
      isMobile={isMobile}
      isMarketOpen={previewIsOpen(preview)}
      canResolve={false}
      numUsers={preview?.users ?? null}
      previewVolume={preview?.volume}
      previewOptions={preview?.options}
      previewBinary={preview?.type === "question"}
      activityOptions={preview?.type === "question" ? undefined : previewActivityOptionsOf(preview)}
      activityIdx={0}
      onActivityIdx={noop}
      answers={previewAnswersOf(preview)}
      previewTradePanel={
        <TradePanelPreview preview={preview} marketId={marketId} token={token} isLoggedIn={isLoggedIn} username={username} />
      }
    />
  );
}

function TestMarketDetailsLayout({
  market,
  creator,
  numUsers,
  totalVolume,
  currentProbability,
  probabilityChanges,
  marketId,
  username,
  token,
  isLoggedIn,
  refetchData,
  skeleton = false,
  preview,
}) {
  const isMobile = useIsMobile();

  const isGroupMember = !!market?.marketGroup?.id;

  const commonProps = {
    market,
    creator,
    numUsers,
    totalVolume,
    marketId,
    username,
    token,
    isLoggedIn,
    refetchData,
    isMobile,
  };

  return (
    <div
      className="pb-16"
      style={{ minHeight: "100vh", color: TEXT, fontFamily: FONT_BODY, background: "#050811" }}
    >
      <div style={{ position: "relative" }}>
        <TopGlow />
        <div style={{ position: "relative", zIndex: 20 }}>
          <Navbar />
        </div>
        <div
          style={{
            position: "relative",
            zIndex: 10,
            maxWidth: DETAIL_MAX_WIDTH,
            margin: "0 auto",
            padding: isMobile ? "16px 16px 60px" : "22px 40px 60px",
          }}
        >
          {skeleton ? (
            <SkeletonMarket marketId={marketId} preview={preview} isMobile={isMobile} token={token} isLoggedIn={isLoggedIn} username={username} />
          ) : isGroupMember ? (
            <MultiChoiceLayout
              {...commonProps}
              currentProbability={currentProbability}
              probabilityChanges={probabilityChanges}
              preview={preview}
            />
          ) : (
            <BinaryLayout
              {...commonProps}
              currentProbability={currentProbability}
              probabilityChanges={probabilityChanges}
            />
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
}
console.log("TestMarketDetailsLayout rendered");
export default TestMarketDetailsLayout;
