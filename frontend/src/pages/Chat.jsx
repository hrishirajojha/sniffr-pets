import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import Frame from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { Paw, Heart } from "../components/Doodles";
import { http, deviceId, errMsg, isBhalu } from "../lib/api";

const VIBES = ["smooth", "chaotic", "shy", "dramatic"];
const MAX = 24;

const Bubble = ({ line, pet, mine, i }) => (
  <motion.div data-testid={`chat-line-${i}`} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}
    initial={{ opacity: 0, y: 14, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 22, delay: (i % 4) * 0.45 }}>
    <div className="shrink-0"><Sticker pet={pet} size={34} bounce={false} rotate={mine ? 6 : -6} /></div>
    <div className={`max-w-[75%] border-2 border-[var(--ink)] px-3.5 py-2 text-[15px] font-bold leading-snug shadow-[2px_3px_0_#1B1A17] ${mine
      ? "bg-[var(--tomato)] text-white rounded-[18px_18px_4px_18px] rotate-[0.6deg]" : "bg-white rounded-[18px_18px_18px_4px] -rotate-[0.6deg]"}`}>
      {line.text}
    </div>
  </motion.div>
);

const Typing = ({ pet }) => (
  <div data-testid="chat-typing" className="flex items-end gap-2">
    <Sticker pet={pet} size={34} bounce={false} />
    <div className="bg-white border-2 border-[var(--ink)] rounded-[18px_18px_18px_4px] px-3 py-2 flex gap-1">
      {[0, 1, 2].map((d) => <Paw key={d} size={12} className="pawhop text-[var(--muted)]" style={{ animationDelay: `${d * 0.15}s` }} />)}
    </div>
  </div>
);

export default function Chat() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [lines, setLines] = useState([]);
  const [vibe, setVibe] = useState("smooth");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);

  useEffect(() => {
    http.get(`/matches/${id}`, { params: { device_id: deviceId() } })
      .then(({ data: d }) => { setData(d); setLines(d.match.chat || []); }).catch((e) => toast.error(errMsg(e)));
  }, [id]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [lines.length, busy]);

  const go = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data: r } = await http.post(`/matches/${id}/chat`, { device_id: deviceId(), vibe, desi: isBhalu() });
      setLines(r.chat);
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };

  if (!data) return <Frame><div className="h-full flex items-center justify-center"><Paw size={44} className="pawhop text-[var(--tomato)]" /></div></Frame>;
  const { my_pet: me, pet } = data;
  const full = lines.length >= MAX;
  return (
    <Frame>
      <div data-testid="match-chat-page" className="min-h-full flex flex-col px-5 pt-4 pb-4">
        <div className="flex items-center justify-between">
          <button data-testid="btn-chat-back" onClick={() => nav(`/match/${id}`)} className="w-9 h-9 rounded-full border-2 border-[var(--ink)] bg-white flex items-center justify-center" aria-label="back"><ArrowLeft size={18} /></button>
          <span className="f-mono text-[10px] text-[var(--muted)]">{Math.floor(lines.length / 4)} of {MAX / 4} rounds</span>
        </div>
        <div className="flex items-center justify-center -space-x-5 mt-3">
          <Sticker pet={me} size={74} rotate={-7} /><Heart size={22} filled className="text-[var(--tomato)] z-10 wiggle" /><Sticker pet={pet} size={74} rotate={7} />
        </div>
        <h1 className="f-display text-[32px] text-center mt-2">pickup <span className="f-serif font-normal text-[var(--tomato)]">lines</span></h1>
        <p className="f-mono text-[10px] text-center text-[var(--muted)]">{me.name} × {pet.name} · before the first date</p>

        <div className="flex-1 flex flex-col gap-3 mt-5">
          {lines.length === 0 && !busy && (
            <div data-testid="chat-empty" className="card-paper notebook relative p-5 pl-11 -rotate-1">
              <p className="f-marker text-[17px] leading-[30px] text-[var(--cobalt)]">nobody has said anything yet. pick a vibe and let them shoot their shot.</p>
            </div>
          )}
          <AnimatePresence initial={false}>
            {lines.map((l, i) => <Bubble key={i} i={i} line={l} mine={l.from === "me"} pet={l.from === "me" ? me : pet} />)}
          </AnimatePresence>
          {busy && <Typing pet={me} />}
          <div ref={end} />
        </div>

        {data.is_owner && (
          <div className="mt-5 pt-3 border-t-2 border-dashed border-[var(--line)]">
            <div className="flex flex-wrap gap-2 justify-center">
              {VIBES.map((v) => <button key={v} data-testid={`chat-vibe-${v}`} onClick={() => setVibe(v)} className={`pill py-1 text-xs ${vibe === v ? "pill-on" : ""}`}>{v}</button>)}
            </div>
            <button data-testid="btn-chat-next" onClick={go} disabled={busy || full} className="btn btn-red w-full mt-3">
              {full ? "they've said it all. go on the date." : busy ? "they're typing…" : lines.length ? "next round" : "let them shoot their shot"}
            </button>
          </div>
        )}
      </div>
    </Frame>
  );
}
