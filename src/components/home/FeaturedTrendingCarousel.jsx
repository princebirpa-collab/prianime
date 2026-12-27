import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Play, Star, Sparkles } from "lucide-react";
import { useAnimeList } from "@/hooks/useAnime";
import { getTasteProfile } from "@/lib/taste";
import { useEffect as useTasteEffect, useState as useTasteState } from "react";

export default function FeaturedTrendingCarousel() {
  const { items = [], loading, error } = useAnimeList({ action: "trending", perPage: 10 });
  const anime = useMemo(
    () => items.filter((item) => item?.id && item?.cover && item.status !== "NOT_YET_RELEASED").slice(0, 10),
    [items]
  );
  const [active, setActive] = useState(0);
  const thumbRail = useRef(null);
  const [tasteFeatured, setTasteFeatured] = useTasteState(null);
  useTasteEffect(() => {
    let alive = true;
    getTasteProfile().then((profile) => {
      const pick = profile.sourceItems?.find((item) => item.id && item.cover);
      if (alive && profile.hasTaste && pick) setTasteFeatured(pick);
    });
    return () => { alive = false; };
  }, []);
  const featured = tasteFeatured || anime[active] || anime[0];
  const select = (index) => anime.length && setActive((index + anime.length) % anime.length);

  useEffect(() => {
    if (anime.length < 2) return;
    const timer = window.setInterval(() => setActive((value) => (value + 1) % anime.length), 8000);
    return () => window.clearInterval(timer);
  }, [anime.length]);

  useEffect(() => {
    if (active >= anime.length) setActive(0);
  }, [active, anime.length]);

  const title = featured?.display || featured?.title || featured?.name || "Discover anime";

  return (
    <section className="pri-spotlight relative isolate w-full overflow-hidden border-y border-[#29251b] bg-[#06050B]">
      {featured && (
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
          <img
            key={featured.id}
            src={featured.cover || featured.banner}
            alt=""
            className="h-full w-full scale-105 object-cover opacity-[.34] blur-[2px]"
          />
          <div className="absolute inset-0 bg-[#06050B]/75" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06050B] via-[#06050B]/90 to-[#06050B]/65" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06050B] via-transparent to-[#06050B]/35" />
        </div>
      )}

      <div className="relative mx-auto grid min-h-[520px] max-w-[1600px] grid-cols-1 items-center gap-9 px-5 py-12 sm:px-10 lg:grid-cols-[1fr_.82fr] lg:px-16 lg:py-14">
        <div className="order-2 flex min-w-0 flex-col items-center text-center lg:order-1 lg:items-start lg:text-left">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#3D3624] bg-[#0D0A14]/90 px-3 py-1.5 text-[10px] font-semibold tracking-[.18em] text-[#D0A839]">
            <Sparkles className="h-3.5 w-3.5" /> PRI-ANIME · SPOTLIGHT
          </div>

          {error ? (
            <p className="text-white/60">{String(error)}</p>
          ) : loading && !featured ? (
            <p className="text-white/60">Loading spotlight…</p>
          ) : featured ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-xs text-white/65 lg:justify-start">
                <span className="rounded-[8px] border border-[#3D3624] px-3 py-1 text-[#D0A839]">
                  {featured.format || "ANIME"}
                </span>
                {featured.score ? (
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 fill-[#D0A839] text-[#D0A839]" />
                    {(featured.score / 10).toFixed(1)}
                  </span>
                ) : null}
                {featured.episodes ? <span>{featured.episodes} episodes</span> : null}
                {featured.startDate?.year ? <span>{featured.startDate.year}</span> : null}
              </div>

              <h1
                key={featured.id}
                className="max-w-3xl font-display text-4xl font-semibold leading-[1.04] tracking-[-.045em] text-[#FAF5F7] sm:text-6xl xl:text-7xl"
              >
                {title}
              </h1>

              <p className="mt-5 line-clamp-4 max-w-2xl text-sm leading-7 text-white/70 sm:text-base">
                {featured.description || "Discover your next anime obsession."}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                <Link
                  to={`/anime/${featured.id}`}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[8px] bg-[#D0A839] px-6 py-3.5 text-sm font-bold text-[#06050B] transition hover:bg-[#e2bd57] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D0A839]"
                >
                  <Play className="h-4 w-4 fill-current" /> Discover anime
                </Link>
                <button
                  type="button"
                  onClick={() => select(active - 1)}
                  className="rounded-full border border-white/20 bg-black/35 p-3 text-white transition hover:border-[#D0A839]/70 hover:text-[#D0A839]"
                  aria-label="Previous featured anime"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  onClick={() => select(active + 1)}
                  className="rounded-full border border-white/20 bg-black/35 p-3 text-white transition hover:border-[#D0A839]/70 hover:text-[#D0A839]"
                  aria-label="Next featured anime"
                >
                  <ChevronRight />
                </button>
                <span className="font-mono text-[11px] tracking-[.18em] text-white/45">
                  {String(active + 1).padStart(2, "0")} / {String(anime.length).padStart(2, "0")}
                </span>
              </div>
            </>
          ) : null}
        </div>

        {featured && (
          <div className="order-1 flex justify-center lg:order-2 lg:justify-center">
            <Link
              to={`/anime/${featured.id}`}
              key={featured.id}
              className="group relative block w-full max-w-[300px] sm:max-w-[350px] lg:max-w-[390px]"
            >
              <div className="absolute -inset-3 rounded-[12px] border border-[#D0A839]/15 bg-[#D0A839]/[.035] transition duration-500 group-hover:border-[#D0A839]/35" />
              <img
                src={featured.cover || featured.banner}
                alt={title}
                loading="lazy"
                onError={(event) => {
                  const image = event.currentTarget;
                  if (featured.banner && image.src !== featured.banner) image.src = featured.banner;
                  else {
                    image.onerror = null;
                    image.src = "/avatar-default.svg";
                  }
                }}
                className="relative aspect-[3/4] w-full rounded-[8px] border border-white/15 object-cover shadow-[0_28px_80px_rgba(0,0,0,.55)] transition duration-500 group-hover:-translate-y-1"
              />
              <div className="absolute inset-x-0 bottom-0 rounded-b-[8px] bg-gradient-to-t from-black/90 via-black/45 to-transparent p-5 pt-14">
                <div className="text-[10px] font-semibold tracking-[.22em] text-[#D0A839]">FEATURED PICK</div>
                <div className="mt-1 line-clamp-2 font-display text-xl font-semibold text-white">{title}</div>
              </div>
            </Link>
          </div>
        )}
      </div>

      {anime.length > 0 && (
        <div ref={thumbRail} className="no-scrollbar relative flex snap-x snap-mandatory gap-3 overflow-x-auto border-t border-white/10 bg-black/20 px-5 py-4 sm:px-10 lg:px-16">
          {anime.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => select(index)}
              aria-pressed={active === index}
              className={`group flex shrink-0 snap-center items-center gap-2 rounded-[8px] border p-1.5 pr-3 transition ${
                active === index
                  ? "border-[#D0A839]/70 bg-[#D0A839]/10"
                  : "border-white/10 bg-white/[.025] opacity-65 hover:opacity-100"
              }`}
            >
              <img
                src={item.cover || item.banner}
                alt={item.display || item.title || item.name || "Anime poster"}
                loading="lazy"
                onError={(event) => {
                  const image = event.currentTarget;
                  if (item.banner && image.src !== item.banner) image.src = item.banner;
                  else {
                    image.onerror = null;
                    image.src = "/avatar-default.svg";
                  }
                }}
                className="h-14 w-10 rounded-[4px] object-cover"
              />
              <span className="max-w-[120px] line-clamp-2 text-left text-xs font-medium text-white/80">
                {item.display || item.title || item.name}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
