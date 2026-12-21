import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const MINUTE = 60 * 1000;

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

function todayLabel(date, t, locale) {
  if (!sameDay(date, new Date())) return null;
  const time = date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return t("markets.todayAt", { time });
}

const MatchStatus = ({ closesAt }) => {
  const { t, i18n } = useTranslation();
  const target = closesAt ? new Date(closesAt) : null;
  const valid = target && !Number.isNaN(target.getTime());
  const [now, setNow] = useState(() => Date.now());
  const live = valid && now >= target.getTime();

  useEffect(() => {
    if (!valid || live) return undefined;
    const id = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(id);
  }, [valid, live]);

  if (!valid) return null;

  if (live) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-[#FF5A5F] font-['Roboto',sans-serif]">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full rounded-full bg-[#FF5A5F] opacity-60 animate-ping motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF5A5F]" />
        </span>
        {t("markets.live")}
      </span>
    );
  }

  const label = todayLabel(target, t, i18n.language);
  if (!label) return null;

  return (
    <span
      title={target.toLocaleString()}
      className="whitespace-nowrap text-[13px] text-white/60 font-['Roboto',sans-serif]"
    >
      {label}
    </span>
  );
};

export default MatchStatus;
