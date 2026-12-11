import { useCallback, useEffect, useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { Globe2, MessageCircleHeart, Dog, ArrowLeft } from "lucide-react";
import { EMERGENT_URL, getActivePet, ev } from "../lib/api";
import { useSignedIn } from "../lib/session";
import { Paw } from "./Doodles";
import { Sticker } from "./Sticker";
import { Scene } from "./Scene";
import { ThemeToggle } from "./ThemeToggle";

export const Footer = () => (
  <div className="relative z-[50] shrink-0 text-center py-1.5">
    <a data-testid="footer-made-with-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")}
      className="f-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--coral-ink)] transition-colors">made with emergent ↗</a>
  </div>
);

const petTab = (me) => (me ? `/pet/${me.id}` : "/create");

const Tab = ({ to, label, icon, testId }) => (
  <NavLink to={to} data-testid={testId}
    className={({ isActive }) => `flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-full transition-[background-color,transform] ${isActive ? "bg-[var(--accent)] text-[var(--text-on-accent)] scale-105" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)]"}`}>
    {icon}<span className="f-mono text-[10px] font-medium">{label}</span>
  </NavLink>
);

export const BottomNav = () => {
  const me = getActivePet();
  return (
    <div className="lg:hidden relative z-[50] shrink-0 px-3 pt-1" style={{ paddingBottom: "max(4px, env(safe-area-inset-bottom))" }}>
      <nav data-testid="sniffr-header-nav" aria-label="main" className="p-1.5 flex gap-1 bg-[var(--surface)] rounded-full shadow-soft">
        <Tab to="/swipe" label="near you" testId="nav-deck-button" icon={<Paw size={20} />} />
        <Tab to="/world" label="world" testId="nav-world-button" icon={<Globe2 size={20} />} />
        <Tab to="/inbox" label="matches" testId="nav-matches-button" icon={<MessageCircleHeart size={20} />} />
        <Tab to={petTab(me)} label="my pet" testId="nav-create-button" icon={me ? <Sticker pet={me} size={22} bounce={false} blob={false} /> : <Dog size={20} />} />
      </nav>
    </div>
  );
};

export const WordmarkText = ({ className = "" }) => (
  <span className={`f-wm lowercase inline-flex items-baseline text-[var(--text)] ${className}`} style={{ letterSpacing: "-0.03em" }}>
    sn<span className="relative inline-block">ı<span className="absolute left-1/2 -translate-x-1/2 text-[var(--accent)]" style={{ top: "-0.04em", width: ".36em" }}><Paw size="100%" /></span></span>ffr
  </span>
);

// page-level wordmark; on desktop the top bar already carries it
export const Wordmark = ({ className = "", toggle = false }) => (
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

export const useBack = (fallback = "/") => {
  const nav = useNavigate();
  return useCallback(() => (window.history.state?.idx > 0 ? nav(-1) : nav(fallback)), [nav, fallback]);
};

export const BackButton = ({ onClick, testId = "btn-back", className = "" }) => {
  const back = useBack();
  return (
    <button type="button" data-testid={testId} onClick={onClick || back} aria-label="back"
      className={`min-h-[44px] pl-2 pr-3.5 rounded-full inline-flex items-center gap-1 text-[14px] font-extrabold bg-[var(--surface)] shadow-soft hover:-translate-x-0.5 transition-transform ${className}`}>
      <ArrowLeft size={18} />back
    </button>
  );
};

const TopLink = ({ to, label, testId }) => (
  <NavLink to={to} data-testid={testId} className={({ isActive }) => `min-h-[40px] px-4 rounded-full inline-flex items-center font-extrabold text-[15px] transition-colors ${isActive ? "bg-[var(--accent)] text-[var(--text-on-accent)]" : "hover:bg-[var(--surface)]"}`}>{label}</NavLink>
);

const Account = () => {
  const { loaded, signedIn } = useSignedIn();
  if (!loaded) return <span className="w-9" />;
  return signedIn ? <span data-testid="topnav-profile" className="inline-flex"><UserButton /></span>
    : <Link to="/sign-in" data-testid="topnav-sign-in" className="pill min-h-[40px] text-[14px]">sign in</Link>;
};

const useSolidAfterHero = (on) => {
  const [solid, setSolid] = useState(!on);
  useEffect(() => {
    if (!on) return undefined;
    const sc = document.getElementById("frame-scroll");
    const f = () => setSolid(sc.scrollTop > sc.clientHeight - 90);
    f(); sc.addEventListener("scroll", f, { passive: true });
    return () => sc.removeEventListener("scroll", f);
  }, [on]);
  return solid;
};

export const DesktopNav = ({ overlay = false, extra = null, solid: solidProp }) => {
  const me = getActivePet();
  const own = useSolidAfterHero(overlay && solidProp === undefined);
  const solid = solidProp ?? own;
  return (
    <header data-testid="desktop-top-nav" data-overlay={overlay ? "true" : "false"} data-solid={solid ? "true" : "false"} data-hero={overlay && !solid ? "true" : "false"}
      className={`hidden lg:block z-[60] shrink-0 ${overlay ? "absolute top-0 inset-x-0 nav-overlay" : "relative"}`}>
      <div className="w-full px-6 xl:px-8 py-2.5 flex items-center gap-6">
        <Link to="/" data-testid="topnav-wordmark" aria-label="sniffr home" className="inline-flex nav-logo"><WordmarkText className="text-[32px]" /></Link>
        <nav aria-label="main" className="flex items-center gap-1">
          <TopLink to="/swipe" label="near you" testId="topnav-swipe" />
          <TopLink to="/world" label="world" testId="topnav-world" />
          <TopLink to="/inbox" label="matches" testId="topnav-chats" />
          <TopLink to={petTab(me)} label="my pet" testId="topnav-pet" />
        </nav>
        <div className="ml-auto flex items-center gap-3">{extra}<span className="nav-toggle inline-flex"><ThemeToggle /></span><Account /></div>
      </div>
    </header>
  );
};

export default function Frame({ children, wide = false, toggle = true, immersive = false, navExtra = null }) {
  const solid = useSolidAfterHero(immersive);
  return (
    <div data-testid="page-shell" className="relative h-[100dvh] w-full overflow-hidden flex flex-col">
      <Scene />
      <DesktopNav overlay={immersive} extra={navExtra} solid={immersive ? solid : undefined} />
      <div id="frame-scroll" className="relative z-[10] flex-1 min-h-0 overflow-y-auto overflow-x-hidden hide-scroll flex flex-col">
        <div className={wide ? "w-full flex-1 min-h-0" : "w-full max-w-[720px] mx-auto flex-1"}>{children}</div>
      </div>
      {toggle && (!immersive || solid) && <div data-testid="mobile-theme-toggle" className="lg:hidden fixed right-3 z-[110]" style={{ top: "max(10px, env(safe-area-inset-top))" }}><ThemeToggle /></div>}
      <div className={immersive ? "absolute bottom-0 inset-x-0 z-[60]" : "contents"}><BottomNav /></div>
      {!immersive && <Footer />}
    </div>
  );
}
