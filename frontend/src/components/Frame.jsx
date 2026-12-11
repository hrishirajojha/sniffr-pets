import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { ArrowLeft } from "lucide-react";
import { EMERGENT_URL, ev } from "../lib/api";
import { useActivePet } from "../lib/session";
import { useSignedIn } from "../lib/session";
import { Paw } from "./Doodles";
import { TreatJar } from "./TreatJar";
import { EdgePets } from "./Patterns";
import { SceneBack, Ledge } from "./Backs";

export const Footer = () => (
  <div className="relative z-[50] shrink-0 text-center py-1.5">
    <a data-testid="footer-made-with-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")}
      className="text-[16px] text-[var(--ink-2)] hover:underline">made with emergent</a>
  </div>
);

const HEADS = ["face-dog-01", "face-cat-02", "face-dog-03", "face-dog-05", "face-cat-01", "face-dog-07", "face-dog-02", "face-cat-03", "face-dog-06", "face-dog-04", "face-cat-04", "face-dog-08"];
export const SiteFooter = ({ heads = true }) => (
  <footer data-testid="site-footer" className="site-footer">
    {heads && <div className="footer-heads" aria-hidden="true">{HEADS.map((h) => <img key={h} src={`/art/${h}.png`} alt="" loading="lazy" />)}</div>}
    <div className="wrap py-12 md:py-16 flex flex-col md:flex-row md:items-end gap-8 md:gap-16">
      <div>
        <Link to="/" aria-label="sniffr home" className="inline-flex !opacity-100"><WordmarkText className="text-[44px] !text-[var(--paper)]" /></Link>
        <p className="f-display italic text-[22px] mt-4 text-[var(--paper)]">Made for the ones who wait at the door.</p>
      </div>
      <nav aria-label="footer" className="flex flex-wrap gap-x-7 gap-y-2 md:ml-auto">
        <Link to="/swipe" data-testid="footer-link-near">Near you</Link>
        <Link to="/world" data-testid="footer-link-world">World</Link>
        <Link to="/inbox" data-testid="footer-link-matches">Matches</Link>
        <Link to="/create" data-testid="footer-link-create">Make a profile</Link>
        <a data-testid="footer-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")}>Made with emergent</a>
      </nav>
    </div>
  </footer>
);

const petTab = (me) => (me ? `/pet/${me.id}` : "/my-pet");

export const WordmarkText = ({ className = "" }) => (
  <span className={`f-wm lowercase inline-flex items-baseline text-[var(--text)] ${className}`} style={{ letterSpacing: "-0.03em" }}>
    sn<span className="relative inline-block">ı<span className="absolute left-1/2 -translate-x-1/2 text-[var(--accent)]" style={{ top: "-0.04em", width: ".36em" }}><Paw size="100%" /></span></span>ffr
  </span>
);

// page-level wordmark; on desktop the top bar already carries it
export const Wordmark = ({ className = "", toggle = false }) => (
  <span className="inline-flex items-center gap-2 page-wm">
    <Link to="/" data-testid="sniffr-wordmark-logo" aria-label="sniffr home" className="inline-flex"><WordmarkText className={className} /></Link>
  </span>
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
      className={`btn-text ${className}`}>
      <ArrowLeft size={18} />back
    </button>
  );
};

const LINKS = (me) => [["/swipe", "near you", "swipe", "deck", "icon-paw"], ["/world", "world", "world", "world", "icon-collar"], ["/inbox", "matches", "chats", "matches", "icon-heart-paw"], [petTab(me), "my pet", "pet", "create", "icon-dog-face"]];
const isOn = (id, p, me) => (id === "swipe" ? p.startsWith("/swipe") : id === "world" ? p.startsWith("/world") : id === "chats" ? p.startsWith("/inbox") || p.startsWith("/chat")
  : p.startsWith("/create") || p.startsWith("/my-pet") || (!!me && p === `/pet/${me.id}`));

// the same die-cut sticker badges as the hero, on every page
const NavBadge = ({ to, label, icon, on, testId }) => (
  <Link to={to} data-testid={testId} aria-current={on ? "page" : undefined} className={`nbadge${on ? " is-active" : ""}`}>
    <img className="nb-icon" src={`/stickers/${icon}.png`} alt="" aria-hidden="true" draggable="false" /><span>{label}</span>
    {on && <img className="nb-stamp" data-testid="nav-active-stamp" src="/art/prop-paw-stamp.png" alt="" aria-hidden="true" />}
  </Link>
);

const Account = () => {
  const { loaded, signedIn } = useSignedIn();
  if (!loaded) return <span className="w-11" />;
  return signedIn ? <span data-testid="topnav-profile" className="avatar-stk"><UserButton /></span>
    : <Link to="/sign-in" data-testid="topnav-sign-in" className="nbadge nbadge-paw">sign in</Link>;
};

// each inner page gets its own painted or patterned background
const BACKS = [["/create", "blobs"], ["/swipe", "sage"], ["/world", "pond"], ["/inbox", "beans"], ["/chat", "beans"], ["/top", "lineart"], ["/match", "lineart"], ["/pet/", "lineart"]];

const useSolidAfterHero = (on) => {
  const [solid, setSolid] = useState(!on);
  useEffect(() => {
    if (!on) return undefined;
    const sc = document.getElementById("frame-scroll");
    const f = () => setSolid(sc.scrollTop > sc.clientHeight - 100);
    f(); sc.addEventListener("scroll", f, { passive: true });
    return () => sc.removeEventListener("scroll", f);
  }, [on]);
  return solid;
};

export const DesktopNav = ({ overlay = false, extra = null, solid: solidProp }) => {
  const me = useActivePet();
  const own = useSolidAfterHero(overlay && solidProp === undefined);
  const solid = solidProp ?? own;
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const links = LINKS(me);
  return (
    <header data-testid="desktop-top-nav" data-overlay={overlay ? "true" : "false"} data-solid={solid ? "true" : "false"} data-hero={overlay && !solid ? "true" : "false"}
      className={`site-nav ${overlay ? "nav-overlay" : ""}`}>
      <div className="wrap h-[60px] md:h-[84px] flex items-center gap-4">
        <Link to="/" data-testid="topnav-wordmark" aria-label="sniffr home" className="inline-flex nav-logo lg:w-[220px]"><WordmarkText className="text-[30px] md:text-[34px]" /></Link>
        <nav aria-label="main" className="hidden md:flex items-center justify-center gap-[14px] flex-1">
          {links.map(([to, label, id, , icon]) => <NavBadge key={id} to={to} label={label} icon={icon} on={isOn(id, loc.pathname, me)} testId={`topnav-${id}`} />)}
        </nav>
        <div className="ml-auto md:ml-0 lg:w-[220px] flex items-center justify-end gap-3 md:gap-4">
          {extra}<TreatJar />
          <span className="hidden md:inline-flex"><Account /></span>
          <button type="button" data-testid="mobile-menu-button" aria-label="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
            className="md:hidden w-11 h-11 p-0 bg-transparent border-0 cursor-pointer"><img src="/stickers/icon-paw.png" alt="" className="w-full h-full object-contain" /></button>
        </div>
      </div>
      {!overlay && <><Ledge art="ledge-cat-lying" e={0.5} className="nav-ledge nav-ledge-l" /><Ledge art="ledge-cat-hanging" e={0.05} className="nav-ledge nav-ledge-r" /></>}
      {open && (
        <nav data-testid="sniffr-header-nav" aria-label="main mobile" className="nav-sheet md:hidden fade-in">
          {links.map(([to, label, id, mid, icon]) => <NavBadge key={id} to={to} label={label} icon={icon} on={isOn(id, loc.pathname, me)} testId={`nav-${mid}-button`} />)}
          <Account />
        </nav>
      )}
    </header>
  );
};

// the row of drawn faces along the bottom of every app page, plus the emergent sticker
const FaceStrip = () => (
  <div data-testid="face-strip" className="face-strip" aria-hidden="false">
    <div className="face-row" aria-hidden="true">{HEADS.map((h) => <img key={h} src={`/art/${h}.png`} alt="" />)}</div>
    <a data-testid="footer-made-with-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="made-stk">made with emergent ↗</a>
  </div>
);

export default function Frame({ children, wide = false, immersive = false, navExtra = null, app = false, edge = false, paws = false, clear = false, bg = null, scroll = false }) {
  const { pathname } = useLocation();
  const kind = bg || (BACKS.find(([p]) => pathname.startsWith(p)) || [])[1] || "paper";
  const solid = useSolidAfterHero(immersive);
  const desk = useWidth() >= 1024;
  const fit = app || (desk && !scroll && !immersive);
  return (
    <div data-testid="page-shell" className={`relative h-[100dvh] w-full overflow-hidden flex flex-col ${immersive ? "" : "app-shell"}`}>
      <div data-testid="pet-scene" data-tone={kind} className="scene" aria-hidden="true"><SceneBack kind={kind} soft={paws} />{edge && <EdgePets size={130} clear={clear} className="top-[60px] md:top-[84px] opacity-90" />}</div>
      <DesktopNav overlay={immersive} extra={navExtra} solid={immersive ? solid : undefined} />
      <div id="frame-scroll" className={`relative z-[10] flex-1 min-h-0 overflow-x-hidden hide-scroll flex flex-col ${fit && desk ? "overflow-y-hidden" : "overflow-y-auto"}`}>
        <div className={`w-full mx-auto ${wide ? (immersive ? "" : "max-w-[1440px]") : "max-w-[720px]"} ${fit ? "flex-1 min-h-0" : ""}`} style={fit ? undefined : { flex: "1 0 auto" }}>{children}</div>
        {immersive && <SiteFooter />}
      </div>
      {!immersive && <FaceStrip />}
    </div>
  );
}
