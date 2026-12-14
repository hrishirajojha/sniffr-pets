import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider } from "@clerk/react";
import { useTheme } from "../../lib/theme";

// Clerk renders its own DOM, so it gets the theme tokens as concrete values per theme
const TOKENS = {
  light: { surface: "#FFFFFF", surface2: "#FFF1E6", text: "#3B2A25", muted: "#6E5850", border: "#EADBD0", placeholder: "#8A746A", danger: "#B42318", onAccent: "#3B2A25" },
  dark: { surface: "#2A2330", surface2: "#352C3B", text: "#FFF3E8", muted: "#CDBCB2", border: "#4A3F4F", placeholder: "#A8978E", danger: "#FF9A85", onAccent: "#2A1C18" },
};
const appearanceFor = (theme) => {
  const t = TOKENS[theme] || TOKENS.light;
  return {
    elements: {
      formFieldInput: { border: `2px solid ${t.border}`, borderRadius: "20px", minHeight: "44px", caretColor: t.text, fontFamily: "'Bricolage Grotesque', 'DM Sans', system-ui, sans-serif", fontWeight: 500, fontSize: "15px", letterSpacing: "0.01em", ...(theme === "dark" ? {} : { color: "#1F1B16" }) },
      formFieldLabel: { fontFamily: "'Bricolage Grotesque', 'DM Sans', system-ui, sans-serif", fontWeight: 500, fontSize: "13px", letterSpacing: "0.01em" },
      formButtonPrimary: { minHeight: "48px", borderRadius: "999px", color: "#3B2A20", backgroundColor: "#FFF8EC", backgroundImage: "none", border: "4px solid #fff", boxShadow: "0 3px 8px rgba(59,42,32,.22)", textTransform: "lowercase", overflow: "visible", "&:hover": { backgroundColor: "#F2EBDD" }, "&:focus": { boxShadow: "0 3px 8px rgba(59,42,32,.22)" }, fontFamily: "'Bricolage Grotesque', 'DM Sans', system-ui, sans-serif", fontWeight: 600, fontSize: "15px", letterSpacing: "0.01em", textTransform: "none" },
      socialButtonsBlockButton: { minHeight: "48px", borderRadius: "999px", color: "#3B2A20", backgroundColor: "#FFF8EC", border: "4px solid #fff", boxShadow: "0 3px 8px rgba(59,42,32,.22)", fontFamily: "'Bricolage Grotesque', 'DM Sans', system-ui, sans-serif", fontWeight: 600, fontSize: "15px", letterSpacing: "0.01em", "&:hover": { backgroundColor: "#F2EBDD" } },
      socialButtonsBlockButtonText: { fontFamily: "'Bricolage Grotesque', 'DM Sans', system-ui, sans-serif", fontWeight: 600, fontSize: "15px", letterSpacing: "0.01em" },
      footer: { background: t.surface }, footerActionText: { color: t.muted }, footerActionLink: { color: theme === "dark" ? "#FF9A85" : "#B9452F" },
    },
    variables: {
      colorPrimary: "#FF8A73", colorPrimaryForeground: t.onAccent, colorBackground: t.surface, colorForeground: t.text, colorText: t.text,
      colorMutedForeground: t.muted, colorTextSecondary: t.muted, colorInput: t.surface2, colorInputBackground: t.surface2, colorInputForeground: t.text, colorInputText: t.text,
      colorBorder: t.border, colorDanger: t.danger, colorNeutral: t.text, colorShimmer: "transparent", fontFamily: "'Instrument Serif', serif", fontSize: "18px", borderRadius: "20px",
    },
  };
};

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export default function ClerkAuthProvider({ children }) {
  const navigate = useNavigate();
  const theme = useTheme();
  const [config, setConfig] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const cfg = await (await fetch(`${BACKEND_URL}/api/clerk/config`)).json();
        if (cfg.enabled) return cancelled || setConfig(cfg);
      } catch {}
      if (cancelled) return;
      if (attempt >= 20) return setUnavailable(true);
      setTimeout(() => load(attempt + 1), 1500);
    };
    load();
    return () => { cancelled = true; };
  }, []);

  if (unavailable) return <p style={{ padding: 24 }}>Sign-in is unavailable right now. Refresh the page to try again.</p>;
  if (!config) return null;
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearanceFor(theme)}
      localization={{ formFieldInputPlaceholder__emailAddress: "e.g. you@example.com", formButtonPrimary: "email me a link", socialButtonsBlockButton: "continue with {{provider|titleize}}" }}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
