import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import Landing from "./pages/Landing";
import Swipe from "./pages/Swipe";
import Create from "./pages/Create";
import Matches from "./pages/Matches";
import Report from "./pages/Report";
import PetPage from "./pages/PetPage";
import Top from "./pages/Top";
import Chat from "./pages/Chat";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/swipe" element={<Swipe />} />
        <Route path="/create" element={<Create />} />
        <Route path="/matches" element={<Matches />} />
        <Route path="/match/:id" element={<Report />} />
        <Route path="/match/:id/chat" element={<Chat />} />
        <Route path="/pet/:id" element={<PetPage />} />
        <Route path="/top" element={<Top />} />
        <Route path="*" element={<Landing />} />
      </Routes>
      <Toaster position="top-center" offset={{ top: 34 }} mobileOffset={{ top: 34 }} toastOptions={{ style: { fontFamily: "Cabinet Grotesk, sans-serif", fontWeight: 700, border: "2px solid #1B1A17", borderRadius: 14, boxShadow: "3px 3px 0 #1B1A17" } }} />
    </BrowserRouter>
  );
}

export default App;
