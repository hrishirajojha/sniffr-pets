import { useEffect, useState } from "react";
import Frame from "../components/Frame";

const SIZES = [16, 20, 24, 28, 36, 48, 72, 120];
const SPEC_SIZES = [32, 64, 128, 200];
const PHRASES = ["every pet deserves a sniff", "cheese", "the eel"];
const PANELS = [
  { id: "light", label: "light", style: { background: "#FFF6EA", color: "#2A1F1C" } },
  { id: "dark", label: "dark", style: { background: "#16223F", color: "#FFF3E4" } },
  { id: "doodle", label: "on the doodle background", style: { background: "transparent", color: "var(--text)" } },
];

// each phrase at 32/64/128/200 on light, dark and the live doodle scene
const Specimens = () => (
  <section className="mt-8" aria-label="specimens">
    <h2 className="text-base md:text-lg font-black">specimens · Sniffr Display 800</h2>
    {SPEC_SIZES.map((sz) => (
      <div key={sz} data-testid={`font-test-specimen-${sz}`} className="mt-4 grid gap-3" style={{ gridTemplateColumns: sz >= 128 ? "1fr" : "repeat(auto-fit, minmax(320px, 1fr))" }}>
        {PANELS.map((p) => (
          <div key={p.id} data-testid={`font-test-specimen-${sz}-${p.id}`} className={`rounded-[24px] p-4 overflow-hidden ${p.id === "doodle" ? "border-[2px] border-dashed border-[var(--edge)]" : "shadow-soft"}`} style={p.style}>
            <p className="text-[11px] font-black opacity-70">{sz}px · {p.label}</p>
            {PHRASES.map((t) => <p key={t} className="f-hero leading-[1.05] break-words" style={{ fontSize: sz }}>{t}</p>)}
          </div>
        ))}
      </div>
    ))}
  </section>
);

// headlines in both fonts: every letter except e must match, so widths are identical
const HEADLINES = ["Sniffr Display font test", "who's the goodest boy", "explore the world", "it's a match!", "pets of Germany"];
const Compare = () => (
  <section className="mt-8" aria-label="compare">
    <h2 className="text-base md:text-lg font-black">only the e changes</h2>
    {HEADLINES.map((h) => (
      <div key={h} className="mt-2 relative" data-testid="font-test-compare-row">
        <p style={{ fontFamily: "Gluten", fontWeight: 800, fontSize: 48 }} className="leading-none text-[#4CA3E0]">{h}</p>
        <p style={{ fontFamily: "'Sniffr Display'", fontWeight: 800, fontSize: 48 }} className="leading-none absolute inset-0 text-[var(--text)] mix-blend-multiply opacity-80">{h}</p>
      </div>
    ))}
    <p className="text-[12px] font-bold text-[var(--text-muted)] mt-2">blue = plain Gluten underneath; only the e counters differ.</p>
  </section>
);
const CHECKER = { backgroundImage: "repeating-conic-gradient(var(--accent) 0 25%, var(--lime, #C9F27B) 0 50%)", backgroundSize: "28px 28px" };

// width of a string in a font, used to prove the paw e keeps Gluten's metrics
const measure = (font, text) => { const c = document.createElement("canvas").getContext("2d"); c.font = font; return c.measureText(text).width; };

const Metrics = () => {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    document.fonts.ready.then(async () => {
      await Promise.all(["700 100px 'Gluten'", "800 100px 'Gluten'", "700 100px 'Sniffr Display'", "800 100px 'Sniffr Display'"].map((f) => document.fonts.load(f, "e")));
      const text = HEADLINES.join(" ") + " eee sniffed";
      setRows([700, 800].map((w) => ({ w, g: measure(`${w} 100px 'Gluten'`, text), s: measure(`${w} 100px 'Sniffr Display'`, text) })));
    });
  }, []);
  if (!rows) return null;
  return (
    <table data-testid="font-test-metrics" className="text-[13px] font-bold mt-3">
      <thead><tr><th className="pr-6 text-left">weight</th><th className="pr-6 text-left">Gluten width</th><th className="pr-6 text-left">Sniffr Display width</th><th className="text-left">match</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.w} data-testid={`font-test-metric-${r.w}`}><td>{r.w}</td><td>{r.g.toFixed(2)}px</td><td>{r.s.toFixed(2)}px</td><td>{Math.abs(r.g - r.s) < 0.01 ? "identical" : "DIFFERENT"}</td></tr>)}</tbody>
    </table>
  );
};

export default function FontTest() {
  useEffect(() => {
    const m = document.createElement("meta"); m.name = "robots"; m.content = "noindex, nofollow"; document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <Frame wide>
      <div data-testid="font-test-page" className="px-5 lg:px-10 py-6 max-w-[1200px] mx-auto">
        <p className="text-[12px] font-black text-[var(--text-muted)]">hidden page · not linked anywhere</p>
        <h1 className="f-display f-hero text-[44px] lg:text-[64px]">Sniffr Display font test</h1>

        <section className="mt-6 flex flex-wrap gap-6" aria-label="transparent counter">
          {[700, 800].map((w) => (
            <div key={w} data-testid={`font-test-big-e-${w}`} className="rounded-[28px] p-4 shadow-soft" style={CHECKER}>
              <div className="f-hero leading-none text-[var(--text)]" style={{ fontSize: 260, fontWeight: w }}>e</div>
              <div className="text-[12px] font-black bg-[var(--surface)] rounded-full px-3 py-1 inline-block">Sniffr Display {w} · checkerboard shows through the paw</div>
            </div>
          ))}
          <div className="rounded-[28px] p-4 shadow-soft" style={CHECKER}>
            <div className="leading-none text-[var(--text)]" style={{ fontFamily: "Gluten", fontSize: 260, fontWeight: 700 }}>e</div>
            <div className="text-[12px] font-black bg-[var(--surface)] rounded-full px-3 py-1 inline-block">plain Gluten 700 (original eye)</div>
          </div>
        </section>

        <section className="mt-8" aria-label="size ramp">
          <h2 className="text-base md:text-lg font-black">size ramp (app rule: paw e from 28px up)</h2>
          {SIZES.map((s) => (
            <div key={s} data-testid={`font-test-size-${s}`} className="flex items-baseline gap-4 border-b-[1.5px] border-[var(--edge)] py-1">
              <span className="w-[120px] shrink-0 text-[12px] font-black text-[var(--text-muted)]">{s}px · {s >= 28 ? "Sniffr Display" : "Gluten"}</span>
              <span className={`f-display ${s >= 28 ? "f-hero" : ""} truncate`} style={{ fontSize: s }}>sweet sleepy beagle seeks belly rubs</span>
            </div>
          ))}
        </section>

        <section className="mt-8 grid md:grid-cols-2 gap-6" aria-label="side by side">
          {[700, 800].map((w) => (
            <div key={w} className="card-paper p-5">
              <p className="text-[12px] font-black text-[var(--text-muted)]">weight {w}</p>
              <p style={{ fontFamily: "Gluten", fontWeight: w, fontSize: 40 }} className="leading-tight">Gluten: hello there, sweetie!</p>
              <p style={{ fontFamily: "'Sniffr Display'", fontWeight: w, fontSize: 40 }} className="leading-tight">Sniffr: hello there, sweetie!</p>
              <p style={{ fontFamily: "'Sniffr Display'", fontWeight: w, fontSize: 40 }} className="leading-tight">é è ê ë · E e</p>
            </div>
          ))}
        </section>

        <Specimens />
        <Compare />

        <section className="mt-8" aria-label="metrics">
          <h2 className="text-base md:text-lg font-black">metrics check</h2>
          <Metrics />
          <p className="text-[12px] font-bold text-[var(--text-muted)] mt-3">Derived from Gluten (SIL Open Font License 1.1). <a className="underline" href="/fonts/OFL.txt">OFL.txt</a> · <a className="underline" href="/fonts/FONTLOG.txt">FONTLOG.txt</a></p>
        </section>
      </div>
    </Frame>
  );
}
