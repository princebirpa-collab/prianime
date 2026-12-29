import { useState } from "react";
import { MousePointer2, X } from "lucide-react";
import CursorSettingsPanel from "./CursorSettingsPanel";

export default function CursorSettingsCorner() {
  const [open, setOpen] = useState(false);
  return (
    <div className="fixed bottom-5 right-5 z-[95] flex flex-col items-end gap-2">
      {open && (
        <section aria-label="Cursor effect settings" className="w-[min(290px,calc(100vw-32px))] rounded-2xl border border-white/10 bg-[#101116]/95 p-3 text-white shadow-[0_16px_50px_rgba(0,0,0,.6)] backdrop-blur-xl">
          <header className="mb-2 flex items-center justify-between px-1">
            <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-white/80"><MousePointer2 className="h-3.5 w-3.5 text-[#22B6C3]" /> Cursor</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close cursor settings" className="rounded-md p-1 text-white/55 hover:bg-white/10 hover:text-white"><X className="h-3.5 w-3.5" /></button>
          </header>
          <CursorSettingsPanel compact />
        </section>
      )}
      <button type="button" onClick={() => setOpen(value => !value)} aria-label={open ? "Close cursor settings" : "Open cursor settings"} aria-expanded={open} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-[#111318]/95 text-[#22B6C3] shadow-[0_8px_28px_rgba(0,0,0,.5)] transition hover:border-[#22B6C3]/50 hover:bg-[#171b20] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22B6C3]">
        {open ? <X className="h-5 w-5" /> : <MousePointer2 className="h-5 w-5" />}
      </button>
    </div>
  );
}
