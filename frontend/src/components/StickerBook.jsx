import { useEffect, useState } from "react";
import { getHooks, ping } from "../lib/hooks";
import { ShareDialog, cardFor } from "./share/StoryCard";

export const StickerBook = ({ pet, own = false }) => {
  const [h, setH] = useState(getHooks());
  const [share, setShare] = useState(null);
  useEffect(() => { if (own) ping().then(setH); }, [own]);
  const all = h.all?.length ? h.all : [];
  if (!own || !all.length) return null;
  return (
    <section data-testid="sticker-book" className="mt-12 pt-8 border-t border-[var(--rule)]">
      <p className="kicker">Sticker book</p>
      <h2 className="t-h3 mt-3">{h.badges.length} of 8 <em>stickers</em> collected</h2>
      <div className="mt-6 grid grid-cols-4 gap-4">
        {all.map((b) => {
          const on = h.badges.includes(b.key);
          return (
            <button key={b.key} type="button" data-testid={`badge-${b.key}`} data-unlocked={on} disabled={!on} onClick={() => setShare(b)} className="flex flex-col items-center gap-2 text-center bg-transparent border-0 p-0 cursor-pointer disabled:cursor-default">
              <img src={`/art/${b.art}.png`} alt="" className="w-full max-w-[110px]" style={on ? undefined : { opacity: 0.25, filter: "grayscale(1)" }} />
              <span className="caption !text-[14px]">{b.name}</span>
            </button>
          );
        })}
      </div>
      <ShareDialog card={share ? cardFor.badge(pet, share) : null} open={!!share} onClose={() => setShare(null)} name="sniffr-sticker" />
    </section>
  );
};
