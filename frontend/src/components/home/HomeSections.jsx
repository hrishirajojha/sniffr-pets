import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { http, deviceId, packParam } from "../../lib/api";
import { localDate, niceDate, getHooks } from "../../lib/hooks";
import { PetFrame } from "../PetFrame";
import { JarArt } from "../TreatJar";
import { Loading } from "../Kit";
import { LazyBg } from "../Backs";
import { ShareDialog, cardFor } from "../share/StoryCard";
import "../art.css";

const NAMES = { IN: "India", US: "United States", GB: "United Kingdom", JP: "Japan", BR: "Brazil", FR: "France", AU: "Australia", DE: "Germany", IT: "Italy", ES: "Spain", CA: "Canada", MX: "Mexico" };
const BADGES = [["first-sniff", "First sniff"], ["first-match", "First match"], ["first-playdate", "First playdate"], ["streak-7", "7-day streak"], ["streak-30", "30-day streak"], ["pet-of-the-day", "Pet of the day"], ["globetrotter", "Globetrotter"], ["park-regular", "Park regular"]];
const cap = (s = "") => s.charAt(0).toUpperCase() + s.slice(1);
const line = (p) => [p.name, p.breed || p.species, p.near || p.area || p.distance].filter(Boolean).join(" · ");

const FLOATS = [["float-dachshund", { left: -70, top: "6%", width: 250, transform: "rotate(-24deg)" }], ["float-cat", { right: -80, top: "34%", width: 260, transform: "rotate(22deg)" }], ["float-golden", { left: "30%", bottom: -110, width: 230, transform: "rotate(168deg)" }]];

const PetOfDay = () => {
  const [pet, setPet] = useState(null);
  const [share, setShare] = useState(false);
  const nav = useNavigate();
  useEffect(() => { http.get("/potd", { params: { date: localDate() } }).then((r) => setPet(r.data.pet)).catch(() => {}); }, []);
  return (
    <section data-testid="home-potd" className="section relative overflow-hidden" style={{ backgroundColor: "#F4D3B2" }}>
      <LazyBg src="/art/bg-starry-swirl.webp" size="900px 900px" testId="potd-swirl" />
      <div aria-hidden="true" data-testid="potd-floaters" className="absolute inset-0 overflow-hidden pointer-events-none">
        {FLOATS.map(([n, st], i) => <img key={n} src={`/art/${n}.webp`} alt="" loading="lazy" className={i === 2 ? "hidden md:block" : "max-md:!w-[150px]"} style={{ position: "absolute", height: "auto", ...st }} />)}
      </div>
      <div className="wrap relative z-[1] grid md:grid-cols-12 gap-14 md:gap-8 items-center">
        <div className="md:col-span-7 flex flex-col items-center md:items-start md:pl-[8%]">
          {pet ? (
            <div className="relative w-[min(420px,80%)] md:w-[420px] my-[6%]">
              <div aria-hidden="true" data-testid="potd-notepad" className="absolute" style={{ inset: "-10%", transform: "rotate(-3deg)" }}>
                <div className="absolute inset-0" style={{ transform: "translate(9px, 9px)", background: "var(--paper-2)", border: "1px solid var(--rule)", borderRadius: 6 }} />
                <div className="absolute inset-0" style={{ transform: "translate(4px, 5px)", background: "var(--paper-2)", border: "1px solid var(--rule)", borderRadius: 6 }} />
                <div className="absolute inset-0 grain" style={{ backgroundColor: "var(--paper)", border: "1px solid var(--rule)", borderRadius: 6 }} />
              </div>
              <div className="relative"><PetFrame pet={pet} size="xl" testId="potd-frame" style={{ "--pf-w": "100%" }} /></div>
            </div>
          ) : <Loading />}
          {pet && <p data-testid="potd-caption" className="caption mt-14 relative paper-panel px-4 py-1.5">{line(pet)}</p>}
        </div>
        <div data-testid="potd-panel" className="md:col-span-5 paper-panel p-6 md:p-9">
          <p className="kicker" data-testid="potd-kicker">Pet of the day · {niceDate()}</p>
          <h2 className="t-h2 mt-4" data-testid="potd-title">Meet <em>{pet?.name || "…"}</em></h2>
          {pet && (
            <>
              <p className="t-body mt-5 whitespace-pre-line">{cap(pet.bio)}</p>
              <dl className="mt-7 border-t border-[var(--rule)] text-[16px]">
                {[["Breed", cap(pet.breed || pet.species)], ["Age", `${pet.age} yrs`], ["Favourite park", pet.area || "The nearest patch of grass"]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-6 py-3 border-b border-[var(--rule)]"><dt className="text-[var(--ink-2)]">{k}</dt><dd className="text-right">{v}</dd></div>
                ))}
              </dl>
              <div className="mt-8 flex flex-wrap gap-3 btn-level btn-stack max-[479px]:!items-start">
                <button type="button" data-testid="potd-sniff-btn" className="btn btn-red" onClick={() => nav(`/pet/${pet.id}`)}>sniff {pet.name}</button>
                <button type="button" data-testid="potd-share-btn" className="btn" onClick={() => setShare(true)}>share card</button>
              </div>
            </>
          )}
        </div>
      </div>
      <ShareDialog card={share && pet ? cardFor.potd(pet) : null} open={share} onClose={() => setShare(false)} name="sniffr-pet-of-the-day" />
    </section>
  );
};

const AtThePark = () => {
  const [pets, setPets] = useState(null);
  useEffect(() => { http.get("/deck", { params: { device_id: deviceId(), ...packParam() } }).then((r) => setPets(r.data.slice(0, 3))).catch(() => setPets([])); }, []);
  const Item = ({ p, size }) => (
    <Link to={`/pet/${p.id}`} data-testid={`park-pet-${p.id}`} className="flex flex-col-reverse items-start gap-3 min-w-0 max-w-full"><PetFrame pet={p} size={size} /><span className="caption !text-[var(--ink)]">{line(p)}</span></Link>
  );
  return (
    <section data-testid="home-park" className="relative overflow-hidden" style={{ backgroundColor: "var(--sage)" }}>
      <img src="/art/park-strip.png" alt="" data-testid="park-strip" className="absolute left-0 bottom-0 w-full h-auto pointer-events-none select-none" />
      <div className="wrap relative z-[1] grid md:grid-cols-12 gap-10 md:gap-8 items-center pt-16 md:pt-28" style={{ paddingBottom: "12.5vw" }}>
        <div className="md:col-span-5">
          <p className="kicker">Near you</p>
          <h2 className="t-h2 mt-4">Who's at the <em>park</em> this week</h2>
          <p className="t-body mt-5">Real pets, a short walk away. Sniff the ones you like and see who sniffs back.</p>
          <Link to="/swipe" data-testid="home-see-near-btn" className="btn btn-red mt-8">see who's near you</Link>
        </div>
        <div className="md:col-span-7 flex flex-wrap md:flex-nowrap gap-8 items-end md:justify-end">
          {!pets ? <Loading /> : pets[0] && <><Item p={pets[0]} size="lg" /><div className="grid grid-cols-2 md:grid-cols-1 gap-6 md:gap-8 w-full md:w-auto">{pets.slice(1).map((p) => <Item key={p.id} p={p} size="md" />)}</div></>}
        </div>
      </div>
    </section>
  );
};

const STEPS = [["01", "prop-bone", "Make your pet's profile"], ["02", "prop-ball", "Sniff the pets you like, a mutual sniff opens the chat"], ["03", "prop-leash", "Plan a real playdate at a park nearby"]];
const How = () => (
  <section id="how-it-works" data-testid="home-how" className="pat-pawlines border-t border-b border-[var(--rule)] py-16 md:py-24">
    <div className="wrap">
      <div className="panel grain !bg-[var(--paper)] p-8 md:p-14">
        <p className="kicker">How sniffr works</p>
        <div className="mt-8 grid md:grid-cols-3">
          {STEPS.map(([n, art, text], i) => (
            <div key={n} className={`py-6 md:py-0 md:px-10 ${i ? "border-t md:border-t-0 md:border-l border-[var(--rule)]" : "md:pl-0"}`}>
              <img src={`/art/${art}.png`} alt="" className="h-16 w-auto object-contain" />
              <div className="f-display text-[64px] leading-none text-[var(--paw)] mt-5">{n}</div>
              <p className="t-h3 mt-3">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  </section>
);

const JarAndBook = () => {
  const h = getHooks();
  return (
    <section data-testid="home-jar" className="section relative overflow-hidden" style={{ backgroundColor: "#F4F1EA" }}>
      <LazyBg src="/art/pattern-golden-autumn.webp" size="600px 600px" testId="jar-autumn" />
      <div className="wrap relative z-[1]"><div data-testid="jar-panel" className="paper-panel p-6 md:p-12 grid md:grid-cols-12 gap-12 md:gap-8 items-center">
        <div className="md:col-span-4 flex items-center gap-6">
          <JarArt treats={h.treats} size={220} />
          <p className="f-display text-[24px] leading-[1.15] max-w-[220px]">One treat for every day you come back. Don't let the jar go empty.</p>
        </div>
        <div className="md:col-span-8">
          <p className="kicker">Sticker book</p>
          <h2 className="t-h2 mt-4">Collect <em>stickers</em> for your pet</h2>
          <div data-testid="home-badges" className="mt-8 grid grid-cols-4 md:grid-cols-8 gap-4">
            {BADGES.map(([k, name]) => <div key={k} className="flex flex-col items-center gap-2 text-center"><img src={`/art/badge-${k}.png`} alt="" className="w-full max-w-[96px]" /><span className="caption !text-[16px]">{name}</span></div>)}
          </div>
        </div>
      </div></div>
    </section>
  );
};

const Countries = () => {
  const [rows, setRows] = useState(null);
  useEffect(() => { http.get("/world/leaderboard").then((r) => setRows(r.data.countries.slice(0, 5))).catch(() => setRows([])); }, []);
  return (
    <section data-testid="home-countries" className="py-24 md:py-28" style={{ background: "var(--park)", color: "var(--paper)" }}>
      <div className="wrap grid md:grid-cols-12 gap-10 md:gap-8">
        <div className="md:col-span-5 md:sticky md:top-[120px] md:self-start">
          <p className="kicker">World</p>
          <h2 className="t-h2 mt-4 !text-[var(--paper)]">The cutest <em>countries</em> this week</h2>
          <Link to="/world" data-testid="home-spin-globe-btn" className="btn mt-8">spin the globe</Link>
        </div>
        <ol className="md:col-span-7 border-t border-[rgba(246,240,228,.2)]">
          {(rows || []).map((c, i) => (
            <li key={c.cc} data-testid={`home-country-${c.cc}`} className="flex items-center gap-5 py-4 border-b border-[rgba(246,240,228,.2)]">
              <span className="f-display text-[56px] leading-none w-12">{i + 1}</span>
              <span className="flex-1"><span className="t-h3 !text-[var(--paper)] block">{NAMES[c.cc] || c.name || c.cc}</span><span className="text-[16px] opacity-80">{c.score} paws · {c.ratings} ratings</span></span>
              {c.top?.[0] && <PetFrame pet={c.top[0]} size="sm" />}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export const HomeSections = () => (
  <div data-testid="landing-below" className="relative"><PetOfDay /><AtThePark /><How /><JarAndBook /><Countries /></div>
);
