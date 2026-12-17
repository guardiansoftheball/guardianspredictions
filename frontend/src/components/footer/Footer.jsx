import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import logo from "../../assets/logo/logo.png";
import {
  XSVG,
  YoutubeSVG,
  TiktokSVG,
  InstagramSVG,
  LinkedinSVG,
  TelegramSVG,
} from "../../assets/components/SvgIcons";

const SOCIAL_LINKS = [
  { label: "X", Icon: XSVG, href: "https://x.com" },
  { label: "YouTube", Icon: YoutubeSVG, href: "https://youtube.com" },
  { label: "TikTok", Icon: TiktokSVG, href: "https://tiktok.com" },
  { label: "Instagram", Icon: InstagramSVG, href: "https://instagram.com" },
  { label: "LinkedIn", Icon: LinkedinSVG, href: "https://linkedin.com" },
  { label: "Telegram", Icon: TelegramSVG, href: "https://telegram.org" },
];

const CONTACT_EMAIL = "info@guardianspredict.com";

const LINK_COLUMNS = [
  {
    titleKey: "footer.platform",
    links: [
      { labelKey: "nav.markets", to: "/new-markets" },
      { labelKey: "nav.stats", to: "/stats" },
      { labelKey: "footer.faq", to: "/faq" },
    ],
  },
  {
    titleKey: "footer.legal",
    links: [
      { labelKey: "footer.terms", to: "/terms" },
      { labelKey: "footer.privacy", to: "/privacy" },
    ],
  },
];

const linkStyle = "text-sm text-white/60 transition-colors hover:text-white";
const headingStyle = "mb-4 text-xs font-medium uppercase tracking-widest text-white/40";

const Footer = () => {
  const { t } = useTranslation();
  return (
    // Extra bottom padding on mobile so the fixed bottom nav doesn't cover the footer.
    <footer className="relative z-10 w-full border-t border-white/10 bg-[#050811] pb-16 lg:pb-0">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-10 gap-y-10 px-6 py-12 lg:grid-cols-4 lg:px-10 lg:py-14">
        {/* Logo */}
        <div className="col-span-2 lg:col-span-1">
          <Link to="/" className="inline-flex items-center">
            <img src={logo} alt="Guardians Predict" className="h-9 object-contain" />
          </Link>
        </div>

        {LINK_COLUMNS.map((column) => (
          <nav key={column.titleKey} aria-label={t(column.titleKey)}>
            <h2 className={headingStyle}>{t(column.titleKey)}</h2>
            <ul className="space-y-3">
              {column.links.map((link) => (
                <li key={link.labelKey}>
                  <Link to={link.to} className={linkStyle}>
                    {t(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {/* Contact + social */}
        <div className="col-span-2 lg:col-span-1">
          <h2 className={headingStyle}>{t("footer.contact")}</h2>
          <a href={`mailto:${CONTACT_EMAIL}`} className={linkStyle}>
            {CONTACT_EMAIL}
          </a>
          <div className="mt-5 flex flex-wrap items-center gap-5">
            {SOCIAL_LINKS.map(({ label, Icon, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                title={label}
                className="text-white/50 transition-colors hover:text-white"
              >
                <Icon width={18} height={18} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
