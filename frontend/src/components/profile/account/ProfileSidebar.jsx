import React from "react";
import { Activity, AlignLeft, ArrowLeftRight, Bookmark, ChartColumn, ChevronRight, ClipboardList, Clock, LogOut, Settings } from "lucide-react";

const ICONS = {
  overview: Activity,
  positions: ClipboardList,
  activity: Clock,
  favorites: Bookmark,
  financials: ChartColumn,
  myMarkets: AlignLeft,
  marketChanges: ArrowLeftRight,
  settings: Settings,
  logout: LogOut,
};

const Icon = ({ name }) => {
  const Glyph = ICONS[name];
  return <Glyph size={18} aria-hidden="true" className="shrink-0" />;
};

const Chevron = () => (
  <ChevronRight size={14} aria-hidden="true" className="ml-auto shrink-0 opacity-50" />
);

const itemClass = (active) =>
  `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition-colors ${
    active ? "bg-white/[0.08] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white"
  }`;

const ProfileSidebar = ({ sections, active, onChange, onLogout, logoutLabel }) => (
  <>
    {/* Mobile: horizontal pills */}
    <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden" aria-label="Profile sections">
      {sections.map((s) => (
        <button
          key={s.key}
          type="button"
          onClick={() => onChange(s.key)}
          aria-current={active === s.key ? "page" : undefined}
          className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
            active === s.key ? "bg-white text-[#0b0f1a]" : "bg-white/[0.06] text-white/70"
          }`}
        >
          <Icon name={s.key} />
          {s.label}
        </button>
      ))}
    </nav>

    {/* Desktop: vertical sidebar */}
    <nav className="hidden w-[232px] shrink-0 flex-col gap-1 lg:flex" aria-label="Profile sections">
      {sections.map((s) => (
        <button
          key={s.key}
          type="button"
          onClick={() => onChange(s.key)}
          aria-current={active === s.key ? "page" : undefined}
          className={itemClass(active === s.key)}
        >
          <Icon name={s.key} />
          {s.label}
          <Chevron />
        </button>
      ))}
      <div className="my-3 border-t border-white/[0.08]" />
      <button type="button" onClick={onLogout} className={itemClass(false)}>
        <Icon name="logout" />
        {logoutLabel}
      </button>
    </nav>
  </>
);

export default ProfileSidebar;
