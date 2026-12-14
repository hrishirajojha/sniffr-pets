import { Peek } from "./Kit";
import { useNavigate } from "react-router-dom";
import { Modal } from "./Modal";
import { EdgePets } from "./Patterns";

export const SignInGate = ({ next, onClose, bare = false }) => {
  const nav = useNavigate();
  return (
    <div data-testid="chat-sign-in-gate" className={`relative flex items-center justify-center px-4 py-16 md:py-24 ${bare ? "min-h-[calc(100dvh-84px)]" : "min-h-full overflow-hidden"}`}>
      {!bare && <EdgePets size={120} />}
      <div className="relative z-[1] panel !bg-[var(--paper)] w-full max-w-[520px] px-7 py-10 md:px-12 md:py-12 flex flex-col items-center text-center">
        <img src="/art/prop-paw-stamp.png" alt="" className="w-16 h-16 object-contain" />
        <h2 className="t-h2 mt-5">Chat <em>unlocks</em> with a quick sign-in</h2>
        <p className="t-body mt-4">So your pet, matches and messages follow you to every device. Google or an email link, no passwords.</p>
        <button data-testid="btn-gate-sign-in" onClick={() => nav(`/sign-in?next=${encodeURIComponent(next)}`)} className="btn btn-red mt-8"><Peek pet="golden" />sign in to chat</button>
        <button data-testid="btn-gate-keep-swiping" onClick={() => (onClose ? onClose() : nav("/swipe?view=cards"))} className="btn mt-3">keep swiping for now</button>
        <p className="text-[16px] text-[var(--ink-2)] mt-6">We never show your email or number to other humans.</p>
      </div>
    </div>
  );
};

export const SignInModal = ({ open, next, onClose }) => (
  <Modal open={open} onClose={onClose} title="sign in to chat" testId="sign-in-modal" variant="center">
    <SignInGate next={next} onClose={onClose} />
  </Modal>
);
