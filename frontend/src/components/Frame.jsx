import { useEffect, useState } from "react";
import { NavLink, Link } from "react-router-dom";
import { EMERGENT_URL, getActivePet, ev } from "../lib/api";
import { Paw, Heart, Star } from "./Doodles";
import { Globe2 } from "lucide-react";
import { Scene } from "./Scene";
import { ThemeToggle } from "./ThemeToggle";

export const Footer = () => (
  <div className="relative z-[2] text-center py-1.5">
    <a data-testid="footer-made-with-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")}
      className="f-mono text-[10px] text-[var(--muted)] hover:text-[var(--coral-ink)] transition-colors">made with emergent ↗</a>
  </div>
);

const Tab = ({ to, label, icon, testId }) => (
  <NavLink to={to} data-testid={testId}
    className={({ isActive }) => `flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-full transition-colors ${isActive ? "bg-[var(--peach)] text-[var(--ink)] scale-105" : "text-[var(--muted)] hover:bg-[var(--desk)]"} transition-transform`}>
    {icon}<span className="f-mono text-[10px] font-medium">{label}</span>
  </NavLink>
);

export const BottomNav = () => {
  const me = getActivePet();
  return (
    <nav data-testid="sniffr-header-nav" className="relative z-[2] mx-3 mb-1 mt-1 p-1.5 flex gap-1 bg-[var(--card)] rounded-full shadow-soft">
      <Tab to="/swipe" label="near you" testId="nav-deck-button" icon={<Paw size={20} />} />
      <Tab to="/world" label="world" testId="nav-world-button" icon={<Globe2 size={20} />} />
      <Tab to="/inbox" label="matches" testId="nav-matches-button" icon={<Heart size={20} />} />
      <Tab to={me ? `/pet/${me.id}` : "/create"} label={me ? "my pet" : "create"} testId="nav-create-button" icon={<Star size={20} />} />
    </nav>
  );
};

export const WordmarkText = ({ className = "" }) => (
  <span className={`f-display lowercase inline-flex items-baseline text-[var(--ink)] ${className}`} style={{ letterSpacing: "-0.03em" }}>
    sn<span className="relative inline-block">ı<span className="absolute left-1/2 -translate-x-1/2 text-[var(--tomato)]" style={{ top: "-0.04em", width: ".36em" }}><Paw size="100%" /></span></span>ffr
  </span>
);

export const Wordmark = ({ className = "", toggle = true }) => (
  <span className="inline-flex items-center gap-2 page-wm">
    <Link to="/" data-testid="sniffr-wordmark-logo" aria-label="sniffr home" className="inline-flex"><WordmarkText className={className} /></Link>
    {toggle && <ThemeToggle />}
  </span>
);

export const Blobs = () => (
  <div className="blob-bg" aria-hidden="true">
    <span style={{ width: 320, height: 320, background: "var(--peach)", left: -110, top: -70 }} />
    <span style={{ width: 280, height: 280, background: "var(--butter)", right: -120, top: "38%", animationDelay: "-8s" }} />
    <span style={{ width: 300, height: 300, background: "var(--mint)", left: -60, bottom: -140, animationDelay: "-15s" }} />
    <span style={{ width: 220, height: 220, background: "var(--sky)", right: -40, bottom: 60, animationDelay: "-4s", opacity: 0.45 }} />
  </div>
);

export const useWidth = () => {
  const [w, setW] = useState(window.innerWidth);
  useEffect(() => { const on = () => setW(window.innerWidth); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return w;
};

const TopLink = ({ to, label, testId }) => (
  <NavLink to={to} data-testid={testId} className={({ isActive }) => `min-h-[44px] px-4 rounded-full inline-flex items-center font-extrabold text-[15px] transition-colors ${isActive ? "bg-[var(--peach)]" : "hover:bg-[var(--card)]"}`}>{label}</NavLink>
);

export const DesktopNav = () => {
  const me = getActivePet();
  return (
    <header data-testid="desktop-top-nav" className="hidden md:block relative z-[4]">
      <div className="max-w-[1280px] mx-auto px-8 lg:px-12 py-4 flex items-center justify-between">
        <Link to="/" data-testid="topnav-wordmark" aria-label="sniffr home" className="inline-flex"><WordmarkText className="text-[36px]" /></Link>
        <nav className="flex items-center gap-1">
          <TopLink to="/swipe" label="near you" testId="topnav-swipe" />
          <TopLink to="/world" label="world" testId="topnav-world" />
          <TopLink to={me ? `/pet/${me.id}` : "/create"} label={me ? "my pet" : "create"} testId="topnav-pet" />
          <TopLink to="/inbox" label="matches" testId="topnav-chats" />
          <TopLink to="/top" label="most sniffed" testId="topnav-top" />
          <ThemeToggle className="ml-2" />
        </nav>
      </div>
    </header>
  );
};

export default function Frame({ children, nav = true, wide = false, topnav = true }) {
  return (
    <div data-testid="page-shell" className={`relative h-[100dvh] w-full overflow-hidden flex flex-col ${topnav && !wide ? "has-topnav" : ""}`}>
      <Scene />
      <div id="frame-scroll" className="relative z-[3] flex-1 overflow-y-auto overflow-x-hidden hide-scroll flex flex-col">
        {topnav && !wide && <DesktopNav />}
        <div className={wide ? "w-full flex-1 min-h-0" : "w-full max-w-[720px] mx-auto flex-1"}>{children}</div>
      </div>
      {nav && <div className="md:hidden"><BottomNav /></div>}
      <Footer />
    </div>
  );
}
