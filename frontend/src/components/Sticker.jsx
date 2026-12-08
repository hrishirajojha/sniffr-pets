import { imgSrc } from "../lib/api";
import { Paw } from "./Doodles";

const BLOB = "46% 54% 52% 48% / 52% 44% 56% 48%";
const OUTLINE = "drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(2px 2px 0 #fff) drop-shadow(-2px -2px 0 #fff) drop-shadow(5px 7px 6px rgba(27,26,23,.28))";

export const Sticker = ({ pet, size = 200, rotate = 0, bounce = true, className = "", testId }) => {
  const src = pet?.photo_url ? imgSrc(pet.photo_url) : null;
  const wrap = { width: size, height: size, "--r": `${rotate}deg`, transform: `rotate(${rotate}deg)` };
  const cls = `${bounce ? "sticker-in" : ""} relative flex items-center justify-center ${className}`;
  if (!src) {
    return (
      <div data-testid={testId} className={cls} style={wrap}>
        <div className="w-full h-full bg-[var(--desk)] border-[6px] border-white flex flex-col items-center justify-center text-[var(--ink)]"
          style={{ borderRadius: BLOB, boxShadow: "5px 7px 10px rgba(27,26,23,.25)" }}>
          <Paw size={size * 0.32} className="wiggle" />
          {size >= 90 && <span className="f-marker mt-1" style={{ fontSize: size * 0.085 }}>mystery guest</span>}
        </div>
      </div>
    );
  }
  if (pet.cutout) {
    return (
      <div data-testid={testId} className={cls} style={wrap}>
        <img src={src} alt={pet.name} draggable={false} className="max-w-full max-h-full object-contain select-none" style={{ filter: OUTLINE }} />
      </div>
    );
  }
  return (
    <div data-testid={testId} className={cls} style={wrap}>
      <img src={src} alt={pet.name} draggable={false} className="w-full h-full object-cover select-none border-[6px] border-white"
        style={{ borderRadius: BLOB, boxShadow: "0 0 0 1px rgba(27,26,23,.08), 5px 7px 10px rgba(27,26,23,.28)" }} />
    </div>
  );
};
