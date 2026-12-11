import { toast } from "@/lib/toast";
import { EMERGENT_URL, ev } from "../lib/api";

export const maybeEmergentToast = (count) => {
  if (count !== 3 || localStorage.getItem("sniffr_vibe_toast")) return;
  localStorage.setItem("sniffr_vibe_toast", "1");
  setTimeout(() => toast.custom(() => (
    <a data-testid="vibe-coded-toast" href={EMERGENT_URL} onClick={() => ev("emergent_clicked")} target="_blank" rel="noopener noreferrer"
      className="toast-kraft w-[300px] mx-auto">
      <img src="/art/prop-bone.png" alt="" className="w-8 h-8 object-contain shrink-0" />
      <span><span className="kicker block">3 matches in</span>This app was built in an afternoon. <span className="link">Build yours</span></span>
    </a>
  ), { duration: 9000, unstyled: true, style: { border: "none", boxShadow: "none", background: "transparent" } }), 1800);
};
