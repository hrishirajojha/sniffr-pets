import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { useActivePet, useSignedIn } from "../lib/session";

const petTab = (me) => (me ? `/pet/${me.id}` : "/my-pet");
export const LINKS = (me) => [["/swipe", "near you", "swipe", "deck", "icon-paw", "mint"], ["/world", "world", "world", "world", "icon-collar", "butter"], ["/inbox", "matches", "chats", "matches", "icon-heart-paw", "blush"], [petTab(me), "my pet", "pet", "create", "icon-dog-face", "lavender"]];
export const isOn = (id, p, me) => (id === "swipe" ? p.startsWith("/swipe") : id === "world" ? p.startsWith("/world") : id === "chats" ? p.startsWith("/inbox") || p.startsWith("/chat")
  : p.startsWith("/create") || p.startsWith("/my-pet") || (!!me && p === `/pet/${me.id}`));

const Account = ({ onClose }) => {
  const { loaded, signedIn } = useSignedIn();
  if (!loaded) return null;
  if (!signedIn) return <Link to="/sign-in" data-testid="menu-sign-in" onClick={onClose} className="msheet-acct">sign in</Link>;
  // the whole sticker opens the account menu, not only the little avatar
  return (
    <div data-testid="menu-account" className="msheet-acct" onClick={(e) => { if (!e.target.closest("button")) e.currentTarget.querySelector("button")?.click(); }}>
      <UserButton /><span>my account</span>
    </div>
  );
};

// phone menu: a paper sheet under the nav with four sticker badges; the toggle carries data-menu-toggle
export const NavSheet = ({ open, onClose, testId = "sniffr-header-nav" }) => {
  const me = useActivePet();
  const { pathname } = useLocation();
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!e.target.closest(".msheet") && !e.target.closest("[data-menu-toggle]")) onClose(); };
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [open, onClose]);
  return createPortal(
    <nav data-testid={testId} data-open={open ? "true" : "false"} aria-label="main mobile" aria-hidden={!open} className={`msheet${open ? " is-open" : ""}`}>
      <div className="msheet-grid">
        {LINKS(me).map(([to, label, id, mid, icon, tone]) => {
          const on = isOn(id, pathname, me);
          return (
            <Link key={id} to={to} data-testid={`nav-${mid}-button`} tabIndex={open ? 0 : -1} aria-current={on ? "page" : undefined} onClick={onClose} className={`mstk mstk-${tone}${on ? " is-active" : ""}`}>
              <img className="nav-ico" src={`/stickers/${icon}.png`} alt="" aria-hidden="true" draggable="false" /><span>{label}</span>
              {on && <img className="mstk-stamp" data-testid="menu-active-stamp" src="/art/prop-paw-stamp.png" alt="" aria-hidden="true" />}
            </Link>
          );
        })}
      </div>
      <Account onClose={onClose} />
    </nav>,
    document.body,
  );
};
