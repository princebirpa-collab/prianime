import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

function DiscordIcon({ className = "h-6 w-6" }) { return <svg className={className} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M13.545 2.907a13.2 13.2 0 0 0-3.257-1.011.05.05 0 0 0-.052.025c-.141.25-.297.577-.406.833a12.2 12.2 0 0 0-3.658 0a8 8 0 0 0-.412-.833a.05.05 0 0 0-.052-.025c-1.125.194-2.22.534-3.257 1.011a.04.04 0 0 0-.021.018C.356 6.024-.213 9.047.066 12.032q.003.022.021.037a13.3 13.3 0 0 0 3.995 2.02a.05.05 0 0 0 .056-.019q.463-.63.818-1.329a.05.05 0 0 0-.01-.059l-.018-.011a9 9 0 0 1-1.248-.595a.05.05 0 0 0-.02-.066l.015-.019q.127-.095.248-.195a.05.05 0 0 1 .051-.007c2.619 1.196 5.454 1.196 8.041 0a.05.05 0 0 a.053.007q.121.095.248.195a.05.05 0 0 1-.004.085a8 8 0 0 1-1.249.594a.05.05 0 0 0-.03.03a.05.05 0 0 0 .003.041c.24.465.515.909.817 1.329a.05.05 0 0 0 .056.019a13.2 13.2 0 0 0 4.001-2.02a.03.03 0 0 0 .021-.019c.334-3.451-.559-6.449-2.366-9.106a.03.03 0 0 0-.02-.019"/></svg>; }

const DISMISS_KEY = "prianime-discord-popup-dismissed:v1";

export default function DiscordCommunityPopup() {
  const [visible, setVisible] = useState(false);
  const [dontShow, setDontShow] = useState(false);

  useEffect(() => {
    try { if (localStorage.getItem(DISMISS_KEY) === "1") return; } catch {}
    const timer = window.setTimeout(() => setVisible(true), 4500);
    return () => window.clearTimeout(timer);
  }, []);

  const close = () => {
    if (dontShow) {
      try { localStorage.setItem(DISMISS_KEY, "1"); } catch {}
    }
    setVisible(false);
  };

  if (!visible) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="discord-popup-title">
      <section className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#351010] bg-[#100404] p-6 text-white shadow-2xl">
        <button type="button" onClick={close} aria-label="Close community popup" className="absolute right-4 top-4 rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
        <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-[#8b1616] shadow-lg"><DiscordIcon className="h-7 w-7" /></div>
        <p className="text-xs font-semibold uppercase tracking-[.25em] text-[#d33]">PRI-ANIME Community</p>
        <h2 id="discord-popup-title" className="mt-2 text-2xl font-bold">Join the anime community</h2>
        <p className="mt-3 text-sm leading-6 text-white/70">Meet fellow anime fans, share recommendations, and join community events.</p>
        <a href="https://discord.gg/2meCrBHQw" target="_blank" rel="noopener noreferrer" onClick={close} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#8b1616] px-5 py-3 font-semibold text-white transition hover:bg-[#a32020]"><DiscordIcon className="h-4 w-4" /> Join Discord</a>
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-white/60"><input type="checkbox" checked={dontShow} onChange={(event) => setDontShow(event.target.checked)} className="accent-[#D0A839]" /> Don't show again</label>
        <button type="button" onClick={close} className="mt-3 w-full rounded-xl px-4 py-2 text-sm text-white/65 hover:bg-white/5">Not now</button>
      </section>
    </div>, document.body
  );
}
