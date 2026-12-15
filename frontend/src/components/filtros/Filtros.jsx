import React, { useState, useMemo } from "react";
import { Check, ChevronDown, Clock, FileText, Funnel, Globe, Search, Star, Trash2, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

const ChevronIcon = ({ open }) => (
  <ChevronDown size={16} className={`shrink-0 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
);

const SearchIcon = () => (
  <Search size={18} className="shrink-0 text-white/50" />
);

const ClockIcon = () => (
  <Clock size={18} className="shrink-0" />
);

const CheckIcon = () => (
  <Check size={18} className="shrink-0" />
);

const StarIcon = () => (
  <Star size={18} className="shrink-0" />
);

const EventsIcon = () => (
  <FileText size={18} className="shrink-0" />
);

const MarketsIcon = () => (
  <Globe size={18} className="shrink-0" />
);

const FILTER_SECTIONS = [
  {
    key: "status",
    labelKey: "filters.status",
    Icon: CheckIcon,
    optionKeys: ["filters.active", "filters.resolved"],
    optionValues: ["active", "resolved"],
  },
  {
    key: "event",
    labelKey: "filters.events",
    Icon: EventsIcon,
    optionKeys: ["filters.matches", "filters.press", "filters.standings", "filters.knockouts"],
    optionValues: ["matches", "press", "standings", "knockouts"],
  },
];

const SORT_OPTIONS = [
  { key: "popular", labelKey: "filters.mostPopular" },
  { key: "newest", labelKey: "filters.newest" },
  { key: "oldest", labelKey: "filters.oldest" },
];

// Market chips are now passed dynamically via the marketChips prop

const FilterSection = ({ label, Icon, options, selected, onSelect, open, onToggle }) => (
  <div className="py-4 border-t border-white/10">
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between text-white"
    >
      <span className="flex items-center gap-2">
        <Icon />
        <span className="text-[15px] font-semibold">{label}</span>
      </span>
      <ChevronIcon open={open} />
    </button>
    {open && (
      <ul className="mt-3 flex flex-col gap-2 ml-[8px] border-l border-white/15 pl-[18px]">
        {options.map(({ label: optLabel, value }) => {
          const isActive = selected === value;
          return (
            <li key={value}>
              <button
                type="button"
                onClick={() => onSelect(isActive ? null : value)}
                className={`text-[14px] whitespace-nowrap transition-colors ${isActive ? "text-white font-semibold" : "text-white/60 hover:text-white"}`}
              >
                {optLabel}
                {isActive && <X size={12} className="ml-1 inline-block align-[-1px]" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    )}
  </div>
);

const FilterIcon = () => (
  <Funnel size={20} />
);

const CloseIcon = () => (
  <X size={20} />
);

const TrashIcon = () => (
  <Trash2 size={14} className="shrink-0" />
);

const FilterPanelContent = ({ openSections, toggleSection, filters, onFilterChange, resultCount, marketChips = [] }) => {
  const { t } = useTranslation();
  const hasActiveFilters = !!(filters.search || filters.status || filters.event || filters.league);

  return (
  <>
    {/* Header */}
    <h2 className="text-2xl font-bold">{t('filters.marketsTitle')}</h2>
    <div className="mt-1 flex items-center justify-between">
      <p className="text-sm text-white/50">{resultCount} {t('filters.predictions')}</p>
      {hasActiveFilters && (
        <button
          type="button"
          onClick={() => onFilterChange("clear")}
          className="flex items-center gap-1.5 text-[12px] text-white/40 hover:text-red-400 transition-colors"
        >
          <TrashIcon />
          {t('filters.clearFilters')}
        </button>
      )}
    </div>

    {/* Search */}
    <div className="mt-4 mb-2 flex items-center gap-2 rounded-full border border-white/20 px-4 py-2">
      <SearchIcon />
      <input
        type="text"
        placeholder={t('filters.searchPlaceholder')}
        value={filters.search}
        onChange={(e) => onFilterChange("search", e.target.value)}
        className="w-full bg-transparent text-[14px] text-white placeholder-white/50 outline-none"
      />
      {filters.search && (
        <button
          type="button"
          onClick={() => onFilterChange("search", "")}
          className="text-white/40 hover:text-white transition-colors"
        >
          <CloseIcon />
        </button>
      )}
    </div>

    {/* Sort */}
    <div className="py-4 border-t border-white/10">
      <button
        type="button"
        onClick={() => toggleSection("sort")}
        className="flex w-full items-center justify-between text-white"
      >
        <span className="flex items-center gap-2">
          <StarIcon />
          <span className="text-[15px] font-semibold">{t('filters.sortBy')}</span>
        </span>
        <ChevronIcon open={!!openSections.sort} />
      </button>
      {openSections.sort && (
        <ul className="mt-3 flex flex-col gap-2 ml-[8px] border-l border-white/15 pl-[18px]">
          {SORT_OPTIONS.map((opt) => {
            const isActive = filters.sort === opt.key;
            return (
              <li key={opt.key}>
                <button
                  type="button"
                  onClick={() => onFilterChange("sort", opt.key)}
                  className={`text-[14px] whitespace-nowrap transition-colors ${isActive ? "text-white font-semibold" : "text-white/60 hover:text-white"}`}
                >
                  {t(opt.labelKey)}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>

    {/* Dropdown filters */}
    {FILTER_SECTIONS.map((section) => (
      <FilterSection
        key={section.key}
        label={t(section.labelKey)}
        Icon={section.Icon}
        options={section.optionKeys.map((key, i) => ({ label: t(key), value: section.optionValues[i] }))}
        selected={filters[section.key]}
        onSelect={(val) => onFilterChange(section.key, val)}
        open={!!openSections[section.key]}
        onToggle={() => toggleSection(section.key)}
      />
    ))}

    {/* Markets (chips) */}
    <div className="py-4 border-t border-white/10" style={{ paddingBottom: 150 }}>
      <button
        type="button"
        onClick={() => toggleSection("markets")}
        className="flex w-full items-center justify-between text-white"
      >
        <span className="flex items-center gap-2">
          <MarketsIcon />
          <span className="text-[15px] font-semibold">{t('filters.marketsTitle')}</span>
        </span>
        <ChevronIcon open={!!openSections.markets} />
      </button>
      {openSections.markets && (
        <div className="mt-3 flex flex-wrap gap-2 ml-[8px] border-l border-white/15 pl-[18px]">
          {marketChips.map((chip) => {
            const isActive = filters.league === chip;
            return (
              <button
                key={chip}
                type="button"
                onClick={() => onFilterChange("league", isActive ? null : chip)}
                className={`rounded-full border px-3 py-1 text-[13px] transition-colors ${
                  isActive
                    ? "border-white bg-white/15 text-white font-semibold"
                    : "border-white/30 text-white/70 hover:text-white hover:border-white/60"
                }`}
              >
                {chip}
                {isActive && <X size={12} className="ml-1 inline-block align-[-1px]" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>

  </>
  );
};

const INITIAL_FILTERS = {
  search: "",
  status: null,
  event: null,
  league: null,
  sort: "popular",
};

const Filtros = ({ filters: externalFilters, onFilterChange: externalOnChange, resultCount = 0, marketChips = [] }) => {
  const { t } = useTranslation();
  const [openSections, setOpenSections] = useState(() => {
    const initial = { markets: true, sort: true };
    FILTER_SECTIONS.forEach((section) => {
      initial[section.key] = true;
    });
    return initial;
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  const filters = externalFilters || INITIAL_FILTERS;
  const onFilterChange = externalOnChange || (() => {});

  const toggleSection = (key) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const activeCount = [filters.status, filters.event, filters.league, filters.search].filter(Boolean).length;

  return (
    <>
      {/* ── DESKTOP: full filter panel ── */}
      <div className="hidden lg:block rounded-2xl border border-white/10 bg-primary-background px-5 py-6 text-white">
        <FilterPanelContent
          openSections={openSections}
          toggleSection={toggleSection}
          filters={filters}
          onFilterChange={onFilterChange}
          resultCount={resultCount}
          marketChips={marketChips}
                  />
      </div>

      {/* ── MOBILE: search bar + filter button ── */}
      <div className="lg:hidden flex items-center gap-3 text-white">
        <div className="flex-1 flex items-center gap-2 rounded-full border border-white/20 px-4 py-2">
          <SearchIcon />
          <input
            type="text"
            placeholder={t('filters.searchPlaceholder')}
            value={filters.search}
            onChange={(e) => onFilterChange("search", e.target.value)}
            className="w-full bg-transparent text-[14px] text-white placeholder-white/50 outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="shrink-0 relative flex items-center justify-center w-10 h-10 rounded-full border border-white/20 text-white/70 hover:text-white hover:border-white/40 transition-colors"
        >
          <FilterIcon />
          {activeCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-500 text-[10px] font-bold flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      {/* ── MOBILE: drawer + backdrop, portaled to <body> so no page stacking
          context (navbar, glow, bottom nav) can paint over them ── */}
      {createPortal(
        <>
          {drawerOpen && (
            <div
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
          )}

          {/* ── MOBILE: filter drawer (right side) ── */}
          <aside
            className={`fixed top-0 right-0 z-50 w-72 h-full bg-gray-900 text-white flex flex-col
              transition-transform duration-300 ease-in-out lg:hidden
              ${drawerOpen ? "translate-x-0" : "translate-x-full"}`}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <span className="text-lg font-bold">{t('filters.filtersTitle')}</span>
              <button
                onClick={() => setDrawerOpen(false)}
                className="text-white/60 hover:text-white transition-colors"
                aria-label="Close filters"
              >
                <CloseIcon />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <FilterPanelContent
                openSections={openSections}
                toggleSection={toggleSection}
                filters={filters}
                onFilterChange={onFilterChange}
                resultCount={resultCount}
                marketChips={marketChips}
                              />
            </div>
          </aside>
        </>,
        document.body,
      )}
    </>
  );
};

export default Filtros;
export { INITIAL_FILTERS };
