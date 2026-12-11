import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// die-cut sticker link: real text in a fixed text box over the sticker, one bite on click
export const StickerCta = ({ to, label, art, kind, testId }) => {
  const nav = useNavigate();
  const box = useRef(null);
  const txt = useRef(null);
  const [bit, setBit] = useState(false);
  useLayoutEffect(() => {
    const fit = () => {
      const el = txt.current, b = box.current;
      const mobile = window.innerWidth < 768;
      let size = mobile ? 13 : 18;
      const min = mobile ? 11 : 12;
      el.style.fontSize = `${size}px`;
      const avail = () => b.clientWidth - parseFloat(getComputedStyle(b).paddingLeft) * 2;
      while (size > min && el.scrollWidth > avail()) { size -= 1; el.style.fontSize = `${size}px`; }
      el.dataset.size = String(size);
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
    setTimeout(() => nav(to), 200);
  };
  return (
    <Link to={to} onClick={go} data-testid={testId} aria-label={label.join(" ")} className={`stk stk-${kind}${bit ? " is-bit" : ""}`}>
      <img className="stk-img" src={art} alt="" draggable="false" />
      <span ref={box} className="stk-box" aria-hidden="true">
        <span ref={txt} className="stk-text" data-testid={`${testId}-label`}>{label[0]}<br className="m-only" />{" "}{label[1]}</span>
      </span>
    </Link>
  );
};
