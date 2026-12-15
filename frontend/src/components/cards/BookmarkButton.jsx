import React from "react";
import { Bookmark } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useWatchToggle } from "../../hooks/useWatchToggle";

// Cards are rendered inside a <Link>, so the click must not bubble into a navigation.
const BookmarkButton = ({ marketId }) => {
  const { t } = useTranslation();
  const { isWatched, toggle } = useWatchToggle();
  const [hovered, setHovered] = React.useState(false);
  const [pop, setPop] = React.useState(false);
  const watched = isWatched(marketId);

  if (marketId == null) return null;

  const handleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggle(marketId);
    setPop(true);
    setTimeout(() => setPop(false), 180);
  };

  const label = watched ? t("watchlist.remove") : t("watchlist.add");

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-pressed={watched}
      aria-label={label}
      title={label}
      className="shrink-0 -m-2 p-2 bg-transparent border-none cursor-pointer"
    >
      <Bookmark
        size={20}
        className="block"
        color={watched ? "#C6E06C" : "#F1EFEF"}
        fill={watched ? "#C6E06C" : hovered ? "rgba(255,255,255,0.35)" : "none"}
        style={{
          opacity: watched || hovered ? 1 : 0.8,
          transform: pop ? "scale(1.3)" : "scale(1)",
          transition: "transform 0.18s cubic-bezier(.25,1,.5,1), opacity 0.2s ease, fill 0.2s ease, stroke 0.2s ease",
        }}
        aria-hidden="true"
      />
    </button>
  );
};

export default BookmarkButton;
