import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { getActivePet } from "../../lib/api";
import { useSignedIn } from "../../lib/session";

const Badge = ({ to, label, icon, rot, i, tone = "cream", testId, onGo }) => (
  <NavLink to={to} end data-testid={testId} onClick={onGo} style={{ "--rot": `${rot}deg`, "--i": i }}
    className={({ isActive }) => `sbadge sbadge-${tone}${isActive ? " is-active" : ""}`}>
    <img className="sbadge-icon" src={`/stickers/${icon}.png`} alt="" aria-hidden="true" draggable="false" />
    <span className="sbadge-label">{label}</span>
  </NavLink>
);

const Badges = ({ onGo }) => {
  const me = getActivePet();
  const { loaded, signedIn } = useSignedIn();
  return (
    <>
      <Badge i={0} rot={-2} to="/swipe" label="near you" icon="icon-paw" testId="snav-near-you" onGo={onGo} />
      <Badge i={1} rot={1.5} to="/world" label="world" icon="icon-collar" testId="snav-world" onGo={onGo} />
      <Badge i={2} rot={-1} to="/inbox" label="matches" icon="icon-heart-paw" testId="snav-matches" onGo={onGo} />
      <Badge i={3} rot={2} to={me ? `/pet/${me.id}` : "/create"} label="my pet" icon="icon-dog-face" testId="snav-my-pet" onGo={onGo} />
      {loaded && (signedIn
        ? <span data-testid="snav-profile" className="sbadge-user"><UserButton /></span>
        : <Badge i={4} rot={-1.5} to="/sign-in" label="sign in" icon="icon-bone-small" tone="coral" testId="snav-sign-in" onGo={onGo} />)}
    </>
  );
};

export const StickerNav = () => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!e.target.closest(".snav-m")) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <>
      <nav aria-label="main" className="snav" data-testid="hero-sticker-nav"><Badges /></nav>
      <div className="snav-m">
        <button type="button" className="snav-paw" data-testid="hero-sticker-menu-btn" aria-label={open ? "close menu" : "open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <img src="/stickers/icon-paw.png" alt="" aria-hidden="true" draggable="false" />
        </button>
        {open && <nav aria-label="main" className="snav-drop" data-testid="hero-sticker-drop"><Badges onGo={() => setOpen(false)} /></nav>}
      </div>
    </>
  );
};
