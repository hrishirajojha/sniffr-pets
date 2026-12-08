import { NavLink, Link } from "react-router-dom";
import { EMERGENT_URL, getActivePet, ev } from "../lib/api";
import { Paw, Heart, Crown, Star } from "./Doodles";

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
    <nav data-testid="sniffr-header-nav" className="relative z-[2] mx-3 mb-1 mt-1 p-1.5 flex gap-1 bg-white rounded-full shadow-soft">
      <Tab to="/swipe" label="swipe" testId="nav-deck-button" icon={<Paw size={20} />} />
      <Tab to={me ? `/pet/${me.id}` : "/create"} label={me ? "my pet" : "create"} testId="nav-create-button" icon={<Star size={20} />} />
      <Tab to="/inbox" label="chats" testId="nav-matches-button" icon={<Heart size={20} />} />
      <Tab to="/top" label="top 10" testId="nav-leaderboard-button" icon={<Crown size={20} />} />
    </nav>
  );
};

export const WordmarkText = ({ className = "" }) => (
  <span className={`f-display lowercase inline-flex items-baseline text-[var(--ink)] ${className}`} style={{ letterSpacing: "-0.03em" }}>
    sn<span className="relative inline-block">ı<span className="absolute left-1/2 -translate-x-1/2 text-[var(--tomato)]" style={{ top: "-0.04em", width: ".36em" }}><Paw size="100%" /></span></span>ffr
  </span>
);

export const Wordmark = ({ className = "" }) => (
  <Link to="/" data-testid="sniffr-wordmark-logo" aria-label="sniffr home" className="inline-flex"><WordmarkText className={className} /></Link>
);

export const Blobs = () => (
  <div className="blob-bg" aria-hidden="true">
    <span style={{ width: 320, height: 320, background: "var(--peach)", left: -110, top: -70 }} />
    <span style={{ width: 280, height: 280, background: "var(--butter)", right: -120, top: "38%", animationDelay: "-8s" }} />
    <span style={{ width: 300, height: 300, background: "var(--mint)", left: -60, bottom: -140, animationDelay: "-15s" }} />
    <span style={{ width: 220, height: 220, background: "var(--sky)", right: -40, bottom: 60, animationDelay: "-4s", opacity: 0.45 }} />
  </div>
);

export default function Frame({ children, nav = true }) {
  return (
    <div className="relative min-h-[100dvh] w-full flex items-center justify-center sm:p-6 bg-[var(--desk)] overflow-hidden">
      <div className="hidden sm:block"><Blobs /></div>
      <div data-testid="phone-frame" className="relative z-[2] w-full sm:w-[400px] h-[100dvh] sm:h-[844px] sm:rounded-[44px] overflow-hidden bg-[var(--paper)] flex flex-col sm:shadow-[0_30px_80px_rgba(59,42,37,.18)]" style={{ transform: "translateZ(0)" }}>
        <Blobs />
        <div id="frame-scroll" className="relative z-[3] flex-1 overflow-y-auto overflow-x-hidden hide-scroll">{children}</div>
        {nav && <BottomNav />}
        <Footer />
      </div>
    </div>
  );
}
