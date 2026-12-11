import { forwardRef, useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "@/lib/toast";
import { Download, Link2 } from "lucide-react";
import { Sticker } from "./Sticker";
import { Heart } from "./Doodles";
import { WordmarkText, BackButton } from "./Frame";
import { HeartScore } from "./HeartScore";
import { shareLink, ev } from "../lib/api";

const Credit = () => <div className="text-[16px] font-extrabold text-[#7A645B] whitespace-nowrap">made with emergent</div>;
const BG = ({ big }) => (
  <>
    <div className="absolute rounded-full bg-[#FFD3C2]" style={{ width: big ? 300 : 240, height: big ? 300 : 240, left: -90, top: -70 }} />
    <div className="absolute rounded-full bg-[#C9EFD8]" style={{ width: big ? 280 : 200, height: big ? 280 : 200, right: -110, top: big ? 250 : 150 }} />
    <div className="absolute rounded-full bg-[#FFE9A8]" style={{ width: big ? 260 : 180, height: big ? 260 : 180, left: -60, bottom: -90 }} />
    <div className="absolute rounded-full bg-[#CFE8FF]" style={{ width: 120, height: 120, right: 30, bottom: -40 }} />
  </>
);
const Boop = ({ me, pet, size }) => (
  <div className="relative flex justify-center" style={{ height: size * 1.02 }}>
    <div style={{ marginRight: -size * 0.22, zIndex: 1 }}><Sticker pet={me} size={size} rotate={-8} bounce={false} /></div>
    <Heart size={size * 0.26} filled className="absolute left-1/2 -translate-x-1/2 top-[6%] text-[#FF8A73] z-10" />
    <div style={{ marginLeft: -size * 0.22, marginTop: size * 0.08 }}><Sticker pet={pet} size={size} rotate={8} bounce={false} /></div>
  </div>
);

const Story = ({ me, pet, rep }) => (
  <div className="relative w-[360px] h-[640px] bg-[#FFF8F0] overflow-hidden flex flex-col items-center px-6 pt-7 pb-5 text-[#3B2A25]">
    <BG big />
    <div className="relative w-full flex items-center justify-between"><WordmarkText className="text-[28px]" /><span className="text-[16px] font-extrabold bg-[var(--surface)] rounded-full px-3 py-1">it's a match!</span></div>
    <div className="relative mt-5"><Boop me={me} pet={pet} size={150} /></div>
    <div className="relative mt-1 font-black text-[16px] whitespace-nowrap">{me.name} × {pet.name}</div>
    <div className="relative mt-2"><HeartScore value={rep.overall} size={170} animated={false} /></div>
    <div className="relative mt-2 f-display text-[22px] leading-tight text-center">{rep.verdict}</div>
    <div className="relative mt-4 w-full bg-[var(--surface)] rounded-[22px] px-4 py-2.5 shadow-[0_8px_20px_rgba(59,42,37,.10)]">
      <div className="text-[16px] font-black text-[#B9452F]">red flag</div>
      <div className="f-marker text-[18px] leading-snug">{rep.red_flag}</div>
      <span className="absolute -bottom-2 left-8 w-4 h-4 bg-[var(--surface)] rotate-45" />
    </div>
    <div className="relative mt-auto w-full flex items-end justify-between"><span className="text-[16px] font-extrabold whitespace-nowrap truncate max-w-[60%]">{window.location.host}</span><Credit /></div>
  </div>
);

export const Square = ({ me, pet, rep }) => (
  <div className="relative w-[400px] h-[400px] bg-[#FFF8F0] overflow-hidden p-5 flex flex-col text-[#3B2A25]">
    <BG />
    <div className="relative flex items-center justify-between"><WordmarkText className="text-[24px]" /><span className="text-[16px] font-extrabold bg-[var(--surface)] rounded-full px-2.5 py-1">it's a match!</span></div>
    <div className="relative flex items-center mt-1">
      <div className="shrink-0 -ml-2"><Boop me={me} pet={pet} size={108} /></div>
      <div className="pl-1 flex flex-col items-center"><HeartScore value={rep.overall} size={118} animated={false} />
        <div className="font-black text-[16px] whitespace-nowrap">{me.name}{"\u00a0×\u00a0"}{pet.name}</div></div>
    </div>
    <div className="relative mt-2 f-display text-[19px] leading-tight">{rep.verdict}</div>
    <div className="relative mt-2.5 bg-[var(--surface)] rounded-[18px] px-3 py-1.5"><span className="text-[16px] font-black text-[#B9452F]">red flag · </span><span className="f-marker text-[16px]">{rep.red_flag}</span></div>
    <div className="relative mt-auto flex items-end justify-between"><span className="text-[16px] font-extrabold whitespace-nowrap truncate max-w-[60%]">{window.location.host}</span><Credit /></div>
  </div>
);

const Card = forwardRef(({ ratio, ...p }, ref) => (
  <div ref={ref} data-testid="share-canvas-story-card" className="force-light">{ratio === "916" ? <Story {...p} /> : <Square {...p} />}</div>
));

export const ShareCard = ({ mid, me, pet, rep, onClose }) => {
  useEffect(() => { document.getElementById("frame-scroll")?.scrollTo(0, 0); }, []);
  useEffect(() => {
    const on = (e) => { if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  const [ratio, setRatio] = useState("916");
  const [busy, setBusy] = useState(false);
  const node = useRef(null);
  const link = shareLink("match", mid);
  const text = `${me.name} × ${pet.name}: ${rep.overall}% compatible. "${rep.verdict}" — find your pet's match on sniffr`;
  const w = ratio === "916" ? 360 : 400, h = ratio === "916" ? 640 : 400;
  // desktop: also fit the viewport height so the buttons (incl. "post on x") are visible without scrolling
  const scale = window.innerWidth >= 1024 ? Math.min(ratio === "916" ? 0.8 : 1, Math.max(0.5, (window.innerHeight - 440) / h)) : ratio === "916" ? 0.64 : 0.7;

  const download = async () => {
    setBusy(true);
    try {
      let url;
      await document.fonts.ready; // never capture in a fallback font
      try { url = await toPng(node.current, { pixelRatio: 3, cacheBust: true }); }
      catch { url = await toPng(node.current, { pixelRatio: 3, cacheBust: true, skipFonts: true }); }
      const a = document.createElement("a");
      ev("share_card_downloaded", ratio === "916" ? "story" : "square");
      a.href = url; a.download = `sniffr-${pet.name.toLowerCase()}-${ratio === "916" ? "story" : "square"}.png`; a.click();
      toast.success("saved. go make it someone's problem.");
    } catch { toast.error("couldn't render the card. try again?"); }
    setBusy(false);
  };
  const copy = async () => { ev("share_clicked", "copy"); try { await navigator.clipboard.writeText(link); toast.success("link copied"); } catch { toast(link); } };

  return (
    <section aria-label="share card" data-testid="share-modal-container" className="relative min-h-full flex flex-col pb-8">
      <div className="flex items-center gap-3 px-5 pt-4">
        <BackButton testId="btn-close-share" onClick={onClose} />
        <div className="f-display text-2xl">share card</div>
      </div>
      <div className="flex gap-2 px-5 mt-3">
        <button data-testid="toggle-aspect-9-16" onClick={() => setRatio("916")} className={`pill ${ratio === "916" ? "pill-on" : ""}`}>9:16 story</button>
        <button data-testid="toggle-aspect-1-1" onClick={() => setRatio("11")} className={`pill ${ratio === "11" ? "pill-on" : ""}`}>1:1 post</button>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center py-3">
        <div className="shadow-soft overflow-hidden bg-[var(--surface)] rounded-[22px]" style={{ width: w * scale, height: h * scale }}>
          <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: w, height: h }}>
            <Card ref={node} ratio={ratio} me={me} pet={pet} rep={rep} />
          </div>
        </div>
      </div>
      <div className="px-5 pb-4 grid grid-cols-2 gap-2.5 w-full max-w-[560px] mx-auto">
        <button data-testid="btn-download-story" onClick={download} disabled={busy} className="btn btn-red col-span-2"><Download size={18} />{busy ? "rendering…" : "download image"}</button>
        <button data-testid="btn-copy-share-link" onClick={copy} className="btn btn-paper text-[16px]"><Link2 size={16} />copy link</button>
        <a data-testid="btn-share-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => ev("share_clicked", "whatsapp")} className="btn btn-lime text-[16px]">whatsapp</a>
        <a data-testid="btn-share-x" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer" onClick={() => ev("share_clicked", "x")} className="btn btn-cobalt text-[16px] col-span-2">post on x</a>
      </div>
    </section>
  );
};
