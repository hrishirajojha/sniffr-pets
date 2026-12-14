import "@/App.css";
import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Link, useSearchParams, useLocation, useNavigate, useParams } from "react-router-dom";
import { Toaster } from "sonner";
import { MotionConfig } from "framer-motion";
import { SignIn, SignUp } from "@clerk/react";
import ClerkAuthProvider from "./components/auth/ClerkAuthProvider";
import { SessionSync, useSignedIn, whenLinked } from "./lib/session";
import { http, deviceId, isDemo, setActivePet, getActivePet } from "./lib/api";
import Frame, { useWidth } from "./components/Frame";
import Landing from "./pages/Landing";
import Swipe from "./pages/Swipe";

const Create = lazy(() => import("./pages/Create"));
const Inbox = lazy(() => import("./pages/Inbox"));
const Report = lazy(() => import("./pages/Report"));
const PetPage = lazy(() => import("./pages/PetPage"));
const Top = lazy(() => import("./pages/Top"));
const World = lazy(() => import("./pages/World"));
import { SceneBack } from "./components/Backs";
const Chat = lazy(() => import("./pages/Thread"));
const Admin = lazy(() => import("./pages/Admin"));
const Kit = lazy(() => import("./pages/Kit"));

const AuthPage = ({ mode }) => {
  const [q] = useSearchParams();
  const next = q.get("next") || "/inbox";
  const pet = ["/my-pet", "/create"].includes(next);
  return (
    <div data-testid="auth-page" className="fixed inset-0 z-[90] overflow-y-auto fade-in" style={{ backgroundColor: "#F6EFDF" }}>
      <div className="fixed inset-0 pointer-events-none"><SceneBack kind="garden" /></div>
      <div className="relative min-h-full flex flex-col items-center justify-center px-3 py-10 lg:py-[2vh] text-center"><div data-testid="auth-panel" className="auth-panel paper-panel w-full max-w-[560px] px-4 py-8 md:px-10 md:py-10 lg:py-[2.4vh] flex flex-col items-center">
        <h2 data-testid="auth-title" className="t-h2 max-w-[640px]">{pet ? <>Sign in to <em>save</em> your pet</> : <>Sign in to <em>keep</em> your pack</>}</h2>
        <p data-testid="auth-subline" className="t-body mt-4 mb-8 lg:mt-[1vh] lg:mb-[1.6vh]">{pet ? "So your pet's profile, matches and treats stay safe on every device." : "So your pet, matches and chats follow you to every device."}</p>
        <img data-testid="btn-peek" src="/art/peek-golden.png" alt="" aria-hidden="true" className="w-[64px] -mb-[7px] relative z-[1] pointer-events-none" />
        {mode === "in" ? <SignIn routing="path" path="/sign-in" signUpUrl={`/sign-up?next=${encodeURIComponent(next)}`} withSignUp fallbackRedirectUrl={next} />
          : <SignUp routing="path" path="/sign-up" signInUrl={`/sign-in?next=${encodeURIComponent(next)}`} fallbackRedirectUrl={next} />}
        <Link to="/" data-testid="auth-not-now" className="btn-text inline-flex items-center mt-6 lg:mt-[1.6vh]">not now</Link>
      </div></div>
    </div>
  );
};

// "my pet" and the bone sticker land here: sign in first, then your own pet page, or step 1 if you have no pet yet
const MyPet = () => {
  const { loaded, signedIn } = useSignedIn();
  const nav = useNavigate();
  useEffect(() => {
    if (!loaded) return undefined;
    if (!signedIn) {
      const me = isDemo() && getActivePet();
      nav(me ? `/pet/${me.id}` : "/sign-in?next=/my-pet", { replace: true });
      return undefined;
    }
    let off = false;
    (async () => {
      for (let i = 0; i < 50 && !whenLinked(); i++) await new Promise((r) => setTimeout(r, 100));
      await whenLinked();
      if (off) return;
      const me = getActivePet();
      nav(me ? `/pet/${me.id}` : "/create", { replace: true });
    })();
    return () => { off = true; };
  }, [loaded, signedIn, nav]);
  return <Wait />;
};

const DemoBoot = () => {
  useEffect(() => {
    if (!isDemo() || getActivePet()) return;
    http.post("/demo/setup", { device_id: deviceId() }).then(({ data: p }) => setActivePet({ id: p.id, name: p.name, photo_url: p.photo_url, species: p.species, crop: p.crop, frame: p.frame })).catch(() => {});
  }, []);
  return null;
};

// bottom-centre toasts that never sit on the hero stickers or the swipe buttons
const Toasts = () => {
  const { pathname } = useLocation();
  const [off, setOff] = useState(24);
  useEffect(() => {
    const calc = () => {
      const H = window.innerHeight, base = window.innerWidth < 768 ? 16 : 24;
      let o = base;
      const acts = document.querySelector("[data-testid='swipe-actions']")?.getBoundingClientRect();
      if (acts && acts.bottom > 0 && H - acts.bottom < base + 64) o = Math.max(o, H - acts.top + 8);
      const stk = document.querySelector("[data-testid='rh-ctas']")?.getBoundingClientRect();
      if (stk && stk.bottom > 0 && stk.top < H && H - stk.bottom < base + 64) o = Math.max(o, H - stk.top + 12);
      if (document.querySelector("[data-testid='match-screen-overlay']")) o = base; // sits over the paws, never over the match buttons
      setOff(Math.round(o));
    };
    calc();
    const t = setInterval(calc, 400);
    window.addEventListener("resize", calc);
    return () => { clearInterval(t); window.removeEventListener("resize", calc); };
  }, [pathname]);
  return <Toaster position="bottom-center" offset={{ bottom: off }} mobileOffset={{ bottom: off, left: 16, right: 16 }} duration={3000} toastOptions={{ className: "toast-kraft", style: { fontFamily: "var(--ui)", fontSize: 14, fontWeight: 500, letterSpacing: "0.01em", color: "var(--ink)", border: "1px solid var(--rule)", borderRadius: 6, boxShadow: "none", background: "var(--kraft)" } }} style={{ zIndex: 200 }} />;
};

const Wait = () => <Frame><div className="h-full" /></Frame>;

// laptops: match list + open chat side by side; phones: list, then chat
const Messenger = () => {
  const { id } = useParams();
  const desk = useWidth() >= 1024;
  if (!desk) return id ? <Chat /> : <Inbox />;
  return <Inbox Pane={Chat} chatId={id} />;
};

function App() {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="always" transition={{ duration: 0.2 }}>
      <ClerkAuthProvider>
        <SessionSync />
        <DemoBoot />
        <Suspense fallback={<Wait />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/swipe" element={<Swipe />} />
            <Route path="/create" element={<Create />} />
            <Route path="/my-pet" element={<MyPet />} />
            <Route path="/inbox" element={<Messenger />} />
            <Route path="/matches" element={<Messenger />} />
            <Route path="/match/:id" element={<Report />} />
            <Route path="/chat/:id" element={<Messenger />} />
            <Route path="/pet/:id" element={<PetPage />} />
            <Route path="/top" element={<Top />} />
            <Route path="/world" element={<World />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/kit" element={<Kit />} />
            <Route path="/sign-in/*" element={<AuthPage mode="in" />} />
            <Route path="/sign-up/*" element={<AuthPage mode="up" />} />
            <Route path="*" element={<Landing />} />
          </Routes>
        </Suspense>
      </ClerkAuthProvider>
      </MotionConfig>
      <Toasts />
    </BrowserRouter>
  );
}

export default App;
