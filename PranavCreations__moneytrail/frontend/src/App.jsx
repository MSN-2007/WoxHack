import { useState } from "react";
import Navbar from "./components/landing/Navbar";
import HeroSection from "./components/landing/HeroSection";
import TrustSection from "./components/landing/TrustSection";
import FeaturesSection from "./components/landing/FeaturesSection";
import LivePreviewSection from "./components/landing/LivePreviewSection";
import HowItWorksSection from "./components/landing/HowItWorksSection";
import CtaFooter from "./components/landing/CtaFooter";
import LoginModal from "./components/landing/LoginModal";
import DashboardShell from "./components/dashboard/DashboardShell";

export default function App() {
  const [view, setView] = useState("landing"); // "landing" | "dashboard"
  const [loginOpen, setLoginOpen] = useState(false);
  const [analystEmail, setAnalystEmail] = useState("analyst@moneytrail.ai");

  const openDashboard = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setView("dashboard");
  };

  if (view === "dashboard") {
    return (
      <DashboardShell
        analystEmail={analystEmail}
        onBackHome={() => {
          window.scrollTo({ top: 0, behavior: "smooth" });
          setView("landing");
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#171717]">
      <Navbar
        onOpenDashboard={openDashboard}
        onOpenLogin={() => setLoginOpen(true)}
      />
      <main>
        <HeroSection onExplorePlatform={openDashboard} />
        <TrustSection />
        <FeaturesSection />
        <LivePreviewSection onOpenDashboard={openDashboard} />
        <HowItWorksSection />
      </main>
      <CtaFooter onStartAnalysing={openDashboard} />

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={(email) => {
          setAnalystEmail(email);
          setLoginOpen(false);
          openDashboard();
        }}
      />
    </div>
  );
}
