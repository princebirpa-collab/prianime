import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, CalendarDays, Star, Tv, Film, RefreshCw, Volume2, VolumeX } from "lucide-react";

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

  return (
    <main className="min-h-[70vh] bg-[#06050B] pb-20 text-[#FAF5F7]">
      <header className="relative isolate overflow-hidden border-b border-[#252A2D] bg-[#0D0A14] px-4 py-14 sm:px-8 lg:px-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_0%,rgba(208,168,57,.13),transparent_55%)]" />
        <div className="relative mx-auto max-w-[1500px]">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.32em] text-[#D0A839]">
            {isTv ? <Tv className="h-4 w-4" /> : <Film className="h-4 w-4" />}
            {isTv ? "PRI-SHOW · LIVE-ACTION SERIES" : "PRI-MOVIE · FILM ARCHIVE"}
          </p>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-6xl">
            {isTv ? "Live-action series, with the details." : "Movies, with the details."}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/60 sm:text-base">
            {isTv
              ? "Explore live-action TV and web series with release dates, summaries, ratings, season counts and episode information. Animated TV titles are filtered out where TMDB genre data identifies them."
              : "Explore films with release dates, summaries and community ratings."}
            {" "}Catalogue metadata is supplied by {attribution}.
          </p>
          {!isTv && (
            <a href="https://www.releases.com/calendar/movies" target="_blank" rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[#D0A839]/50 px-4 py-2.5 text-xs font-semibold text-[#FFE0C2] transition hover:border-[#D0A839] hover:bg-[#D0A839]/10">
              <CalendarDays className="h-4 w-4" /> Open Releases.com movie release calendar
            </a>
          )}
          <form onSubmit={submitSearch} className="mt-8 flex max-w-2xl gap-2">
            <label className="sr-only" htmlFor="media-catalogue-search">Search titles</label>
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-white/15 bg-black/35 px-4">
              <Search className="h-4 w-4 shrink-0 text-white/40" />
              <input id="media-catalogue-search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder={isTv ? "Search live-action series..." : "Search movies..."}
                className="h-12 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/35" />
            </div>
            <button type="submit" className="rounded-lg bg-[#D0A839] px-5 text-sm font-bold text-[#06050B] hover:bg-[#e0bc55]">Search</button>
          </form>
          {!committedQuery && (
            <div className="mt-5 flex flex-wrap gap-2">
              {[["popular", "Popular"], ["trending", "Trending"], ["top_rated", "Top 10"]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => changeMode(id)}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${mode === id ? "border-[#D0A839]/70 bg-[#D0A839]/10 text-[#FFE0C2]" : "border-white/15 text-white/55 hover:text-white"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <section className="mx-auto max-w-[1500px] px-4 pt-8 sm:px-8 lg:px-12">
        {error ? (
          <div role="alert" className="rounded-xl border border-[#E5435E]/30 bg-[#E5435E]/[.06] p-6">
            <p className="font-semibold">Could not load titles</p>
            <p className="mt-2 text-sm text-white/60">{error}</p>
            <button onClick={() => setRetryNonce((value) => value + 1)} className="mt-4 inline-flex items-center gap-2 text-sm text-[#FFE0C2]"><RefreshCw className="h-4 w-4"/> Retry</button>
          </div>
        ) : (
          <>
            <div className="mb-5 flex items-center justify-between gap-3">
              <p className="text-xs uppercase tracking-[.2em] text-white/45">{committedQuery ? `Search results · ${committedQuery}` : mode === "top_rated" ? "Top 10 · highest rated titles" : mode + " titles"}</p>
              <p className="text-xs text-white/40">Page {page} of {totalPages}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {(mode === "top_rated" ? items.slice(0, 10) : items).map((item, rank) => (
                <Link key={item.id} to={"/media/" + kind + "/" + encodeURIComponent(item.id)} className="group block overflow-hidden rounded-lg border border-[#252A2D] bg-[#0D0A14] transition duration-300 hover:-translate-y-1 hover:border-[#D0A839]/50 hover:shadow-[0_16px_50px_rgba(0,0,0,.28)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D0A839]">
                  <div className="relative aspect-[2/3] overflow-hidden bg-[#111518]">
                    {item.poster ? <img src={item.poster} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" /> : <div className="grid h-full place-items-center text-white/25">{isTv ? <Tv/> : <Film/>}</div>}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3">
                      {mode === "top_rated" && <span className="mb-1 inline-flex rounded bg-[#D0A839] px-2 py-0.5 text-[10px] font-bold text-[#06050B]">#{rank + 1} TOP RATED</span>}
                      <h2 className="line-clamp-2 text-sm font-semibold text-white">{item.title}</h2>
                    </div>
                  </div>
                  <div className="space-y-2 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] text-[#FFE0C2]/80"><CalendarDays className="h-3.5 w-3.5 shrink-0"/>{formatDate(item.releaseDate)}</p>
                    <p className="flex items-center gap-1.5 text-[11px] text-white/55"><Star className="h-3.5 w-3.5 text-[#D0A839]"/>{Number(item.rating || 0).toFixed(1)} / 10</p>
                    {isTv && <p className="text-[11px] text-white/45">{item.seasons ? `${item.seasons} seasons` : "Season count unavailable"} · {item.episodes ? `${item.episodes} episodes` : "Episode count unavailable"}</p>}
                    {item.overview && <p className="line-clamp-3 text-[11px] leading-5 text-white/45">{item.overview}</p>}
                  </div>
                </Link>
              ))}
            </div>
            {!loading && items.length === 0 && <p className="py-16 text-center text-sm text-white/45">No matching titles found.</p>}
            {loading && <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" aria-label="Loading more titles">{Array.from({ length: 6 }, (_, index) => <div key={index} className="overflow-hidden rounded-lg border border-white/5 bg-[#0D0A14]"><div className="aspect-[2/3] animate-pulse bg-white/[.06]"/><div className="space-y-2 p-3"><div className="h-3 w-3/4 animate-pulse rounded bg-white/[.08]"/><div className="h-3 w-1/2 animate-pulse rounded bg-white/[.06]"/></div></div>)}</div>}
            <div className="mt-10 flex items-center justify-center gap-3">
              <button disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)} className="rounded-full border border-[#D0A839]/50 px-6 py-3 text-xs font-semibold text-[#FFE0C2] transition hover:bg-[#D0A839]/10 disabled:opacity-30">{loading ? "Loading…" : page >= totalPages ? "No more titles" : "Load more titles"}</button>
            </div>
          </>
        )}
      </section>
      <p className="mx-auto mt-12 max-w-4xl px-4 text-center text-[10px] leading-5 text-white/30">
        Catalogue metadata is supplied by {attribution}. This catalogue provides discovery and metadata only; playback is available only when an authorized source is configured and verified.
      </p>
    </main>
  );
}
