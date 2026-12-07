import React from "react";

const NAV_LINKS = [
  { href: "calculations.html", icon: "🧮", label: "Flight Calculations" },
  { href: "map.html", icon: "🗺️", label: "Map" },
  { href: "teach.html", icon: "🧑‍🏫", label: "Learn the Math" },
  { href: "weather.html", icon: "☀️", label: "Return Weather Data" },
];

// Shared left navigation. `active` is the href of the current page, if it is in the nav.
export default function Sidebar({ active, navigationAllowed = true, onBlockedNavigation, blockedNotice = "" }) {
  return (
    <aside className="sidebar">
      <a className="sidebar-brand" href="index.html" aria-label="FA26 Flight Planner home">
        <span className="sidebar-brand-mark" aria-hidden="true">✈</span>
        <span className="sidebar-brand-name"><strong>fa26</strong><small>FLIGHT PLANNER</small></span>
      </a>
      <p className="sidebar-section-label">FLIGHT TOOLS</p>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {NAV_LINKS.map((link) => (
          <a
            key={link.href}
            className={`sidebar-link${link.href === active ? " active" : ""}`}
            href={link.href}
            aria-current={link.href === active ? "page" : undefined}
            aria-disabled={!navigationAllowed || undefined}
            title={!navigationAllowed ? "Verify both airport codes before navigating" : undefined}
            onClick={(event) => {
              if (!navigationAllowed) {
                event.preventDefault();
                onBlockedNavigation?.();
              }
            }}
          >
            <span className="sidebar-icon" aria-hidden="true">{link.icon}</span>
            <span>{link.label}</span>
          </a>
        ))}
      </nav>
      {blockedNotice && <p className="sidebar-nav-notice" role="status">{blockedNotice}</p>}
    </aside>
  );
}
