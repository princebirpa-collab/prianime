import { Outlet, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import NavBar from "@/components/layout/NavBar";
import Footer from "@/components/layout/Footer";

export default function Layout() {
  const { pathname } = useLocation();
  const adSlotRef = useRef(null);
  const [adDismissed, setAdDismissed] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [pathname]);

  useEffect(() => {
    const slot = adSlotRef.current;
    if (!slot || adDismissed) return;
    window.atOptions = { key: "4b24d350aaefbfd0dc60c882142daffc", format: "iframe", height: 60, width: 468, params: {} };
    const loader = document.createElement("script");
    loader.src = "https://bauval.org/22/4b24d350aaefbfd0dc60c882142daffc";
    loader.async = true;
    loader.setAttribute("data-cfasync", "false");
    slot.appendChild(loader);
    return () => slot.replaceChildren();
  }, [adDismissed]);

  return (
    <div className="prianime-experience relative flex min-h-screen flex-col overflow-x-hidden experience-modern">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">Skip to content</a>
      <NavBar />
      <main id="main-content" className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  );
}
