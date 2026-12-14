import { forwardRef, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "@/lib/toast";
import { Modal } from "../Modal";
import { WordmarkText } from "../Frame";
import { THEMES, themeOf, CropImg } from "../PetFrame";
import { imgSrc, ev } from "../../lib/api";
import "../art.css";

const HEX = { blush: "#F2CFD6", peach: "#EFD5C8", mauve: "#A9787F", taupe: "#BFB2A6", lavender: "#D8D2EC", butter: "#F6E7B8", sage: "#C6D4B4", mint: "#D5E3DA", periwinkle: "#C8CDE7" };
const stripes = (c) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='88' height='8'><rect width='44' height='8' fill='${c}' fill-opacity='.75'/></svg>`)}")`;
const A = (n) => `/art/${n}.png`;

export const quoteLines = (text, max = 4) => {
  const words = String(text || "").trim().split(/\s+/);
  const target = Math.max(7, Math.ceil(words.join(" ").length / max));
  const lines = [];
  words.forEach((w) => { const l = lines[lines.length - 1]; if (l !== undefined && (l + " " + w).length <= target + 2 && lines.length <= max) lines[lines.length - 1] = `${l} ${w}`; else lines.push(w); });
  while (lines.length > max) { const last = lines.pop(); lines[lines.length - 1] += ` ${last}`; }
  return lines;
};

const Photo = ({ src: p, style, children }) => (
  <div style={{ position: "absolute", background: "#fff", padding: 12, borderRadius: 4, ...style }}>
    <div style={{ position: "relative", width: "100%", height: "100%" }}><div className="pf-photo" style={{ borderRadius: 0 }}>{p?.src ? <CropImg src={p.src} crop={p.crop} /> : <span className="pf-empty" />}</div></div>
    {children}
  </div>
);

// 1080×1920 collage. card = { theme, photos:[topRight, bottomLeft, bottomRight], quote:[lines], quirks?, badge?, stamp?, tag? }
export const StoryCard = forwardRef(({ card }, ref) => {
  const t = THEMES[(card.theme || 1) - 1];
  const c = HEX[t.key];
  const st = { backgroundColor: "#fff", backgroundImage: stripes(c), backgroundSize: "88px 8px" };
  const q = card.quote || [];
  const fs = Math.min(104, Math.floor(372 / (Math.max(...q.map((l) => l.length), 4) * 0.66)));
  const [p1, p2] = card.photos || [];
  return (
    <div ref={ref} data-testid="story-card" style={{ position: "relative", width: 1080, height: 1920, overflow: "hidden", background: "#F6F0E4", color: "#1F1B16", fontFamily: "'Instrument Serif', serif" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 432, height: 552, backgroundImage: `url(${card.tile ? `/art/${card.tile}.webp` : A("pattern-watercolour-swirl")})`, backgroundSize: "600px 600px" }} />
      <div style={{ position: "absolute", left: 432, top: 0, width: 648, height: 1067, ...st }} />
      <img src={A("critter-dachshund-lying")} alt="" style={{ position: "absolute", left: 40, top: 552 - 196, width: 330 }} />
      <Photo src={p1} style={{ left: 468, top: 150, width: 576, height: 360 }}>
        <img src={A(card.peek || "critter-dachshund-peek")} alt="" style={{ position: "absolute", right: 30, top: -128, width: 190 }} />
        <img src={A("prop-heart")} alt="" style={{ position: "absolute", right: -22, bottom: -40, width: 96, transform: "rotate(12deg)" }} />
      </Photo>
      <div data-testid="story-card-quote" style={{ position: "absolute", left: 0, top: 552, width: 454, height: 515, background: "#F6F0E4", border: "6px solid #fff", boxSizing: "border-box", padding: "0 36px",
        display: "flex", flexDirection: "column", justifyContent: "center", fontFamily: "'Sniffr Display', sans-serif", fontWeight: 800, color: "#E58AAE", fontSize: fs, lineHeight: 1.02, textAlign: "left" }}>
        {q.map((l, i) => <div key={i} style={{ whiteSpace: "nowrap" }}>{l}</div>)}
      </div>
      <img src={A(card.critter || "critter-corgi-lying")} alt="" style={{ position: "absolute", left: 520, top: 610, width: 470, maxHeight: 420, objectFit: "contain" }} />
      <div style={{ position: "absolute", left: 0, top: 1067, width: 600, height: 773, background: c }} />
      <div style={{ position: "absolute", left: 600, top: 1067, width: 480, height: 773, background: "#F2CFD6", backgroundImage: card.tile ? `url(/art/${card.tile}.webp)` : undefined, backgroundSize: "600px 600px" }}>
        {[[30, 40, -18], [330, 90, 20], [60, 560, 12], [360, 620, -14], [200, 330, 30]].map(([x, y, r], i) => <img key={i} src={A("prop-paw-stamp")} alt="" style={{ position: "absolute", left: x, top: y, width: 90, opacity: 0.1, transform: `rotate(${r}deg)` }} />)}
      </div>
      {p2 ? <Photo src={p2} style={{ left: 36, top: 1103, width: 540, height: 701 }} />
        : <img data-testid="story-card-big-critter" src={A(card.big || "critter-golden-sitting")} alt="" style={{ position: "absolute", left: 50, top: 1150, width: 500, height: 610, objectFit: "contain" }} />}
      {card.stamp && <div style={{ position: "absolute", left: 400, top: 1075, width: 190, height: 190, borderRadius: "50%", background: "#F6F0E4", border: "6px solid #fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: "rotate(-10deg)" }}>
        <img src={A("prop-paw-stamp")} alt="" style={{ width: 84 }} /><span style={{ fontSize: 24, fontWeight: 500, letterSpacing: ".1em", textTransform: "uppercase", color: "#6B3A1F" }}>{card.stamp}</span></div>}
      {card.quirks ? (
        <div data-testid="story-card-quirks" style={{ position: "absolute", left: 636, top: 1150, width: 408, display: "flex", flexDirection: "column", gap: 26 }}>
          <div style={KICK}>{card.tag || "the quirks"}</div>
          {card.quirks.slice(0, 3).map((k, i) => <div key={i} style={BOX}>{k}</div>)}
          <img src={A("critter-cat-party-hat")} alt="" style={{ width: 200, alignSelf: "flex-end", marginTop: 10 }} />
        </div>
      ) : card.badge ? (
        <div style={{ position: "absolute", left: 600, top: 1067, width: 480, height: 773, display: "flex", alignItems: "center", justifyContent: "center" }}><img src={A(card.badge)} alt="" style={{ width: 400 }} /></div>
      ) : card.info ? (
        <div data-testid="story-card-info" style={{ position: "absolute", left: 636, top: 1150, width: 408, display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={KICK}>{card.info.kicker}</div>
          {card.info.rows.map(([k, v], i) => (
            <div key={i}>
              <div style={{ fontFamily: "'Instrument Serif', serif", fontSize: card.info.small ? 30 : 60, lineHeight: 1.05, fontStyle: card.info.small ? "italic" : "normal", color: card.info.small ? "#5C544A" : "#1F1B16" }}>{k}</div>
              <div style={{ ...BOX, marginTop: 10 }}>{v}</div>
            </div>
          ))}
          {card.info.prop && <img src={A(card.info.prop)} alt="" style={{ width: 150, alignSelf: "flex-end" }} />}
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 80, background: "#F6F0E4", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 36px", fontSize: 26 }}>
        <WordmarkText className="text-[46px]" /><span>sniffr · made with emergent</span>
      </div>
    </div>
  );
});

const KICK = { fontSize: 22, fontWeight: 500, letterSpacing: ".12em", textTransform: "uppercase", color: "#D27E60" };
const BOX = { fontSize: 30, lineHeight: 1.25, fontStyle: "italic", color: "#5C544A", background: "rgba(246,240,228,.4)", border: "3px dashed #A88468", borderRadius: 14, padding: "16px 22px" };
const ph = (p) => (p?.photo_url ? { src: imgSrc(p.photo_url), crop: p.crop } : null);
const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const big = (p, alt) => (p?.species === "cat" ? "critter-tabby-cat-sitting" : alt || "critter-golden-sitting");
const second = (p) => { const u = (p.photos || []).find((x) => x && x !== p.photo_url); return u ? { src: imgSrc(u), crop: p.photo2_crop } : null; };
const quirk = (p) => (p.traits || [])[0] || p.motto || "good at being adorable";
// every photo appears once per card: top-right = pet A, bottom-left = pet B (or a second photo / a big critter)
export const cardFor = {
  pet: (p) => ({ theme: themeOf(p), photos: [ph(p), second(p)], big: big(p), quote: quoteLines(p.motto || (p.traits || [])[0] || `meet ${p.name}`), quirks: (p.traits || []).slice(0, 3), tag: `meet ${p.name}` }),
  match: (a, b) => ({ theme: themeOf(a), photos: [ph(a), ph(b)], quote: [a.name, "×", b.name, "sniffed"], critter: "badge-first-match", info: { kicker: "it's a match", rows: [[a.name, quirk(a)], [b.name, quirk(b)]] } }),
  playdate: (a, b, d, confirmed) => ({ theme: themeOf(a), photos: [ph(a), ph(b)], quote: [a.name, "+", b.name, "playdate"].map((s) => String(s || "").slice(0, 16)), stamp: confirmed ? "confirmed" : null, critter: "badge-first-playdate",
    info: { kicker: "playdate", small: true, prop: "prop-leash", rows: [["Park", d.park], ["Day", d.day], ["Time", d.time]] } }),
  potd: (p) => ({ theme: themeOf(p), photos: [ph(p), null], big: big(p, "critter-poodle-sitting"), quote: ["Pet of", "the day", today()], badge: "badge-pet-of-the-day", tile: "bg-starry-swirl" }),
  badge: (p, b) => ({ theme: themeOf(p), photos: [ph(p), null], big: big(p), quote: [p.name, "earned", ...quoteLines(`'${b.name}'`, 2)], badge: b.art, critter: "critter-poodle-sitting" }),
};

export const ShareDialog = ({ card, open, onClose, name = "sniffr-card" }) => {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    await document.fonts.ready;
    const opt = { pixelRatio: 1, width: 1080, height: 1920, cacheBust: true, style: { transform: "none" } };
    await toPng(ref.current, opt).catch(() => null);
    return toPng(ref.current, opt);
  };
  const run = async (share) => {
    setBusy(true);
    try {
      const url = await make();
      const file = new File([await (await fetch(url)).blob()], `${name}.png`, { type: "image/png" });
      if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "sniffr" });
      else { const a = document.createElement("a"); a.href = url; a.download = `${name}.png`; a.click(); }
      ev("card_shared");
    } catch (e) { if (e?.name !== "AbortError") toast("Couldn't make the card. Try again."); }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title="share card" testId="share-dialog" variant="center" className="!max-w-[400px] p-5">
      {card && (
        <>
          <div className="mx-auto overflow-hidden rounded-[4px] border border-[var(--rule)]" style={{ width: 270, height: 480 }}>
            <div style={{ transform: "scale(.25)", transformOrigin: "top left", width: 1080, height: 1920 }}><StoryCard ref={ref} card={card} /></div>
          </div>
          <div className="mt-5 flex gap-3 justify-center">
            <button type="button" data-testid="share-card-download" disabled={busy} onClick={() => run(false)} className="btn btn-red">{busy ? "fetching…" : "download"}</button>
            <button type="button" data-testid="share-card-share" disabled={busy} onClick={() => run(true)} className="btn">share</button>
          </div>
          <div className="text-center mt-3"><button type="button" data-testid="share-card-close" onClick={onClose} className="btn-text">close</button></div>
        </>
      )}
    </Modal>
  );
};
