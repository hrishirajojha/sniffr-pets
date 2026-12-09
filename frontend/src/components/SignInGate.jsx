import { useNavigate } from "react-router-dom";
import { Modal } from "./Modal";
import { Lock } from "lucide-react";
import { Sticker } from "./Sticker";
import { Paw } from "./Doodles";

export const SignInGate = ({ next, pet, onClose }) => {
  const nav = useNavigate();
  return (
    <div data-testid="chat-sign-in-gate" className="min-h-full flex flex-col items-center justify-center px-7 text-center py-10">
      {pet ? <Sticker pet={pet} size={130} rotate={-6} /> : <Paw size={56} className="text-[var(--coral-ink)] wiggle" />}
      <h1 className="f-display f-hero text-[34px] mt-5">chat <span className="f-serif text-[var(--coral-ink)]">unlocks</span> with a quick sign-in</h1>
      <p className="text-[15px] font-medium mt-3 text-[var(--text-muted)]">so your pet, matches and messages follow you to every device. google or an email link, no passwords.</p>
      <button data-testid="btn-gate-sign-in" onClick={() => nav(`/sign-in?next=${encodeURIComponent(next)}`)} className="btn btn-red w-full text-lg mt-7"><Lock size={18} />sign in to chat</button>
      <button data-testid="btn-gate-keep-swiping" onClick={() => (onClose ? onClose() : nav("/swipe"))} className="btn btn-paper w-full mt-3">keep swiping for now</button>
      <p className="f-marker text-lg mt-5 -rotate-2">we never show your email or number to other humans.</p>
    </div>
  );
};

export const SignInModal = ({ open, next, onClose }) => (
  <Modal open={open} onClose={onClose} title="sign in to chat" testId="sign-in-modal" variant="center">
    <SignInGate next={next} onClose={onClose} />
  </Modal>
);
