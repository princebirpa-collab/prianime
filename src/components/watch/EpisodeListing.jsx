import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Captions,
  Eye,
  EyeOff,
  Loader2,
  Search,
  Zap,
} from "lucide-react";

function airingMs(value) {
  if (value == null) return 0;
  if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function countdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function airDateLabel(ms) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { weekday: "short" }) + ", " + date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

/**
 * Zane-style episode panel (clean-room PRIANIME implementation).
 * All labels use the system mono stack, accent = text-primary, cards use the
 * poster/still as background with a left-to-right shade.
 *
 * Props:
 *  - title: series title
 *  - season, currentEpisode: active season + episode identity (matches `episodes[].number`)
 *  - seasons: [1, 2, ...] or [{ season }]
 *  - episodes: [{ number, display?, title, overview?, thumbnail? }]. Only real supplied episode records are shown.
 *  - language: "sub" | "dub"
 *  - providersCount: number shown in the "{n} Providers" badge (0 hides it)
 *  - dubCodes: ["TAM", "TEL", ...] language code badges
 *  - description, nextAiring ({ episode, airingAt }), loading
 *  - onSelectEpisode(number), onChangeSeason(season)
 */
export default function EpisodeListing({
  title = "Untitled",
  season = 1,
  currentEpisode = 1,
  seasons = [1],
  episodes,
  language = "sub",
  providersCount = 0,
  dubCodes = [],
  description = "",
  error = "",
  nextAiring = null,
  loading = false,
  onSelectEpisode,
  onChangeSeason,
  className = "",
}) {
  const [query, setQuery] = useState("");
  const [showDescription, setShowDescription] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const list = useMemo(() => {
    // Never fabricate placeholder episodes: show only the confirmed API episode records.
    const source = Array.isArray(episodes) ? episodes : [];

    return source
      .map((ep, index) => {
        const rawNumber = Number(ep?.number ?? ep?.episode ?? index + 1);
        const rawDisplay = Number(ep?.display ?? ep?.displayNumber ?? rawNumber);
        const display = Number.isFinite(rawDisplay) && rawDisplay > 0 ? rawDisplay : rawNumber;
        const fallbackTitle = `Episode ${display}`;
        return {
          number: rawNumber,
          display,
          title: String(ep?.title || "").trim() || fallbackTitle,
          overview: String(ep?.overview || ""),
          thumbnail: ep?.thumbnail || ep?.still || ep?.image || "",
        };
      })
      .filter((ep) => Number.isFinite(ep.number) && ep.number > 0)
      .sort((a, b) => a.number - b.number);
  }, [episodes]);

  const total = list.length;
  const currentIndex = list.findIndex((ep) => Number(ep.number) === Number(currentEpisode));
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const current = list[safeIndex] || null;
  const currentDisplay = current?.display ?? (Number(currentEpisode) || 1);
  const watched = total > 0 && currentIndex >= 0 ? Math.min(total, currentIndex + 1) : 0;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((ep) => `episode ${ep.display} ${ep.title} ${ep.overview}`.toLowerCase().includes(needle));
  }, [list, query]);

  const segments = Math.min(10, Math.max(1, total));
  const watchedSegments = total > 0 ? Math.round((watched / total) * segments) : 0;

  const seasonOptions = useMemo(() => {
    const values = (Array.isArray(seasons) ? seasons : [])
      .map((item) => (item && typeof item === "object" ? Number(item.season ?? item.season_number) : Number(item)))
      .filter((value) => Number.isInteger(value) && value >= 1);
    return [...new Set([...values, Number(season) || 1])].sort((a, b) => a - b);
  }, [seasons, season]);

  const previous = currentIndex > 0 ? list[currentIndex - 1] : null;
  const next = currentIndex >= 0 && currentIndex < total - 1 ? list[currentIndex + 1] : null;
  const languageLabel = language === "dub" ? "English Dub" : "English Sub";

  const airMs = nextAiring ? airingMs(nextAiring.airingAt) : 0;
  useEffect(() => {
    if (!airMs || airMs <= Date.now()) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [airMs]);

  // Active episode card ko list ke andar view me rakho (season/episode change par).
  const listRef = useRef(null);
  useEffect(() => {
    const node = listRef.current?.querySelector('[aria-current="true"]');
    node?.scrollIntoView?.({ block: "nearest" });
  }, [currentEpisode, season, query, loading]);

  return (
    <section aria-label="Episode listing" className={`rounded-[20px] border border-border bg-card p-4 font-mono ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md border border-border bg-secondary/70 px-2 py-1 text-[11px] font-bold text-foreground">
          S{season} · E{currentDisplay}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/70 px-2 py-1 text-[11px] text-muted-foreground">
          <Captions size={13} aria-hidden="true" />
          {language === "dub" ? "Dub" : "Sub"}
        </span>
        {onChangeSeason && (
          <label className="relative inline-flex cursor-pointer items-center rounded-md border border-border bg-secondary/70 text-[11px] text-foreground transition-colors hover:bg-secondary" title="Switch season">
            <span className="pointer-events-none px-2 py-1">S{season}</span>
            <select
              aria-label="Switch season"
              value={season}
              onChange={(event) => onChangeSeason(Number(event.target.value))}
              className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
            >
              {seasonOptions.map((value) => (
                <option key={value} value={value}>Season {value}</option>
              ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none mr-2 text-muted-foreground" aria-hidden="true" />
          </label>
        )}
      </div>

      <h2 className="mt-4 truncate text-sm font-extrabold text-foreground sm:text-base" title={title}>{title}</h2>

      <div className="mt-4 rounded-xl border border-border/60 bg-secondary/30 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-[10px] uppercase tracking-widest text-muted-foreground">Description</span>
            {!showDescription && <span className="truncate text-[10px] text-muted-foreground/70">Spoilers hidden</span>}
          </span>
          <button
            type="button"
            onClick={() => setShowDescription((value) => !value)}
            aria-pressed={showDescription}
            aria-label={showDescription ? "Hide description" : "Show description"}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
          >
            {showDescription ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
            {showDescription ? "Hide" : "Show"}
          </button>
        </div>

        {showDescription && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">{description || "No description available."}</p>
        )}

        {nextAiring && airMs > now && (
          <div className="mt-2.5 rounded-lg border border-border/60 bg-secondary/30 px-2.5 py-2">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
                </span>
                <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest text-primary">
                  <CalendarClock size={11} aria-hidden="true" />
                  Next Airing
                </span>
              </div>
              {nextAiring.episode != null && (
                <span className="rounded border border-border bg-secondary/70 px-1.5 py-0.5 text-[10px] font-bold text-foreground">EP {nextAiring.episode}</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] text-muted-foreground">{airDateLabel(airMs)}</span>
              <span className="shrink-0 text-xs font-bold tabular-nums text-foreground">{countdown(airMs - now)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Progress</span>
          <span className="text-[11px] text-muted-foreground">{watched}/{total || "?"} · {watched} watched</span>
        </div>
        <div className="flex gap-1">
          {Array.from({ length: segments }, (_, index) => {
            const sampleNumber = total > 0 ? Math.min(total, Math.max(1, Math.round(((index + 1) * total) / segments))) : 0;
            const sample = sampleNumber ? list[sampleNumber - 1] : null;
            return (
              <div key={index} className="group/seg relative flex-1">
                <span className={`block h-2 w-full rounded-full transition-colors ${index < watchedSegments ? "bg-primary" : "bg-secondary/70"}`} />
                {sample && (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-foreground px-3 py-2 text-left opacity-0 shadow-xl transition-all duration-150 group-hover/seg:translate-y-0 group-hover/seg:opacity-100">
                    <div className="text-[11px] font-bold text-background">EP {sample.display}</div>
                    <div className="max-w-[16rem] truncate text-[11px] text-background/70">{sample.title}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={!previous}
          onClick={() => previous && onSelectEpisode?.(previous.number)}
          className={`flex min-w-0 items-center gap-2 rounded-xl border border-border p-2.5 text-left transition-colors ${previous ? "bg-secondary/30 hover:bg-secondary/60" : "cursor-not-allowed bg-secondary/20 opacity-60"}`}
        >
          <ChevronLeft size={16} className={`shrink-0 text-muted-foreground ${previous ? "transition-transform group-hover:-translate-x-0.5" : ""}`} aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-[10px] uppercase tracking-widest text-muted-foreground">Previous</span>
            <span className={`mt-0.5 block truncate text-xs font-bold ${previous ? "text-foreground" : "text-muted-foreground"}`}>{previous ? previous.title : "–"}</span>
          </span>
        </button>
        <button
          type="button"
          disabled={!next}
          onClick={() => next && onSelectEpisode?.(next.number)}
          className={`flex min-w-0 items-center gap-2 rounded-xl border border-border p-2.5 text-left transition-colors ${next ? "bg-secondary/30 hover:bg-secondary/60" : "cursor-not-allowed bg-secondary/20 opacity-60"}`}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] uppercase tracking-widest text-muted-foreground">Next</span>
            <span className={`mt-0.5 block truncate text-xs font-bold ${next ? "text-foreground" : "text-muted-foreground"}`}>{next ? next.title : "–"}</span>
          </span>
          {next?.thumbnail && <img src={next.thumbnail} alt="" loading="lazy" className="h-9 w-12 shrink-0 rounded-md object-cover" />}
          <ChevronRight size={16} className={`shrink-0 text-muted-foreground ${next ? "transition-transform group-hover:translate-x-0.5" : ""}`} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-foreground">Episodes</h3>
        <span className="text-[10px] text-muted-foreground">{total} episodes</span>
      </div>

      <label className="relative mt-3 block">
        <span className="sr-only">Search episodes</span>
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search episodes ..."
          className="w-full rounded-lg bg-secondary py-2 pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:ring-1 focus:ring-ring"
        />
      </label>

      {loading ? (
        <div className="flex justify-center py-8" role="status" aria-label="Loading episodes">
          <Loader2 className="animate-spin text-muted-foreground" size={22} aria-hidden="true" />
        </div>
      ) : error ? (
        <div className="my-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-3 text-xs text-muted-foreground" role="status">
          <p className="font-semibold text-foreground">Episode list unavailable</p>
          <p className="mt-1 leading-relaxed">{error}</p>
        </div>
      ) : total === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">No verified episode records are available yet.</p>
      ) : filtered.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">No episodes found.</p>
      ) : (
        <div ref={listRef} className="mt-3 max-h-[min(72vh,720px)] space-y-3 overflow-y-auto pr-1 [scrollbar-width:thin]">
          {filtered.map((ep) => {
            const active = Boolean(current) && ep.number === current.number;
            const thumb = ep.thumbnail;
            const showTitle = ep.title.toLowerCase() !== `episode ${ep.display}`.toLowerCase();
            return (
              <button
                key={ep.number}
                type="button"
                aria-pressed={active}
                aria-current={active ? "true" : undefined}
                onClick={() => {
                  if (!active) onSelectEpisode?.(ep.number);
                }}
                className={`group relative block min-h-[124px] w-full overflow-hidden rounded-xl border text-left shadow-sm transition-all sm:min-h-[140px] ${active ? "border-primary/50 ring-1 ring-primary/25" : "border-border hover:border-muted-foreground/50"}`}
              >
                {thumb ? (
                  <img src={thumb} alt="" loading={active ? "eager" : "lazy"} fetchPriority={active ? "high" : "auto"} decoding="async" onError={(event) => { event.currentTarget.style.display = "none"; }} className="absolute inset-0 h-full w-full scale-[1.01] object-cover object-center opacity-85 brightness-100 transition duration-300 group-hover:scale-[1.04] group-hover:opacity-95" />
                ) : (
                  <span className="absolute inset-0 bg-gradient-to-br from-secondary to-card" aria-hidden="true" />
                )}
                <span className="absolute inset-0 bg-gradient-to-r from-background/90 via-background/55 to-background/15" aria-hidden="true" />
                <span className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-background/45 to-transparent" aria-hidden="true" />
                <span className="relative flex items-start justify-between gap-3 p-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-bold leading-snug text-foreground drop-shadow-sm">
                      Episode {ep.display}{showTitle ? ` - ${ep.title}` : ""}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Episode {ep.display} · <span className="text-primary">{languageLabel}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">{title}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">
                      {providersCount > 0 && (
                        <span className="rounded border border-primary/30 bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">{providersCount} Providers</span>
                      )}
                      {dubCodes.filter((code) => code && String(code).toUpperCase() !== "HIN").map((code) => (
                        <span key={code} className="rounded border border-border bg-secondary/70 px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{code}</span>
                      ))}
                      {active && (
                        <span className="inline-flex items-center gap-1 rounded bg-foreground px-2 py-0.5 text-[10px] font-bold text-background">
                          <Zap size={10} aria-hidden="true" />
                          Now Playing
                        </span>
                      )}
                    </span>
                  </span>
                  <ChevronRight size={16} className="mt-1 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}