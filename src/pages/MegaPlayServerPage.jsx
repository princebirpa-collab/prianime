import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Play, Server, Lightbulb } from "lucide-react";

const PROVIDER_SERVERS = ["HD-1", "Vidstream-2", "Vidstream-1", "VidPlay"];

export default function MegaPlayServerPage() {
  const { episodeId, language = "sub" } = useParams();
  const [searchParams] = useSearchParams();
  const [ambientEnabled, setAmbientEnabled] = useState(true);
  const [ambientIntensity, setAmbientIntensity] = useState(55);
  const audio = language === "dub" ? "dub" : "sub";
  const server = searchParams.get("s") || "tcdn";
  const validId = /^\\d{1,12}$/.test(String(episodeId || ""));
  const validServer = /^[a-z0-9-]{1,24}$/i.test(server);

  const embedUrl = useMemo(() => {
    if (!validId || !validServer) return "";
    const url = new URL(`https://megaplay.buzz/stream/s-2/${episodeId}/${audio}`);
    url.searchParams.set("s", server);
    return url.toString();
  }, [episodeId, audio, server, validId, validServer]);

  if (!embedUrl) {
    return <main className="mx-auto max-w-3xl px-4 py-20"><div className="rounded-2xl border border-border bg-card p-6"><h1 className="text-xl font-semibold">MegaPlay source unavailable</h1><p className="mt-2 text-sm text-muted-foreground">This episode ID or server value is not valid.</p><Link to="/browse" className="mt-5 inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft className="h-4 w-4" /> Back to Browse</Link></div></main>;
  }

  const glow = ambientEnabled ? `0 0 ${Math.round(18 + ambientIntensity * 0.7)}px ${Math.round(5 + ambientIntensity * 0.25)}px rgba(210, 165, 70, ${ambientIntensity / 220}), 0 0 ${Math.round(35 + ambientIntensity)}px rgba(110, 75, 190, ${ambientIntensity / 500})` : "none";

  return (
    <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-10">
      <Link to="/browse" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Back</Link>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[10px] uppercase tracking-[.24em] text-primary">PRI-ANIME · Separate server</p><h1 className="mt-1 text-2xl font-semibold">MegaPlay Player</h1><p className="mt-1 text-xs text-muted-foreground">Episode ID {episodeId} · {audio.toUpperCase()} · source {server}</p></div>
        <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary"><Server className="h-4 w-4" /> Independent server page</span>
      </div>
      <section className="overflow-visible rounded-2xl border border-border/70 bg-black transition-shadow duration-500" style={{ boxShadow: glow }}>
        <div className="aspect-video w-full overflow-hidden rounded-2xl">
          <iframe key={embedUrl} src={embedUrl} title={`MegaPlay ${audio.toUpperCase()} episode ${episodeId}`} className="h-full w-full border-0" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="no-referrer-when-downgrade" />
        </div>
      </section>
      <section className="mt-4 rounded-xl border border-border/70 bg-card/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Lightbulb className={ambientEnabled ? "h-4 w-4 text-primary" : "h-4 w-4 text-muted-foreground"} /><h2 className="text-sm font-semibold">Ambient lighting</h2><span className="text-[10px] uppercase tracking-wider text-muted-foreground">Player halo</span></div>
          <button type="button" aria-pressed={ambientEnabled} onClick={() => setAmbientEnabled((value) => !value)} className="rounded-full border border-border px-3 py-2 text-xs font-semibold hover:border-primary/50">{ambientEnabled ? "ON · Disable" : "OFF · Enable"}</button>
        </div>
        <div className="mt-3 flex items-center gap-4">
          <label htmlFor="ambient-intensity" className="text-xs text-muted-foreground">Intensity</label>
          <input id="ambient-intensity" type="range" min="15" max="90" step="5" value={ambientIntensity} onChange={(event) => setAmbientIntensity(Number(event.target.value))} disabled={!ambientEnabled} className="w-full max-w-md accent-current" />
          <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{ambientIntensity}%</span>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Adjusts a soft decorative halo around the player. It does not sample colors from the provider video.</p>
      </section>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
        <section className="rounded-xl border border-border/70 bg-card/50 p-4">
          <h2 className="text-sm font-semibold">MegaPlay server options</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">The provider lists these server choices for SUB and DUB. Choose the server inside the provider player controls.</p>
          <div className="mt-3 flex flex-wrap gap-2">{PROVIDER_SERVERS.map((name) => <span key={name} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">{name}</span>)}</div>
        </section>
        <a href={embedUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 self-start rounded-full border border-border px-4 py-3 text-xs font-semibold hover:border-primary/60"><ExternalLink className="h-4 w-4" /> Open provider directly</a>
      </div>
      <p className="mt-4 text-[10px] leading-5 text-muted-foreground">Video is hosted by the provider. PRI-ANIME does not guarantee availability.</p>
    </main>
  );
}
