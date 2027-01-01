import { useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  return \`\${days}d \${hours}h \${minutes}m \${seconds}s\`;
}

function airDateLabel(ms) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { weekday: "short" }) + ", " + date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

/**
 * Zane-style episode panel (clean-room PRIANIME implementation).
 *
 * Layout (matches Zane watch page):
 *  1. Info card  : rounded-[16px] bordered card -> S/E + Sub chips, season switcher,
 *                  series title, collapsed Description (Spoilers hidden + Show/Hide,
 *                  Next Airing box), Progress bar, Previous / Next buttons.
 *  2. Episodes   : NOT boxed. Sits below the info card on the page background:
 *                  "Episodes" heading, "Search episodes ..." search bar, and the
 *                  flat poster cards list (rounded-[12px], 117px tall when a real
 *                  title is present, 10px gap, max-h 60vh scroll).
 *
 * Card content (same three lines as the reference screenshot):
 *   Episode 3 - Mayoi Mai Mai, Part 1      (bold mono, white)
 *   Episode 3 · English Sub                (muted mono + white language)
 *   Mayoi Mai Mai, Part 1                  (muted mono, episode title)
 *   [15 Providers] [Now Playing]           (neutral white chips; active = white pill)
 *
 * All colors are neutral white/alpha on purpose so the panel looks the same in
 * PRIANIME's dark theme as Zane's monochrome theme. \`primary\` (PRIANIME brand
 * accent) is used only for the progress fill, Next Airing dot/label and focus ring.
 *
 * Props:
 *  - title: series title
 *  - season, currentEpisode: active season + episode identity (matches \`episodes[].number\`)
 *  - seasons: [1, 2, ...] or [{ season }]
 *  - episodes: [{ number, display?, title, overview?, thumbnail? }] (optional; falls back to placeholders)
 *  - totalEpisodes: fallback count when \`episodes\` is empty (default 24)
 *  - language: "sub" | "dub"
 *  - providersCount: number shown in the "{n} Providers" badge (0 hides it)
 *  - dubCodes: ["TAM", "TEL", ...] language code badges
 *  - description, poster, nextAiring ({ episode, airingAt }), loading
 *  - onSelectEpisode(number), onChangeSeason(season)
 */
export default function EpisodeListing({
  title = "Untitled",
  season = 1,
  currentEpisode = 1,
  seasons = [1],
  episodes,
  totalEpisodes = 0,
  language = "sub",
  providersCount = 0,
  dubCodes = [],
  description = "",
  poster = "",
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
    const source = Array.isArray(episodes) && episodes.length
      ? episodes
      : Array.from({ length: Math.max(1, Number(totalEpisodes) || 24) }, (_, index) => {
          const number = index + 1;
          return { number, display: number, title: \`Episode \${number}\` };
        });

    return source
      .map((ep, index) => {
        const rawNumber = Number(ep?.number ?? ep?.episode ?? index + 1);
        const rawDisplay = Number(ep?.display ?? ep?.displayNumber ?? rawNumber);
        const display = Number.isFinite(rawDisplay) && rawDisplay > 0 ? rawDisplay : rawNumber;
        const fallbackTitle = \`Episode \${display}\`;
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
  }, [episodes, totalEpisodes]);

  const total = list.length;
  const currentIndex = list.findIndex((ep) => Number(ep.number) === Number(currentEpisode));
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const current = list[safeIndex] || null;
  const currentDisplay = current?.display ?? (Number(currentEpisode) || 1);
  const watched = total > 0 && currentIndex >= 0 ? Math.min(total, currentIndex + 1) : 0;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((ep) => \`episode \${ep.display} \${ep.title} \${ep.overview}\`.toLowerCase().includes(needle));
  }, [list, query]);

  const segments = Math.min(10, Math.max(1, total));
  const watchedSegments = total > 0 ? Math.max(1, Math.ceil((watched / total) * segments)) : 0;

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
    <section aria-label="Episode listing" className={\`font-mono \${className}\`}>
      {/* ---------- 1. Info card ---------- */}
      <div className="space-y-2 rounded-[16px] border border-white/10 bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-[8px] border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[11px] font-bold text-foreground">
            S{season} · E{currentDisplay}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[11px] text-foreground">
            <Captions size={11} className="text-foreground/45" aria-hidden="true" />
            {language === "dub" ? "Dub" : "Sub"}
          </span>
          {onChangeSeason && (
            <label
              className="relative inline-flex cursor-pointer items-center gap-1 rounded-[8px] border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[11px] text-foreground transition-colors hover:bg-white/[0.1]"
              title="Switch season"
            >
              <span>S{season}</span>
              <ChevronDown size={11} className="text-foreground/45" aria-hidden="true" />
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
            </label>
          )}
        </div>

        <h2 className="truncate text-sm font-extrabold leading-tight text-foreground sm:text-base" title={title}>{title}</h2>

        <div className="rounded-[12px] border border-white/[0.06] bg-white/[0.03] p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-[10px] uppercase tracking-widest text-foreground/45">Description</span>
              {!showDescription && <span className="truncate text-[10px] text-foreground/35">Spoilers hidden</span>}
            </span>
            <button
              type="button"
              onClick={() => setShowDescription((value) => !value)}
              aria-pressed={showDescription}
              aria-label={showDescription ? "Hide description" : "Show description"}
              className="flex shrink-0 items-center gap-1 text-xs text-foreground/45 transition-colors hover:text-foreground"
            >
              {showDescription ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
              {showDescription ? "Hide" : "Show"}
            </button>
          </div>

          {showDescription && (
            <p className="text-sm leading-relaxed text-foreground/60">{description || "No description available."}</p>
          )}

          {nextAiring && airMs > now && (
            <div className="mt-2.5 rounded-[12px] border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" aria-hidden="true" />
                  <span className="text-[9px] font-bold uppercase tracking-widest text-primary">Next Airing</span>
                </div>
                {nextAiring.episode != null && (
                  <span className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold text-foreground">EP {nextAiring.episode}</span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] text-foreground/50">{airDateLabel(airMs)}</span>
                <span className="shrink-0 text-xs font-bold tabular-nums text-foreground">{countdown(airMs - now)}</span>
              </div>
            </div>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-widest text-foreground/45">Progress</span>
            <span className="text-xs text-foreground/50">{currentDisplay}/{total || "?"} · {watched} watched</span>
          </div>
          <div className="flex gap-1">
            {Array.from({ length: segments }, (_, index) => {
              const sampleNumber = total > 0 ? Math.min(total, Math.max(1, Math.round(((index + 1) * total) / segments))) : 0;
              const sample = sampleNumber ? list[sampleNumber - 1] : null;
              return (
                <div key={index} className="group/seg relative flex-1">
                  <span className={\`block h-2 w-full rounded-full transition-colors \${index < watchedSegments ? "bg-primary" : "bg-white/10"}\`} />
                  {sample && (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-[10px] bg-foreground px-3 py-2 text-left opacity-0 shadow-xl transition-all duration-150 group-hover/seg:translate-y-0 group-hover/seg:opacity-100">
                      <div className="text-xs font-bold text-background">EP {sample.display}</div>
                      <div className="max-w-[16rem] truncate text-xs text-background/70">{sample.title}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!previous}
            onClick={() => previous && onSelectEpisode?.(previous.number)}
            className={\`flex min-w-0 items-center gap-2 rounded-[12px] border p-2.5 text-left transition-colors \${previous ? "border-white/10 bg-white/[0.05] hover:bg-white/[0.08]" : "cursor-not-allowed border-white/[0.06] bg-white/[0.02] opacity-60"}\`}
          >
            <ChevronLeft size={16} className={\`shrink-0 text-foreground/45 \${previous ? "transition-transform group-hover:-translate-x-0.5" : ""}\`} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-[10px] uppercase tracking-widest text-foreground/45">Previous</span>
              <span className={\`block truncate text-sm \${previous ? "font-bold text-foreground" : "text-foreground/45"}\`}>{previous ? previous.title : "–"}</span>
            </span>
          </button>
          <button
            type="button"
            disabled={!next}
            onClick={() => next && onSelectEpisode?.(next.number)}
            className={\`flex min-w-0 items-center gap-2 rounded-[12px] border p-2.5 text-left transition-colors \${next ? "border-white/10 bg-white/[0.05] hover:bg-white/[0.08]" : "cursor-not-allowed border-white/[0.06] bg-white/[0.02] opacity-60"}\`}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] uppercase tracking-widest text-foreground/45">Next</span>
              <span className={\`block truncate text-sm \${next ? "font-bold text-foreground" : "text-foreground/45"}\`}>{next ? next.title : "–"}</span>
            </span>
            {next?.thumbnail && <img src={next.thumbnail} alt="" loading="lazy" className="h-9 w-12 shrink-0 rounded-md object-cover" />}
            <ChevronRight size={16} className={\`shrink-0 text-foreground/45 \${next ? "transition-transform group-hover:translate-x-0.5" : ""}\`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ---------- 2. Episodes (unboxed, like the reference) ---------- */}
      <div className="mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-foreground">Episodes</h3>
        </div>

        <label className="relative mb-3 block">
          <span className="sr-only">Search episodes</span>
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground/45" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search episodes ..."
            className="w-full rounded-[12px] bg-white/[0.08] py-2 pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-foreground/40 focus:ring-1 focus:ring-ring"
          />
        </label>

        {loading ? (
          <div className="flex justify-center py-8" role="status" aria-label="Loading episodes">
            <Loader2 className="animate-spin text-foreground/45" size={24} aria-hidden="true" />
          </div>
        ) : total === 0 ? (
          <p className="py-8 text-center text-xs text-foreground/50">No episode selected.</p>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-foreground/50">No episodes found.</p>
        ) : (
          <div ref={listRef} className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1 [scrollbar-width:thin]">
            {filtered.map((ep) => {
              const active = Boolean(current) && ep.number === current.number;
              const thumb = ep.thumbnail || poster;
              const showTitle = ep.title.toLowerCase() !== \`episode \${ep.display}\`.toLowerCase();
              return (
                <button
                  key={ep.number}
                  type="button"
                  aria-pressed={active}
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    if (!active) onSelectEpisode?.(ep.number);
                  }}
                  className={\`group relative block w-full overflow-hidden rounded-[12px] border text-left transition-all \${active ? "border-white/30 ring-1 ring-white/10" : "border-white/10 hover:border-white/25"}\`}
                >
                  <span className="relative block aspect-video w-full">
                    {thumb ? (
                      <img src={thumb} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-70 brightness-95 transition-opacity group-hover:opacity-80" />
                    ) : (
                      <span className="absolute inset-0 bg-gradient-to-br from-white/10 to-card" aria-hidden="true" />
                    )}
                    <span className="absolute inset-0 bg-gradient-to-r from-background/80 via-background/40 to-background/10" aria-hidden="true" />
                    <span className="relative flex h-full items-start justify-between gap-2 p-3.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-foreground">
                          Episode {ep.display}{showTitle ? \` - \${ep.title}\` : ""}
                        </span>
                        <span className="mt-1 block truncate text-xs text-foreground/50">
                          Episode {ep.display} · <span className="text-foreground">{languageLabel}</span>
                        </span>
                        {showTitle && (
                          <span className="mt-0.5 block truncate text-xs text-foreground/50">{ep.title}</span>
                        )}
                        <span className="mt-2 flex flex-wrap items-center gap-1.5">
                          {providersCount > 0 && (
                            <span className="rounded border border-white/30 bg-white/20 px-2 py-0.5 text-[10px] font-bold text-foreground">{providersCount} Providers</span>
                          )}
                          {dubCodes.filter((code) => code && String(code).toUpperCase() !== "HIN").map((code) => (
                            <span key={code} className="rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-foreground/70">{code}</span>
                          ))}
                          {active && (
                            <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-foreground px-2 py-0.5 text-[10px] font-bold text-background">
                              <Zap size={10} aria-hidden="true" />
                              Now Playing
                            </span>
                          )}
                        </span>
                      </span>
                      <ChevronRight size={16} className="mt-1 shrink-0 text-foreground/45 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
