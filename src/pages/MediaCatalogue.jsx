import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, CalendarDays, Star, Tv, Film, RefreshCw, Volume2, VolumeX, Play } from "lucide-react";

function formatDate(value) {
  if (!value) return "Release date not announced";
  if (/^\d{4}$/.test(String(value))) return String(value);
  const date = new Date(value + "T00:00:00");
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export default function MediaCatalogue({ kind = "tv" }) {
  const isTv = kind === "tv";
  const [movieIntro, setMovieIntro] = useState(() => kind === "movie" && sessionStorage.getItem("pri-movie-intro-entered") !== "1");
  const [movieIntroSound, setMovieIntroSound] = useState(false);
  const movieIntroVideo = useRef(null);
  const [query, setQuery] = useState("");
  const [committedQuery, setCommittedQuery] = useState("");
  const [mode, setMode] = useState("popular");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryNonce, setRetryNonce] = useState(0);
  const [attribution, setAttribution] = useState("catalogue provider");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      tmdb: "1",
      kind,
      mode: committedQuery ? "search" : mode,
      page: String(page),
    });
    if (committedQuery) params.set("q", committedQuery);
    fetch("/api/catalog-feed?" + params.toString(), { headers: { Accept: "application/json" } })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Catalogue is temporarily unavailable.");
        return data;
      })
      .then((data) => {
        if (!alive) return;
        setItems((previous) => { const incoming = Array.isArray(data.results) ? data.results : []; if (page === 1) return incoming; const seen = new Set(previous.map((item) => String(item.id))); return [...previous, ...incoming.filter((item) => !seen.has(String(item.id)))]; });
        setAttribution(data.attribution || "catalogue provider");
        setTotalPages(Math.max(1, Number(data.total_pages) || 1));
      })
      .catch((err) => { if (alive) setError(err.message || "Could not load the catalogue."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [kind, mode, committedQuery, page, retryNonce]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setCommittedQuery(query.trim());
  };
  const changeMode = (next) => {
    setMode(next);
    setCommittedQuery("");
    setQuery("");
    setPage(1);
  };

  if (movieIntro) {
    return (
      <main className="fixed inset-0 z-[2147483000] isolate grid h-[100dvh] w-screen overflow-hidden place-items-center bg-black text-[#FAF5F7]">
        <video ref={movieIntroVideo} className="absolute inset-0 h-full w-full object-cover" src="/movie-intro.mp4.mp4" autoPlay muted={!movieIntroSound} loop playsInline preload="auto" aria-hidden="true" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/25 to-black/55" />
        <button type="button" aria-label={movieIntroSound ? "Mute movie intro" : "Enable movie intro sound"} onClick={async () => { const video = movieIntroVideo.current; if (!video) return; const next = !movieIntroSound; video.muted = !next; setMovieIntroSound(next); if (next) { try { await video.play(); } catch { setMovieIntroSound(false); video.muted = true; } } }} className="absolute right-5 top-5 z-20 grid h-12 w-12 place-items-center rounded-full border border-white/35 bg-black/45 text-white backdrop-blur-sm">{movieIntroSound ? <Volume2 /> : <VolumeX />}</button>
        <div className="relative z-10 flex flex-col items-center px-5 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[.4em] text-[#D0A839]">PRI-ANI-ANIME · CINEMA</p>
          <button type="button" onClick={() => { sessionStorage.setItem("pri-movie-intro-entered", "1"); setMovieIntro(false); }} className="mt-8 border border-[#D0A839] bg-black/35 px-8 py-4 text-sm font-bold tracking-[.2em] text-[#FFE0C2] transition hover:bg-[#D0A839] hover:text-[#06050B]">ENTER A PRI-MOVIE</button>
        </div>
      </main>
    );
  }

  const featured = items[0];
  const detail = (item) => "/media/" + kind + "/" + encodeURIComponent(item.id);
  const shelf = (list, top = false) => list.map((item, i) => <Link key={item.id} to={detail(item)} className={"group relative flex shrink-0 items-end " + (top ? "w-[190px] sm:w-[250px]" : "w-[155px] sm:w-[205px]")}><div className="relative w-full min-w-0 overflow-hidden rounded-md border border-white/10 bg-[#111] transition group-hover:-translate-y-1 group-hover:border-[#D0A839]/60">{item.poster?<img src={item.poster} alt={item.title} loading="lazy" className="aspect-[2/3] w-full object-cover transition group-hover:scale-105"/>:<div className="aspect-[2/3]"/>}<div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-3 pt-10"><h3 className="line-clamp-2 text-xs font-semibold">{item.title}</h3><p className="mt-1 text-[10px] text-white/55">{formatDate(item.releaseDate)} · ★ {Number(item.rating||0).toFixed(1)}</p></div>{top&&<span aria-hidden="true" className="pointer-events-none absolute -left-1 bottom-1 font-display text-7xl font-bold leading-none text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,.95)]">{i+1}</span>}</div></Link>);
  return <main className="min-h-screen overflow-hidden bg-[#080809] pb-20 text-[#f5f3f0]">
    <div className="mx-auto max-w-[1600px] px-4 pt-5 sm:px-8"><nav className="mx-auto mb-5 flex w-fit max-w-full items-center gap-4 rounded-full border border-white/15 bg-black/45 px-4 py-2.5 text-xs text-white/65 shadow-[0_12px_40px_rgba(0,0,0,.45)] backdrop-blur-2xl sm:gap-6 sm:px-6"><span className="font-display text-lg font-semibold text-white">P.</span><Link to="/" className="transition hover:text-white">Home</Link><Link to="/movies" className={kind==="movie"?"font-semibold text-white":"transition hover:text-white"}>Movies</Link><Link to="/shows" className={kind==="tv"?"font-semibold text-white":"transition hover:text-white"}>Series</Link><a href="#discover" className="transition hover:text-white">Discover</a></nav></div>
    {featured&&<section className="relative mx-auto min-h-[420px] max-w-[1600px] overflow-hidden sm:min-h-[520px]"><img src={featured.backdrop||featured.poster||""} alt="" className="absolute inset-0 h-full w-full object-cover opacity-55"/><div className="absolute inset-0 bg-gradient-to-r from-[#080809] via-[#080809]/65 to-transparent"/><div className="absolute inset-0 bg-gradient-to-t from-[#080809] via-transparent to-[#080809]/10"/><div className="relative flex min-h-[420px] max-w-3xl flex-col justify-end px-5 pb-12 pt-24 sm:min-h-[520px] sm:px-10 lg:px-14"><p className="text-[10px] font-bold uppercase tracking-[.35em] text-[#D0A839]">Featured · {isTv?"Series spotlight":"Movie spotlight"}</p><h1 className="mt-4 font-display text-4xl font-bold sm:text-6xl">{featured.title}</h1><div className="mt-4 flex flex-wrap gap-3 text-xs text-white/70">{formatDate(featured.releaseDate)} · ★ {Number(featured.rating||0).toFixed(1)} / 10 · {isTv?"SERIES":"FILM"}</div><p className="mt-4 line-clamp-3 max-w-xl text-sm leading-6 text-white/65">{featured.overview||"Discover the title and find your next watch."}</p><Link to={detail(featured)} className="mt-6 inline-flex w-fit items-center gap-2 rounded-md bg-white px-5 py-3 text-xs font-bold text-black hover:bg-[#D0A839]"><Play className="h-4 w-4 fill-current"/> View details</Link></div></section>}
    <section className="mx-auto max-w-[1600px] px-4 sm:px-8"><div className="mt-8 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[.3em] text-white/40">Curated catalogue</p><h2 className="mt-2 font-display text-2xl font-semibold sm:text-3xl">{isTv?"Picked for series fans":"Picked for you"}</h2></div><form onSubmit={submitSearch} className="flex items-center rounded-full border border-white/15 bg-white/[.04] px-3"><Search className="h-4 w-4 text-white/40"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={isTv?"Search series":"Search movies"} className="w-32 bg-transparent px-2 py-2 text-xs outline-none sm:w-44"/><button className="text-xs text-white/65">Go</button></form></div><div className="mt-5 flex gap-4 overflow-x-auto pb-4">{shelf(items)}</div>
      <div className="mt-9 flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-[.3em] text-[#D0A839]">Trending now</p><h2 className="mt-2 font-display text-2xl font-semibold">Top 10 {isTv?"Series":"Movies"} today</h2></div><button onClick={()=>changeMode("top_rated")} className="rounded-full border border-white/20 px-4 py-2 text-xs text-white/65 hover:border-[#D0A839]/60">Top rated</button></div><div className="mt-5 flex gap-3 overflow-x-auto pb-5">{shelf(items.slice(0,10),true)}</div>
      <div id="discover" className="mt-10 border-t border-white/[.08] pt-8"><p className="text-[10px] uppercase tracking-[.3em] text-white/40">Find your next watch</p><h2 className="mt-2 font-display text-3xl font-semibold">Discover</h2><div className="mt-5 flex flex-wrap gap-2">{[["popular","Popular"],["trending","Trending"],["top_rated","Top rated"]].map(([id,label])=><button key={id} onClick={()=>changeMode(id)} className={"rounded-full border px-4 py-2 text-xs "+(mode===id?"border-[#D0A839] bg-[#D0A839]/15 text-[#FFE0C2]":"border-white/15 text-white/60 hover:text-white")}>{label}</button>)}</div><div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">{items.map(item=><Link key={item.id} to={detail(item)} className="group overflow-hidden rounded-lg border border-white/[.08] bg-[#111] hover:border-[#D0A839]/45">{item.poster?<img src={item.poster} alt="" loading="lazy" className="aspect-[2/3] w-full object-cover transition group-hover:scale-105"/>:<div className="aspect-[2/3]"/>}<div className="p-3"><h3 className="line-clamp-1 text-xs font-semibold">{item.title}</h3><p className="mt-1 text-[10px] text-white/45">{formatDate(item.releaseDate)} · ★ {Number(item.rating||0).toFixed(1)}</p></div></Link>)}</div>{error&&<p role="alert" className="mt-5 text-sm text-[#E5435E]">{error} <button onClick={()=>setRetryNonce(v=>v+1)}>Retry</button></p>}{loading&&<p className="py-8 text-center text-xs text-white/40">Loading catalogue…</p>}{!loading&&!items.length&&!error&&<p className="py-12 text-center text-sm text-white/40">No titles found.</p>}<div className="mt-8 flex justify-center"><button disabled={page>=totalPages||loading} onClick={()=>setPage(v=>v+1)} className="rounded-full border border-[#D0A839]/50 px-6 py-3 text-xs text-[#FFE0C2] disabled:opacity-30">{loading?"Loading…":page>=totalPages?"Catalogue complete":"Load more titles"}</button></div></div><p className="mx-auto mt-12 max-w-4xl text-center text-[10px] text-white/25">Catalogue metadata supplied by {attribution}. Discovery metadata only; playback requires an authorized source.</p></section></main>;
}
