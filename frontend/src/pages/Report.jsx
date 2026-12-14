import { useEffect, useRef, useState } from "react";
import { getArea } from "../lib/theme";
import { useParams, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import Frame, { BackButton, useWidth } from "../components/Frame";
import { PetFrame } from "../components/PetFrame";
import { EmptyState, Loading } from "../components/Kit";
import { ShareDialog, cardFor } from "../components/share/StoryCard";
import { toast } from "@/lib/toast";
import { http, api, deviceId, errMsg, packParam, ev } from "../lib/api";

const BARS = [["zoomies_sync", "Zoomies sync"], ["nap_compatibility", "Nap compatibility"], ["snack_sharing", "Snack-sharing willingness"], ["chaos_level", "Chaos level"]];

const Bar = ({ label, value }) => (
  <div data-testid={`report-bar-${label.split(" ")[0].toLowerCase()}`} className="py-3 lg:py-[0.8vh] border-b border-[var(--rule)]">
    <div className="flex justify-between items-baseline"><span className="text-[16px]">{label}</span><span className="f-display text-[24px] leading-none">{value}</span></div>
    <div className="h-[6px] mt-2 bg-[var(--rule)]"><div className="h-full bg-[var(--paw)]" style={{ width: `${Math.max(value, 4)}%` }} /></div>
  </div>
);

const Waiting = ({ me, pet }) => (
  <div data-testid="report-loading" className="py-24 flex flex-col items-center text-center gap-5">
    <div className="flex gap-4"><PetFrame pet={me} size="sm" /><PetFrame pet={pet} size="sm" /></div>
    <Loading />
    <p className="caption">Sniffing both profiles. Very serious science.</p>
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
    catch (e) { if (e?.response?.status === 401) nav(`/sign-in?next=/match/${id}`); else toast(errMsg(e)); }
    setSending(false);
  };

  const rep = data?.match?.report;
  const desk = useWidth() >= 1024;
  return (
    <Frame wide>
      <div className="wrap pt-8 pb-10 lg:pt-3 lg:pb-1 lg:h-full"><div className="paper-panel p-5 md:p-10 lg:px-6 lg:py-[1.6vh] lg:h-full lg:overflow-hidden">
        {!data && !err && <div className="py-24 flex justify-center"><Loading /></div>}
        {err && <EmptyState testId="report-error" line={err} action="try again" onAction={load} />}
        {data && !rep && !err && <Waiting me={data.my_pet} pet={data.pet} />}
        {data && rep && (
          <div data-testid="compatibility-report-container" className="lg:h-full lg:flex lg:flex-col">
            <BackButton testId="btn-close-report" className="self-start shrink-0" />
            <div className="grid md:grid-cols-12 gap-10 md:gap-8 mt-4 lg:mt-1 lg:flex-1 lg:min-h-0">
              <div className="md:col-span-5 lg:col-span-4 lg:min-h-0 lg:overflow-y-auto hide-scroll">
                <p className="kicker">Compatibility report · no. {id.slice(0, 6)}</p>
                <h1 className="t-h2 mt-3">{data.my_pet.name} <em>×</em> {data.pet.name}</h1>
                <div className="mt-8 lg:mt-[2vh] flex gap-5"><PetFrame pet={data.my_pet} size="md" style={{ "--pf-w": desk ? "min(15vh, 44%)" : "min(190px, 44%)" }} /><PetFrame pet={data.pet} size="md" style={{ "--pf-w": desk ? "min(15vh, 44%)" : "min(190px, 44%)" }} /></div>
                <p className="kicker mt-10 lg:mt-[2vh]">Overall compatibility</p>
                <p className="f-display leading-none text-[112px] md:text-[150px] lg:text-[clamp(64px,13vh,150px)] text-[var(--paw)]"><span data-testid="report-score-percentage">{rep.overall}</span><span className="text-[56px]">%</span></p>
                <p data-testid="report-verdict-handwritten" className="f-display italic text-[26px] leading-[1.2] mt-2">{rep.verdict.split(".")[0]}.</p>
              </div>
              <div className="md:col-span-7 lg:col-span-8 lg:min-h-0 lg:grid lg:grid-cols-2 lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-x-8">
                <div className="lg:col-start-1 lg:row-start-1"><p className="kicker">The numbers</p>
                <div className="mt-2 border-t border-[var(--rule)]">{BARS.map(([k, l]) => <Bar key={k} label={l} value={rep.bars[k]} />)}</div></div>
                <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:min-h-0 lg:overflow-y-auto hide-scroll"><p className="kicker mt-10 lg:mt-0">The flags</p>
                <ul className="mt-2 border-t border-[var(--rule)]">
                  {rep.green_flags.map((f, i) => <li key={i} data-testid={`report-green-flag-${i}`} className="flex items-baseline gap-4 py-3 border-b border-[var(--rule)]"><span className="kicker !text-[var(--park)] shrink-0 w-[96px] whitespace-nowrap">Green flag</span><span className="text-[16px]">{f}</span></li>)}
                  <li data-testid="report-red-flag" className="flex items-baseline gap-4 py-3 border-b border-[var(--rule)]"><span className="kicker shrink-0 w-[96px] whitespace-nowrap">Red flag</span><span className="text-[16px]">{rep.red_flag}</span></li>
                </ul>
                <div className="panel p-6 lg:p-4 mt-10 lg:mt-4">
                  <p className="kicker">Suggested first date</p>
                  <p data-testid="report-first-date-text" className="f-display text-[26px] lg:text-[clamp(18px,2.7vh,26px)] leading-[1.2] mt-2">{rep.first_date}</p>
                  {data.is_owner && <button data-testid="btn-send-date-to-chat" onClick={sendToChat} disabled={sending} className="btn mt-4">{sending ? "fetching…" : "send to chat"}</button>}
                </div></div>
                <div className="lg:col-start-1 lg:row-start-2 lg:min-h-0 lg:overflow-y-auto hide-scroll"><p className="kicker mt-10 lg:mt-[1.2vh]">The verdict</p>
                <p data-testid="report-verdict" className="t-h3 lg:!text-[clamp(18px,2.7vh,28px)] lg:leading-[1.15] mt-2">{rep.verdict}</p>
                <div className="mt-8 lg:mt-[1.4vh] flex flex-wrap gap-3 pet-actions btn-level lg:[&>.btn]:!px-3.5">
                  {data.is_owner && <button data-testid="btn-open-chat" onClick={() => nav(`/chat/${id}`)} className="btn btn-red">say hi to {data.pet.name}'s human</button>}
                  {data.is_owner && <button data-testid="btn-open-share-card" onClick={() => setShare(true)} className="btn">make our card</button>}
                  <button data-testid="btn-report-keep-swiping" onClick={() => nav("/swipe?view=cards")} className="btn">keep swiping</button>
                </div></div>
              </div>
            </div>
          </div>
        )}
      </div></div>
      {data && <ShareDialog card={share ? cardFor.match(data.my_pet, data.pet) : null} open={share} onClose={() => setShare(false)} name="sniffr-match" />}
    </Frame>
  );
}
