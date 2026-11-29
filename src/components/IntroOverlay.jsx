import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import IntroDetailsShowcase from "@/components/IntroDetailsShowcase";
import { Volume2, VolumeX, UserRound, ArrowRight, Sparkles } from "lucide-react";

const KEY = "prianime-intro-completed:v4";
const BASE = (import.meta.env.VITE_R2_PUBLIC_BASE_URL || "").replace(/\\/+$/, "");
const asset = (name) => BASE ? `${BASE}/${name}` : `/${name}`;
function seen() { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } }

export default function IntroOverlay() {
  const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [visible, setVisible] = useState(() => location.pathname === "/" && !seen());
  const [picker, setPicker] = useState(false);
  const videoRef = useRef(null);
  const panelRef = useRef(null);
  const dismiss = () => { try { localStorage.setItem(KEY, "1"); sessionStorage.setItem(KEY, "1"); } catch {} setVisible(false); };
  useEffect(() => {
    if (!visible) return;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    panel?.querySelector("button")?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") { dismiss(); return; }
      if (event.key !== "Tab" || !panel) return;
      const nodes = panel.querySelectorAll('button,a[href]');
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = priorOverflow; document.removeEventListener("keydown", onKey); };
  }, [visible]);
  if (!visible) return null;
  return createPortal(<div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="pri-intro-title" className="fixed inset-0 z-[2147483647] h-[100dvh] w-full overflow-y-auto bg-black text-white">
    <section className="relative isolate flex min-h-[100dvh] items-center justify-center overflow-hidden">
      {!reduceMotion && <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" src={asset("bg.mp4.mp4")} poster="/zenitsu-intro.webp" autoPlay muted loop playsInline preload="none" aria-hidden="true" />}
      <div className="absolute inset-0 bg-black/65"/><div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/45"/>
      <a href="/about-owner" target="_blank" rel="noopener noreferrer" className="absolute right-5 top-5 z-20 rounded-full border border-white/25 bg-black/40 px-4 py-3 text-xs"><UserRound className="inline h-4 w-4"/> About Owner</a>
      <div className="relative z-10 flex flex-col items-center px-5 text-center">
        <h1 id="pri-intro-title" className="font-display text-6xl font-semibold tracking-widest sm:text-8xl lg:text-9xl">PRI-ANIME</h1>
        <div className="mt-5 h-px w-24 bg-white/70"/><p className="mt-5 text-xs uppercase tracking-[.3em] text-white/75">Discover. Watch. Repeat.</p>
        <div className="mt-9 flex flex-col items-center gap-3"><button onClick={()=>setPicker(true)} className="min-w-[220px] rounded-xl border border-white/70 bg-white px-8 py-4 font-bold text-black">Choose experience</button><button onClick={dismiss} className="rounded-full px-5 py-2 text-xs uppercase tracking-widest text-white/70">Skip intro</button><a href="https://discord.gg/2meCrBHQw" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-white/20 bg-white/10 px-7 py-3 text-sm">Discord Community</a></div>
      </div>
    </section>
    {picker && <div className="fixed inset-0 z-30 flex items-center justify-center p-4"><div className="absolute inset-0 bg-black/65" onClick={()=>setPicker(false)}/><div className="relative w-full max-w-4xl border border-white/15 bg-black/90 p-6"><button onClick={()=>setPicker(false)} className="absolute right-4 top-4 rounded-xl border border-white/15 px-3 py-2" aria-label="Close experience picker">Close</button><div className="text-center"><p className="text-xs uppercase tracking-[.35em] text-white/60">Select universe</p><h2 className="mt-3 text-3xl font-bold">Choose your experience</h2></div><div className="mt-7 grid gap-4 sm:grid-cols-3">{[{name:"PRI-ANIME",desc:"Anime discovery",url:"/"},{name:"PRI-SHOW",desc:"Series experience",url:"/shows"},{name:"PRI-MOVIE",desc:"Movie experience",url:"/movies"}].map((b)=><button key={b.name} onClick={()=>{dismiss();location.assign(b.url)}} className="border border-white/15 bg-white/[.06] p-6 text-left transition hover:border-white/50"><Sparkles className="h-6 w-6"/><h3 className="mt-4 text-xl font-semibold">{b.name}</h3><p className="mt-2 text-sm text-white/60">{b.desc}</p><span className="mt-5 inline-flex items-center gap-2 text-sm">Enter <ArrowRight className="h-4 w-4"/></span></button>)}</div></div></div>}
    <IntroDetailsShowcase/>
  </div>,document.body);
}
