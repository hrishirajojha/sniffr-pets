import { shrinkPhoto } from "../lib/photo";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ping } from "../lib/hooks";
import { PawSpinner } from "../components/PetBits";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "@/lib/toast";
import { ArrowLeft, MoreVertical, Send, ImagePlus, Flag } from "lucide-react";
import Frame, { useBack } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { Sheet } from "../components/Sheet";
import { SignInGate } from "../components/SignInGate";
import { Bubble, DateCard } from "../components/ChatBits";
import { PlaydateSheet } from "../components/Playdate";
import { ShareDialog, cardFor } from "../components/share/StoryCard";
import { Paw } from "../components/Doodles";
import { api, isDemo, errMsg } from "../lib/api";
import { onRt, rtOpen, rtSend } from "../lib/rt";
import { useSignedIn } from "../lib/session";

const REASONS = ["spam", "rude or abusive", "fake profile", "not a pet", "other"];

const ReportSheet = ({ open, onClose, onSubmit }) => {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title="report this chat" testId="report-sheet">
      <div className="flex flex-wrap gap-2">
        {REASONS.map((r) => <button key={r} data-testid={`report-reason-${r.replace(/ /g, "-")}`} onClick={() => setReason(r)} className={`pill ${reason === r ? "pill-on" : ""}`}>{r}</button>)}
      </div>
      <textarea data-testid="report-note-input" aria-label="note" className="field mt-3 h-20 resize-none" maxLength={500} placeholder="e.g. rude messages (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {reason ? <button data-testid="btn-submit-report" onClick={() => onSubmit(reason, note)} className="btn-text btn-danger mt-4"><Flag size={14} />send report</button> : <p className="caption mt-3">Pick a reason to send the report.</p>}
    </Sheet>
  );
};

const Header = ({ data, onMenu, onBack }) => {
  const nav = useNavigate();
  const rep = data.match.report;
  return (
    <div className="flex items-center gap-2 sm:gap-3 px-3 py-2.5 bg-[var(--paper)] border-b border-[var(--rule)]">
      <button data-testid="btn-chat-back" aria-label="back" onClick={onBack} className="min-h-[44px] min-w-[44px] justify-center sm:pl-1.5 sm:pr-2.5 rounded-full inline-flex items-center gap-0.5 text-[16px] font-extrabold hover:bg-[var(--surface)]"><ArrowLeft size={18} /><span className="hidden sm:inline">back</span></button>
      <Sticker pet={data.pet} size={window.innerWidth < 640 ? 36 : 42} bounce={false} rotate={-4} />
      <div className="flex-1 min-w-0">
        <div data-testid="chat-pet-name" className="f-display text-[22px] sm:text-[26px] leading-none truncate">{data.pet.name}</div>
        <div data-testid="chat-owner-line" className="f-mono text-[16px] leading-tight text-[var(--text-muted)]">{data.match.demo ? "demo pet · replies by AI" : `chatting with ${data.other_owner_name}`}</div>
      </div>
      <button data-testid="chat-compat-pill" onClick={() => nav(`/match/${data.match.id}`)} aria-label="open compatibility report" className="btn-text shrink-0">
        {rep ? `${rep.overall}%` : "?%"}
      </button>
      <button data-testid="chat-menu-button" aria-label="chat options" onClick={onMenu} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--surface)]"><MoreVertical size={20} /></button>
    </div>
  );
};

const Composer = ({ pet, pre, onSend, chips, onChip, text, setText, asPet, setAsPet, onPhoto, busy, onTyping }) => {
  const file = useRef(null);
  return (
    <div className="bg-[var(--paper)] border-t border-[var(--rule)] px-3 pt-2.5 pb-2">
      <div data-testid="icebreaker-chips" className="flex gap-2.5 overflow-x-auto hide-scroll px-1 pt-1 pb-3">
        {chips.map((c, i) => (
          <button key={c} data-testid={`icebreaker-chip-${i}`} onClick={() => onChip(c)} className="chip shrink-0">{c}</button>
        ))}
      </div>
      {pre !== null && text === pre && <div data-testid="prewritten-tag" className="f-mono text-[16px] mb-1"><span className="bg-[var(--butter)] rounded-full px-2.5 py-0.5 font-extrabold">sends as {pet.name.toLowerCase()} · edit to make it yours</span></div>}
      <div className="flex items-center gap-1.5">
        <button data-testid="btn-chat-photo" aria-label="send a photo of your pet" onClick={() => file.current.click()} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--surface)]"><ImagePlus size={21} /></button>
        <input ref={file} type="file" accept="image/*" className="hidden" data-testid="chat-photo-input" onChange={(e) => { if (e.target.files[0]) onPhoto(e.target.files[0]); e.target.value = ""; }} />
        <input data-testid="chat-input" aria-label="message" className="field flex-1 !rounded-full" placeholder="say hi…"
          value={text} maxLength={500} onChange={(e) => { setText(e.target.value); onTyping(); }} onKeyDown={(e) => e.key === "Enter" && onSend()} />
        <button data-testid="btn-chat-send" aria-label="send" disabled={busy || !text.trim()} onClick={onSend} className="btn btn-round !w-12 !h-12 shrink-0"><Send size={18} /></button>
      </div>
      {pet.id && (
        <label className="flex items-center gap-2 mt-1.5 cursor-pointer select-none">
          <button role="switch" aria-checked={asPet} data-testid="toggle-speak-as-pet" onClick={() => setAsPet(!asPet)}
            className={`w-[52px] h-[30px] rounded-full relative transition-colors shadow-inner ${asPet ? "bg-[var(--butter)]" : "bg-[var(--border)]"}`}>
            <span className={`absolute left-0 top-[3px] w-6 h-6 rounded-full bg-[var(--surface)] shadow-soft overflow-hidden ${asPet ? "translate-x-[25px]" : "translate-x-[3px]"}`}>
              <Sticker pet={pet} size={24} bounce={false} blob={false} />
            </span>
          </button>
          <span className="text-[16px] font-extrabold">speak as {pet.name.toLowerCase()}</span>
        </label>
      )}
    </div>
  );
};

export default function Thread({ embedId, onClose }) {
  const params = useParams();
  const id = embedId || params.id;
  const nav = useNavigate();
  const { loaded, signedIn } = useSignedIn();
  const allowed = signedIn || isDemo();
  const [data, setData] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [err, setErr] = useState(null);
  const [text, setText] = useState("");
  const [pre, setPre] = useState(null);
  const [asPet, setAsPet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chips, setChips] = useState(["plan a playdate", "let the pets flirt"]);
  const [plan, setPlan] = useState(false);
  const [shareMsg, setShareMsg] = useState(null);
  const [typingUntil, setTypingUntil] = useState(0);
  const [menu, setMenu] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const end = useRef(null);
  const Wrap = useMemo(() => (embedId ? ({ children }) => <div className="relative h-full flex flex-col"><div aria-hidden="true" className="pat-beans absolute inset-0 opacity-[.35] pointer-events-none" />{children}</div> : ({ children }) => <Frame app paws>{children}</Frame>), [embedId]);
  const goBack = useBack("/");
  const back = useCallback(() => (onClose ? onClose() : goBack()), [onClose, goBack]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastTyping = useRef(0);

  const merge = (list) => setMsgs((cur) => {
    const map = new Map(cur.map((m) => [m.id, m]));
    list.forEach((m) => map.set(m.id, { ...map.get(m.id), ...m }));
    return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
  });
  const load = useCallback(async () => {
    try {
      const { data: d } = await api.get(`/conversations/${id}`);
      setData(d); merge(d.messages);
      api.post(`/conversations/${id}/seen`).catch(() => {});
    } catch (e) {
      if (e?.response?.status === 403 && /add your pet/.test(e.response.data?.detail || "")) nav("/inbox", { replace: true });
      else if (e?.response?.status === 401) setErr("gate"); else setErr(errMsg(e));
    }
  }, [id]);

  useEffect(() => {
    if (!loaded || !allowed) return undefined;
    load();
    api.post(`/conversations/${id}/icebreakers`).then((r) => setChips(["plan a playdate", "let the pets flirt", ...r.data.chips])).catch(() => {});
    const off = onRt((e) => {
      if (e.match_id !== id) return;
      if (e.type === "message") { merge([e.message]); setTypingUntil(0); api.post(`/conversations/${id}/seen`).catch(() => {}); }
      if (e.type === "typing") setTypingUntil(Date.now() + 3500);
      if (e.type === "seen" || e.type === "date_update") load();
      if (e.type === "reaction") setMsgs((cur) => cur.map((m) => (m.id === e.message_id ? { ...m, reactions: e.reactions } : m)));
      if (e.type === "closed") { toast("this chat was closed."); back(); }
    });
    const poll = setInterval(() => { if (!rtOpen()) load(); }, 5000);
    return () => { off(); clearInterval(poll); };
  }, [loaded, allowed, id, load, back]);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length, typingUntil]);
  useEffect(() => { if (!typingUntil) return undefined; const t = setTimeout(() => setTypingUntil(0), 3600); return () => clearTimeout(t); }, [typingUntil]);

  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const prewritten = pre !== null && text === pre;
    try {
      const { data: m } = await api.post(`/conversations/${id}/messages`, { text, as_pet: asPet && !prewritten, prewritten });
      ping("chat");
      merge([m]); setText(""); setPre(null);
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };
  const onChip = async (c) => {
    if (c === "plan a playdate") return setPlan(true);
    if (c === "let the pets flirt") {
      const t = toast.loading(`${data.my_pet.name.toLowerCase()} is thinking of a line…`);
      try { const { data: r } = await api.post(`/conversations/${id}/flirt`); setText(r.text); setPre(r.text); }
      catch (e) { toast.error(errMsg(e)); }
      toast.dismiss(t);
    } else { setText(c === "send a paw" ? "*sends a paw*" : c); setPre(null); }
  };
  const onPhoto = async (f) => {
    let small = f;
    try { small = (await shrinkPhoto(f)).blob; } catch (e) { return toast(e.message); }
    const fd = new FormData(); fd.append("file", small, "pet.webp");
    const t = toast.loading("checking for floof…");
    try { const { data: m } = await api.post(`/conversations/${id}/photo`, fd); merge([m]); }
    catch (e) { toast.error(errMsg(e)); }
    toast.dismiss(t);
  };
  const onReact = async (m, k) => { try { const { data: r } = await api.post(`/conversations/${id}/messages/${m.id}/react`, { type: k }); setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, reactions: r.reactions } : x))); } catch (e) { toast.error(errMsg(e)); } };
  const onDate = async (m, answer) => { if (answer === "another" && m.place) return setPlan(m); setBusy(true); try { const { data: r } = await api.post(`/conversations/${id}/messages/${m.id}/date`, { answer }); merge([r]); load(); } catch (e) { toast.error(errMsg(e)); } setBusy(false); };
  const onTyping = () => { if (Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); rtSend({ type: "typing", match_id: id }); } };
  const act = async (path, msg) => { try { await api.post(`/conversations/${id}/${path}`); toast(msg); back(); } catch (e) { toast.error(errMsg(e)); } };
  const report = async (reason, note) => { try { await api.post(`/conversations/${id}/report`, { reason, note }); setReportOpen(false); toast.success("thanks. we'll take a look."); } catch (e) { toast.error(errMsg(e)); } };

  if (loaded && (!allowed || err === "gate")) return embedId ? <Wrap><SignInGate next={`/chat/${id}`} /></Wrap> : <Frame wide edge plainFooter><SignInGate next={`/chat/${id}`} bare /></Frame>;
  if (err) return <Wrap><p className="f-marker text-xl text-center mt-24 px-8">{err}</p></Wrap>;
  if (!data) return <Wrap><div className="h-full flex items-center justify-center"><PawSpinner size={26} /></div></Wrap>;
  const mine = msgs.filter((m) => m.side === data.my_side);
  const lastMineId = mine[mine.length - 1]?.id;
  const rep = data.match.report;
  return (
    <Wrap>
      <div data-testid="chat-thread-page" className="relative h-full flex flex-col">
        <Header data={data} onMenu={() => setMenu(true)} onBack={back} />
        <div data-testid="chat-messages" className="flex-1 min-h-0 scroll-panel px-3.5 py-4 flex flex-col gap-3">
          <div data-testid="chat-match-banner" className="self-center text-center">
            <span className="caption">you matched on {new Date(data.match.created_at).toLocaleDateString([], { day: "numeric", month: "short" })}{rep ? ` · ${rep.overall}% compatible` : ""}</span>
          </div>
          {msgs.map((m) => m.kind === "date" ? <DateCard key={m.id} msg={m} mine={!!m.place && m.side === data.my_side} onAnswer={onDate} onShare={setShareMsg} busy={busy} />
            : <Bubble key={m.id} msg={m} mine={m.side === data.my_side} isLastMine={m.id === lastMineId} onReact={onReact} />)}
          {typingUntil > Date.now() && <div data-testid="chat-typing-indicator" className="flex items-center gap-2"><span className="bg-[var(--surface)] shadow-soft rounded-full px-3 py-2 flex gap-1">{[0, 1, 2].map((k) => <Paw key={k} size={13} className="text-[var(--paw)]" />)}</span><span className="text-[16px] font-bold text-[var(--text-muted)]">{data.pet.name.toLowerCase()}'s human is typing…</span></div>}
          <div ref={end} />
        </div>
        {data.match.status && data.match.status !== "active" ? <p className="text-center f-mono text-[16px] py-4 border-t">this chat is closed</p> : (
          <Composer pet={data.my_pet} pre={pre} onSend={send} chips={chips} onChip={onChip} text={text} setText={setText}
            asPet={asPet} setAsPet={setAsPet} onPhoto={onPhoto} busy={busy} onTyping={onTyping} />
        )}
      </div>
      <Sheet open={menu} onClose={() => setMenu(false)} title="chat options" testId="chat-menu-sheet">
        <div className="flex flex-col gap-2">
          <button data-testid="btn-unmatch" onClick={() => act("unmatch", "unmatched. no hard feelings.")} className="btn-text btn-danger">unmatch</button>
          <button data-testid="btn-open-report" onClick={() => { setMenu(false); setReportOpen(true); }} className="btn-text btn-danger"><Flag size={14} />report</button>
          <button data-testid="btn-open-block" onClick={() => { setMenu(false); setBlockOpen(true); }} className="btn-text btn-danger">block</button>
        </div>
      </Sheet>
      <ReportSheet open={reportOpen} onClose={() => setReportOpen(false)} onSubmit={report} />
      <Sheet open={blockOpen} onClose={() => setBlockOpen(false)} title={`block ${data.pet.name}'s human?`} testId="block-sheet">
        <p className="text-[16px] font-medium">they'll disappear from your deck, matches and chats, and can never message you again.</p>
        <button data-testid="btn-confirm-block" onClick={() => act("block", "blocked.")} className="btn-text btn-danger mt-4">block</button>
      </Sheet>
      <ShareDialog open={!!shareMsg} onClose={() => setShareMsg(null)} name="sniffr-playdate"
        card={shareMsg ? cardFor.playdate(data.my_pet, data.pet, { park: shareMsg.place.name, day: shareMsg.day, time: shareMsg.time }, shareMsg.status === "accepted") : null} />
      <PlaydateSheet open={!!plan} replace={plan?.id ? plan : null} onClose={() => setPlan(false)} mid={id} onPosted={(m) => { merge([m]); load(); }} />
    </Wrap>
  );
}
