import { useEffect, useState } from "react";
import { CalendarDays, Film, Tv, ExternalLink, ArrowUpRight, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

const calendars = [
  {
    kind: "Movies",
    eyebrow: "PRI-MOVIE",
    description: "Check upcoming cinema, VOD, disc and streaming release dates.",
    href: "https://www.releases.com/calendar/movies",
    Icon: Film,
  },
  {
    kind: "TV Series",
    eyebrow: "PRI-SHOW",
    description: "Check upcoming series premieres and season release dates.",
    href: "https://www.releases.com/calendar/tv-series",
    Icon: Tv,
  },
];

export default function ReleaseCalendar() {
  const [movies, setMovies] = useState([]);
  const [shows, setShows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all(["movie", "tv"].map(async (kind) => {
      const response = await fetch("/api/catalog-feed?tmdb=1&kind=" + kind + "&mode=upcoming&page=1");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Release dates are unavailable.");
      return data;
    })).then(([movieData, showData]) => {
      if (!active) return;
      setMovies(movieData.results || []);
      setShows(showData.results || []);
    }).catch((err) => { if (active) setError(err.message || "Could not load release dates."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const dateText = (value) => {
    if (!value) return "Date TBA";
    const date = new Date(value + "T00:00:00");
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date);
  };
  const ReleaseList = ({ items, kind }) => (
    <div className="mt-4 space-y-2">
      {items.slice(0, 12).map((item) => (
        <Link key={item.id} to={"/media/" + kind + "/" + encodeURIComponent(item.id)} className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#0D0A14] p-3 transition hover:border-[#D0A839]/50">
          {item.poster && <img src={item.poster} alt="" loading="lazy" className="h-16 w-11 rounded object-cover" />}
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{item.title}</span><span className="mt-1 block text-xs text-[#FFE0C2]/70">{dateText(item.releaseDate)}</span></span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-white/35" />
        </Link>
      ))}
      {!items.length && !loading && <p className="rounded-lg border border-white/10 p-4 text-xs text-white/45">No upcoming dates returned for this region yet.</p>}
    </div>
  );
  return (
    <main className="min-h-[75vh] bg-[#06050B] px-4 py-12 text-[#FAF5F7] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-6xl">
        <Link to="/" className="text-xs text-white/45 transition hover:text-[#FFE0C2]">← Back to PRI-ANI-ANIME</Link>
        <div className="mt-8 border-b border-[#252A2D] pb-8">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.3em] text-[#D0A839]"><CalendarDays className="h-4 w-4" /> Release radar · India</p>
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-6xl">Know what drops next.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/55">Upcoming movie and live-action series dates load inside PRI-ANI-ANIME from TMDB metadata, with India as the preferred release region. Dates can change by distributor and platform.</p>
        </div>
        {error && <div role="alert" className="mt-6 rounded-lg border border-[#E5435E]/30 bg-[#E5435E]/[.06] p-4 text-sm text-white/70"><p>{error}</p><button onClick={() => window.location.reload()} className="mt-2 inline-flex items-center gap-2 text-xs text-[#FFE0C2]"><RefreshCw className="h-3.5 w-3.5"/> Retry</button></div>}
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section><h2 className="flex items-center gap-2 text-xl font-semibold"><Film className="h-5 w-5 text-[#D0A839]"/> Upcoming movies</h2><ReleaseList items={movies} kind="movie"/></section>
          <section><h2 className="flex items-center gap-2 text-xl font-semibold"><Tv className="h-5 w-5 text-[#D0A839]"/> Upcoming series</h2><ReleaseList items={shows} kind="tv"/></section>
        </div>
        {loading && <p className="mt-6 text-center text-xs text-white/45">Loading upcoming release dates…</p>}
        <div className="mt-10 grid gap-3 sm:grid-cols-2">
          {calendars.map(({ kind, eyebrow, description, href, Icon }) => (
            <a key={kind} href={href} target="_blank" rel="noopener noreferrer" className="group rounded-xl border border-[#252A2D] bg-[#0D0A14] p-5 transition hover:border-[#D0A839]/50">
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.25em] text-[#D0A839]"><Icon className="h-4 w-4"/>{eyebrow}</p>
              <h3 className="mt-3 text-lg font-semibold">{kind} calendar <ExternalLink className="ml-1 inline h-4 w-4 text-white/35"/></h3>
              <p className="mt-2 text-xs leading-6 text-white/50">{description} Open Releases.com for its separate calendar and date formats.</p>
            </a>
          ))}
        </div>
        <p className="mt-8 text-[10px] leading-5 text-white/30">Release data is supplied by TMDB and may be incomplete or change. Releases.com is an external calendar link; PRI-ANI-ANIME does not scrape or republish its calendar. Streaming availability is separate from release dates.</p>
      </div>
    </main>
  );
}
