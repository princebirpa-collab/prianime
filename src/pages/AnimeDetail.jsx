import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Star, Heart, Bookmark, Loader2, Tv, Clock, CalendarDays, Building2, ExternalLink, Sparkles,
} from "lucide-react";
import { Image } from "@/components/ui/image";
import AnimeRow from "@/components/anime/AnimeRow";
import AnimeStreamLink from "@/components/anime/AnimeStreamLink";
import EpisodeListing from "@/components/watch/EpisodeListing";
import EmptyState from "@/components/common/EmptyState";
import { useAnimeDetail } from "@/hooks/useAnime";
import { useWatchlist } from "@/hooks/useWatchlist";
import { recordAnimeView } from "@/lib/library";
import { fetchMalRating } from "@/lib/animeApi";
import { seasonLabel } from "@/lib/format";
import AnimeComments from "@/components/supabase/AnimeComments";

export default function AnimeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { item, loading, error, reload } = useAnimeDetail(id);
  const watchlist = useWatchlist("watchlist");
  const favorites = useWatchlist("favorite");
  const [mal, setMal] = useState(null);
  const [malChecked, setMalChecked] = useState(false);
  const [reference, setReference] = useState(null);
  const [communityRatings, setCommunityRatings] = useState([]);
  const [episodeData, setEpisodeData] = useState({ episodes: [], loading: false, error: "" });
  const [episodeSeason, setEpisodeSeason] = useState(1);
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const [aiLanguage, setAiLanguage] = useState("Hindi");
  const [aiExplanation, setAiExplanation] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    if (!item) return;
    recordAnimeView(item);
    let alive = true;
    setMalChecked(false);
    setReference(null);
    setCommunityRatings([]);
    fetch(`/api/catalog-ratings?q=${encodeURIComponent(item.titleRomaji || item.display)}`)
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (alive) setCommunityRatings(data?.ratings || []); })
      .catch(() => {});
    fetch(`/api/reference-metadata?q=${encodeURIComponent(item.titleRomaji || item.display)}`)
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (alive) setReference(data); })
      .catch(() => {});
    fetchMalRating(item.titleRomaji || item.display)
      .then((rating) => {
        if (alive) {
          setMal(rating);
          setMalChecked(true);
        }
      })
      .catch(() => alive && setMalChecked(true));
    return () => {
      alive = false;
    };
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const controller = new AbortController();
    let alive = true;
    setEpisodeData({ episodes: [], loading: true, error: "" });
    setEpisodeSeason(1);
    setSelectedEpisode(1);

    const normalize = (value) => String(value || "")
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const wantedTitles = [
      item.titleRomaji, item.display, item.titleNative,
      ...(Array.isArray(item.titleAliases) ? item.titleAliases : []),
    ].map(normalize).filter(Boolean);

    (async () => {
      try {
        const searchTitle = item.titleRomaji || item.display;
        const searchUrl = new URL("https://kitsu.io/api/edge/anime");
        searchUrl.searchParams.set("filter[text]", searchTitle);
        searchUrl.searchParams.set("page[limit]", "10");
        const searchResponse = await fetch(searchUrl, { signal: controller.signal, headers: { Accept: "application/vnd.api+json" } });
        if (!searchResponse.ok) throw new Error("Episode catalogue is temporarily unavailable.");
        const searchData = await searchResponse.json();
        const matches = Array.isArray(searchData.data) ? searchData.data : [];
        const match = matches.find((entry) => {
          const attrs = entry.attributes || {};
          const titles = attrs.titles || {};
          const candidateTitles = [
            attrs.canonicalTitle, attrs.titles?.en, attrs.titles?.en_jp,
            attrs.titles?.ja_jp, attrs.title,
          ].map(normalize).filter(Boolean);
          return candidateTitles.some((candidate) => wantedTitles.includes(candidate));
        });
        const episodesUrl = match?.relationships?.episodes?.links?.related;
        if (!episodesUrl) throw new Error("No verified episode catalogue was found for this anime.");
        let nextUrl = new URL(episodesUrl);
        const records = [];
        let pages = 0;
        while (nextUrl && pages < 10) {
          const response = await fetch(nextUrl, { signal: controller.signal, headers: { Accept: "application/vnd.api+json" } });
          if (!response.ok) throw new Error("Could not load the episode list.");
          const payload = await response.json();
          for (const entry of payload.data || []) {
            const attrs = entry.attributes || {};
            const number = Number(attrs.number ?? attrs.relativeNumber);
            if (!Number.isInteger(number) || number < 1) continue;
            const thumbnail = attrs.thumbnail?.original || attrs.thumbnail?.large
              || attrs.thumbnailImage?.original || attrs.thumbnailImage?.large || "";
            records.push({
              number,
              season: Number(attrs.seasonNumber) > 0 ? Number(attrs.seasonNumber) : 1,
              title: attrs.canonicalTitle || attrs.titles?.en || attrs.titles?.en_jp || attrs.title || "",
              overview: attrs.synopsis || attrs.description || "",
              thumbnail,
            });
          }
          const next = payload.links?.next;
          nextUrl = next ? new URL(next, nextUrl) : null;
          pages += 1;
        }
        const unique = [...new Map(records.map((entry) => [`${entry.season}:${entry.number}`, entry])).values()]
          .sort((a, b) => a.season - b.season || a.number - b.number);
        if (!unique.length) throw new Error("No episode records are available for this anime yet.");
        if (alive) {
          setEpisodeData({ episodes: unique, loading: false, error: "" });
          setEpisodeSeason(unique[0].season);
          setSelectedEpisode(unique[0].number);
        }
      } catch (error) {
        if (error.name !== "AbortError" && alive) {
          setEpisodeData({ episodes: [], loading: false, error: error.message || "Episode list unavailable." });
        }
      }
    })();

    return () => {
      alive = false;
      controller.abort();
    };
  }, [item]);

  async function explainSynopsis() {
    if (!item?.description || aiLoading) return;
    setAiLoading(true);
    setAiError("");
    try {
      const response = await fetch("/api/ai-explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: item.titleRomaji || item.display,
          synopsis: item.description,
          genres: item.genres || [],
          language: aiLanguage,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok || !data.explanation) {
        throw new Error(data?.error || "PRI AI could not explain this synopsis right now.");
      }
      setAiExplanation(data.explanation);
    } catch (requestError) {
      setAiError(requestError.message || "PRI AI is temporarily unavailable. Please try again.");
    } finally {
      setAiLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24">
        <EmptyState
          title="This title could not be opened"
          body={error || "AniList did not return this entry."}
          actionLabel="Try again"
          onAction={reload}
        />
      </div>
    );
  }

  const savedHere = watchlist.isSaved(item.id);
  const favorited = favorites.isSaved(item.id);

  return (
    <article className="pri-anime-detail min-h-screen bg-[#050505] pb-16 text-[#f4f4f4]"><nav aria-label="Anime detail sections" className="sticky top-0 z-30 mx-auto flex max-w-[1500px] gap-8 overflow-x-auto border-b border-white/10 bg-[#050505]/95 px-5 backdrop-blur sm:px-8 lg:px-12">
        <a href="#overview" className="shrink-0 py-4 text-[10px] font-bold uppercase tracking-[.2em] text-white/65 hover:text-white">Overview</a>
        <a href="#episodes" className="shrink-0 py-4 text-[10px] font-bold uppercase tracking-[.2em] text-white/65 hover:text-white">Episodes</a>
        <a href="#more-like-this" className="shrink-0 py-4 text-[10px] font-bold uppercase tracking-[.2em] text-white/65 hover:text-white">More Like This</a>
      </nav>
      
      <div className="relative">
        <div className="absolute inset-0 -z-10 h-[420px] overflow-hidden">
          <Image src={item.banner || item.cover} alt="" className="h-full w-full object-cover opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/40" />
        </div>

        <div className="mx-auto w-full max-w-[1600px] px-4 pt-10 sm:px-6 lg:px-10">
          <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
            <div className="relative mx-auto w-[200px] overflow-hidden rounded-2xl border border-border/60 shadow-2xl sm:w-[240px] lg:mx-0 lg:w-full">
              <Image src={item.cover} alt={item.display} className="aspect-[2/3] w-full object-cover" />
            </div>

            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.28em] text-primary">
                {item.format?.replace(/_/g, " ") || "Anime"} · {seasonLabel(item.season, item.seasonYear)}
              </p>
              <h1 className="mt-3 font-display text-4xl font-medium leading-[1.05] tracking-tight sm:text-5xl">
                {item.display}
              </h1>
              {item.titleRomaji && item.titleRomaji !== item.display && (
                <p className="mt-2 text-sm text-muted-foreground">{item.titleRomaji}</p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
                {item.score ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1.5 text-primary">
                    <Star className="h-3.5 w-3.5 fill-primary" aria-hidden="true" />
                    {(item.score / 10).toFixed(1)} AniList
                  </span>
                ) : null}
                {mal?.score ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5">
                    <Star className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    {mal.score.toFixed(2)} {mal.source || "MAL"}
                  </span>
                ) : malChecked ? null : (
                  <span className="rounded-full border border-border/50 px-3 py-1.5 text-xs text-muted-foreground">
                    Checking rating…
                  </span>
                )}
                {item.episodes ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5">
                    <Tv className="h-3.5 w-3.5" aria-hidden="true" /> {item.episodes} episodes
                  </span>
                ) : null}
                {item.duration ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {item.duration} min
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {item.status?.replace(/_/g, " ").toLowerCase()}
                </span>
              </div>

              {(communityRatings.length > 0 || reference?.imdbUrl) && (
                <div className="mt-4 rounded-2xl border border-border/60 bg-card/45 p-4">
                  <p className="text-[10px] uppercase tracking-[.22em] text-muted-foreground">Community rating sources</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {communityRatings.map((rating) => <a key={rating.id} href={rating.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1.5 text-xs transition hover:border-primary/60"><Star className="h-3 w-3 text-primary" /> {rating.rating.toFixed(1)} / 100 · {rating.source}</a>)}
                    {reference?.imdbUrl && <a href={reference.imdbUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-border/70 px-3 py-1.5 text-xs transition hover:border-primary/60">IMDb title lookup ↗</a>}
                    <a href={`https://www.google.com/search?q=${encodeURIComponent((item.titleRomaji || item.display) + " anime rating")}`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-border/70 px-3 py-1.5 text-xs transition hover:border-primary/60">Google sources ↗</a>
                  </div>
                  <p className="mt-2 text-[10px] text-muted-foreground">Each numeric score is shown with its provider. External search links are references, not verified ratings.</p>
                </div>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-2">
<AnimeStreamLink anime={item} season={episodeSeason} episode={selectedEpisode} />
                <button
                  type="button"
                  onClick={() => watchlist.toggle(item)}
                  className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm transition ${
                    savedHere ? "border-primary/70 bg-primary/10 text-primary" : "border-border/80 hover:border-primary/50"
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${savedHere ? "fill-primary" : ""}`} aria-hidden="true" />
                  {savedHere ? "In Plan to Watch" : "Plan to Watch"}
                </button>
                <button
                  type="button"
                  onClick={() => favorites.toggle(item)}
                  className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm transition ${
                    favorited ? "border-primary/70 bg-primary/10 text-primary" : "border-border/80 hover:border-primary/50"
                  }`}
                >
                  <Heart className={`h-4 w-4 ${favorited ? "fill-primary" : ""}`} aria-hidden="true" />
                  {favorited ? "Favorited" : "Favorite"}
                </button>
              </div>

              {reference && (reference.wikipedia || reference.imdbUrl) && (
                <div className="mt-5 rounded-xl border border-border/60 bg-card/50 p-4">
                  <p className="text-[10px] uppercase tracking-[.22em] text-primary">External references</p>
                  {reference.wikipedia && <div className="mt-2"><p className="text-sm font-medium">Wikipedia</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{reference.wikipedia.extract}</p><a className="mt-2 inline-flex text-xs text-primary hover:underline" href={reference.wikipedia.url} target="_blank" rel="noopener noreferrer">Read reference <ExternalLink className="ml-1 h-3 w-3" /></a></div>}
                  {reference.imdbUrl && <a className="mt-3 inline-flex text-xs text-primary hover:underline" href={reference.imdbUrl} target="_blank" rel="noopener noreferrer">Find this title on IMDb <ExternalLink className="ml-1 h-3 w-3" /></a>}
                </div>
              )}
              <div id="overview" className="mt-7 grid scroll-mt-20 gap-6 sm:grid-cols-2">
                <div>
                  <h2 className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Synopsis</h2>
                  <p className="mt-2 text-[15px] leading-relaxed text-foreground/85">
                    {item.description || "No synopsis has been published for this title yet."}
                  </p>
                  <div className="mt-5 rounded-xl border border-border/70 bg-card/45 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                        <h3 className="text-sm font-semibold">PRI AI Synopsis Explainer</h3>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>Language</span>
                        <select
                          value={aiLanguage}
                          onChange={(event) => setAiLanguage(event.target.value)}
                          className="rounded-md border border-border bg-background px-2 py-1.5 text-foreground"
                          aria-label="PRI AI explanation language"
                        >
                          {["Hindi", "English", "Japanese", "Spanish", "French", "German", "Korean", "Portuguese", "Arabic", "Russian", "Chinese", "Italian", "Turkish", "Indonesian", "Thai", "Vietnamese", "Filipino", "Malay"].map((language) => (
                            <option key={language} value={language}>{language}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      Understand the story, its tone and what makes it interesting — explained in your chosen language.
                    </p>
                    <button
                      type="button"
                      onClick={explainSynopsis}
                      disabled={!item.description || aiLoading}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                      {aiLoading ? "Explaining…" : aiExplanation ? "Explain again" : "Explain with PRI AI"}
                    </button>
                    {aiError && <p role="alert" className="mt-3 text-sm text-destructive">{aiError}</p>}
                    {aiExplanation && (
                      <div className="mt-4 border-t border-border/60 pt-3">
                        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">{aiExplanation}</p>
                      </div>
                    )}
                  </div>
                </div>
                <dl className="space-y-3 text-sm">
                  {item.genres?.length > 0 && (
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Genres</dt>
                      <dd className="mt-1.5 flex flex-wrap gap-1.5">
                        {item.genres.map((genre) => (
                          <Link
                            key={genre}
                            to={`/browse?genre=${encodeURIComponent(genre)}`}
                            className="rounded-full border border-border/70 px-2.5 py-1 text-xs transition hover:border-primary/60 hover:text-primary"
                          >
                            {genre}
                          </Link>
                        ))}
                      </dd>
                    </div>
                  )}
                  {(item.startDate?.year || item.endDate?.year) && (
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Release dates</dt>
                      <dd className="mt-1">
                        {item.startDate?.year ? `Premiere: ${[item.startDate.year, item.startDate.month, item.startDate.day].filter(Boolean).join("-")}` : "Premiere date unavailable"}
                        {item.endDate?.year ? ` · Finale: ${[item.endDate.year, item.endDate.month, item.endDate.day].filter(Boolean).join("-")}` : ""}
                      </dd>
                    </div>
                  )}
                  {item.airingSchedule?.length > 0 && (
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Episode release schedule</dt>
                      <dd className="mt-1 space-y-1">
                        {item.airingSchedule.slice(0, 5).map((entry) => (
                          <p key={entry.episode}>Episode {entry.episode}: {new Date(entry.airingAt * 1000).toLocaleString()}</p>
                        ))}
                      </dd>
                    </div>
                  )}
                  {item.studios?.length > 0 && (
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Studio</dt>
                      <dd className="mt-1 flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        {item.studios.join(", ")}
                      </dd>
                    </div>
                  )}
                  {item.nextEpisode && (
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Next episode</dt>
                      <dd className="mt-1">
                        Episode {item.nextEpisode.episode} in{" "}
                        {Math.max(1, Math.round(item.nextEpisode.timeUntilAiring / 86400))} days
                      </dd>
                    </div>
                  )}
                  {item.trailer?.site === "youtube" && (
                    <div>
                      <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Trailer</dt>
                      <dd className="mt-1">
                        <a
                          href={`https://www.youtube.com/watch?v=${item.trailer.id}`}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1.5 text-primary hover:underline"
                        >
                          Watch on YouTube <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {episodeData.loading || episodeData.episodes.length > 0 || episodeData.error ? (
        <section id="episodes" className="mx-auto w-full max-w-[1600px] scroll-mt-20 px-4 pt-12 sm:px-6 lg:px-10">
          <EpisodeListing
            title={item.display}
            season={episodeSeason}
            currentEpisode={selectedEpisode}
            seasons={[...new Set(episodeData.episodes.map((entry) => entry.season))]}
            episodes={episodeData.episodes.filter((entry) => entry.season === episodeSeason)}
            description={item.description || ""}
            nextAiring={item.nextEpisode?.timeUntilAiring > 0 ? { episode: item.nextEpisode.episode, airingAt: Date.now() + item.nextEpisode.timeUntilAiring * 1000 } : null}
            error={episodeData.error}
            loading={episodeData.loading}
            onChangeSeason={(nextSeason) => {
              setEpisodeSeason(nextSeason);
              const first = episodeData.episodes.find((entry) => entry.season === nextSeason);
              if (first) setSelectedEpisode(first.number);
            }}
            onSelectEpisode={(number) => {
              setSelectedEpisode(number);
              const params = new URLSearchParams({
                anime: String(item.id),
                title: item.display || item.titleRomaji || "Anime",
                poster: item.cover || "",
                season: String(episodeSeason),
                episode: String(number),
              });
              navigate(`/player?${params.toString()}`);
            }}
          />
        </section>
      ) : null}

      {item.characters?.length > 0 && (
        <section className="mx-auto w-full max-w-[1600px] px-4 pt-12 sm:px-6 lg:px-10">
          <h2 className="font-display text-2xl font-medium">Principal cast</h2>
          <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-1">
            {item.characters.map((character) => (
              <figure key={character.id} className="w-[104px] shrink-0">
                <Image
                  src={character.image}
                  alt={character.name}
                  className="aspect-[3/4] w-full rounded-xl border border-border/50 object-cover"
                />
                <figcaption className="mt-1.5 line-clamp-2 text-[11px] text-muted-foreground">{character.name}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <div id="more-like-this" className="mx-auto w-full max-w-[1600px] scroll-mt-20 px-4 sm:px-6 lg:px-10">
        <AnimeRow title="If you liked this" subtitle="AniList recommendations" items={item.recommendations || []} viewAll={null} />
        {item.relations?.length > 0 && (
          <AnimeRow title="Same universe" subtitle="Sequels, prequels and spin-offs" items={item.relations} viewAll={null} />
        )}
      </div>

      <AnimeComments item={item} />
      <div className="mx-auto mt-6 w-full max-w-[1600px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/40 px-5 py-4">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            {item.source === "anilist" ? "Metadata from AniList with MAL ratings and external references." : `Backup catalogue metadata from ${item.source === "mal" ? "MyAnimeList / Jikan" : "Kitsu"}. Player routing needs a verified AniList match.`}
          </p>
          <Link to="/policy" className="text-xs uppercase tracking-[0.16em] text-muted-foreground transition hover:text-primary">
            Licensing policy
          </Link>
        </div>
      </div>
    </article>
  );
}
