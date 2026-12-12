import { useCallback, useState } from "react";
import { NavLink } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { useSignedIn } from "../../lib/session";
import { NavSheet } from "../NavSheet";

const Badge = ({ to, label, icon, tone = "cream", testId }) => (
  <NavLink to={to} end data-testid={testId}
    className={({ isActive }) => `sbadge sbadge-${tone}${isActive ? " is-active" : ""}`}>
    <img className="sbadge-icon nav-ico" src={`/stickers/${icon}.png`} alt="" aria-hidden="true" draggable="false" />
    <span className="sbadge-label">{label}</span>
  </NavLink>
);

const Badges = () => {
  const { loaded, signedIn } = useSignedIn();
  return (
    <>
      <Badge to="/swipe" label="near you" icon="icon-paw" testId="snav-near-you" />
      <Badge to="/world" label="world" icon="icon-collar" testId="snav-world" />
      <Badge to="/inbox" label="matches" icon="icon-heart-paw" testId="snav-matches" />
      <Badge to="/my-pet" label="my pet" icon="icon-dog-face" testId="snav-my-pet" />
      {loaded && (signedIn
        ? <span data-testid="snav-profile" className="sbadge-user"><UserButton /></span>
        : <Badge to="/sign-in" label="sign in" icon="icon-bone-small" tone="coral" testId="snav-sign-in" />)}
    </>
  );
};

export const StickerNav = () => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <nav aria-label="main" className="snav" data-testid="hero-sticker-nav"><Badges /></nav>
      <div className="snav-m">
        <button type="button" data-menu-toggle className="snav-paw" data-testid="hero-sticker-menu-btn" aria-label={open ? "close menu" : "open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <img src="/stickers/icon-paw.png" alt="" width="48" height="48" aria-hidden="true" draggable="false" />
        </button>
        <NavSheet open={open} onClose={close} testId="hero-sticker-drop" />
      </div>
    </>
  );
};
