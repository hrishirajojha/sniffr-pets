import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import Frame from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { ShareCard } from "../components/ShareCard";
import { Paw, Heart } from "../components/Doodles";
import { toast } from "sonner";
import { http, api, deviceId, errMsg, packParam, ev } from "../lib/api";
import { ArrowLeft } from "lucide-react";

const BARS = [["zoomies_sync", "zoomies sync", "#D4321F"], ["nap_compatibility", "nap compatibility", "#1F3FD6"],
  ["snack_sharing", "snack-sharing willingness", "#D7F55B"], ["chaos_level", "chaos level", "#1A1714"]];

const HandBar = ({ label, value, color, i }) => (
  <div data-testid={`report-bar-${label.split(" ")[0]}`}>
    <div className="flex justify-between items-baseline"><span className="font-extrabold text-sm">{label}</span><span className="f-mono text-xs font-bold">{value}</span></div>
    <svg viewBox="0 0 300 26" className="w-full h-[26px] mt-1" preserveAspectRatio="none">
      <defs>
        <pattern id={`hatch-${i}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="4" height="7" fill={color} /></pattern>
        <clipPath id={`clip-${i}`}><path d="M3 5 Q80 2 150 4 T297 5 L296 21 Q200 24 150 22 T4 21 Z" /></clipPath>
      </defs>
      <motion.rect clipPath={`url(#clip-${i})`} x="0" y="0" height="26" fill={`url(#hatch-${i})`} initial={{ width: 0 }}
        animate={{ width: (value / 100) * 300 }} transition={{ duration: 0.9, delay: 0.2 + i * 0.12, ease: [0.2, 1, 0.3, 1] }} />
      <path d="M3 5 Q80 2 150 4 T297 5 L296 21 Q200 24 150 22 T4 21 Z" fill="none" stroke="#1A1714" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  </div>
);

const Loading = ({ me, pet }) => (
  <div data-testid="report-loading" className="h-full flex flex-col items-center justify-center px-6 text-center">
    <div className="flex -space-x-8"><Sticker pet={me} size={120} rotate={-8} /><Sticker pet={pet} size={120} rotate={8} /></div>
    <Paw size={40} className="pawhop text-[var(--tomato)] mt-6" />
    <p className="f-marker text-xl mt-3">sniffing both profiles…</p>
    <p className="f-mono text-[11px] text-[var(--muted)] mt-1">the ai is doing very serious science</p>
  </div>
);

export default function Report() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [share, setShare] = useState(false);
  const inflight = useRef(false);

  const load = async () => {
    if (inflight.current) return;
    inflight.current = true;
    setErr(null);
    try {
      let { data: d } = await http.get(`/matches/${id}`, { params: { device_id: deviceId() } });
      setData(d);
      if (!d.match.report) ({ data: d } = await http.post(`/matches/${id}/report`, null, { params: { device_id: deviceId(), ...packParam() } }));
      setData(d);
    } catch (e) { setErr(errMsg(e)); }
    inflight.current = false;
  };
  useEffect(() => { load(); ev("report_viewed"); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sending, setSending] = useState(false);
  const sendToChat = async () => {
    setSending(true);
    try { await api.post(`/conversations/${id}/date-card`); nav(`/chat/${id}`); }
    catch (e) { if (e?.response?.status === 401) nav(`/sign-in?next=/match/${id}`); else toast.error(errMsg(e)); }
    setSending(false);
  };

  const rep = data?.match?.report;
  return (
    <Frame>
      {!data && !err && <div className="h-full flex items-center justify-center"><Paw size={44} className="pawhop text-[var(--tomato)]" /></div>}
      {err && (
        <div className="h-full flex flex-col items-center justify-center px-8 text-center">
          <p className="f-marker text-xl">{err}</p>
          <button data-testid="btn-retry-report" onClick={load} className="btn btn-red mt-4">try again</button>
        </div>
      )}
      {data && !rep && !err && <Loading me={data.my_pet} pet={data.pet} />}
      {data && rep && (
        <div data-testid="compatibility-report-container" className="px-5 pt-4 pb-8">
          <div className="flex items-center justify-between">
            <button data-testid="btn-close-report" onClick={() => nav(-1)} className="w-9 h-9 rounded-full border-2 border-[var(--ink)] bg-white flex items-center justify-center" aria-label="back"><ArrowLeft size={18} /></button>
            <span className="f-mono text-[10px] text-[var(--muted)]">compatibility report · no. {id.slice(0, 6)}</span>
          </div>
          <div className="flex items-center justify-center -space-x-6 mt-4">
            <Sticker pet={data.my_pet} size={110} rotate={-7} /><Heart size={30} filled className="text-[var(--tomato)] z-10 wiggle" /><Sticker pet={data.pet} size={110} rotate={7} />
          </div>
          <div className="text-center font-extrabold mt-2">{data.my_pet.name} × {data.pet.name}</div>
          <div className="relative flex flex-col items-center mt-3">
            <div data-testid="report-score-percentage" className="relative f-display text-[118px] leading-none"><span className="hl">{rep.overall}<span className="text-[58px]">%</span></span></div>
            <p data-testid="report-verdict-handwritten" className="f-marker text-[26px] leading-tight text-[var(--tomato)] -rotate-2 mt-2 text-center px-4">{rep.verdict.split(".")[0]}.</p>
          </div>
          <div className="f-mono text-[11px] text-center text-[var(--muted)] mt-2">overall compatibility</div>

          <div className="card-paper p-4 mt-6 space-y-3">{BARS.map(([k, l, c], i) => <HandBar key={k} label={l} value={rep.bars[k]} color={c} i={i} />)}</div>

          <div className="mt-6 grid gap-3">
            {rep.green_flags.map((f, i) => (
              <div key={i} data-testid={`report-green-flag-${i}`} className="flex gap-3 items-start bg-white border-2 border-[var(--ink)] rounded-xl p-3" style={{ transform: `rotate(${i ? 0.8 : -0.8}deg)` }}>
                <span className="f-mono text-[10px] font-bold bg-[#16A34A] text-white rounded-full px-2 py-0.5 shrink-0">green flag</span><span className="font-bold text-sm">{f}</span>
              </div>
            ))}
            <div data-testid="report-red-flag" className="bg-[var(--tomato)] text-white border-2 border-[var(--ink)] rounded-xl p-3 -rotate-1 shadow-[3px_3px_0_#1A1714]">
              <span className="f-mono text-[10px] font-bold">red flag</span><div className="f-marker text-lg leading-snug">{rep.red_flag}</div>
            </div>
          </div>

          <div className="mt-6 card-paper torn p-4">
            <div className="f-mono text-[10px] text-[var(--muted)]">suggested first date</div>
            <p data-testid="report-first-date-text" className="font-extrabold text-[15px] mt-1 leading-snug">{rep.first_date}</p>
            {data.is_owner && <button data-testid="btn-send-date-to-chat" onClick={sendToChat} disabled={sending} className="btn btn-lime text-sm mt-3 py-2">{sending ? "sending…" : "send to chat →"}</button>}
          </div>

          <div className="mt-8 text-center">
            <div className="f-mono text-[10px] text-[var(--muted)]">the verdict</div>
            <p data-testid="report-verdict" className="f-serif text-[26px] leading-tight mt-1"><span className="hl">{rep.verdict}</span></p>
          </div>

          <div className="mt-8 flex flex-col gap-3">
            {data.is_owner && <button data-testid="btn-open-chat" onClick={() => nav(`/chat/${id}`)} className="btn btn-lime w-full text-lg">say hi to {data.pet.name}'s human →</button>}
            {data.is_owner && <button data-testid="btn-open-share-card" onClick={() => setShare(true)} className="btn btn-red w-full text-lg">make a story card</button>}
            <button data-testid="btn-report-keep-swiping" onClick={() => nav("/swipe")} className="btn btn-paper w-full">keep swiping</button>
          </div>
        </div>
      )}
      {share && rep && <ShareCard mid={id} me={data.my_pet} pet={data.pet} rep={rep} onClose={() => setShare(false)} />}
    </Frame>
  );
}
