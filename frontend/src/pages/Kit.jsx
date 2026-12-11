import { JarArt, jarLine } from "../components/TreatJar";
import { useEffect, useState } from "react";
import Frame from "../components/Frame";
import { PetFrame, THEMES } from "../components/PetFrame";
import { KraftCard, EdgePets, PawsReach } from "../components/Patterns";
import { StoryCard, ShareDialog, cardFor } from "../components/share/StoryCard";
import { EmptyState, Loading, StepProgress, Tag, Kicker } from "../components/Kit";
import { http, deviceId, imgSrc } from "../lib/api";
import { autoCrop } from "../lib/crop";

const B = { name: "First playdate", art: "badge-first-playdate" };

// hidden design-kit page: every frame, pattern and share card in one place
export default function Kit() {
  const [pets, setPets] = useState([]);
  const [open, setOpen] = useState(null);
  useEffect(() => { http.get("/deck", { params: { device_id: deviceId() } }).then((r) => setPets(r.data.slice(0, 9))); }, []);
  useEffect(() => { window.__autoCrop = (u) => autoCrop(imgSrc(u)); return () => { delete window.__autoCrop; }; }, []);
  const [a, b] = pets;
  const cards = a && b ? { pet: cardFor.pet(a), match: cardFor.match(a, b), playdate: cardFor.playdate(a, b, { park: "Cubbon Park", day: "saturday", time: "5 pm" }, true), potd: cardFor.potd(a), badge: cardFor.badge(a, B) } : {};
  return (
    <Frame wide scroll>
      <div data-testid="kit-page" className="wrap py-16 space-y-16">
        <section><Kicker>Frames · xl / lg / md / sm</Kicker>
          <div data-testid="kit-frames" className="mt-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-10 justify-items-center">
            {THEMES.map((t, i) => <div key={t.key} className="flex flex-col items-center gap-3"><PetFrame pet={pets[i]} theme={i + 1} size="lg" testId={`kit-frame-${t.key}`} /><p className="caption">{i + 1}. {t.name}</p></div>)}
          </div>
          <div className="mt-10 flex flex-wrap items-end gap-8">{a && <><PetFrame pet={a} theme={1} size="xl" /><PetFrame pet={a} theme={4} size="md" /></>}{THEMES.map((t, i) => <PetFrame key={t.key} pet={pets[i]} theme={i + 1} size="sm" />)}</div>
        </section>
        <section data-testid="kit-jars">
          <p className="kicker">Treat jar at 0, 1, 5, 30 and 45 treats</p>
          <div className="mt-6 flex flex-wrap items-end gap-10">{[0, 1, 5, 30, 45].map((n) => <div key={n} className="flex flex-col items-center gap-2"><JarArt treats={n} size={200} /><JarArt treats={n} size={40} tag={false} /><span className="caption">{jarLine({ treats: n })}</span></div>)}</div>
        </section>
        <section className="grid md:grid-cols-2 gap-10">
          <div><Kicker>7a paw lines</Kicker><div data-testid="kit-pawlines" className="pat-pawlines mt-4 h-[360px] border border-[var(--rule)]" /></div>
          <div><Kicker>7e stripes</Kicker><div className="pat-stripes mt-4 h-[360px] border border-[var(--rule)]" /></div>
          <div><Kicker>7b kraft paw border</Kicker><div className="mt-6 p-4"><KraftCard testId="kit-kraft"><StepProgress step={2} /><h3 className="t-h3 mt-6">First, the <em>photo</em></h3><p className="t-body mt-3">Drop your floof here.</p><div className="mt-5 flex gap-2 flex-wrap"><Tag>steals socks</Tag><Tag on onClick={() => {}}>zoomies at 9pm</Tag><Loading /></div></KraftCard></div></div>
          <div><Kicker>7c pets around the edges</Kicker><div className="relative mt-4 h-[520px] border border-[var(--rule)]"><EdgePets size={120} /><div className="relative z-[1] h-full flex items-center justify-center"><EmptyState line="You sniffed everyone. Go touch some grass." action="see the top 10" /></div></div></div>
          <div><Kicker>7d paws reaching in</Kicker><div className="relative mt-4 h-[560px] bg-[var(--blush)]"><PawsReach size={130} /></div></div>
        </section>
        <section><Kicker>Share cards</Kicker>
          <div className="mt-6 flex flex-wrap gap-8">
            {Object.entries(cards).map(([k, c]) => (
              <button key={k} type="button" data-testid={`kit-card-${k}`} onClick={() => setOpen(c)} className="p-0 border border-[var(--rule)] bg-transparent cursor-pointer overflow-hidden" style={{ width: 216, height: 384 }}>
                <div style={{ transform: "scale(.2)", transformOrigin: "top left", width: 1080, height: 1920 }}><StoryCard card={c} /></div>
              </button>
            ))}
          </div>
        </section>
      </div>
      <ShareDialog card={open} open={!!open} onClose={() => setOpen(null)} />
    </Frame>
  );
}
