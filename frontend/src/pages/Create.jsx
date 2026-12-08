import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { RefreshCw, Upload } from "lucide-react";
import Frame, { Wordmark } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { Paw, Burst } from "../components/Doodles";
import { http, deviceId, setActivePet, errMsg, SPECIES, TRAITS, LOOKING } from "../lib/api";

const Step = ({ n, title, hint, children }) => (
  <section className="mt-7 rise">
    <div className="flex items-baseline gap-2">
      <span className="f-mono text-[11px] font-bold text-[var(--tomato)]">{n}</span>
      <h2 className="f-display text-[22px]">{title}</h2>
      {hint && <span className="f-mono text-[10px] text-[var(--muted)] ml-auto">{hint}</span>}
    </div>
    <div className="mt-3">{children}</div>
  </section>
);

const PhotoPicker = ({ photo, onFile, name }) => {
  const ref = useRef(null);
  return (
    <div className="flex items-center gap-4">
      <button type="button" data-testid="creator-photo-upload" onClick={() => ref.current.click()}
        className="relative w-[150px] h-[150px] shrink-0 rounded-[28px] border-[2.5px] border-dashed border-[var(--ink)] bg-white flex items-center justify-center transition-transform hover:-rotate-2">
        {photo ? (
          <div data-testid="creator-sticker-preview" className={`relative ${photo.uploading ? "opacity-60" : ""}`}>
            <AnimatePresence mode="popLayout">
              <motion.div key={photo.cutout ? "cut" : "crop"} style={{ transformOrigin: "100% 0%" }}
                initial={photo.cutout ? { scale: 1.25, rotate: -14, y: -18, opacity: 0 } : false}
                animate={{ scale: 1, rotate: 0, y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 13 }}
                exit={{ rotate: 18, rotateX: 50, y: -26, x: 14, opacity: 0, transition: { duration: 0.35 } }}>
                <Sticker pet={{ name, photo_url: photo.url || photo.local, cutout: !!photo.cutout }} size={130} rotate={-4} bounce={!photo.cutout} />
              </motion.div>
            </AnimatePresence>
            {photo.cutout && <span data-testid="fresh-cut-note" className="absolute -top-3 -left-4 f-marker text-[20px] text-[var(--tomato)] -rotate-12 rise">fresh cut ✂</span>}
          </div>
        ) : (
          <div className="flex flex-col items-center text-[var(--ink)]"><Upload size={26} /><span className="f-mono text-[10px] mt-1">add photo</span></div>
        )}
        {photo?.uploading && <Paw size={34} className="absolute pawhop text-[var(--tomato)]" />}
        {photo?.processing && <span data-testid="creator-cutout-pending" className="absolute -bottom-2 -right-2 f-mono text-[9px] font-bold bg-[var(--lime)] border-[1.5px] border-[var(--ink)] rounded-full px-2 py-0.5 rotate-[-6deg]">cutting…</span>}
      </button>
      <input ref={ref} data-testid="creator-photo-input" type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
      <p className="f-marker text-[15px] leading-snug text-[var(--cobalt)] -rotate-2">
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
      const { data } = await http.post("/pets", { ...payload(), device_id: deviceId(), owner_name: f.owner_name.trim(), photo_url: photo.url, cutout: photo.cutout, upload_id: photo.upload_id, bio, prompts });
      setActivePet({ id: data.id, name: data.name, photo_url: data.photo_url, cutout: data.cutout });
      toast.success(`${data.name} is live on sniffr`);
      nav(`/pet/${data.id}`);
    } catch (e) { toast.error(errMsg(e)); setSaving(false); }
  };
  const canSave = basicsOk && f.owner_name.trim() && photo?.url && !photo.uploading && bio.trim() && prompts && !saving;

  return (
    <Frame>
      <div data-testid="profile-creator-container" className="px-5 pt-4 pb-10">
        <Wordmark className="text-[28px]" />
        <h1 className="f-display text-[38px] mt-4">your pet's <span className="f-serif font-normal text-[var(--tomato)]">dating</span> profile</h1>
        <p className="f-mono text-[11px] text-[var(--muted)] mt-2">takes under a minute. they'll thank you (they won't).</p>
        <form data-testid="pet-creator-form" onSubmit={(e) => e.preventDefault()}>
          <Step n="01" title="the photo"><PhotoPicker photo={photo} onFile={onFile} name={f.name} /></Step>
          <Step n="02" title="the basics">
            <input data-testid="creator-name-input" aria-label="pet name" className="field" placeholder="pet's name (e.g. biscuit)" maxLength={40} value={f.name} onChange={(e) => set("name", e.target.value)} />
            <div className="flex flex-wrap gap-2 mt-3">
              {SPECIES.map((s) => <button type="button" key={s} data-testid={`species-pill-${s}`} onClick={() => set("species", s)} className={`pill ${f.species === s ? "pill-on" : ""}`}>{s}</button>)}
            </div>
            <div className="grid grid-cols-[110px_1fr] gap-2 mt-3">
              <input data-testid="creator-age-input" className="field" type="number" min="0" max="200" placeholder="age" value={f.age} onChange={(e) => set("age", e.target.value)} />
              <input data-testid="creator-breed-input" aria-label="breed" className="field" placeholder="breed (optional)" maxLength={60} value={f.breed} onChange={(e) => set("breed", e.target.value)} />
            </div>
            <input data-testid="creator-owner-name-input" aria-label="your first name" className="field mt-3" placeholder="your first name (shown in chats)" maxLength={30} value={f.owner_name} onChange={(e) => set("owner_name", e.target.value)} />
          </Step>
          <Step n="03" title="pick 3 traits" hint={`${f.traits.length}/3`}>
            <div className="flex flex-wrap gap-2">
              {TRAITS.map((t) => (
                <button type="button" key={t} data-testid={`trait-chip-${t.replace(/\s+/g, "-")}`} onClick={() => toggleTrait(t)}
                  className={`chip text-[13px] py-1.5 px-3 hover:-rotate-2 ${f.traits.includes(t) ? "chip-on" : ""}`}>{t}</button>
              ))}
            </div>
          </Step>
          <Step n="04" title="looking for">
            <div className="flex flex-wrap gap-2">
              {LOOKING.map((l) => <button type="button" key={l} data-testid={`looking-pill-${l.replace(/\s+/g, "-")}`} onClick={() => set("looking_for", l)} className={`pill ${f.looking_for === l ? "pill-on" : ""}`}>{l}</button>)}
            </div>
          </Step>
          <Step n="05" title="bio + prompts" hint="written by ai, in their voice">
            {!prompts ? (
              <button type="button" data-testid="btn-write-bio" disabled={!basicsOk || !!ai} onClick={() => write(false)} className="btn btn-cobalt w-full">
                {ai ? <><Paw size={18} className="pawhop" />writing in {f.name || "their"}'s voice…</> : <><Burst size={18} />write my bio</>}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <textarea data-testid="pet-bio-text-area" rows={3} maxLength={300} className="field resize-none font-bold" value={bio} onChange={(e) => setBio(e.target.value)} />
                  <button type="button" data-testid="btn-regenerate-bio" onClick={() => write(true)} disabled={!!ai}
                    className="absolute -bottom-3 right-3 chip bg-[var(--lime)] gap-1 shadow-[2px_2px_0_#1A1714]">
                    <RefreshCw size={12} className={ai === "bio" ? "animate-spin" : ""} />regenerate
                  </button>
                </div>
                <div className="notebook relative border-2 border-[var(--ink)] rounded-2xl p-4 pl-11 space-y-3 mt-5">
                  {prompts.map((p, i) => (
                    <div key={p.q}>
                      <div className="f-mono text-[11px] font-bold">{p.q}</div>
                      <input data-testid={`prompt-answer-${i}`} maxLength={200} value={p.a} onChange={(e) => setPrompts(prompts.map((x, j) => j === i ? { ...x, a: e.target.value } : x))}
                        className="w-full bg-transparent outline-none f-marker text-[17px] text-[var(--cobalt)] leading-[30px]" />
                    </div>
                  ))}
                </div>
              </div>
            )}
            {!basicsOk && <p className="f-mono text-[10px] text-[var(--muted)] mt-2">fill in name, species, age, 3 traits and looking for first</p>}
          </Step>
          <button type="button" data-testid="btn-save-pet-profile" disabled={!canSave} onClick={save} className="btn btn-red w-full text-lg mt-8">
            {saving ? "publishing…" : photo?.uploading ? "uploading photo…" : `put ${f.name.trim() || "my pet"} on sniffr`}
          </button>
        </form>
      </div>
    </Frame>
  );
}
