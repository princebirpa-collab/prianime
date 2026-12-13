import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, Clock3, Play, Star, Tv, Film } from "lucide-react";
import { buildVidriftUrl } from "@/player/servers";

function dateLabel(value) {
  if (!value) return "Release date unavailable";
  const parsed = new Date(value.length === 4 ? value + "-01-01" : value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" }).format(parsed);
}

export default function MediaDetail() {
  const { kind = "tv", id = "" } = useParams();
  const navigate = useNavigate();
  const isTv = kind === "tv";
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [playerOpen, setPlayerOpen] = useState(false);
  const playerSectionRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetch("/api/catalog-feed?detail=1&kind=" + encodeURIComponent(kind) + "&id=" + encodeURIComponent(id), { headers: { Accept: "application/json" } })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not load title details.");
        return data;
      })
      .then((data) => { if (active) { setItem(data); setSeason(Number(data.seasonList?.find((s) => s.season > 0)?.season || 1)); } })
      .catch((err) => { if (active) setError(err.message || "Could not load title details."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, id]);

  const seasons = item?.seasonList?.filter((s) => Number(s.season) > 0) || [];
  const selectedSeason = seasons.find((s) => Number(s.season) === Number(season));
  const episodeCount = selectedSeason?.episodes || (isTv ? Math.max(1, Math.min(item?.episodes || 1, 80)) : 1);
  const playerId = String(item?.playbackId || (/^[0-9]+$/.test(String(id)) ? id : ""));
  const canOpenPlayer = /^[0-9]+$/.test(playerId);
  const embeddedPlayerUrl = canOpenPlayer ? buildVidriftUrl({ type: kind, tmdbId: playerId, season, episode, title: item?.title || "" }) : "";
  const play = () => setPlayerOpen(true);

  useEffect(() => {
    if (playerOpen) playerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [playerOpen]);

  if (loading) return <main className="min-h-[65vh] bg-[#06050B] px-4 py-20 text-white"><div className="mx-auto max-w-6xl animate-pulse"><div className="h-8 w-48 rounded bg-white/10"/><div className="mt-8 grid gap-8 md:grid-cols-[260px_1fr]"><div className="aspect-[2/3] rounded-xl bg-white/10"/><div className="space-y-4"><div className="h-10 w-3/4 rounded bg-white/10"/><div className="h-4 w-full rounded bg-white/10"/><div className="h-4 w-5/6 rounded bg-white/10"/></div></div></div></main>;
  if (error || !item) return <main className="min-h-[65vh] bg-[#06050B] px-4 py-20 text-white"><div className="mx-auto max-w-2xl rounded-xl border border-[#E5435E]/30 p-6"><p className="font-semibold">Details unavailable</p><p className="mt-2 text-sm text-white/60">{error || "This title was not found."}</p><button onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-[#D0A839] px-4 py-2 text-sm font-semibold text-black">Retry</button></div></main>;

  return <main className="min-h-screen bg-[#06050B] pb-20 text-[#FAF5F7]">
    <section className="relative isolate overflow-hidden border-b border-white/10">
      {item.backdrop && <img src={item.backdrop} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-25"/>}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#06050B] via-[#06050B]/90 to-[#06050B]/55"/>
      <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-8 lg:px-12">
        <Link to={isTv ? "/shows" : "/movies"} className="inline-flex items-center gap-2 text-xs text-white/55 hover:text-[#FFE0C2]"><ArrowLeft className="h-4 w-4"/> Back to {isTv ? "TV Shows" : "Movies"}</Link>
        <div className="mt-8 grid gap-8 md:grid-cols-[240px_1fr] lg:grid-cols-[290px_1fr]">
          <div className="mx-auto w-full max-w-[290px] overflow-hidden rounded-xl border border-white/10 bg-[#111518] shadow-2xl">{item.poster ? <img src={item.poster} alt={item.title} className="aspect-[2/3] w-full object-cover"/> : <div className="grid aspect-[2/3] place-items-center text-white/30">{isTv ? <Tv/> : <Film/>}</div>}</div>
          <div className="min-w-0 self-end">
            <p className="text-[10px] font-bold uppercase tracking-[.3em] text-[#D0A839]">{isTv ? "PRI-SHOW · SERIES" : "PRI-MOVIE · FILM"}</p>
            <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-6xl">{item.title}</h1>
            <div className="mt-5 flex flex-wrap gap-2 text-xs text-white/65">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-2"><CalendarDays className="h-3.5 w-3.5 text-[#D0A839]"/>{dateLabel(item.releaseDate)}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-2"><Star className="h-3.5 w-3.5 text-[#D0A839]"/>{Number(item.rating || 0).toFixed(1)} / 10</span>
              {item.runtime && <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-2"><Clock3 className="h-3.5 w-3.5"/>{item.runtime} min</span>}
              {isTv && <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-2"><Tv className="h-3.5 w-3.5"/>{item.seasons || seasons.length || "—"} seasons · {item.episodes || "—"} episodes</span>}
            </div>
            {item.genres?.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{item.genres.map((genre) => <span key={genre} className="rounded-full bg-white/[.07] px-3 py-1.5 text-[11px] text-white/65">{genre}</span>)}</div>}
            <p className="mt-6 max-w-3xl text-sm leading-7 text-white/65">{item.overview || "No synopsis is available yet."}</p>
            {item.cast?.length > 0 && <p className="mt-4 text-xs text-white/50">Cast: {item.cast.map((person) => person.name).join(" · ")}</p>}
            {canOpenPlayer ? <button onClick={play} className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#D0A839] px-6 py-3 text-sm font-bold text-[#06050B] transition hover:bg-[#FFE0C2]"><Play className="h-4 w-4 fill-current"/> {isTv ? "Watch Now" : "Watch Movie"}</button> : <p className="mt-7 max-w-xl rounded-lg border border-white/10 bg-white/[.04] p-4 text-xs leading-6 text-white/55">This catalogue entry has a metadata-provider ID rather than a verified TMDB playback ID. Details are available, but the player cannot safely match it to a source.</p>}
            {item.watchLink && <a href={item.watchLink} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#22B6C3]/40 px-4 py-2.5 text-xs font-semibold text-[#9DEBF0] hover:bg-[#22B6C3]/10">Official availability{item.watchRegion ? " · " + item.watchRegion : ""} ↗</a>}
            {item.watchProviders?.length > 0 && <p className="mt-2 text-xs text-white/45">Listed providers: {item.watchProviders.map((provider) => provider.name).join(" · ")}. Check the linked service for current availability.</p>}
            <p className="mt-3 text-[10px] text-white/35">Playback availability depends on configured, authorized sources. Server status is not guaranteed by catalogue metadata.</p>
          </div>
        </div>
      </div>
    </section>
    {playerOpen && embeddedPlayerUrl && <section ref={playerSectionRef} className="mx-auto max-w-[1400px] scroll-mt-6 px-4 pt-10 sm:px-8 lg:px-12">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[.25em] text-[#D0A839]">Now playing</p><h2 className="mt-1 text-xl font-semibold">{item.title}{isTv ? ` · S${season} E${episode}` : ""}</h2></div><button type="button" onClick={() => setPlayerOpen(false)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/65 hover:border-white/30">Close player</button></div>
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black shadow-2xl"><iframe key={embeddedPlayerUrl} src={embeddedPlayerUrl} title={`${item.title} ${isTv ? `Season ${season} Episode ${episode}` : "Movie"} player`} className="absolute inset-0 h-full w-full border-0" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="origin" loading="lazy" /></div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-[10px] leading-5 text-white/40">Third-party Vidrift embed. Playback availability and content permissions depend on the provider and rights holder.</p><button type="button" onClick={() => navigate("/player?type=" + kind + "&id=" + encodeURIComponent(playerId) + "&season=" + season + "&episode=" + episode + "&server=vidrift&title=" + encodeURIComponent(item.title || "") + "&poster=" + encodeURIComponent(item.poster || ""))} className="rounded-lg border border-[#D0A839]/45 px-4 py-2 text-xs font-semibold text-[#FFE0C2] hover:bg-[#D0A839]/10">Open full player &amp; all servers</button></div>
    </section>}
    {isTv && <section className="mx-auto max-w-[1400px] px-4 pt-10 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[.25em] text-[#D0A839]">Episode guide</p><h2 className="mt-2 text-2xl font-semibold">Seasons & episodes</h2></div>
      {seasons.length > 0 && <select value={season} onChange={(e) => { setSeason(Number(e.target.value)); setEpisode(1); }} className="rounded-lg border border-white/15 bg-[#0D0A14] px-4 py-3 text-sm text-white">{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season} · {s.episodes} eps</option>)}</select>}</div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: Math.min(Number(episodeCount) || 1, 80) }, (_, index) => index + 1).map((number) => <button key={number} disabled={!canOpenPlayer} onClick={() => { setEpisode(number); setPlayerOpen(true); }} className={"rounded-lg border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-40 " + (episode === number ? "border-[#D0A839]/70 bg-[#D0A839]/10" : "border-white/10 bg-[#0D0A14] hover:border-white/30")}><span className="text-[10px] uppercase tracking-widest text-[#D0A839]">Episode {number}</span><p className="mt-1 text-sm font-medium">Episode {number}</p></button>)}
      </div>
      <button onClick={play} disabled={!canOpenPlayer} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[#D0A839]/50 px-5 py-3 text-sm text-[#FFE0C2] disabled:opacity-40"><Play className="h-4 w-4"/> Watch Now</button>
    </section>}
    <p className="mx-auto mt-12 max-w-4xl px-4 text-center text-[10px] text-white/30">Metadata source: {item.source || "Catalogue provider"}. This app is not endorsed or certified by TMDB.</p>
  </main>;
}
