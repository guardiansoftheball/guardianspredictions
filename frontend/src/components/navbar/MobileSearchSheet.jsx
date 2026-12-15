import React, { useEffect, useRef, useState } from "react";
import { Bookmark, CircleCheck, Flame, Search, Sparkles, TrendingUp, Volleyball, X } from "lucide-react";
import { useHistory } from "react-router-dom";
import BottomSheet from "./BottomSheet";

const Icon = ({ d: Glyph, size = 16 }) => <Glyph size={size} aria-hidden="true" />;

const ICONS = {
  search: Search,
  newest: Sparkles,
  trending: TrendingUp,
  popular: Flame,
  matches: Volleyball,
  resolved: CircleCheck,
  following: Bookmark,
  clear: X,
};

const MobileSearchSheet = ({ open, onClose, leagues = [], t }) => {
  const history = useHistory();
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const focus = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(focus);
  }, [open]);

  const go = (to) => {
    onClose();
    history.push(to);
  };

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    go(q ? `/new-markets?q=${encodeURIComponent(q)}` : "/new-markets");
  };

  const quickLinks = [
    { key: "trending", label: t("nav.trending"), to: "/", icon: ICONS.trending },
    { key: "popular", label: t("filters.mostPopular"), to: "/new-markets?sort=popular", icon: ICONS.popular },
    { key: "newest", label: t("filters.newest"), to: "/new-markets?sort=newest", icon: ICONS.newest },
    { key: "matches", label: t("filters.matches"), to: "/new-markets?event=matches", icon: ICONS.matches },
    { key: "resolved", label: t("filters.resolved"), to: "/new-markets?status=resolved", icon: ICONS.resolved },
    { key: "following", label: t("nav.watchlist"), to: "/portfolio/favorites", icon: ICONS.following },
  ];

  return (
    <BottomSheet open={open} onClose={onClose} label={t("nav.search")}>
      {/* Search field */}
      <form onSubmit={submit} className="relative mb-6">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/40">
          <Icon d={ICONS.search} size={18} />
        </span>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("nav.searchPlaceholder")}
          enterKeyHint="search"
          className="h-12 w-full rounded-2xl border border-white/[0.08] bg-white/[0.04] pl-11 pr-11 text-[15px] text-white placeholder:text-white/35 outline-none focus:border-white/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => { setQuery(""); inputRef.current?.focus(); }}
            aria-label={t("nav.clearSearch", "Clear search")}
            className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/45 active:bg-white/[0.08] active:text-white/80"
          >
            <Icon d={ICONS.clear} size={16} />
          </button>
        )}
      </form>

      {/* Quick links */}
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/40">{t("nav.browse")}</p>
      <div className="mb-6 flex flex-wrap gap-2">
        {quickLinks.map(({ key, label, to, icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => go(to)}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-white/[0.08] px-3.5 text-[13px] font-medium text-white/85 active:bg-white/[0.06]"
          >
            <span className="text-white/55"><Icon d={icon} size={15} /></span>
            {label}
          </button>
        ))}
      </div>

      {/* Leagues */}
      {leagues.length > 0 && (
        <>
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/40">{t("nav.leagues")}</p>
          <div className="grid grid-cols-2 gap-2">
            {leagues.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => go(`/new-markets?league=${encodeURIComponent(name)}`)}
                className="flex h-12 items-center rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 text-left text-[14px] font-medium text-white/90 active:bg-white/[0.06]"
              >
                <span className="truncate">{name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </BottomSheet>
  );
};

export default MobileSearchSheet;
