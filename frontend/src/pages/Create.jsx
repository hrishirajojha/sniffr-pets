import { motion, AnimatePresence } from "framer-motion";
import { getArea } from "../lib/theme";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Upload, Check } from "lucide-react";
import Frame, { Wordmark } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { Paw, Burst } from "../components/Doodles";
import { http, deviceId, setActivePet, errMsg, SPECIES, TRAITS, LOOKING } from "../lib/api";

const Step = ({ n, title, hint, children }) => (
  <motion.section key={n} data-testid={`create-step-${n}`} className="card-paper p-5 mt-5" initial={{ opacity: 0, scale: 0.85, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }}
    exit={{ opacity: 0, scale: 0.9, x: -40 }} transition={{ type: "spring", stiffness: 320, damping: 18 }}>
    <div className="flex items-baseline gap-2">
      <h2 className="f-display text-[26px]">{title}</h2>
      {hint && <span className="text-[12px] font-black text-[var(--text-muted)] ml-auto">{hint}</span>}
    </div>
    <div className="mt-4">{children}</div>
  </motion.section>
);

const PawTrail = ({ step }) => (
  <div data-testid="create-paw-trail" className="flex items-center justify-between mt-4 px-1" aria-label={`step ${step + 1} of 5`}>
    {[0, 1, 2, 3, 4].map((i) => (
      <motion.span key={i} animate={{ scale: i === step ? [1, 1.25, 1] : 1, rotate: i % 2 ? 12 : -12, y: i % 2 ? 4 : -4 }} transition={{ duration: 0.4 }}
        className={i <= step ? "text-[var(--accent)]" : "text-[var(--border)]"}><Paw size={30} /></motion.span>
    ))}
  </div>
);

const PhotoPicker = ({ photo, onFile, name }) => {
  const ref = useRef(null);
  return (
    <div className="flex flex-col items-center gap-3">
      <button type="button" data-testid="creator-photo-upload" onClick={() => ref.current.click()}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const fl = e.dataTransfer.files?.[0]; if (fl) onFile(fl); }}
        className="relative w-full h-[230px] rounded-[30px] border-[3px] border-dashed border-[var(--peach)] bg-[var(--bg)] flex items-center justify-center transition-transform hover:scale-[1.01] active:scale-[.98]">
        {photo ? (
          <div data-testid="creator-sticker-preview" className={`relative ${photo.uploading ? "opacity-60" : ""} ${photo.processing ? "shimmer rounded-[46%]" : ""}`}>
            <AnimatePresence mode="popLayout">
              <motion.div key={photo.cutout ? "cut" : "crop"} style={{ transformOrigin: "100% 0%" }}
                initial={photo.cutout ? { scale: 1.25, rotate: -14, y: -18, opacity: 0 } : false}
                animate={{ scale: 1, rotate: 0, y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 13 }}
                exit={{ rotate: 18, rotateX: 50, y: -26, x: 14, opacity: 0, transition: { duration: 0.35 } }}>
                <Sticker pet={{ name, photo_url: photo.url || photo.local, cutout: !!photo.cutout }} size={180} rotate={-4} bounce={!photo.cutout} />
              </motion.div>
            </AnimatePresence>
            {photo.cutout && <span data-testid="fresh-cut-note" className="absolute -top-3 -left-4 f-marker text-[20px] text-[var(--coral-ink)] -rotate-12 rise">fresh cut ✂</span>}
          </div>
        ) : (
          <div className="flex flex-col items-center text-[var(--text)]"><span className="w-16 h-16 rounded-full bg-[var(--peach)] flex items-center justify-center bob"><Upload size={28} /></span><span className="f-display text-[20px] mt-3">drop your floof here</span><span className="text-[12px] font-bold text-[var(--text-muted)]">or tap to pick a photo</span></div>
        )}
        {photo?.uploading && <Paw size={34} className="absolute pawhop text-[var(--coral-ink)]" />}
        {photo?.processing && <span data-testid="creator-cutout-pending" className="absolute bottom-3 right-3 text-[11px] font-black bg-[var(--butter)] rounded-full px-3 py-1 rotate-[-6deg] shadow-soft">sparkling…</span>}
      </button>
      <input ref={ref} data-testid="creator-photo-input" type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
      <p className="f-marker text-[19px] leading-snug text-center text-[var(--text-muted)]">
        {!photo && "a clear photo works best. we'll turn it into a sticker."}
        {photo?.uploading && "uploading…"}
        {photo?.processing && "sticker ready. keep going, the ai cutout swaps in by itself."}
        {photo && !photo.uploading && !photo.processing && (photo.cutout ? "fresh die-cut sticker. very cute." : "sticker ready.")}
      </p>
    </div>
  );
};

export default function Create() {
  const nav = useNavigate();
  const [photo, setPhoto] = useState(null);
  const [f, setF] = useState({ name: "", species: "", age: "", breed: "", owner_name: "", traits: [], looking_for: "" });
  const [bio, setBio] = useState("");
  const [prompts, setPrompts] = useState(null);
  const [ai, setAi] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const pollId = useRef(null);
  useEffect(() => () => { pollId.current = null; }, []);

  const poll = async (uid, tries = 0) => {
    if (pollId.current !== uid || tries > 30) return setPhoto((p) => (p?.upload_id === uid ? { ...p, processing: false } : p));
    try {
      const { data } = await http.get(`/upload/${uid}`);
      if (data.status !== "processing") {
        return setPhoto((p) => (p?.upload_id === uid ? { ...p, url: data.photo_url, cutout: data.cutout, processing: false } : p));
      }
    } catch { /* retry */ }
    setTimeout(() => poll(uid, tries + 1), 2000);
  };

  const onFile = async (file) => {
    setPhoto({ local: URL.createObjectURL(file), uploading: true });
    const fd = new FormData(); fd.append("file", file);
    try {
      const { data } = await http.post("/upload", fd, { timeout: 60000 });
      setPhoto({ url: data.photo_url, upload_id: data.upload_id, cutout: false, uploading: false, processing: true });
      pollId.current = data.upload_id;
      setTimeout(() => poll(data.upload_id), 2000);
    } catch (e) { setPhoto(null); toast.error(errMsg(e, "upload failed. try another photo."), { duration: 6000 }); }
  };
  const toggleTrait = (t) => set("traits", f.traits.includes(t) ? f.traits.filter((x) => x !== t) : f.traits.length < 3 ? [...f.traits, t] : f.traits);
  const basicsOk = f.name.trim() && f.species && f.age !== "" && f.traits.length === 3 && f.looking_for;
  const payload = () => ({ ...f, name: f.name.trim(), age: Number(f.age) });

  const write = async (onlyBio) => {
    setAi(onlyBio ? "bio" : "all");
    try {
      const { data } = await http.post("/ai/profile", { ...payload(), only_bio: onlyBio });
      setBio(data.bio);
      if (data.prompts) setPrompts(data.prompts);
    } catch (e) { toast.error(errMsg(e)); }
    setAi(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await http.post("/pets", { ...payload(), device_id: deviceId(), owner_name: f.owner_name.trim(), photo_url: photo.url, cutout: photo.cutout, upload_id: photo.upload_id, bio, prompts, ...(getArea() ? { lat: getArea().lat, lon: getArea().lon, area: getArea().area, country: getArea().country } : {}) });
      setActivePet({ id: data.id, name: data.name, photo_url: data.photo_url, cutout: data.cutout, species: data.species });
      toast.success(`${data.name} is live on sniffr`);
      nav(`/pet/${data.id}`);
    } catch (e) { toast.error(errMsg(e)); setSaving(false); }
  };
  const [step, setStep] = useState(0);
  const stepOk = [!!photo?.url && !photo.uploading, f.name.trim() && f.species && f.age !== "" && f.owner_name.trim(), f.traits.length === 3, !!f.looking_for];
  const canSave = basicsOk && f.owner_name.trim() && photo?.url && !photo.uploading && bio.trim() && prompts && !saving;

  return (
    <Frame>
      <div data-testid="profile-creator-container" className="px-5 pt-4 pb-10">
        <div className="flex items-center justify-between pr-[72px] lg:pr-0"><Wordmark className="text-[30px]" /><span className="text-[12px] font-black text-[var(--text-muted)]">step {step + 1} of 5</span></div>
        <PawTrail step={step} />
        <form data-testid="pet-creator-form" onSubmit={(e) => e.preventDefault()}>
          <AnimatePresence mode="wait">
          {step === 0 && <Step n="01" title="first, the photo"><PhotoPicker photo={photo} onFile={onFile} name={f.name} /></Step>}
          {step === 1 && <Step n="02" title="who's this cutie?">
            <input data-testid="creator-name-input" aria-label="pet name" className="field" placeholder="pet's name (e.g. biscuit)" maxLength={40} value={f.name} onChange={(e) => set("name", e.target.value)} />
            <div className="flex flex-wrap gap-2 mt-3">
              {SPECIES.map((s) => <button type="button" key={s} data-testid={`species-pill-${s}`} onClick={() => set("species", s)} className={`pill ${f.species === s ? "pill-on" : ""}`}>{s}</button>)}
            </div>
            <div className="grid grid-cols-[110px_1fr] gap-2 mt-3">
              <input data-testid="creator-age-input" className="field" type="number" min="0" max="200" placeholder="age" value={f.age} onChange={(e) => set("age", e.target.value)} />
              <input data-testid="creator-breed-input" aria-label="breed" className="field" placeholder="breed (optional)" maxLength={60} value={f.breed} onChange={(e) => set("breed", e.target.value)} />
            </div>
            <input data-testid="creator-owner-name-input" aria-label="your first name" className="field mt-3" placeholder="your first name (shown in chats)" maxLength={30} value={f.owner_name} onChange={(e) => set("owner_name", e.target.value)} />
          </Step>}
          {step === 2 && <Step n="03" title="pick 3 traits" hint={`${f.traits.length}/3`}>
            <div className="flex flex-wrap gap-2">
              {TRAITS.map((t) => (
                <button type="button" key={t} data-testid={`trait-chip-${t.replace(/\s+/g, "-")}`} onClick={() => toggleTrait(t)}
                  className={`chip text-[14px] py-2.5 px-4 min-h-[44px] ${f.traits.includes(t) ? "chip-on" : "!bg-[var(--bg)]"}`}>{f.traits.includes(t) && <Check size={15} strokeWidth={3} />}{t}</button>
              ))}
            </div>
          </Step>}
          {step === 3 && <Step n="04" title="looking for…">
            <div className="flex flex-wrap gap-2">
              {LOOKING.map((l) => <button type="button" key={l} data-testid={`looking-pill-${l.replace(/\s+/g, "-")}`} onClick={() => set("looking_for", l)} className={`pill min-h-[48px] text-[15px] inline-flex items-center gap-1 ${f.looking_for === l ? "pill-on scale-105" : ""}`}>{f.looking_for === l && <Check size={15} strokeWidth={3} />}{l}</button>)}
            </div>
          </Step>}
          {step === 4 && <Step n="05" title="their bio" hint="written by ai, in their voice">
            {!prompts ? (
              <button type="button" data-testid="btn-write-bio" disabled={!basicsOk || !!ai} onClick={() => write(false)} className="btn btn-lime w-full">
                {ai ? <><Paw size={18} className="pawhop" />writing in {f.name || "their"}'s voice…</> : <><Burst size={18} />write my bio</>}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <textarea data-testid="pet-bio-text-area" rows={4} maxLength={300} className="field resize-none font-bold !bg-[var(--butter)] !border-0 !rounded-[26px] !rounded-bl-[6px] text-[15px]" value={bio} onChange={(e) => setBio(e.target.value)} />
                  <button type="button" data-testid="btn-regenerate-bio" onClick={() => write(true)} disabled={!!ai}
                    className="absolute -bottom-4 right-3 btn btn-paper !min-h-[40px] !py-1.5 !px-3.5 text-[13px]">
                    <Paw size={15} className={ai === "bio" ? "spin" : ""} />regenerate
                  </button>
                </div>
                <div className="relative rounded-[24px] bg-[var(--bg)] p-4 space-y-3 mt-7">
                  {prompts.map((p, i) => (
                    <div key={p.q}>
                      <div className="inline-block text-[11.5px] font-black bg-[var(--peach)] rounded-full px-2.5 py-0.5">{p.q}</div>
                      <textarea data-testid={`prompt-answer-${i}`} rows={2} maxLength={200} value={p.a} onChange={(e) => setPrompts(prompts.map((x, j) => j === i ? { ...x, a: e.target.value } : x))}
                        className="w-full bg-transparent outline-none resize-none f-marker text-[20px] leading-[26px] mt-1" />
                    </div>
                  ))}
                </div>
              </div>
            )}
            {!basicsOk && <p className="text-[12px] font-bold text-[var(--text-muted)] mt-2">fill in name, species, age, 3 traits and looking for first</p>}
          </Step>}
          </AnimatePresence>
          <div className="flex gap-3 mt-6">
            {step > 0 && <button type="button" data-testid="btn-create-back" onClick={() => setStep(step - 1)} className="btn btn-paper">back</button>}
            {step < 4 ? (
              <button type="button" data-testid="btn-create-next" disabled={!stepOk[step]} onClick={() => setStep(step + 1)} className="btn btn-red flex-1 text-lg">next</button>
            ) : (
              <button type="button" data-testid="btn-save-pet-profile" disabled={!canSave} onClick={save} className="btn btn-red flex-1 text-lg">
                {saving ? "publishing…" : photo?.uploading ? "uploading photo…" : `put ${f.name.trim() || "my pet"} on sniffr`}
              </button>
            )}
          </div>
        </form>
      </div>
    </Frame>
  );
}
