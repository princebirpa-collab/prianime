import SpotlightHero from "@/components/SpotlightHero";
import ContinueWatching from "@/components/home/ContinueWatching";
import LiveCatalogue from "@/components/home/LiveCatalogue";
import AiringRadar from "@/components/home/AiringRadar";
import { Search } from "lucide-react";

export default function Home() {
  return (
    <main className="pri-simple-home pb-24">
      <section className="pri-home-hero-wrap" style={{ padding: 0 }}><SpotlightHero accent="neutral" /></section>
      <div className="mx-auto w-full max-w-[1600px] px-4 pt-5 sm:px-6 lg:px-10"><form action="/browse" method="get" className="flex h-14 w-full items-center gap-3 rounded-full border border-white/10 bg-[#111113]/90 px-5 shadow-[0_8px_28px_rgba(0,0,0,.3)] transition focus-within:border-white/25"><Search className="h-4 w-4 shrink-0 text-white/45" aria-hidden="true"/><label htmlFor="home-anime-search" className="sr-only">Search anime</label><input id="home-anime-search" name="q" placeholder="Search for anime… (e.g., One Piece)" className="min-w-0 flex-1 bg-transparent font-mono text-sm text-white outline-none placeholder:text-white/40"/><button type="submit" aria-label="Search anime" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"><Search className="h-4 w-4"/></button></form></div>
      <div className="pri-home-main-content">
        <ContinueWatching/>
        <section className="pri-home-heading-simple"><span>YOUR NEXT WATCH</span><h2>Find your <em>next favourite.</em></h2><p>Explore popular anime and discover something new.</p></section>
        <LiveCatalogue/>
        <section className="pri-home-airing-simple"><AiringRadar/></section>
      </div>
    </main>
  );
}
