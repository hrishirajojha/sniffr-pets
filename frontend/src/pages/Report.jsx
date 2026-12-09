import { useEffect, useRef, useState } from "react";
import { getArea } from "../lib/theme";
import { PawSpinner } from "../components/PetBits";
import { useParams, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import Frame, { BackButton } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { ShareCard } from "../components/ShareCard";
import { ScoreRing } from "../components/ScoreRing";
import { Paw, Heart } from "../components/Doodles";
import { toast } from "sonner";
import { http, api, deviceId, errMsg, packParam, ev } from "../lib/api";

const BARS = [["zoomies_sync", "zoomies sync", "var(--peach)"], ["nap_compatibility", "nap compatibility", "var(--sky)"],
  ["snack_sharing", "snack-sharing willingness", "var(--butter)"], ["chaos_level", "chaos level", "var(--mint)"]];

const HandBar = ({ label, value, color, i }) => (
  <div data-testid={`report-bar-${label.split(" ")[0]}`}>
    <div className="flex justify-between items-baseline"><span className="font-extrabold text-sm">{label}</span><span className="f-display text-base">{value}</span></div>
    <div className="h-5 mt-1.5 rounded-full bg-[var(--bg)] overflow-hidden">
      <motion.div className="h-full rounded-full" style={{ background: color, boxShadow: "inset 0 -4px 0 rgba(59,42,37,.08)" }} initial={{ width: "0%" }}
        animate={{ width: `${Math.max(value, 6)}%` }} transition={{ type: "spring", stiffness: 120, damping: 11, delay: 0.4 + i * 0.12 }} />
    </div>
  </div>
);

const Loading = ({ me, pet }) => (
  <div data-testid="report-loading" className="h-full flex flex-col items-center justify-center px-6 text-center">
    <div className="flex -space-x-8"><Sticker pet={me} size={120} rotate={-8} /><Sticker pet={pet} size={120} rotate={8} /></div>
    <PawSpinner size={24} />
    <p className="f-marker text-xl mt-3">sniffing both profiles…</p>
    <p className="f-mono text-[11px] text-[var(--text-muted)] mt-1">the ai is doing very serious science</p>
  </div>
);

export default function Report() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [q, setQ] = useSearchParams();
  const loc = useLocation();
  const share = q.get("share") === "1";
  const setShare = (on) => (on ? setQ({ share: "1" }, { state: { pushed: true } }) : loc.state?.pushed ? nav(-1) : setQ({}, { replace: true }));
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
    try { await api.post(`/conversations/${id}/date-card`, getArea() || {}); nav(`/chat/${id}`); }
    catch (e) { if (e?.response?.status === 401) nav(`/sign-in?next=/match/${id}`); else toast.error(errMsg(e)); }
    setSending(false);
  };

  const rep = data?.match?.report;
  return (
    <Frame>
      {!data && !err && <div className="h-full flex items-center justify-center"><PawSpinner size={26} /></div>}
      {err && (
        <div className="h-full flex flex-col items-center justify-center px-8 text-center">
          <p className="f-marker text-xl">{err}</p>
          <button data-testid="btn-retry-report" onClick={load} className="btn btn-red mt-4">try again</button>
        </div>
      )}
      {data && !rep && !err && <Loading me={data.my_pet} pet={data.pet} />}
      {data && rep && !share && (
        <div data-testid="compatibility-report-container" className="px-5 pt-4 pb-8">
          <div className="flex items-center justify-between pr-[72px] lg:pr-0">
            <BackButton testId="btn-close-report" />
            <span className="f-mono text-[10px] text-[var(--text-muted)]">compatibility report · no. {id.slice(0, 6)}</span>
          </div>
          <div className="flex items-center justify-center -space-x-4 mt-4">
            <Sticker pet={data.my_pet} size={110} rotate={-7} /><span className="z-10 text-[13px] font-medium text-[var(--text-muted)]">×</span><Sticker pet={data.pet} size={110} rotate={7} />
          </div>
          <div className="text-center font-extrabold mt-2">{data.my_pet.name} × {data.pet.name}</div>
          <div className="relative flex flex-col items-center mt-3">
            <ScoreRing testId="report-score-percentage" value={rep.overall} size={210} />
            <p data-testid="report-verdict-handwritten" className="f-marker text-[28px] leading-tight -rotate-2 mt-2 text-center px-4">{rep.verdict.split(".")[0]}.</p>
          </div>
          <div className="text-[12px] font-extrabold text-center text-[var(--text-muted)] mt-1">overall compatibility</div>

          <div className="card-paper p-5 mt-6 space-y-4">{BARS.map(([k, l, c], i) => <HandBar key={k} label={l} value={rep.bars[k]} color={c} i={i} />)}</div>

          <div className="mt-6 grid gap-3">
            {rep.green_flags.map((f, i) => (
              <div key={i} data-testid={`report-green-flag-${i}`} className="flex gap-3 items-center bg-[var(--mint)] rounded-[22px] p-3.5" style={{ transform: `rotate(${i ? 0.6 : -0.6}deg)` }}>
                <span className="text-[11px] font-black bg-[var(--surface)] rounded-full px-2.5 py-1 shrink-0">green flag</span><span className="font-bold text-sm">{f}</span>
              </div>
            ))}
            <div data-testid="report-red-flag" className="bg-[var(--peach)] rounded-[22px] p-3.5 -rotate-1 flex gap-3 items-center">
              <span className="text-[11px] font-black bg-[var(--surface)] rounded-full px-2.5 py-1 shrink-0 inline-flex items-center gap-1"><Paw size={13} className="text-[var(--coral-ink)]" />red flag</span><div className="f-marker text-[20px] leading-snug">{rep.red_flag}</div>
            </div>
          </div>

          <div className="mt-6 rounded-[28px] bg-[var(--butter)] p-5">
            <div className="text-[12px] font-extrabold text-[var(--text-muted)]">suggested first date</div>
            <p data-testid="report-first-date-text" className="font-extrabold text-[15px] mt-1 leading-snug">{rep.first_date}</p>
            {data.is_owner && <button data-testid="btn-send-date-to-chat" onClick={sendToChat} disabled={sending} className="btn btn-paper text-sm mt-3 py-2">{sending ? "sending…" : "send to chat"}</button>}
          </div>

          <div className="mt-8 text-center">
            <div className="f-mono text-[10px] text-[var(--text-muted)]">the verdict</div>
            <p data-testid="report-verdict" className="f-display text-[26px] leading-tight mt-1">{rep.verdict}</p>
          </div>

          <div className="mt-8 flex flex-col gap-3">
            {data.is_owner && <button data-testid="btn-open-chat" onClick={() => nav(`/chat/${id}`)} className="btn btn-paper w-full text-lg">say hi to {data.pet.name}'s human</button>}
            {data.is_owner && <button data-testid="btn-open-share-card" onClick={() => setShare(true)} className="btn btn-red w-full text-lg">make the share card</button>}
            <button data-testid="btn-report-keep-swiping" onClick={() => nav("/swipe")} className="btn btn-paper w-full">keep swiping</button>
          </div>
        </div>
      )}
      {share && rep && <ShareCard mid={id} me={data.my_pet} pet={data.pet} rep={rep} onClose={() => setShare(false)} />}
    </Frame>
  );
}
