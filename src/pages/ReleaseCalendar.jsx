import { CalendarDays, Film, Tv, ExternalLink, ArrowUpRight } from "lucide-react";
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
  return (
    <main className="min-h-[75vh] bg-[#06050B] px-4 py-12 text-[#FAF5F7] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-6xl">
        <Link to="/" className="text-xs text-white/45 transition hover:text-[#FFE0C2]">← Back to PRI-ANI-ANIME</Link>
        <div className="mt-8 border-b border-[#252A2D] pb-8">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.3em] text-[#D0A839]"><CalendarDays className="h-4 w-4" /> Release radar</p>
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-6xl">Know what drops next.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/55">Movie and TV release calendars, connected from PRI-ANI-ANIME to Releases.com. Open the live calendar to check the latest dates and release formats.</p>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {calendars.map(({ kind, eyebrow, description, href, Icon }) => (
            <section key={kind} className="rounded-xl border border-[#252A2D] bg-[#0D0A14] p-6 transition hover:border-[#D0A839]/50 sm:p-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#D0A839]/25 bg-[#D0A839]/10 text-[#D0A839]"><Icon className="h-6 w-6" /></div>
              <p className="mt-6 text-[10px] font-bold uppercase tracking-[.25em] text-[#D0A839]">{eyebrow}</p>
              <h2 className="mt-2 text-2xl font-semibold">{kind} release dates</h2>
              <p className="mt-3 min-h-12 text-sm leading-6 text-white/50">{description}</p>
              <a href={href} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#D0A839] px-5 py-3 text-sm font-bold text-[#06050B] transition hover:bg-[#FFE0C2]">Open live calendar <ArrowUpRight className="h-4 w-4" /></a>
            </section>
          ))}
        </div>
        <p className="mt-8 rounded-lg border border-white/10 bg-white/[.03] p-4 text-xs leading-6 text-white/45">Release dates can vary by country and platform. Releases.com currently exposes USA and UK region options on its calendar pages; confirm the region before relying on a date. PRI-ANI-ANIME links to the source calendar and does not republish or scrape its calendar data.</p>
        <p className="mt-5 text-center text-[10px] text-white/30">Release-date source: <a className="underline decoration-white/25 underline-offset-4 hover:text-[#FFE0C2]" href="https://www.releases.com/" target="_blank" rel="noopener noreferrer">Releases.com</a>. PRI-ANI-ANIME is an independent project and is not affiliated with Releases.com.</p>
      </div>
    </main>
  );
}
