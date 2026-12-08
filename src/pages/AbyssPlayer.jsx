import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Play } from "lucide-react";

function decodePayload(value) {
  try {
    const decoded = decodeURIComponent(escape(window.atob(value)));
    const rows = JSON.parse(decoded);
    if (!Array.isArray(rows)) return [];
    return rows.filter((row) => {
      if (!row || typeof row.language !== "string" || typeof row.link !== "string") return false;
      try { return new URL(row.link).origin === "https://player.abyssplayer.com"; } catch { return false; }
    });
  } catch { return []; }
}

export default function AbyssPlayer() {
  const [params] = useSearchParams();
  const items = useMemo(() => decodePayload(params.get("data") || ""), [params]);
  const [selected, setSelected] = useState(0);
  const active = items[selected];
  return (
    <main className="min-h-screen bg-[#050508] px-3 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5"><p className="text-[10px] font-bold uppercase tracking-[.25em] text-amber-400">PRI-ANI-ANIME · MULTI-LANGUAGE</p><h1 className="mt-2 text-2xl font-semibold">Abyss Player</h1><p className="mt-1 text-xs text-white/45">Choose an available audio language.</p></header>
        {items.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/[.03] p-6 text-sm text-white/60">No valid language links were provided. Return to the episode and choose another server.</div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Audio language">
              {items.map((item, index) => <button key={item.language} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className={`rounded-full border px-4 py-2.5 text-xs font-semibold transition ${selected === index ? "border-red-500 bg-red-600 text-white" : "border-white/15 bg-white/[.04] text-white/70 hover:border-red-400/60"}`}>{item.language}</button>)}
            </div>
            <section className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
              <iframe key={active.link} src={active.link} title={`Abyss player - ${active.language}`} className="absolute inset-0 h-full w-full border-0" allowFullScreen allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="no-referrer" />
              <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-[10px] text-white/70"><Play className="h-3 w-3" /> {active.language}</span>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
