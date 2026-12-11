import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// die-cut sticker link: real text over a generated sticker, one bite on click
export const StickerCta = ({ to, label, art, kind, testId }) => {
  const nav = useNavigate();
  const txt = useRef(null);
  const [bit, setBit] = useState(false);
  useLayoutEffect(() => {
    const el = txt.current;
    const range = document.createRange();
    const over = () => { range.selectNodeContents(el); return range.getBoundingClientRect().width > el.clientWidth - 8; };
    const fit = () => {
      el.style.fontSize = ""; el.dataset.fit = "full";
      if (over()) { el.style.fontSize = "19px"; el.dataset.fit = "small"; }
      if (over()) el.dataset.fit = "wrap";
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const go = (e) => {
    e.preventDefault();
    if (bit) return;
    if (reducedMotion()) { nav(to); return; }
    setBit(true);
    setTimeout(() => nav(to), 250);
  };
  return (
    <Link to={to} onClick={go} data-testid={testId} className={`stk stk-${kind}${bit ? " is-bit" : ""}`}>
      <span className="stk-drop">
        <span className="stk-lift">
          <span className="stk-art" aria-hidden="true">
            <img className="stk-img stk-body" src={art} alt="" draggable="false" />
            <img className="stk-img stk-head" src={art} alt="" draggable="false" />
          </span>
          <span ref={txt} className="stk-text">{label}</span>
        </span>
      </span>
    </Link>
  );
};
