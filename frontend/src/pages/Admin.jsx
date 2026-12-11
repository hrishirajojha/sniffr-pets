import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "@/lib/toast";
import { UserButton } from "@clerk/react";
import Frame, { Wordmark } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { SignInGate } from "../components/SignInGate";
import { api, errMsg } from "../lib/api";
import { useSignedIn } from "../lib/session";

const TABS = ["reports", "blocks", "analytics", "people"];
const ACTIONS = [["dismiss", "btn-paper"], ["warn", "btn-lime"], ["hide", "btn-cobalt"], ["ban", "btn-red"]];

const ReportCard = ({ r, onAct }) => (
  <div data-testid={`admin-report-${r.id}`} className="card-paper p-4">
    <div className="flex items-center gap-3">
      {r.pet && <Sticker pet={r.pet} size={52} bounce={false} />}
      <div className="flex-1 min-w-0">
        <div className="font-extrabold">{r.pet?.name || "unknown pet"} <span className="f-mono text-[16px] text-[var(--text-muted)]">owner: {r.pet?.owner_name || "?"}</span></div>
        <div className="f-mono text-[16px] text-[var(--text-muted)]">reported by {r.reporter_name || r.reporter_pet || "someone"} · {new Date(r.created_at).toLocaleString()}</div>
      </div>
      <span data-testid={`admin-report-status-${r.id}`} className={`f-mono text-[16px] px-2 py-0.5 rounded-full border-[1.5px] border-[var(--edge)] ${r.status === "auto-hidden" ? "bg-[var(--accent)] text-[var(--text)]" : "bg-[var(--surface)]"}`}>{r.status}</span>
    </div>
    <div className="mt-2 text-[16px]"><b>{r.reason}</b>{r.note ? ` — ${r.note}` : ""}</div>
    <details className="mt-2"><summary className="f-mono text-[16px] cursor-pointer">last {r.messages.length} messages</summary>
      <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">
        {r.messages.map((m) => <div key={m.id} className="f-mono text-[16px]"><b>{m.side}:</b> {m.kind === "photo" ? "[photo]" : m.text}</div>)}
      </div>
    </details>
    {["open", "auto-hidden"].includes(r.status) && (
      <div className="grid grid-cols-4 gap-1.5 mt-3">
        {ACTIONS.map(([a, c]) => <button key={a} data-testid={`admin-action-${a}-${r.id}`} onClick={() => onAct(r, a)} className={`btn ${c} text-[16px] px-2 py-2`}>{a}</button>)}
      </div>
    )}
  </div>
);

const Analytics = ({ rows }) => {
  const days = useMemo(() => {
    const by = {};
    rows.forEach((r) => { by[r.day] = by[r.day] || {}; const k = r.channel ? `${r.name}:${r.channel}` : r.name; by[r.day][k] = (by[r.day][k] || 0) + r.n; });
    return Object.entries(by).sort((a, b) => b[0].localeCompare(a[0]));
  }, [rows]);
  if (!days.length) return <p className="f-marker text-xl">no events yet.</p>;
  return (
    <div className="space-y-3">
      {days.map(([d, counts]) => (
        <div key={d} data-testid={`admin-analytics-day-${d}`} className="card-paper p-3">
          <div className="f-mono text-[16px] font-medium">{d}</div>
          <div className="grid grid-cols-2 gap-x-3 mt-1">
            {Object.entries(counts).sort().map(([k, n]) => <div key={k} className="flex justify-between text-[12.5px] border-b border-dashed border-[var(--border)] py-0.5"><span>{k.replace(/_/g, " ")}</span><b>{n}</b></div>)}
          </div>
        </div>
      ))}
    </div>
  );
};

export default function Admin() {
  const nav = useNavigate();
  const { loaded, signedIn } = useSignedIn();
  const [role, setRole] = useState(null);
  const [tab, setTab] = useState("reports");
  const [data, setData] = useState(null);

  useEffect(() => { if (signedIn) api.get("/me").then((r) => setRole(r.data.role)).catch(() => setRole("member")); }, [signedIn]);
  useEffect(() => {
    if (role !== "admin") return;
    setData(null);
    const path = { reports: "/admin/reports", blocks: "/admin/blocks", analytics: "/admin/analytics", people: "/users" }[tab];
    let live = true;
    api.get(path).then((r) => live && setData(r.data)).catch((e) => live && toast.error(errMsg(e)));
    return () => { live = false; };
  }, [role, tab]);

  const act = async (r, action) => {
    try { await api.post(`/admin/reports/${r.id}/action`, { action }); toast.success(`${action} done`); const { data: d } = await api.get("/admin/reports"); setData(d); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const setUserRole = async (u, newRole) => {
    try { await api.patch(`/users/${u.user_id}/role`, { role: newRole }); const { data: d } = await api.get("/users"); setData(d); } catch (e) { toast.error(errMsg(e)); }
  };

  if (loaded && !signedIn) return <Frame><SignInGate next="/admin" /></Frame>;
  if (role && role !== "admin") return <Frame><div className="px-8 mt-24 text-center"><p className="f-marker text-2xl">this page is for the sniffr admin only.</p><button onClick={() => nav("/swipe")} className="btn btn-paper mt-4">back to swiping</button></div></Frame>;
  return (
    <Frame scroll>
      <div data-testid="admin-page" className="px-4 pt-4 pb-8">
        <div className="flex items-center justify-between"><Wordmark className="text-[26px]" /><UserButton /></div>
        <h1 className="f-display f-hero text-[34px] mt-3">admin <span className="f-serif text-[var(--coral-ink)]">desk</span></h1>
        <div className="flex gap-1.5 mt-3 overflow-x-auto hide-scroll">
          {TABS.map((t) => <button key={t} data-testid={`admin-tab-${t}`} onClick={() => { if (t !== tab) { setData(null); setTab(t); } }} className={`pill min-h-[44px] ${tab === t ? "pill-on" : ""}`}>{t}</button>)}
        </div>
        <div className="mt-4 space-y-3">
          {!data && <p className="f-mono text-[16px]">loading…</p>}
          {data && tab === "reports" && (data.length ? data.map((r) => <ReportCard key={r.id} r={r} onAct={act} />) : <p className="f-marker text-xl">no reports. everyone's being a good boy.</p>)}
          {data && tab === "blocks" && (data.length ? data.map((b) => <div key={b.id} className="card-paper p-3 text-[16px]"><b>{b.pet_name}</b>'s human was blocked · <span className="f-mono text-[16px]">{new Date(b.created_at).toLocaleString()}</span></div>) : <p className="f-marker text-xl">no blocks yet.</p>)}
          {data && tab === "analytics" && <Analytics rows={data} />}
          {data && tab === "people" && (data.users || []).map((u) => (
            <div key={u.user_id} data-testid={`admin-user-${u.user_id}`} className="card-paper p-3 flex items-center justify-between gap-2">
              <span className="text-[16px] font-bold truncate">{u.email || u.user_id}{u.banned ? " · banned" : ""}</span>
              <select aria-label="role" value={u.role} onChange={(e) => setUserRole(u, e.target.value)} className="field w-auto py-1.5 text-[16px]">
                {(data.roles || []).map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}
