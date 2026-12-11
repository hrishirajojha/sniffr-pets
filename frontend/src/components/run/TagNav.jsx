import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { MapPin, Globe2, Heart, PawPrint } from "lucide-react";
import { getActivePet } from "../../lib/api";
import { useSignedIn } from "../../lib/session";

const ROT = [-2, 1.5, -1, 2, -1.5];

const Tag = ({ to, label, Icon, tone = "cream", i, testId, onGo }) => {
  const nav = useNavigate();
  const click = (e) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.classList.remove("is-clink"); void el.offsetWidth; el.classList.add("is-clink");
    onGo?.();
    setTimeout(() => nav(to), 140);
  };
  return (
    <NavLink to={to} end data-testid={testId} onClick={click} style={{ "--r": `${ROT[i % 5]}deg`, "--i": i }}
      className={({ isActive }) => `tag tag-${tone}${isActive ? " is-active" : ""}`}>
      <span className="tag-hang">
        <span className="tag-ring" aria-hidden="true" />
        <span className="tag-face">
          <span className="tag-hole" aria-hidden="true" />
          {Icon && <Icon size={14} strokeWidth={2} aria-hidden="true" />}
          <span>{label}</span>
        </span>
      </span>
    </NavLink>
  );
};

const Tags = ({ onGo }) => {
  const me = getActivePet();
  const { loaded, signedIn } = useSignedIn();
  return (
    <>
      <Tag i={0} to="/swipe" label="near you" Icon={MapPin} testId="tag-near-you" onGo={onGo} />
      <Tag i={1} to="/world" label="world" Icon={Globe2} testId="tag-world" onGo={onGo} />
      <Tag i={2} to="/inbox" label="matches" Icon={Heart} testId="tag-matches" onGo={onGo} />
      <Tag i={3} to={me ? `/pet/${me.id}` : "/create"} label="my pet" Icon={PawPrint} testId="tag-my-pet" onGo={onGo} />
      {loaded && (signedIn
        ? <span data-testid="tag-profile" className="tag-user"><UserButton /></span>
        : <Tag i={4} to="/sign-in" label="sign in" tone="coral" testId="tag-sign-in" onGo={onGo} />)}
    </>
  );
};

export const TagNav = () => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!e.target.closest(".tagnav-m")) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <>
      <nav aria-label="main" className="tagnav" data-testid="hero-tag-nav"><Tags /></nav>
      <div className="tagnav-m">
        <button type="button" className="tag-paw" data-testid="hero-tag-menu-btn" aria-label={open ? "close menu" : "open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className="tag-paw-face"><PawPrint size={20} strokeWidth={2.2} aria-hidden="true" /></span>
        </button>
        {open && <nav aria-label="main" className="tagnav-drop" data-testid="hero-tag-drop"><Tags onGo={() => setOpen(false)} /></nav>}
      </div>
    </>
  );
};
