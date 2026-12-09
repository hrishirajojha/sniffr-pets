import { toast } from "sonner";
import { EMERGENT_URL, ev } from "../lib/api";
import { Burst } from "./Doodles";

export const maybeEmergentToast = (count) => {
  if (count !== 3 || localStorage.getItem("sniffr_vibe_toast")) return;
  localStorage.setItem("sniffr_vibe_toast", "1");
  setTimeout(() => toast.custom(() => (
    <a data-testid="vibe-coded-toast" href={EMERGENT_URL} onClick={() => ev("emergent_clicked")} target="_blank" rel="noopener noreferrer"
      className="relative block w-[290px] mt-3 mx-auto bg-[var(--surface)] border-[3px] border-[var(--edge)] rounded-2xl p-4 pr-6 shadow-soft -rotate-2 sticker-in" style={{ "--r": "-2deg" }}>
      <Burst size={40} className="absolute -top-3 -right-3 text-[var(--lime)]" />
      <div className="f-mono text-[10px] text-[var(--text-muted)]">psst. 3 matches in</div>
      <div className="font-extrabold text-[15px] leading-snug mt-1">this app was vibe-coded in an afternoon. <span className="hl">build yours →</span></div>
    </a>
  ), { duration: 9000, unstyled: true, style: { border: "none", boxShadow: "none", background: "transparent" } }), 1800);
};
