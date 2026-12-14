import { ArrowLeft, Plus, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "@/lib/toast";
import Frame, { useWidth } from "../components/Frame";
import { KraftCard } from "../components/Patterns";
import { Ledge } from "../components/Backs";
import { PetFrame, THEMES } from "../components/PetFrame";
import { thumbSrc } from "../lib/api";
import { StepProgress, Tag, Peek } from "../components/Kit";
import { ShareDialog, cardFor } from "../components/share/StoryCard";
import { http, deviceId, setActivePet, errMsg, imgSrc, isDemo } from "../lib/api";
import { useSignedIn } from "../lib/session";
import { getArea } from "../lib/theme";
import { ping } from "../lib/hooks";
import { PhotoAdjust, Finding } from "../components/PhotoAdjust";
import { autoCrop, loadModel, DEFAULT_CROP } from "../lib/crop";
import { shrinkPhoto, checkPhoto, PhotoError } from "../lib/photo";

const QUIRKS = { dog: ["zoomies at 9pm", "steals socks", "scared of the vacuum", "professional napper"], cat: ["knocks things off tables", "3am zoomies", "sits in boxes", "judges you silently"],
  other: ["professional napper", "snack goblin", "secretly a menace", "loves cuddles"] };
const TITLES = [["First, the ", "photo"], ["Get the ", "good", " side"], ["Pick a ", "frame"], ["The ", "basics"], ["The ", "quirks"], ["Ta-", "da"]];
const DRAFT = "sniffr_draft";
const draft = () => { try { return JSON.parse(localStorage.getItem(DRAFT) || "null") || {}; } catch { return {}; } };
const Label = ({ children, text }) => <label className="block"><span className="kicker !text-[var(--ink-2)] block mb-1.5">{text}</span>{children}</label>;
// each example photo shows its tip: a sharp close face, a bright outdoor shot, a pet filling the frame
const TIPS = [
  ["face clearly visible", "https://images.unsplash.com/photo-1759649210449-ae17c011e6b4?w=800&q=80&auto=format&fit=crop", {"focalX": 0.4306, "focalY": 0.3091, "zoom": 1, "rotation": 0}],
  ["good daylight", "https://images.pexels.com/photos/20053923/pexels-photo-20053923.jpeg?auto=compress&cs=tinysrgb&w=800", {"focalX": 0.4638, "focalY": 0.4117, "zoom": 1, "rotation": 0}],
  ["not too far away", "https://images.pexels.com/photos/17437047/pexels-photo-17437047.jpeg?auto=compress&cs=tinysrgb&w=800", {"focalX": 0.4847, "focalY": 0.3439, "zoom": 1, "rotation": 0}],
];
const PhotoTips = () => {
  return (
    <div data-testid="photo-tips" className="mt-[2.4vh]">
      <p className="kicker">What makes a great photo</p>
      <ul className="mt-[1.4vh] grid grid-cols-3 gap-4 max-w-[520px]">
        {TIPS.map(([t, photo, crop], i) => (
          <li key={t} data-testid={`photo-tip-${i}`} className="flex flex-col items-start gap-[1vh] min-w-0">
            <PetFrame photo={thumbSrc(photo)} crop={crop} theme={[2, 5, 8][i]} size="sm" style={{ "--pf-w": "clamp(64px, 12vh, 120px)" }} />
            <span className="f-display text-[clamp(17px,2.5vh,22px)] leading-tight flex items-start gap-1.5">{t}<Check size={18} strokeWidth={3} color="#5E8A4F" aria-label="yes" className="shrink-0 mt-[3px]" /></span>
          </li>
        ))}
      </ul>
    </div>
  );
};
const Err = ({ k, errs }) => (errs[k] ? <p role="alert" data-testid={`error-${k}`} className="field-err">{errs[k]}</p> : null);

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
  const [errs, setErrs] = useState({});
  const detected = useRef(getArea()?.area || "").current;
  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setErrs((x) => ({ ...x, [k]: undefined })); };
  useEffect(() => { setErrs({}); }, [step, photo, crop]);
  // next never greys out: it says what is missing under the field and puts the cursor there
  const next = () => {
    const e = {};
    if (step === 0 && !photo?.preview) e.photo = photo ? "One moment, opening your photo" : "Your pet needs a photo first";
    if (step === 1 && !crop) e.photo = "Still finding the cutest angle. One moment";
    if (step === 3) { if (!f.name.trim()) e.name = "Your pet needs a name"; if (f.age === "" || !(Number(f.age) >= 0)) e.age = "Your pet needs an age"; }
    const k = Object.keys(e)[0];
    if (!k) return setStep(step + 1);
    setErrs(e);
    document.querySelector(`[data-testid="${k === "photo" ? "photo-drop-zone" : `input-${k}`}"]`)?.focus();
  };

  // the photo shows at once from the device; a shrunk copy uploads in the background (one automatic retry)
  const sent = useRef(null), small = useRef(null), touched = useRef(false);
  const send = (id) => {
    const go = async (tries) => {
      try {
        const fd = new FormData(); fd.append("file", small.current, `pet.${small.current.type === "image/webp" ? "webp" : "jpg"}`);
        const { data } = await http.post("/upload", fd, { timeout: 60000, onUploadProgress: (e) => { if (job.current === id && e.total) setPhoto((p) => p && ({ ...p, progress: Math.min(0.97, e.loaded / e.total) })); } });
        if (job.current === id) setPhoto((p) => p && ({ ...p, url: data.photo_url, upload_id: data.upload_id, uploading: false, failed: false, progress: 1 }));
        return data;
      } catch (e) {
        if (tries > 0 && e?.response?.status !== 422 && e?.response?.status !== 400) return go(tries - 1);
        if (job.current !== id) return null;
        if (e?.response?.status === 422 || e?.response?.status === 400) { setPhoto(null); toast(errMsg(e, "That photo didn't upload. Try another one.")); } else setPhoto((p) => p && ({ ...p, uploading: false, failed: true, progress: 0 }));
        return null;
      }
    };
    setPhoto((p) => p && ({ ...p, uploading: true, failed: false, progress: 0.03 }));
    sent.current = go(1);
    return sent.current;
  };
  const pick = async (fl) => {
    if (!fl) return;
    const id = ++job.current;
    try { checkPhoto(fl); } catch (e) { return toast(e.message); }
    const heic = /hei[cf]/i.test(fl.type) || /\.hei[cf]$/i.test(fl.name || "");
    // a sensible crop straight away; the face finder refines it unless the owner has already moved the photo
    touched.current = false; setAuto(null); setCrop({ ...DEFAULT_CROP });
    setPhoto({ preview: heic ? null : URL.createObjectURL(fl), uploading: true, progress: 0.03 });
    try {
      const { blob } = await shrinkPhoto(fl);
      if (job.current !== id) return;
      small.current = blob;
      // from here on everything works on the small copy: the face finder, the crop step and the upload
      const u = URL.createObjectURL(blob);
      setPhoto((p) => p && ({ ...p, preview: u }));
      autoCrop(u).then((c) => { if (job.current === id) { setAuto(c); if (!touched.current) setCrop(c); } });
      send(id);
    } catch (e) { if (job.current === id) { setPhoto(null); toast(e instanceof PhotoError ? e.message : "this photo type didn't work, try a JPG or screenshot"); } }
  };
  const bar = photo && (photo.uploading || saving) && !photo.url && <span data-testid="upload-progress" role="progressbar" aria-label="uploading photo" aria-valuenow={Math.round((photo.progress || 0) * 100)} className="upload-bar"><i style={{ width: `${Math.round((photo.progress || 0) * 100)}%` }} /></span>;
  const has = (q) => quirks.some((x) => x.toLowerCase() === q.toLowerCase());
  const toggle = (q) => { if (has(q)) return setQuirks(quirks.filter((x) => x.toLowerCase() !== q.toLowerCase())); if (quirks.length >= 3) return toast("Three quirks max. Tap a picked one to swap it."); setQuirks([...quirks, q]); };
  const addCustom = () => { const q = custom.trim().slice(0, 40); if (!q) return; if (has(q)) return toast("That quirk is already picked."); if (quirks.length >= 3) return toast("Three quirks max."); setQuirks([...quirks, q]); setCustom(""); };
  const pet = { id: saved?.id || "new", name: f.name || "Your pet", photo_url: photo?.url, crop, frame, traits: quirks, motto, bio: motto };

  const save = async () => {
    if (saved) return saved;
    setSaving(true);
    try {
      // only the very last step waits for the background upload
      const up = photo.url ? photo : await (photo.failed ? send(job.current) : sent.current);
      if (!up) { toast("The photo didn't upload. Tap retry on step 1, or try again."); return null; }
      const ph = { url: up.url || up.photo_url, upload_id: up.upload_id };
      const a = getArea();
      const { data } = await http.post("/pets", { device_id: deviceId(), name: f.name.trim(), species: f.species, breed: f.breed.trim(), age: Number(f.age), traits: quirks, motto: motto.trim(), frame, crop,
        photo_url: ph.url, upload_id: ph.upload_id, area: f.area.trim() || undefined, ...(a ? { lat: a.lat, lon: a.lon, country: a.country } : {}) });
      setActivePet({ id: data.id, name: data.name, photo_url: data.photo_url, species: data.species, frame: data.frame, crop: data.crop });
      setSaved(data); ping("profile");
      return data;
    } catch (e) { toast(errMsg(e)); return null; } finally { setSaving(false); }
  };

  const desk = useWidth() >= 1024;
  const line = [f.name, f.breed || f.species, f.area].filter(Boolean).join(" · ");
  const live = <PetFrame pet={pet} photo={photo?.preview} theme={frame} size="xl" testId={step === 5 ? "create-preview-frame" : "create-live-frame"} style={{ "--pf-w": desk ? "min(92cqw, calc(100cqh * 0.76))" : "min(100%, 30vh)" }} />;
  const visual = (
    <>
      {step === 0 && (
        <>
          <button type="button" data-testid="photo-drop-zone" onClick={() => file.current.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
            className="relative overflow-hidden w-full min-h-[200px] lg:h-full rounded-[6px] border-2 border-dashed border-[var(--ink-2)] bg-transparent cursor-pointer flex flex-col items-center justify-center gap-2 p-6 text-center">
            {photo?.preview ? <img data-testid="photo-preview" src={photo.preview} alt="your pet" className="max-h-[200px] lg:max-h-[70%] rounded-[4px] object-contain" />
              : <><span className="t-h3">Drop your floof here</span><span className="text-[16px] text-[var(--ink-2)]">or tap to pick a photo</span></>}
            {photo && !auto && !touched.current && <span data-testid="finding-angle-inline" className="flex items-center gap-2 text-[16px] text-[var(--ink-2)]"><img src="/art/prop-ball.png" alt="" className="w-6 h-6 object-contain" />finding the cutest angle…</span>}
            {bar}
          </button>
          {photo?.failed && <button type="button" data-testid="upload-retry-btn" className="btn-text mt-2" onClick={() => send(job.current)}>retry</button>}
          <img src="/art/critter-golden-sitting.png" alt="" className="hidden lg:block absolute right-1 bottom-1 w-[20%] max-h-[32%] object-contain pointer-events-none" />
          <input ref={file} data-testid="photo-file-input" type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files[0])} />
        </>
      )}
      {step === 1 && (crop ? <PhotoAdjust src={photo.preview} crop={crop} auto={auto} onChange={(c) => { touched.current = true; setCrop(c); }} w={desk ? "min(92cqw, calc((100cqh - 132px) * 0.76))" : undefined} /> : <Finding />)}
      {step === 2 && (
        <div data-testid="frame-grid" className="grid grid-cols-3 gap-3 lg:gap-[1.2cqh] justify-items-center w-full lg:w-auto">
          {THEMES.map((t, i) => (
            <button key={t.key} type="button" data-testid={`frame-option-${t.key}`} aria-pressed={frame === i + 1} aria-label={t.name} onClick={() => setFrame(i + 1)}
              className="relative p-1.5 lg:p-1 bg-transparent cursor-pointer rounded-[8px] border-0 w-full max-w-[190px] lg:w-auto lg:max-w-none" style={{ outline: frame === i + 1 ? "3px solid var(--paw)" : "none" }}>
              <PetFrame photo={photo?.preview} crop={crop} theme={i + 1} size="md" style={{ "--pf-w": desk ? "min(29cqw, calc((100cqh - 5cqh - 30px) / 3 * 0.78))" : "100%" }} />
              {frame === i + 1 && <img src="/art/prop-paw-stamp.png" alt="" className="absolute -right-2 -top-2 w-8 h-8 z-[3]" />}
            </button>
          ))}
        </div>
      )}
      {step >= 3 && live}
      {step === 5 && bar && <span className="relative block w-full max-w-[420px] h-[4px] mt-2">{bar}</span>}
    </>
  );
  const HINTS = ["A clear, bright photo of their face works best. You can move and zoom it on the next step.", "Drag the photo to move it. Scroll or pinch to zoom. The face goes in the middle.", `Nine notepad pages. Picked: ${THEMES[frame - 1].name}. You can change it any time.`];

  return (
    <Frame wide>
      <div data-testid="profile-creator-container" className="mx-auto w-full max-w-[1200px] px-4 lg:px-8 pt-14 pb-6 lg:pt-[max(18px,calc(6.5vh-24px))] lg:pb-3 lg:h-full">
        <div className="relative lg:h-full"><Ledge art="ledge-dog-lying" e={0.68} className="kraft-ledge" />
        <KraftCard testId="create-card" className="create-card lg:h-full">
          <div className="lg:h-full lg:grid lg:grid-cols-[45%_minmax(0,1fr)] lg:gap-10">
            {desk && <div data-testid="create-visual" className="relative min-h-0 h-full flex items-center justify-center" style={{ containerType: "size" }}>{visual}</div>}
            <div className="flex flex-col min-h-0 lg:h-full">
              <div className="flex items-center justify-center lg:justify-between gap-4 flex-wrap"><StepProgress step={step + 1} /><p className="kicker">Step {step + 1} of 6</p></div>
              <h1 data-testid="create-step-title" className="t-h2 create-title text-center lg:text-left mt-3 lg:mt-1 lg:leading-none">{TITLES[step][0]}<em>{TITLES[step][1]}</em>{TITLES[step][2]}</h1>
              <div className="mt-6 lg:mt-[1.6vh] lg:flex-1 lg:min-h-0 lg:overflow-y-auto hide-scroll">
                {!desk && (step < 3 || step === 5) && <div className="relative flex flex-col items-center mb-5">{visual}</div>}
                {step < 3 && desk && <p data-testid="create-step-hint" className="t-body">{HINTS[step]}</p>}
                {step < 3 && <Err k="photo" errs={errs} />}
                {step === 0 && desk && <PhotoTips />}
                {step === 3 && (
                  <div className="grid md:grid-cols-2 gap-x-5 gap-y-4">
                    <Label text="Name"><input data-testid="input-name" className="field" value={f.name} onChange={set("name")} maxLength={40} placeholder="e.g. Biscuit" aria-invalid={!!errs.name} /><Err k="name" errs={errs} /></Label>
                    <div><span className="kicker !text-[var(--ink-2)] block mb-1.5">Species</span>
                      <div className="flex gap-2">{["dog", "cat", "other"].map((sp) => <Tag key={sp} on={f.species === sp} data-testid={`species-${sp}`} onClick={() => setF((x) => ({ ...x, species: sp }))}>{sp}</Tag>)}</div></div>
                    <Label text="Breed"><input data-testid="input-breed" className="field" value={f.breed} onChange={set("breed")} maxLength={60} placeholder="e.g. indie, golden retriever" /></Label>
                    <Label text="Age (years)"><input data-testid="input-age" className="field" type="number" min="0" max="40" step="0.5" value={f.age} onChange={set("age")} placeholder="e.g. 3" aria-invalid={!!errs.age} /><Err k="age" errs={errs} /></Label>
                    <div className="md:col-span-2"><Label text="Area (rough, about 1 km)"><input data-testid="input-area" className="field" value={f.area} onChange={set("area")} maxLength={80} placeholder="e.g. Indiranagar" />{detected && f.area === detected && <p data-testid="area-detected-note" className="field-note">detected nearby · change if wrong</p>}</Label></div>
                  </div>
                )}
                {step === 4 && (
                  <div>
                    <p className="caption">Pick up to 3. {quirks.length}/3 picked.</p>
                    <div data-testid="quirk-tags" className="mt-3 lg:mt-2 flex flex-wrap gap-2.5 lg:gap-2">
                      {(QUIRKS[f.species] || QUIRKS.other).map((q) => <Tag key={q} on={has(q)} data-testid={`quirk-${q.replace(/[^a-z0-9]+/gi, "-")}`} onClick={() => toggle(q)}>{q}</Tag>)}
                      {quirks.filter((q) => !(QUIRKS[f.species] || QUIRKS.other).some((x) => x.toLowerCase() === q.toLowerCase())).map((q, i) => <Tag key={q} on data-testid={`picked-quirk-${i}`} aria-label={`remove ${q}`} onClick={() => setQuirks(quirks.filter((x) => x !== q))}>{q}</Tag>)}
                    </div>
                    <div className="lg:grid lg:grid-cols-2 lg:gap-5 lg:items-end"><div className="mt-4 lg:mt-[1.2vh] flex gap-3"><input data-testid="input-custom-quirk" className="field" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustom()} maxLength={40} placeholder="e.g. steals socks" aria-label="add your own quirk" />
                      <button type="button" data-testid="add-quirk-btn" className="btn-text shrink-0 self-center" onClick={addCustom}><Plus size={14} />add</button></div>
                    <div className="mt-4 lg:mt-[1.2vh]"><Label text="One-line motto"><input data-testid="input-motto" className="field" value={motto} onChange={(e) => setMotto(e.target.value)} maxLength={80} placeholder="e.g. zoomies at 9pm sharp" /></Label></div></div>
                  </div>
                )}
                {step === 5 && (
                  <div className="text-center lg:text-left">
                    {!desk && <button type="button" data-testid="create-back-btn-top" className="btn-text mb-4" onClick={() => setStep(4)}><ArrowLeft size={14} />back</button>}
                    <p data-testid="create-final-name" className="f-display text-[40px] lg:text-[clamp(36px,6vh,64px)] leading-none">{f.name}</p>
                    <p className="caption mt-2">{line}</p>
                    {motto && <p className="f-display italic text-[22px] leading-[1.25] mt-3">{motto}</p>}
                    <ul className="labels mt-4 flex flex-wrap justify-center lg:justify-start gap-2">{quirks.map((t) => <li key={t} className="tag">{t}</li>)}</ul>
                  </div>
                )}
              </div>
              <div data-testid="create-actions" className="create-bar btn-level shrink-0 mt-8 lg:mt-0 flex flex-wrap items-center justify-between gap-3">
                {step > 0 ? <button type="button" data-testid="create-back-btn" className={`btn-text ${step === 5 ? "max-lg:!hidden" : ""}`} onClick={() => setStep(step - 1)}><ArrowLeft size={14} />back</button> : <span />}
                {step < 5 && <button type="button" data-testid="create-next-btn" className="btn btn-red btn-lg peek-tight" onClick={next}><Peek pet="golden" />next</button>}
                {step === 5 && (
                  <div className="btn-level flex lg:flex-wrap items-center justify-end gap-3 max-lg:w-full">
                    <button type="button" data-testid="make-card-btn" disabled={saving} className="btn max-lg:flex-1 max-lg:!px-2 max-lg:!text-[16px]" onClick={async () => { if (await save()) setCard(true); }}>make my card</button>
                    <button type="button" data-testid="save-profile-btn" disabled={saving} className="btn btn-red btn-lg peek-tight max-lg:flex-1 max-lg:!px-2 max-lg:!text-[16px]" onClick={async () => { const d = await save(); if (d) nav(`/pet/${d.id}`); }}><Peek pet="golden" />{saving ? "fetching…" : "save profile"}</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </KraftCard></div>
      </div>
      <ShareDialog card={card ? cardFor.pet({ ...pet, name: f.name }) : null} open={card} onClose={() => setCard(false)} name="sniffr-meet-my-pet" />
    </Frame>
  );
}
