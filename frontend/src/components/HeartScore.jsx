import { motion, useReducedMotion } from "framer-motion";

const HEART = "M50 88 C22 68 6 52 6 32 C6 18 17 8 30 8 C39 8 46 13 50 20 C54 13 61 8 70 8 C83 8 94 18 94 32 C94 52 78 68 50 88 Z";

export const HeartScore = ({ value, size = 220, animated = true, testId, textSize }) => {
  const reduce = useReducedMotion();
  const live = animated && !reduce;
  const y = 92 - (value / 100) * 86;
  const id = `hs-${size}-${animated ? 1 : 0}`;
  return (
    <div data-testid={testId} className="relative" style={{ width: size, height: size * 0.92 }}>
      <svg viewBox="0 0 100 92" width={size} height={size * 0.92} aria-hidden="true" style={{ filter: "drop-shadow(0 10px 18px rgba(59,42,37,.14))" }}>
        <defs><clipPath id={id}><path d={HEART} /></clipPath></defs>
        <path d={HEART} fill="#FFFFFF" />
        <g clipPath={`url(#${id})`}>
          <motion.g initial={live ? { y: 92 } : false} animate={{ y }} transition={{ type: "spring", stiffness: 40, damping: 9, delay: 0.3 }}>
            <motion.path d="M-40 4 Q-25 -2 -10 4 T20 4 T50 4 T80 4 T110 4 T140 4 V120 H-40 Z" fill="#FF8A73"
              animate={live ? { x: [0, 30] } : {}} transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }} />
          </motion.g>
        </g>
        <path d={HEART} fill="none" stroke="#FFFFFF" strokeWidth="4" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pb-[8%]">
        <span className="f-display text-[var(--text-on-accent)] leading-none" style={{ fontSize: textSize || size * 0.27 }}>{value}<span style={{ fontSize: "0.5em" }}>%</span></span>
      </div>
    </div>
  );
};
