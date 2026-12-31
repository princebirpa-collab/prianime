import SpotlightHero from "@/components/SpotlightHero";
import ContinueWatching from "@/components/home/ContinueWatching";
import LiveCatalogue from "@/components/home/LiveCatalogue";
import AiringRadar from "@/components/home/AiringRadar";
import { Search } from "lucide-react";

export default function Home() {
  return (
    <main className="pri-simple-home pb-24">
      <section className="pri-home-hero-wrap" style={{ padding: 0 }}><SpotlightHero accent="neutral" /></section>
      <div className="mx-auto w-full max-w-2xl px-4 pt-6 sm:px-6">
        <form action="/browse" method="get" className="group mx-auto flex h-12 w-full items-center gap-3 rounded-full border border-[#D0A839]/20 bg-[#0D0A14]/95 px-4 shadow-[0_8px_28px_rgba(0,0,0,.28)] transition duration-200 hover:border-[#D0A839]/35 hover:shadow-[0_8px_32px_rgba(208,168,57,.08)] focus-within:border-[#D0A839]/55 focus-within:shadow-[0_0_0_3px_rgba(208,168,57,.08)]">
          <Search className="h-4 w-4 shrink-0 text-[#D0A839]/65 transition group-focus-within:text-[#D0A839]" aria-hidden="true" />
          <label htmlFor="home-anime-search" className="sr-only">Search anime</label>
          <input id="home-anime-search" name="q" placeholder="Search anime… (e.g., One Piece)" className="min-w-0 flex-1 bg-transparent font-mono text-[13px] text-white outline-none placeholder:text-white/40" />
          <button type="submit" aria-label="Search anime" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/45 transition hover:bg-[#D0A839]/10 hover:text-[#D0A839]">
            <Search className="h-4 w-4" />
          </button>
        </form>
      </div>
      <div className="pri-home-main-content">
        <ContinueWatching/>
        <section className="pri-home-heading-simple"><span>YOUR NEXT WATCH</span><h2>Find your <em>next favourite.</em></h2><p>Explore popular anime and discover something new.</p></section>
        <LiveCatalogue/>
        <section className="pri-home-airing-simple"><AiringRadar/></section>
      </div>
    </main>
  );
}
