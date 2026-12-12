import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar";
import BottomNav from "../components/BottomNav";
import IntelligentAssistant from "../components/IntelligentAssistant";

export default function MainLayout() {
  const location = useLocation();
  const isHome = location.pathname === "/";

  return (
    <IntelligentAssistant>
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-[#eef3ef]">
      <Navbar />
      <main className={`page-container flex-1 ${isHome ? "pt-[54px] md:pt-[74px]" : "pt-[64px]"} px-3 md:px-4`}>
        <Outlet />
      </main>
      <footer className="pb-[104px] md:pb-6" />
      <BottomNav />
    </div>
    </IntelligentAssistant>
  );
}
