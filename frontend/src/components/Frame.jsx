import { NavLink, Link } from "react-router-dom";
import { EMERGENT_URL, getActivePet, ev } from "../lib/api";
import { Paw, Heart, Crown, Star, Bone, Burst } from "./Doodles";

export const Footer = () => (
  <div className="relative z-[2] text-center py-1.5 border-t border-dashed border-[var(--line)] bg-[var(--paper)]">
    <a data-testid="footer-made-with-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")}
      className="f-mono text-[10px] text-[var(--muted)] hover:text-[var(--cobalt)] transition-colors">made with emergent ↗</a>
  </div>
);

const Tab = ({ to, label, icon, testId }) => (
  <NavLink to={to} data-testid={testId}
    className={({ isActive }) => `flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-full transition-colors ${isActive ? "bg-[var(--ink)] text-[var(--lime)]" : "text-[var(--ink)] hover:bg-[var(--desk)]"}`}>
    {icon}<span className="f-mono text-[10px] font-medium">{label}</span>
  </NavLink>
);

export const BottomNav = () => {
  const me = getActivePet();
  return (
    <nav data-testid="sniffr-header-nav" className="relative z-[2] mx-3 mb-1.5 mt-1 p-1 flex gap-1 bg-white border-2 border-[var(--ink)] rounded-full shadow-[2px_3px_0_#1A1714]">
      <Tab to="/swipe" label="swipe" testId="nav-deck-button" icon={<Paw size={20} />} />
      <Tab to={me ? `/pet/${me.id}` : "/create"} label={me ? "my pet" : "create"} testId="nav-create-button" icon={<Star size={20} />} />
      <Tab to="/inbox" label="chats" testId="nav-matches-button" icon={<Heart size={20} />} />
      <Tab to="/top" label="top 10" testId="nav-leaderboard-button" icon={<Crown size={20} />} />
    </nav>
  );
};

export const Wordmark = ({ className = "" }) => (
  <Link to="/" data-testid="sniffr-wordmark-logo" className={`f-display lowercase inline-flex items-center gap-1 ${className}`}>
    sniffr<Paw size={18} className="text-[var(--tomato)] -rotate-12" />
  </Link>
);

const DeskDoodles = () => (
  <div className="hidden sm:block pointer-events-none absolute inset-0 overflow-hidden text-[var(--ink)]" aria-hidden="true">
    <div className="absolute left-[8%] top-[12%] f-display text-[120px] opacity-[.06] -rotate-6">sniffr</div>
    <Burst size={90} className="absolute right-[12%] top-[14%] text-[var(--lime)] rotate-12" />
    <Paw size={70} className="absolute left-[14%] bottom-[18%] text-[var(--tomato)] -rotate-12 opacity-80" />
    <Bone size={80} className="absolute right-[16%] bottom-[22%] text-[var(--cobalt)] rotate-[20deg]" />
    <div className="absolute right-[9%] top-[42%] f-marker text-xl rotate-6 text-[var(--ink)]/70">best on your phone →<br />(or right here)</div>
  </div>
);

export default function Frame({ children, nav = true }) {
  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center sm:p-6 bg-[var(--desk)] grain">
      <DeskDoodles />
      <div data-testid="phone-frame" className="relative z-[2] w-full sm:w-[400px] h-[100dvh] sm:h-[844px] sm:rounded-[36px] sm:border-2 border-[var(--ink)] sm:shadow-[8px_10px_0_#1A1714] overflow-hidden bg-[var(--paper)] grain flex flex-col" style={{ transform: "translateZ(0)" }}>
        <div id="frame-scroll" className="relative z-[3] flex-1 overflow-y-auto overflow-x-hidden hide-scroll">{children}</div>
        {nav && <BottomNav />}
        <Footer />
      </div>
    </div>
  );
}
