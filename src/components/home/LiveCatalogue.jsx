import AnimeRowRemote from "@/components/anime/AnimeRowRemote";
import { currentSeason } from "@/lib/animeApi";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function LiveCatalogue() {
  const season = currentSeason();
  const seasonTitle = season.season.charAt(0) + season.season.slice(1).toLowerCase();

  return (
    <section className="pri-catalogue mx-auto w-full max-w-[1800px] px-4 pt-6 sm:px-6 lg:px-10">
      <nav aria-label="Popular anime categories" className="pri-catalogue-tags mb-8 flex flex-wrap gap-2">
        {[{label:"POPULAR",to:"/browse?sort=popular"},{label:"CURRENT SEASON",to:"/category/seasonal"},{label:"ACTION",to:"/category/action"},{label:"DARK FANTASY",to:"/category/dark-fantasy"},{label:"ISEKAI",to:"/category/isekai"}].map((tag) => <Link key={tag.label} to={tag.to} className="pri-catalogue-chip">{tag.label}<ArrowUpRight className="h-3 w-3" /></Link>)}
      </nav>

      <div className="pri-catalogue-rows">
        <AnimeRowRemote title="Fan favourites" subtitle="The canon, ranked by followers" body={{ action: "popular", perPage: 8 }} viewAll="/browse?sort=popular" rank />
        <AnimeRowRemote title={seasonTitle + " " + season.year} subtitle="The season's current lineup" body={{ action: "seasonal", season: season.season, year: season.year, perPage: 8 }} viewAll="/category/seasonal" />
        <AnimeRowRemote title="Action & adventure" subtitle="Momentum, stakes, spectacle" body={{ action: "genre", genre: "Action", perPage: 8 }} viewAll="/category/action" />
        <AnimeRowRemote title="Dark fantasy" subtitle="Darker worlds and supernatural stories" body={{ action: "genre", genre: "Horror", perPage: 8 }} viewAll="/category/dark-fantasy" />
        <AnimeRowRemote title="Other worlds" subtitle="Isekai and fantasy journeys" body={{ action: "genre", genre: "Fantasy", perPage: 8 }} viewAll="/category/isekai" />
        <AnimeRowRemote title="Critically loved" subtitle="Highest-scored anime" body={{ action: "top", perPage: 8 }} viewAll="/browse?sort=top" />
      </div>
    </section>
  );
}
