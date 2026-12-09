import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { http, imgSrc } from "../../lib/api";
import { WordmarkText } from "../Frame";
import { Heart } from "../Doodles";
import { ParkScene } from "./ParkScene";
import { ParkSim, layout, ROLE, MOBILE_IDS, youRole } from "./parkSim";

const OUTLINE = "drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff)";
const HINT = "sniffr_frisbee_thrown";

const useReduced = () => {
  const q = "(prefers-reduced-motion: reduce)";
  const [r, setR] = useState(() => window.matchMedia?.(q).matches || false);
  useEffect(() => { const m = window.matchMedia?.(q); const on = () => setR(m.matches); m?.addEventListener?.("change", on); return () => m?.removeEventListener?.("change", on); }, []);
  return r;
};

const Bubble = ({ pet, align, onEnter, onLeave }) => (
  <div role="dialog" aria-label={`${pet.name} says`} data-testid={`park-bubble-${pet.id}`} onPointerEnter={onEnter} onPointerLeave={onLeave}
    className={`park-bubble ${align}`}>
    <div className="f-display text-[16px] leading-tight">{pet.name}</div>
    <p className="text-[13px] font-bold leading-snug mt-0.5 text-[var(--text-muted)]">{(pet.bio || "").split("\n")[0]}</p>
    <Link to={`/pet/${pet.id}`} data-testid={`park-bubble-profile-${pet.id}`} className="inline-flex min-h-[36px] items-center text-[13px] font-black text-[var(--coral-ink)] underline underline-offset-4">see profile</Link>
  </div>
);

const ParkPet = ({ entry, sim, open, setOpen }) => {
  const { pet, role, you } = entry;
  const closeT = useRef(null);
  const show = () => { clearTimeout(closeT.current); const p = sim.current?.pos(pet.id); setOpen({ id: pet.id, align: !p ? "mid" : p.x < p.W * 0.22 ? "left" : p.x > p.W * 0.78 ? "right" : "mid" }); };
  const hide = () => { closeT.current = setTimeout(() => setOpen((o) => (o?.id === pet.id ? null : o)), 450); };
  useEffect(() => () => clearTimeout(closeT.current), []);
  const mouse = (e) => e.pointerType === "mouse";
  return (
    <div data-park-pet={pet.id} data-role={role} className="park-pet" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) hide(); }}>
      <span className="pp-shadow" />
      <button type="button" data-testid={`park-pet-${pet.id}`} aria-label={`${pet.name}${you ? " (your pet)" : ""}. press enter to say hi`} aria-expanded={open}
        className="pp-body" onContextMenu={(e) => e.preventDefault()}
        onPointerEnter={(e) => { if (mouse(e) && sim.current?.hover(pet.id, true)) show(); }}
        onPointerLeave={(e) => { if (mouse(e)) { sim.current?.hover(pet.id, false); hide(); } }}
        onPointerDown={(e) => sim.current?.petDown(pet.id, e)} onPointerMove={(e) => sim.current?.petMove(e)}
        onPointerCancel={() => sim.current?.petUp()}
        onPointerUp={(e) => { const dragged = sim.current?.petUp(); if (!dragged && !mouse(e)) (open ? setOpen(null) : show()); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open ? setOpen(null) : show(); } if (e.key === "Escape") setOpen(null); }}>
        <span className="pp-flip"><span className="pp-anim"><img src={imgSrc(pet.photo_url)} alt="" draggable={false} style={{ filter: OUTLINE }} /></span></span>
      </button>
      {NAP.has(role) && <span className="pp-zzz f-marker" aria-hidden="true">z z</span>}
      <span className="pp-say f-marker" aria-hidden="true" />
      {you && <span data-testid="park-you-tag" className="pp-you">you</span>}
      {open && <Bubble pet={pet} align={open} onEnter={() => clearTimeout(closeT.current)} onLeave={hide} />}
    </div>
  );
};
const NAP = new Set(["bench", "tree", "napper"]);

const BoopCard = ({ boop, names, me, onClose, L, minTop }) => {
  const left = Math.max(12, Math.min(L.W - 272, boop.x - 130));
  const top = Math.max(minTop, Math.min(L.H - 170, boop.y - 150));
  return (
    <div data-testid="park-boop-card" role="status" aria-live="polite" className="park-boop-card" style={{ left, top }}>
      <button data-testid="park-boop-close" onClick={onClose} aria-label="close" className="absolute right-1.5 top-1.5 w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-2)]"><X size={16} /></button>
      <div className="text-[12px] font-black text-[var(--text-muted)] pr-8 truncate">{names[0]} × {names[1]} booped noses</div>
      <div data-testid="park-boop-score" className="f-display text-[19px] leading-tight mt-1">
        {boop.data ? <>{boop.data.overall}% compatible.<br />zoomies sync {boop.data.zoomies_sync}</> : boop.err ? "they're shy. try again" : "sniffing…"}
      </div>
      <Link to={me ? "/swipe" : "/create"} data-testid="park-boop-report-link" className="inline-flex min-h-[40px] items-center text-[13px] font-black text-[var(--coral-ink)] underline underline-offset-4">get your own pet's report →</Link>
    </div>
  );
};

const Frisbee = ({ sim, reduced, frRef }) => (
  <>
    <button ref={frRef} type="button" data-testid="park-frisbee" aria-label={reduced ? "frisbee (resting)" : "throw the frisbee"} className="park-frisbee" disabled={reduced}
      onPointerDown={(e) => sim.current?.frDown(e)} onPointerMove={(e) => sim.current?.frMove(e)} onPointerUp={() => sim.current?.frUp()} onPointerCancel={() => sim.current?.frUp()}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sim.current?.keyThrow(); } }}>
      <svg viewBox="0 0 52 52" width="52" height="52" aria-hidden="true"><circle cx="26" cy="26" r="23" fill="#FF8A73" stroke="#fff" strokeWidth="4" /><circle cx="26" cy="26" r="13" fill="none" stroke="#E86F58" strokeWidth="3" /><circle cx="26" cy="26" r="5" fill="#FFE9A8" /></svg>
    </button>
    <span className="park-frisbee-shadow" aria-hidden="true" />
  </>
);

const Banner = ({ mobile }) => (
  <div className="park-bob relative inline-block">
    <svg className="park-kite" viewBox="0 0 120 150" aria-hidden="true" style={{ width: mobile ? 54 : 92, right: mobile ? -36 : -86, top: mobile ? -40 : -70 }}>
      <path d="M8 146C30 120 30 100 52 86" stroke="var(--text-muted)" strokeWidth="2" fill="none" strokeDasharray="4 4" />
      <path d="M86 4l30 38-30 44-30-44z" fill="#FF8A73" stroke="#fff" strokeWidth="4" strokeLinejoin="round" /><path d="M86 4v82M56 42h60" stroke="#fff" strokeWidth="2.5" />
      <path d="M86 86c-6 10 6 14 0 24s6 14 0 22" stroke="#FFE9A8" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
    <h1 data-testid="park-wordmark" className="park-banner" aria-label="sniffr">
      <WordmarkText className="f-hero" />
    </h1>
  </div>
);

export const PetPark = ({ me }) => {
  const nav = useNavigate();
  const copy = useRef(null), root = useRef(null), frRef = useRef(null), prints = useRef(null), sim = useRef(null);
  const reduced = useReduced();
  const [size, setSize] = useState(null);
  const [cast, setCast] = useState([]);
  const [open, setOpenS] = useState(null);
  const [boop, setBoop] = useState(null);
  const [hint, setHint] = useState(() => !localStorage.getItem(HINT));
  const mobile = (size?.W ?? window.innerWidth) < 768;
  const L = useMemo(() => size && layout(size.W, size.H, mobile), [size, mobile]);
  const setOpen = (v) => setOpenS((o) => { const n = typeof v === "function" ? v(o) : v; sim.current?.setOpen(n?.id); return n; });

  useEffect(() => { http.get("/park/cast").then((r) => setCast(r.data)).catch(() => setCast([])); }, []);
  const entries = useMemo(() => {
    const list = cast.filter((p) => !mobile || MOBILE_IDS.includes(p.id)).map((pet) => ({ pet, role: ROLE[pet.id] }));
    if (me?.photo_url && !list.some((e) => e.pet.id === me.id)) list.push({ pet: me, role: youRole(me.species), you: true });
    return list;
  }, [cast, mobile, me]);
  const byId = useMemo(() => Object.fromEntries(entries.map((e) => [e.pet.id, e.pet])), [entries]);

  useEffect(() => {
    const el = root.current, scroller = document.getElementById("frame-scroll");
    const measure = () => {
      const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const W = el.clientWidth, H = Math.round(Math.max(W < 768 ? 560 : 540, Math.min(1100, scroller.clientHeight - top)));
      setSize((s) => (s && s.W === W && s.H === H ? s : { W, H }));
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(scroller); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const s = new ParkSim({ root: root.current, frisbee: frRef.current, prints: prints.current, reduced, cb: {
      onThrow: () => { setHint(false); localStorage.setItem(HINT, "1"); },
      onDragStart: () => setOpen(null),
      onBoop: (a, b, x, y) => {
        const key = Date.now();
        setBoop({ a, b, x, y, key, data: null });
        http.get("/compat", { params: { a, b } }).then((r) => setBoop((o) => (o?.key === key ? { ...o, data: r.data } : o))).catch(() => setBoop((o) => (o?.key === key ? { ...o, err: true } : o)));
      },
    } });
    sim.current = s;
    let seen = true;
    const apply = () => s.setActive(seen && !document.hidden);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; apply(); }, { threshold: 0.02 });
    io.observe(root.current);
    document.addEventListener("visibilitychange", apply);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", apply); s.destroy(); sim.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  useEffect(() => { if (L && sim.current) { sim.current.setLayout(L); sim.current.sync(); } }, [L, entries, reduced]);
  useEffect(() => { window.__park = sim.current; });

  return (
    <section ref={root} data-testid="park-hero" data-reduced={reduced ? "true" : "false"} className="park-hero relative w-full overflow-hidden select-none"
      style={{ height: size?.H || "calc(100dvh - 140px)" }} onPointerMove={(e) => sim.current?.pointer(e)} onPointerDown={(e) => sim.current?.pointer(e)}>
      {L && <ParkScene L={L} />}
      {L && <div data-testid="park-grass" className="absolute left-0 right-0 bottom-0 z-[5]" style={{ top: L.gTop - 10 }} onPointerDown={(e) => sim.current?.grass(e)} />}
      <div ref={prints} className="absolute inset-0 z-[6] pointer-events-none text-[var(--park-print)]" aria-hidden="true" />
      <div className={`absolute inset-0 ${open ? "z-[50]" : "z-[10]"} pointer-events-none`} data-testid="park-pets" role="group" aria-label="pets in the park">
        {L && entries.map((e) => <ParkPet key={e.pet.id} entry={e} sim={sim} open={open?.id === e.pet.id ? open.align : false} setOpen={setOpen} />)}
        <Frisbee sim={sim} reduced={reduced} frRef={frRef} />
        {L && hint && !reduced && <span data-testid="park-frisbee-hint" className="park-hint f-marker" style={L.mobile ? { left: Math.min(L.frisbee.x - 40, L.W - 180), top: L.frisbee.y - 62 } : { left: L.frisbee.x + 34, top: L.frisbee.y - 46 }}>{L.mobile ? "throw the frisbee ↓" : "throw the frisbee ↙"}</span>}
        {boop && <span key={boop.key} data-testid="park-boop-heart" className="park-heart" style={{ left: boop.x - 22, top: boop.y - 30 }}><Heart size={44} filled className="text-[#FF8A73]" /></span>}
      </div>
      {boop && L && <BoopCard boop={boop} L={L} me={me} minTop={(copy.current?.offsetHeight || 0) + 8} names={[byId[boop.a]?.name, byId[boop.b]?.name]} onClose={() => setBoop(null)} />}
      <div ref={copy} className="park-copy absolute inset-x-0 top-0 z-[40] flex flex-col items-center text-center px-5 pointer-events-none"
        style={{ paddingTop: mobile ? 26 : Math.max(36, (size?.H || 700) * 0.08) }}>
        <Banner mobile={mobile} />
        <p data-testid="park-tagline" className="park-tag mt-3 lg:mt-4">swipe, match and plan playdates for your pet.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:gap-3 pointer-events-auto">
          <button data-testid="park-cta-create" onClick={() => nav("/create")} className="btn btn-red text-[15px] sm:text-[16px]">make my pet's profile</button>
          <button data-testid="park-cta-near" onClick={() => nav("/swipe")} className="btn btn-paper text-[15px] sm:text-[16px]">find pets near me</button>
        </div>
      </div>
    </section>
  );
};
