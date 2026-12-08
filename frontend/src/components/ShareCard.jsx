import { forwardRef, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import { X, Download, Link2 } from "lucide-react";
import { Sticker } from "./Sticker";
import { Paw, Burst, Heart, Squiggle } from "./Doodles";
import { shareLink, ev } from "../lib/api";

const Mark = () => (
  <div className="flex items-center gap-1 f-display text-[26px] lowercase">sniffr<Paw size={20} className="text-[var(--tomato)] -rotate-12" /></div>
);
const Credit = () => <div className="f-mono text-[10px] text-[var(--muted)] whitespace-nowrap">made with emergent</div>;

const Story = ({ me, pet, rep }) => (
  <div className="relative w-[360px] h-[640px] bg-[#FAF7F0] overflow-hidden flex flex-col items-center px-7 pt-8 pb-6 text-[#1A1714]">
    <Burst size={64} className="absolute top-[118px] -right-5 text-[#D7F55B]" />
    <Heart size={34} filled className="absolute left-6 top-[300px] text-[#D4321F] -rotate-12" />
    <Paw size={30} className="absolute right-7 top-[280px] text-[#1F3FD6] rotate-12" />
    <div className="w-full flex items-center justify-between"><Mark /><span className="f-mono text-[10px]">compatibility report</span></div>
    <div className="mt-5 f-display text-[34px]">it's a <span className="f-serif font-normal text-[#D4321F]">match</span></div>
    <div className="relative h-[170px] w-full mt-3">
      <div className="absolute left-5 top-0"><Sticker pet={me} size={145} rotate={-8} bounce={false} /></div>
      <div className="absolute right-5 top-3"><Sticker pet={pet} size={145} rotate={8} bounce={false} /></div>
    </div>
    <div className="relative z-10 mt-4 font-extrabold text-[15px] whitespace-nowrap">{me.name} × {pet.name}</div>
    <div className="relative mt-1 f-display text-[128px] leading-none"><span className="hl">{rep.overall}%</span></div>
    <div className="mt-3 f-serif text-[22px] leading-tight text-center">{rep.verdict}</div>
    <Squiggle size={120} className="text-[#D4321F] mt-2" />
    <div className="mt-3 w-full border-2 border-[#D4321F] bg-white rounded-lg px-3 py-2 -rotate-2">
      <div className="f-mono text-[10px] font-bold text-[#D4321F]">red flag</div>
      <div className="f-marker text-[16px] leading-snug">{rep.red_flag}</div>
    </div>
    <div className="mt-auto w-full flex items-end justify-between"><span className="f-mono text-[10px] whitespace-nowrap truncate max-w-[60%]">{window.location.host}</span><Credit /></div>
  </div>
);

const Square = ({ me, pet, rep }) => (
  <div className="relative w-[400px] h-[400px] bg-[#FAF7F0] overflow-hidden p-6 flex flex-col text-[#1A1714]">
    <Burst size={60} className="absolute -top-3 -right-3 text-[#D7F55B]" />
    <div className="flex items-center justify-between"><Mark /><span className="f-mono text-[10px] mr-8">it's a match</span></div>
    <div className="flex items-center mt-2">
      <div className="relative w-[180px] h-[170px] shrink-0">
        <div className="absolute left-0 top-0"><Sticker pet={me} size={115} rotate={-9} bounce={false} /></div>
        <div className="absolute left-[60px] top-[50px]"><Sticker pet={pet} size={115} rotate={8} bounce={false} /></div>
      </div>
      <div className="pl-2">
        <div className="f-display text-[70px] leading-none"><span className="hl">{rep.overall}%</span></div>
        <div className="font-extrabold text-[13px] mt-1 whitespace-nowrap">{me.name}{"\u00a0×\u00a0"}{pet.name}</div>
      </div>
    </div>
    <div className="mt-3 f-serif text-[20px] leading-tight">{rep.verdict}</div>
    <div className="mt-3 border-2 border-[#D4321F] bg-white rounded-lg px-3 py-1.5 -rotate-1">
      <span className="f-mono text-[10px] font-bold text-[#D4321F]">red flag · </span><span className="f-marker text-[14px]">{rep.red_flag}</span>
    </div>
    <div className="mt-auto flex items-end justify-between"><span className="f-mono text-[10px] whitespace-nowrap truncate max-w-[60%]">{window.location.host}</span><Credit /></div>
  </div>
);

const Card = forwardRef(({ ratio, ...p }, ref) => (
  <div ref={ref} data-testid="share-canvas-story-card">{ratio === "916" ? <Story {...p} /> : <Square {...p} />}</div>
));

export const ShareCard = ({ mid, me, pet, rep, onClose }) => {
  const [ratio, setRatio] = useState("916");
  const [busy, setBusy] = useState(false);
  const node = useRef(null);
  const link = shareLink("match", mid);
  const text = `${me.name} × ${pet.name}: ${rep.overall}% compatible. "${rep.verdict}" — find your pet's match on sniffr`;
  const scale = ratio === "916" ? 0.64 : 0.7;
  const w = ratio === "916" ? 360 : 400, h = ratio === "916" ? 640 : 400;

  const download = async () => {
    setBusy(true);
    try {
      let url;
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
    <div data-testid="share-modal-container" className="fixed inset-0 z-[60] bg-[var(--paper)] flex flex-col">
      <div className="flex items-center justify-between px-5 pt-5">
        <div className="f-display text-2xl">story <span className="f-serif font-normal text-[var(--tomato)]">card</span></div>
        <button data-testid="btn-close-share" onClick={onClose} className="w-9 h-9 rounded-full border-2 border-[var(--ink)] bg-white flex items-center justify-center" aria-label="close"><X size={18} /></button>
      </div>
      <div className="flex gap-2 px-5 mt-3">
        <button data-testid="toggle-aspect-9-16" onClick={() => setRatio("916")} className={`pill ${ratio === "916" ? "pill-on" : ""}`}>9:16 story</button>
        <button data-testid="toggle-aspect-1-1" onClick={() => setRatio("11")} className={`pill ${ratio === "11" ? "pill-on" : ""}`}>1:1 post</button>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center py-3">
        <div className="border-2 border-[var(--ink)] shadow-[4px_5px_0_#1A1714] overflow-hidden bg-white" style={{ width: w * scale, height: h * scale }}>
          <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: w, height: h }}>
            <Card ref={node} ratio={ratio} me={me} pet={pet} rep={rep} />
          </div>
        </div>
      </div>
      <div className="px-5 pb-4 grid grid-cols-2 gap-2.5">
        <button data-testid="btn-download-story" onClick={download} disabled={busy} className="btn btn-red col-span-2"><Download size={18} />{busy ? "rendering…" : "download image"}</button>
        <button data-testid="btn-copy-share-link" onClick={copy} className="btn btn-paper text-sm"><Link2 size={16} />copy link</button>
        <a data-testid="btn-share-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => ev("share_clicked", "whatsapp")} className="btn btn-lime text-sm">whatsapp</a>
        <a data-testid="btn-share-x" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer" onClick={() => ev("share_clicked", "x")} className="btn btn-cobalt text-sm col-span-2">post on x</a>
      </div>
    </div>
  );
};
