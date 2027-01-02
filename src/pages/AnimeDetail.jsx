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

  const [detailTab, setDetailTab] = useState("overview");
  const seasons = [...new Set(episodeData.episodes.map((entry) => entry.season))];
  const currentSeasonCount = episodeData.episodes.filter((entry) => entry.season === episodeSeason).length;

  return (
    <article className="min-h-screen bg-[#080808] pb-16 font-mono text-[#f2f2f2]">
      <section className="relative isolate min-h-[520px] overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 -z-20">
          <Image src={item.banner || item.cover} alt="" className="h-full w-full object-cover opacity-35" />
        </div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/75 to-black/35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#080808] via-transparent to-black/40" />
        <div className="mx-auto flex max-w-[1500px] justify-between px-5 pt-7 sm:px-8 lg:px-12">
          <span className="text-[10px] font-bold tracking-[.32em] text-white/75">PRI-ANIME</span>
          <span className="text-[9px] tracking-[.2em] text-white/35">ANIME / DETAILS / {String(item.id)}</span>
        </div>
        <div className="mx-auto grid max-w-[1500px] items-end gap-8 px-5 pb-12 pt-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16 lg:px-12 lg:pb-16 lg:pt-20">
          <div className="order-2 min-w-0 lg:order-1">
            <p className="text-[10px] font-bold uppercase tracking-[.24em] text-white/45">{item.format?.replace(/_/g, " ") || "Anime"} <span className="px-2 text-white/20">/</span> {seasonLabel(item.season, item.seasonYear)}</p>
            <h1 className="mt-4 max-w-4xl text-4xl font-bold leading-[1.04] tracking-[-.04em] text-white sm:text-6xl lg:text-7xl">{item.display}</h1>
            {item.titleRomaji && item.titleRomaji !== item.display && <p className="mt-3 text-xs tracking-wide text-white/45">{item.titleRomaji}</p>}
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[10px] tracking-[.12em] text-white/60">
              {item.score != null && <span><Star className="mr-1 inline h-3.5 w-3.5 fill-white text-white" /> <b className="text-white">{(item.score / 10).toFixed(1)}</b> ANILIST</span>}
              {mal?.score != null && <span><Star className="mr-1 inline h-3.5 w-3.5" /> <b className="text-white">{mal.score.toFixed(2)}</b> {mal.source || "MAL"}</span>}
              {item.episodes != null && <span><b className="text-white">{item.episodes}</b> EPISODES</span>}
              {item.duration != null && <span><b className="text-white">{item.duration}m</b> / EP</span>}
              <span>{item.status?.replace(/_/g, " ") || "STATUS UNKNOWN"}</span>
            </div>
            <p className="mt-7 max-w-2xl line-clamp-3 text-sm leading-7 text-white/65">{item.description || "Synopsis unavailable."}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <AnimeStreamLink anime={item} season={episodeSeason} episode={selectedEpisode} />
              <button type="button" onClick={() => watchlist.toggle(item)} className="inline-flex items-center gap-2 border border-white/30 bg-white px-5 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-black hover:bg-white/85"><Bookmark className={`h-4 w-4 ${savedHere ? "fill-black" : ""}`} />{savedHere ? "Added to Plan to Watch" : "Plan to Watch"}</button>
              <button type="button" onClick={() => favorites.toggle(item)} aria-label={favorited ? "Remove favorite" : "Add favorite"} className="grid h-11 w-11 place-items-center border border-white/25 text-white hover:bg-white/10"><Heart className={`h-4 w-4 ${favorited ? "fill-white" : ""}`} /></button>
              <button type="button" onClick={() => { const url=window.location.href; if(navigator.share) navigator.share({title:item.display,url}).catch(()=>{}); else navigator.clipboard?.writeText(url).catch(()=>{}); }} className="inline-flex items-center gap-2 border border-white/20 px-4 py-3 text-[10px] uppercase tracking-widest text-white/70 hover:border-white/60"><ExternalLink className="h-4 w-4"/>Share</button>
            </div>
          </div>
          <div className="order-1 mx-auto w-[190px] lg:order-2 lg:mx-0 lg:w-full">
            <div className="group relative border border-white/20 bg-black shadow-[0_24px_80px_rgba(0,0,0,.65)]">
              <Image src={item.cover} alt={item.display} className="aspect-[2/3] w-full object-cover" />
              <button type="button" onClick={() => favorites.toggle(item)} aria-label={favorited ? "Remove from favorites" : "Add to favorites"} className="absolute right-3 top-3 grid h-9 w-9 place-items-center border border-white/35 bg-black/65 text-white backdrop-blur hover:bg-black"><Heart className={`h-4 w-4 ${favorited ? "fill-white" : ""}`} /></button>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pb-4 pt-12">
                <p className="text-[9px] font-bold uppercase tracking-[.2em] text-white/50">SEASONS</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{(seasons.length ? seasons : [episodeSeason]).map((season) => <button key={season} type="button" onClick={() => { setEpisodeSeason(season); const first=episodeData.episodes.find((entry)=>entry.season===season); if(first)setSelectedEpisode(first.number); setDetailTab("episodes"); }} className={`border px-2.5 py-1 text-[9px] ${episodeSeason===season?"border-white bg-white text-black":"border-white/35 bg-black/50 text-white hover:bg-white/15"}`}>S{season}</button>)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-12">
        <div className="flex items-center gap-8 border-b border-white/10" role="tablist" aria-label="Anime details">
          {[["overview","Overview"],["episodes","Episodes"],["more","More Like This"]].map(([key,label]) => <button key={key} type="button" role="tab" aria-selected={detailTab===key} onClick={()=>setDetailTab(key)} className={`relative py-5 text-[10px] font-bold uppercase tracking-[.2em] ${detailTab===key?"text-white":"text-white/35 hover:text-white/75"}`}>{label}{detailTab===key&&<span className="absolute inset-x-0 bottom-0 h-0.5 bg-white"/>}</button>)}
        </div>

        {detailTab === "overview" && <div className="grid gap-12 py-9 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,.7fr)]">
          <div>
            <h2 className="mb-4 text-[10px] font-bold uppercase tracking-[.22em] text-white/45">Overview / Synopsis</h2>
            <p className="max-w-4xl whitespace-pre-line text-sm leading-8 text-white/75">{item.description || "No synopsis has been published for this title yet."}</p>
            <section className="mt-9 border border-white/15 bg-white/[0.025] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-[10px] font-bold tracking-[.22em] text-white">PRI AI / SYNOPSIS EXPLAINER</p><p className="mt-1 text-[10px] text-white/40">Understand the plot in your preferred language.</p></div>
                <label className="flex items-center gap-2 text-[9px] uppercase tracking-widest text-white/45">Language<select value={aiLanguage} onChange={(e)=>{setAiLanguage(e.target.value);setAiExplanation("");setAiError("");}} className="border border-white/20 bg-[#111] px-3 py-2 text-xs text-white" aria-label="PRI AI explanation language">{["Hindi","English","Japanese","Spanish","French","German","Korean","Portuguese","Arabic","Russian","Chinese","Italian","Turkish","Indonesian","Thai","Vietnamese","Filipino","Malay"].map(language=><option key={language}>{language}</option>)}</select></label>
              </div>
              <button type="button" onClick={explainSynopsis} disabled={!item.description||aiLoading} className="mt-5 inline-flex items-center gap-2 border border-white/40 bg-white px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-black disabled:opacity-40">{aiLoading?<Loader2 className="h-4 w-4 animate-spin"/>:<Sparkles className="h-4 w-4"/>}{aiLoading?"Explaining...":aiExplanation?"Explain Again":"Explain with PRI AI"}</button>
              {aiError&&<p role="alert" className="mt-4 text-xs text-red-300">{aiError}</p>}
              {aiExplanation&&<div className="mt-5 border-t border-white/10 pt-4"><p className="whitespace-pre-line text-sm leading-7 text-white/75">{aiExplanation}</p><button type="button" onClick={()=>{setAiExplanation("");setAiError("");}} className="mt-3 text-[9px] uppercase tracking-widest text-white/40 hover:text-white">Reset / Original synopsis</button></div>}
            </section>
            {item.characters?.length>0&&<section className="mt-10"><h2 className="mb-4 text-[10px] font-bold uppercase tracking-[.22em] text-white/45">Cast & Characters</h2><div className="no-scrollbar flex gap-4 overflow-x-auto pb-2">{item.characters.map(character=><figure key={character.id} className="w-[105px] shrink-0"><Image src={character.image} alt={character.name} className="aspect-[3/4] w-full border border-white/10 object-cover"/><figcaption className="mt-2 line-clamp-2 text-[10px] text-white/60">{character.name}</figcaption></figure>)}</div></section>}
            <section className="mt-10"><h2 className="mb-4 text-[10px] font-bold uppercase tracking-[.22em] text-white/45">Community Comments</h2><AnimeComments item={item}/></section>
          </div>
          <aside className="space-y-8">
            <section className="border-y border-white/10 py-5"><h2 className="mb-5 text-[10px] font-bold uppercase tracking-[.22em] text-white/45">Details / Statistics</h2><dl className="space-y-4 text-[11px]">
              <div className="flex justify-between gap-4"><dt className="text-white/40">Format</dt><dd>{item.format?.replace(/_/g," ")||"Anime"}</dd></div><div className="flex justify-between gap-4"><dt className="text-white/40">Status</dt><dd>{item.status?.replace(/_/g," ")||"Unknown"}</dd></div><div className="flex justify-between gap-4"><dt className="text-white/40">Episodes</dt><dd>{item.episodes??"TBA"}</dd></div><div className="flex justify-between gap-4"><dt className="text-white/40">Duration</dt><dd>{item.duration?`${item.duration} min`:"Unknown"}</dd></div><div className="flex justify-between gap-4"><dt className="text-white/40">Season</dt><dd>{seasonLabel(item.season,item.seasonYear)}</dd></div><div className="flex justify-between gap-4"><dt className="text-white/40">Score</dt><dd>{item.score!=null?(item.score/10).toFixed(1):"N/A"}</dd></div>{mal?.score!=null&&<div className="flex justify-between gap-4"><dt className="text-white/40">MAL Score</dt><dd>{mal.score.toFixed(2)}</dd></div>}{item.studios?.length>0&&<div className="flex justify-between gap-4"><dt className="text-white/40">Studio</dt><dd className="max-w-[65%] text-right">{item.studios.join(", ")}</dd></div>}
            </dl></section>
            {item.genres?.length>0&&<section><h2 className="mb-3 text-[10px] font-bold uppercase tracking-[.22em] text-white/45">Genres</h2><div className="flex flex-wrap gap-2">{item.genres.map(genre=><Link key={genre} to={`/browse?genre=${encodeURIComponent(genre)}`} className="border border-white/15 px-3 py-2 text-[9px] uppercase tracking-wider text-white/65 hover:border-white/60">{genre}</Link>)}</div></section>}
            {item.trailer?.site==="youtube"&&<a href={`https://www.youtube.com/watch?v=${item.trailer.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 border border-white/20 px-3 py-2 text-[10px] uppercase tracking-widest text-white/60 hover:text-white">Official Trailer <ExternalLink className="h-3 w-3"/></a>}
            {reference?.imdbUrl&&<a href={reference.imdbUrl} target="_blank" rel="noopener noreferrer" className="block text-[10px] uppercase tracking-widest text-white/45 hover:text-white">IMDb Reference ↗</a>}
          </aside>
        </div>}

        {detailTab === "episodes" && <section className="py-9">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[9px] uppercase tracking-[.2em] text-white/35">Season {episodeSeason}</p><h2 className="mt-2 text-xl font-bold tracking-tight">Episodes</h2><p className="mt-1 text-[10px] text-white/40">{currentSeasonCount} episodes in this season</p></div><div className="flex flex-wrap gap-2">{seasons.map(season=><button key={season} type="button" onClick={()=>{setEpisodeSeason(season);const first=episodeData.episodes.find(e=>e.season===season);if(first)setSelectedEpisode(first.number);}} className={`border px-3 py-2 text-[9px] uppercase tracking-widest ${episodeSeason===season?"border-white bg-white text-black":"border-white/20 text-white/60 hover:border-white/60"}`}>Season {season}</button>)}</div></div>
          <EpisodeListing title={item.display} season={episodeSeason} currentEpisode={selectedEpisode} seasons={seasons} episodes={episodeData.episodes.filter((entry)=>entry.season===episodeSeason)} description={item.description||""} nextAiring={item.nextEpisode?.timeUntilAiring>0?{episode:item.nextEpisode.episode,airingAt:Date.now()+item.nextEpisode.timeUntilAiring*1000}:null} error={episodeData.error} loading={episodeData.loading} onChangeSeason={(nextSeason)=>{setEpisodeSeason(nextSeason);const first=episodeData.episodes.find((entry)=>entry.season===nextSeason);if(first)setSelectedEpisode(first.number);}} onSelectEpisode={(number)=>{setSelectedEpisode(number);const params=new URLSearchParams({anime:String(item.id),title:item.display||item.titleRomaji||"Anime",poster:item.cover||"",season:String(episodeSeason),episode:String(number)});navigate(`/player?${params.toString()}`);}}/>
        </section>}

        {detailTab === "more" && <section className="space-y-10 py-9"><AnimeRow title="More Like This" subtitle="Recommended anime" items={item.recommendations||[]} viewAll={null}/>{item.relations?.length>0&&<AnimeRow title="Same Universe" subtitle="Sequels, prequels and related entries" items={item.relations} viewAll={null}/>}</section>}
        <footer className="border-t border-white/10 py-5 text-[9px] uppercase tracking-widest text-white/30">PRI-ANIME · Anime discovery <Link to="/policy" className="ml-3 text-white/50 hover:text-white">Licensing Policy</Link></footer>
      </div>
    </article>
  );
}
