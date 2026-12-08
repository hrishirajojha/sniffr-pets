const S = ({ children, className = "", size = 28, vb = "0 0 32 32", style }) => {
  const [, , w, h] = vb.split(" ").map(Number);
  return (
  <svg viewBox={vb} width={size} height={typeof size === "string" ? size : (size * h) / w} className={className} style={style} fill="none" stroke="currentColor"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
  );
};

export const Paw = (p) => (
  <S {...p}>
    <path d="M16 18c-4 0-7.5 3.6-7.5 6.6 0 2 1.7 3 3.6 2.6 1.5-.3 2.5-1 3.9-1s2.4.7 3.9 1c1.9.4 3.6-.6 3.6-2.6 0-3-3.5-6.6-7.5-6.6z" fill="currentColor" />
    <ellipse cx="9" cy="12.5" rx="2.6" ry="3.4" fill="currentColor" transform="rotate(-18 9 12.5)" />
    <ellipse cx="14" cy="7.6" rx="2.6" ry="3.5" fill="currentColor" />
    <ellipse cx="19.6" cy="8" rx="2.6" ry="3.5" fill="currentColor" transform="rotate(8 19.6 8)" />
    <ellipse cx="24" cy="13.4" rx="2.5" ry="3.3" fill="currentColor" transform="rotate(22 24 13.4)" />
  </S>
);

export const Heart = ({ filled, ...p }) => (
  <S {...p}><path d="M16 27C8 21 3.6 16.6 4.2 11.2c.4-3.6 3.4-6 6.6-5.6 2.4.3 4 1.9 5.2 3.8 1.3-2.2 3.2-3.9 5.8-4 3.4-.1 6.2 2.6 6 6.4-.3 5.2-5 9.8-11.8 15.2z" fill={filled ? "currentColor" : "none"} /></S>
);

export const Star = ({ filled, ...p }) => (
  <S {...p}><path d="M16 3.5l3.4 7.6 8.2.6-6.3 5.4 2.1 8.2L16 21l-7.4 4.3 2.1-8.2-6.3-5.4 8.2-.6z" fill={filled ? "currentColor" : "none"} /></S>
);

export const Cross = (p) => (<S {...p}><path d="M7 7.5c5 5.2 12 12 18 17.5M24.6 7c-5.4 5-11.6 11.4-17.4 18" strokeWidth="3.4" /></S>);

export const Burst = ({ filled = true, ...p }) => (
  <S vb="0 0 40 40" {...p}><path d="M20 2l3.2 7.4 7.6-3.4-2 8 8 1.4-6.4 5 5.8 5.8-8.1.6 1.2 8.1-7-4.3-3.3 7.4-3.3-7.4-7 4.3 1.2-8.1-8.1-.6 5.8-5.8L.5 15.4l8-1.4-2-8 7.6 3.4z" fill={filled ? "currentColor" : "none"} /></S>
);

export const Arrow = (p) => (
  <S vb="0 0 60 40" {...p}><path d="M4 30c8-14 22-22 42-18" /><path d="M38 5c4 2.4 7.4 4.6 9.6 7-3 2-6.4 4-9 6.6" /></S>
);

export const Bone = (p) => (
  <S vb="0 0 40 20" {...p}><path d="M9 6.5c-1-3-6-3-6 .6 0 2 1.6 2.6 2.6 2.9-1 .4-2.6 1-2.6 3 0 3.6 5 3.4 6 .5h22c1 2.9 6 3.1 6-.5 0-2-1.6-2.6-2.6-3 1-.3 2.6-.9 2.6-2.9 0-3.6-5-3.6-6-.6z" fill="currentColor" /></S>
);

export const Squiggle = (p) => (<S vb="0 0 120 16" {...p}><path d="M2 9c8-7 14 7 22 0s14 7 22 0 14 7 22 0 14 7 22 0 14 7 26 0" /></S>);

export const Circle = (p) => (
  <S vb="0 0 200 120" {...p}><path d="M30 64c-10-30 40-52 92-48 44 4 70 24 66 48-4 26-52 42-100 40C40 102 12 84 20 56c6-20 40-34 70-36" strokeWidth="3" /></S>
);

export const Crown = (p) => (<S {...p}><path d="M4 23l2-13 6 6 4-9 4 9 6-6 2 13z" fill="currentColor" /><path d="M5 27h22" /></S>);

export const CatPaw = (p) => (
  <S {...p}>
    <path d="M16 17.5c-4.2 0-7 3.4-7 6.2 0 2.3 2 3.5 4.2 3 1.2-.3 1.8-.7 2.8-.7s1.6.4 2.8.7c2.2.5 4.2-.7 4.2-3 0-2.8-2.8-6.2-7-6.2z" fill="currentColor" stroke="none" />
    <circle cx="9.2" cy="13.4" r="2.5" fill="currentColor" stroke="none" />
    <circle cx="13.6" cy="9.6" r="2.5" fill="currentColor" stroke="none" />
    <circle cx="18.4" cy="9.6" r="2.5" fill="currentColor" stroke="none" />
    <circle cx="22.8" cy="13.4" r="2.5" fill="currentColor" stroke="none" />
  </S>
);
