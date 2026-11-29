import { useEffect, useState } from "react";

const phases = ["Opening the catalogue", "Preparing your experience", "Almost there"];

export default function PriLoadingScreen({ compact = false }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setPhase((value) => (value + 1) % phases.length), 1800);
    return () => window.clearInterval(timer);
  }, []);
  return <div role="status" aria-live="polite" aria-label="Loading PRI-ANIME" className={compact ? "grid min-h-[45vh] place-items-center bg-[#06050B] px-5 text-white" : "fixed inset-0 z-[9999] grid place-items-center overflow-hidden bg-[#06050B] px-5 text-white"}>
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(208,168,57,.12),transparent_55%)]"/>
    <div className="relative flex w-full max-w-sm flex-col items-center text-center">
      <div className="relative mb-8 grid h-24 w-24 place-items-center">
        <div className="absolute inset-0 rounded-full border border-[#D0A839]/25"/>
        <div className="absolute inset-1 rounded-full border-2 border-transparent border-t-[#D0A839] border-r-[#FFE0C2]/70 animate-spin"/>
        <div className="absolute inset-3 rounded-full border border-[#D0A839]/20"/>
        <span className="font-serif text-2xl tracking-[.12em] text-[#D0A839]">PRI</span>
      </div>
      <p className="text-[11px] font-semibold tracking-[.38em] text-[#D0A839]">PRI-ANIME</p>
      <h1 className="mt-3 font-serif text-3xl tracking-wide text-white">The Gilded Theatre</h1>
      <p className="mt-3 min-h-5 text-xs tracking-wide text-white/55">{phases[phase]}…</p>
      <div className="mt-8 h-[2px] w-full overflow-hidden bg-white/10"><div className="h-full w-1/3 animate-[pri-loading_1.7s_ease-in-out_infinite] bg-gradient-to-r from-[#D0A839] to-[#FFE0C2]"/></div>
      <p className="mt-5 text-[10px] tracking-[.2em] text-white/30">DISCOVER · SAVE · EXPLORE</p>
    </div>
    <style>{`@keyframes pri-loading { 0% { transform: translateX(-110%); } 100% { transform: translateX(340%); } } @media (prefers-reduced-motion: reduce) { .animate-spin { animation-duration: 8s; } }`}</style>
  </div>;
}