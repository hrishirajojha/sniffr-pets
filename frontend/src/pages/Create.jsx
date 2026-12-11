import { ArrowLeft, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "@/lib/toast";
import Frame from "../components/Frame";
import { KraftCard } from "../components/Patterns";
import { Ledge } from "../components/Backs";
import { PetFrame, THEMES } from "../components/PetFrame";
import { StepProgress, Tag, Peek } from "../components/Kit";
import { ShareDialog, cardFor } from "../components/share/StoryCard";
import { http, deviceId, setActivePet, errMsg, imgSrc, isDemo } from "../lib/api";
import { useSignedIn } from "../lib/session";
import { getArea } from "../lib/theme";
import { ping } from "../lib/hooks";
import { PhotoAdjust, Finding } from "../components/PhotoAdjust";
import { autoCrop, loadModel } from "../lib/crop";

const QUIRKS = { dog: ["zoomies at 9pm", "steals socks", "scared of the vacuum", "professional napper"], cat: ["knocks things off tables", "3am zoomies", "sits in boxes", "judges you silently"],
  other: ["professional napper", "snack goblin", "secretly a menace", "loves cuddles"] };
const NEED = ["Add a photo to go on.", "", "", "A name, species and age are needed to go on.", "Pick at least one quirk to go on.", ""];
const TITLES = [["First, the ", "photo"], ["Get the ", "good", " side"], ["Pick a ", "frame"], ["The ", "basics"], ["The ", "quirks"], ["Ta-", "da"]];
const DRAFT = "sniffr_draft";
const draft = () => { try { return JSON.parse(localStorage.getItem(DRAFT) || "null") || {}; } catch { return {}; } };
const Label = ({ children, text }) => <label className="block"><span className="kicker !text-[var(--ink-2)] block mb-1.5">{text}</span>{children}</label>;

export default function Create() {
  const nav = useNavigate();
  const file = useRef(null);
  const d0 = useRef(draft()).current;
  const { loaded, signedIn } = useSignedIn();
  // sign in comes first; whatever was typed stays in this browser and is restored afterwards
  useEffect(() => { if (loaded && !signedIn && !isDemo()) nav("/sign-in?next=/create", { replace: true }); }, [loaded, signedIn, nav]);
  const [step, setStep] = useState(d0.step || 0);
  const [photo, setPhoto] = useState(d0.photo || null);
  const [auto, setAuto] = useState(d0.auto || null);
  const [crop, setCrop] = useState(d0.crop || null);
  const job = useRef(0);
  useEffect(() => { loadModel().catch(() => {}); }, []);
  const [frame, setFrame] = useState(() => d0.frame || 1 + Math.floor(Math.random() * 9));
  const [f, setF] = useState(d0.f || { name: "", species: "dog", breed: "", age: "", area: getArea()?.area || "" });
  const [quirks, setQuirks] = useState(d0.quirks || []);
  const [custom, setCustom] = useState("");
  const [motto, setMotto] = useState(d0.motto || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [card, setCard] = useState(false);
  useEffect(() => {
    if (saved) { localStorage.removeItem(DRAFT); return; }
    const p = photo?.url ? { preview: imgSrc(photo.url), url: photo.url, upload_id: photo.upload_id } : null;
    localStorage.setItem(DRAFT, JSON.stringify({ step: p ? step : 0, photo: p, auto: p && auto, crop: p && crop, frame, f, quirks, motto }));
  }, [step, photo, auto, crop, frame, f, quirks, motto, saved]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const pick = async (fl) => {
    if (!fl) return;
    const blob = URL.createObjectURL(fl);
    const id = ++job.current;
    setPhoto({ preview: blob, uploading: true }); setAuto(null); setCrop(null);
    autoCrop(blob).then((a) => { if (job.current === id) { setAuto(a); setCrop(a); } });
    try {
      const fd = new FormData(); fd.append("file", fl);
      const { data } = await http.post("/upload", fd, { timeout: 60000 });
      setPhoto({ preview: imgSrc(data.photo_url), url: data.photo_url, upload_id: data.upload_id });
    } catch (e) { setPhoto(null); toast(errMsg(e, "That photo didn't upload. Try another one.")); }
  };
  const has = (q) => quirks.some((x) => x.toLowerCase() === q.toLowerCase());
  const toggle = (q) => { if (has(q)) return setQuirks(quirks.filter((x) => x.toLowerCase() !== q.toLowerCase())); if (quirks.length >= 3) return toast("Three quirks max. Tap a picked one to swap it."); setQuirks([...quirks, q]); };
  const addCustom = () => { const q = custom.trim().slice(0, 40); if (!q) return; if (has(q)) return toast("That quirk is already picked."); if (quirks.length >= 3) return toast("Three quirks max."); setQuirks([...quirks, q]); setCustom(""); };
  const ok = [!!photo?.url, !!crop, true, f.name.trim() && f.age !== "" && Number(f.age) >= 0, true, true][step];
  const pet = { id: saved?.id || "new", name: f.name || "Your pet", photo_url: photo?.url, crop, frame, traits: quirks, motto, bio: motto };

  const save = async () => {
    if (saved) return saved;
    setSaving(true);
    try {
      const a = getArea();
      const { data } = await http.post("/pets", { device_id: deviceId(), name: f.name.trim(), species: f.species, breed: f.breed.trim(), age: Number(f.age), traits: quirks, motto: motto.trim(), frame, crop,
        photo_url: photo.url, upload_id: photo.upload_id, area: f.area.trim() || undefined, ...(a ? { lat: a.lat, lon: a.lon, country: a.country } : {}) });
      setActivePet({ id: data.id, name: data.name, photo_url: data.photo_url, species: data.species, frame: data.frame, crop: data.crop });
      setSaved(data); ping("profile");
      return data;
    } catch (e) { toast(errMsg(e)); return null; } finally { setSaving(false); }
  };

  return (
    <Frame wide>
      <div data-testid="profile-creator-container" className="mx-auto w-full max-w-[720px] px-4 py-10 md:py-16">
        <div className="relative"><Ledge art="ledge-dog-lying" e={0.68} className="kraft-ledge" />
        <KraftCard testId="create-card">
          <StepProgress step={step + 1} />
          <p className="kicker text-center mt-6">Step {step + 1} of 6</p>
          <h1 data-testid="create-step-title" className="t-h2 text-center mt-3">{TITLES[step][0]}<em>{TITLES[step][1]}</em>{TITLES[step][2]}</h1>
          <div className="mt-8">
            {step === 0 && (
              <div className="flex flex-col md:flex-row items-center gap-6">
                <button type="button" data-testid="photo-drop-zone" onClick={() => file.current.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
                  className="flex-1 w-full min-h-[260px] rounded-[6px] border-2 border-dashed border-[var(--ink-2)] bg-transparent cursor-pointer flex flex-col items-center justify-center gap-2 p-6 text-center">
                  {photo ? <img src={photo.preview} alt="your pet" className="max-h-[240px] rounded-[4px] object-contain" style={{ opacity: photo.uploading ? 0.5 : 1 }} />
                    : <><span className="t-h3">Drop your floof here</span><span className="text-[16px] text-[var(--ink-2)]">or tap to pick a photo</span></>}
                  {photo && (photo.uploading || !crop) && <span data-testid="finding-angle-inline" className="flex items-center gap-2 text-[16px] text-[var(--ink-2)]"><img src="/art/prop-ball.png" alt="" className="w-6 h-6 object-contain" />finding the cutest angle…</span>}
                </button>
                <img src="/art/critter-golden-sitting.png" alt="" className="w-[150px] object-contain" />
                <input ref={file} data-testid="photo-file-input" type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files[0])} />
              </div>
            )}
            {step === 1 && (crop ? <PhotoAdjust src={photo.preview} crop={crop} auto={auto} onChange={setCrop} /> : <Finding />)}
            {step === 2 && (
              <div data-testid="frame-grid" className="grid grid-cols-3 gap-3 md:gap-5 justify-items-center">
                {THEMES.map((t, i) => (
                  <button key={t.key} type="button" data-testid={`frame-option-${t.key}`} aria-pressed={frame === i + 1} aria-label={t.name} onClick={() => setFrame(i + 1)}
                    className="relative p-1.5 bg-transparent cursor-pointer rounded-[8px] border-0 w-full max-w-[190px]" style={{ outline: frame === i + 1 ? "3px solid var(--paw)" : "none" }}>
                    <PetFrame photo={photo?.preview} crop={crop} theme={i + 1} size="md" style={{ "--pf-w": "100%" }} />
                    {frame === i + 1 && <img src="/art/prop-paw-stamp.png" alt="" className="absolute -right-2 -top-2 w-8 h-8 z-[3]" />}
                  </button>
                ))}
              </div>
            )}
            {step === 3 && (
              <div className="grid md:grid-cols-2 gap-5">
                <Label text="Name"><input data-testid="input-name" className="field" value={f.name} onChange={set("name")} maxLength={40} placeholder="Biscuit" /></Label>
                <div><span className="kicker !text-[var(--ink-2)] block mb-1.5">Species</span>
                  <div className="flex gap-2">{["dog", "cat", "other"].map((s) => <Tag key={s} on={f.species === s} data-testid={`species-${s}`} onClick={() => setF((x) => ({ ...x, species: s }))}>{s}</Tag>)}</div></div>
                <Label text="Breed"><input data-testid="input-breed" className="field" value={f.breed} onChange={set("breed")} maxLength={60} placeholder="Indie, golden retriever…" /></Label>
                <Label text="Age (years)"><input data-testid="input-age" className="field" type="number" min="0" max="40" step="0.5" value={f.age} onChange={set("age")} placeholder="3" /></Label>
                <div className="md:col-span-2"><Label text="Area (rough, about 1 km)"><input data-testid="input-area" className="field" value={f.area} onChange={set("area")} maxLength={80} placeholder="Indiranagar" /></Label></div>
              </div>
            )}
            {step === 4 && (
              <div>
                <p className="t-body">Pick up to 3. {quirks.length}/3 picked.</p>
                <div data-testid="quirk-tags" className="mt-4 flex flex-wrap gap-3">
                  {(QUIRKS[f.species] || QUIRKS.other).map((q) => <Tag key={q} on={has(q)} data-testid={`quirk-${q.replace(/[^a-z0-9]+/gi, "-")}`} onClick={() => toggle(q)}>{q}</Tag>)}
                  {quirks.filter((q) => !(QUIRKS[f.species] || QUIRKS.other).some((x) => x.toLowerCase() === q.toLowerCase())).map((q, i) => <Tag key={q} on data-testid={`picked-quirk-${i}`} aria-label={`remove ${q}`} onClick={() => setQuirks(quirks.filter((x) => x !== q))}>{q}</Tag>)}
                </div>
                <div className="mt-5 flex gap-3"><input data-testid="input-custom-quirk" className="field" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustom()} maxLength={40} placeholder="Add your own quirk" />
                  <button type="button" data-testid="add-quirk-btn" className="btn-text shrink-0 self-center" onClick={addCustom}><Plus size={14} />add</button></div>
                <div className="mt-6"><Label text="One-line motto"><input data-testid="input-motto" className="field" value={motto} onChange={(e) => setMotto(e.target.value)} maxLength={80} placeholder="zoomies at 9pm sharp" /></Label></div>
              </div>
            )}
            {step === 5 && (
              <div className="flex flex-col items-center">
                <PetFrame pet={pet} photo={photo?.preview} theme={frame} size="xl" testId="create-preview-frame" />
                <p className="caption mt-5">{[f.name, f.breed || f.species, f.area].filter(Boolean).join(" · ")}</p>
                <div className="mt-7 flex flex-wrap justify-center gap-3">
                  <button type="button" data-testid="save-profile-btn" disabled={saving} className="btn btn-red btn-lg" onClick={async () => { const d = await save(); if (d) nav(`/pet/${d.id}`); }}><Peek pet="golden" />{saving ? "fetching…" : "save profile"}</button>
                  <button type="button" data-testid="make-card-btn" disabled={saving} className="btn" onClick={async () => { if (await save()) setCard(true); }}>make my card</button>
                </div>
              </div>
            )}
          </div>
          <div className="mt-10 flex items-center justify-between">
            {step > 0 ? <button type="button" data-testid="create-back-btn" className="btn-text" onClick={() => setStep(step - 1)}><ArrowLeft size={14} />back</button> : <span />}
            {step < 5 && (ok ? <button type="button" data-testid="create-next-btn" className="btn btn-red btn-lg" onClick={() => setStep(step + 1)}><Peek pet="golden" />next</button> : <p data-testid="create-next-hint" className="caption">{NEED[step] || "One more thing before the next step."}</p>)}
          </div>
        </KraftCard></div>
      </div>
      <div data-testid="create-critters" aria-hidden="true" className="relative z-[1] mt-10 h-[104px] md:h-[118px] overflow-hidden flex items-start justify-around px-2 pointer-events-none">
        {["critter-dachshund-peek", "critter-tabby-cat-sitting", "critter-corgi-lying", "critter-bunny-sitting", "critter-poodle-sitting"].map((c) => <img key={c} src={`/art/${c}.png`} alt="" className="h-[120px] md:h-[150px] w-auto max-w-[19%] object-contain object-top" />)}
      </div>
      <ShareDialog card={card ? cardFor.pet({ ...pet, name: f.name }) : null} open={card} onClose={() => setCard(false)} name="sniffr-meet-my-pet" />
    </Frame>
  );
}
