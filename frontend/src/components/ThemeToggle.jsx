import { motion } from "framer-motion";
import { setTheme, useTheme } from "../lib/theme";

const SunDog = () => (
  <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
    <g stroke="#F2A93B" strokeWidth="2.6" strokeLinecap="round">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="20" y1="2.5" x2="20" y2="6" transform={`rotate(${a} 20 20)`} />)}
    </g>
    <circle cx="20" cy="20" r="11.5" fill="#FFD36B" />
    <path d="M10.5 14c-2 4-1 8 1.5 8.5 1.5-2 2-5.5 1-8.5zM29.5 14c2 4 1 8-1.5 8.5-1.5-2-2-5.5-1-8.5z" fill="#C98B4B" />
    <circle cx="16.4" cy="19" r="1.4" fill="#3B2A25" /><circle cx="23.6" cy="19" r="1.4" fill="#3B2A25" />
    <ellipse cx="20" cy="23" rx="2.2" ry="1.6" fill="#3B2A25" />
    <path d="M18 25.5q2 2 4 0" stroke="#3B2A25" strokeWidth="1.3" fill="none" strokeLinecap="round" />
  </svg>
);

const MoonCat = () => (
  <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
    <path d="M27 6a14 14 0 1 0 7 22A12 12 0 0 1 27 6z" fill="#F4E7C8" />
    <path d="M11 23l1.5-4.5 3 3M21 23l-1.5-4.5-3 3" fill="#7A6E8F" />
    <ellipse cx="16" cy="25.5" rx="6.5" ry="4.2" fill="#7A6E8F" />
    <path d="M12.6 25.2q1.2 1 2.4 0M17 25.2q1.2 1 2.4 0" stroke="#F4E7C8" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    <text x="25" y="15" fontSize="6.5" fontWeight="900" fill="#7A6E8F" fontFamily="Nunito">z</text>
    <text x="29" y="11" fontSize="5" fontWeight="900" fill="#7A6E8F" fontFamily="Nunito">z</text>
  </svg>
);

export const ThemeToggle = ({ className = "" }) => {
  const t = useTheme();
  const dark = t === "dark";
  return (
    <button data-testid="theme-toggle" role="switch" aria-checked={dark} aria-label={dark ? "switch to light mode" : "switch to dark mode"}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className={`relative shrink-0 w-[68px] h-[44px] rounded-full p-1 shadow-soft transition-colors duration-[400ms] ${dark ? "bg-[#3A3150]" : "bg-[#CFE8FF]"} ${className}`}>
      <span className="absolute inset-0 rounded-full overflow-hidden" aria-hidden="true">
        {dark ? <><i className="tw-star" style={{ left: 12, top: 10 }} /><i className="tw-star" style={{ left: 20, top: 26, animationDelay: "-1s" }} /></>
          : <i className="block absolute right-2 top-3 w-4 h-2 rounded-full bg-[color-mix(in_srgb,var(--surface)_90%,transparent)]" />}
      </span>
      <motion.span className="relative block w-9 h-9" animate={{ x: dark ? 24 : 0, rotate: dark ? 360 : 0 }} transition={{ type: "spring", stiffness: 260, damping: 15 }}>
        {dark ? <MoonCat /> : <SunDog />}
      </motion.span>
    </button>
  );
};
