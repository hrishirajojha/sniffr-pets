import { imgSrc } from "../lib/api";
import { Paw } from "./Doodles";

const BLOB = "46% 54% 52% 48% / 52% 44% 56% 48%";
const OUTLINE = "drop-shadow(4px 0 0 #fff) drop-shadow(-4px 0 0 #fff) drop-shadow(0 4px 0 #fff) drop-shadow(0 -4px 0 #fff) drop-shadow(3px 3px 0 #fff) drop-shadow(-3px -3px 0 #fff) drop-shadow(0 10px 14px rgba(59,42,37,.18))";
const PASTELS = ["var(--peach)", "var(--butter)", "var(--mint)", "var(--sky)"];
const tint = (s = "") => PASTELS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % 4];
const Blob = ({ pet }) => <div className="absolute inset-[4%]" style={{ background: tint(pet?.id || pet?.name), borderRadius: BLOB, transform: "rotate(-8deg) scale(1.04)" }} aria-hidden="true" />;

export const Sticker = ({ pet, size = 200, rotate = 0, bounce = true, className = "", testId, blob = true }) => {
  const src = pet?.photo_url ? imgSrc(pet.photo_url) : null;
  const wrap = { width: size, height: size, "--r": `${rotate}deg`, transform: `rotate(${rotate}deg)` };
  const cls = `${bounce ? "sticker-in" : ""} relative flex items-center justify-center ${className}`;
  if (!src) {
    return (
      <div data-testid={testId} className={cls} style={wrap}>
        <div className="w-full h-full bg-[var(--peach)] border-[6px] border-white flex flex-col items-center justify-center text-[var(--text)]"
          style={{ borderRadius: BLOB, boxShadow: "0 10px 20px rgba(59,42,37,.14)" }}>
          <Paw size={size * 0.32} className="wiggle" />
          {size >= 90 && <span className="f-marker mt-1" style={{ fontSize: size * 0.085 }}>mystery guest</span>}
        </div>
      </div>
    );
  }
  if (pet.cutout) {
    return (
      <div data-testid={testId} className={cls} style={wrap}>
        {blob && size >= 60 && <Blob pet={pet} />}
        <img src={src} alt={pet.name} draggable={false} className="relative max-w-[88%] max-h-[88%] object-contain select-none" style={{ filter: OUTLINE }} />
      </div>
    );
  }
  return (
    <div data-testid={testId} className={cls} style={wrap}>
      {blob && size >= 60 && <Blob pet={pet} />}
      <img src={src} alt={pet.name} draggable={false} className={`relative object-cover select-none border-white ${size >= 60 ? "w-[90%] h-[90%] border-[6px]" : "w-full h-full border-[3px]"}`}
        style={{ borderRadius: size >= 60 ? BLOB : "50%", boxShadow: "0 10px 18px rgba(59,42,37,.16)" }} />
    </div>
  );
};
