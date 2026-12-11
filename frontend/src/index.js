import { BEAN_TILE, BEAN_PAW } from "./lib/beans";
import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/index.css";
import App from "@/App";
import { initTheme } from "@/lib/theme";

initTheme();
document.documentElement.style.setProperty("--pawlines", "url(/art/pattern-paw-lines.svg)");
document.documentElement.style.setProperty("--bean-tile", BEAN_TILE);
document.documentElement.style.setProperty("--bean-paw", BEAN_PAW);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
