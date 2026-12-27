import { useEffect, useState } from "react";
import AnimeRow from "@/components/anime/AnimeRow";
import { useAnimeList } from "@/hooks/useAnime";
import { getTasteProfile } from "@/lib/taste";
import { rankForTaste } from "@/lib/tasteEngine";

export default function ForYou() {
  const [profile, setProfile] = useState(null);
  const { items = [], loading, error } = useAnimeList({ action: "popular", perPage: 25 });
  useEffect(() => {
    let alive = true;
    getTasteProfile().then((taste) => { if (alive) setProfile(taste); });
    return () => { alive = false; };
  }, []);
  if (!profile?.hasTaste) return null;
  const ranked = rankForTaste(items, profile).slice(0, 10);
  if (!loading && !error && ranked.length === 0) return null;
  const genre = profile.genres[0];
  return (
    <section className="pri-for-you mx-auto w-full max-w-[1800px] px-4 sm:px-6 lg:px-10">
      <header className="mb-2 border-l-2 border-[#D0A839] pl-4">
        <p className="font-mono text-[10px] tracking-[.2em] text-[#D0A839]">YOUR TASTE · PERSONALIZED</p>
        <h2 className="mt-2 font-display text-3xl font-medium">Picked from your <em className="not-italic text-[#D0A839]">taste.</em></h2>
        <p className="mt-1 text-sm text-white/55">Based on your favorites, watchlist and anime history.</p>
      </header>
      <AnimeRow title="Top picks for you" subtitle="Popular titles that match your interests" items={ranked} loading={loading} error={error}/>
      {genre && <AnimeRow title={`More ${genre} for you`} subtitle={`Your library points toward ${genre.toLowerCase()} stories`} items={ranked.filter((item) => (item.genres || []).some((g) => String(g).toLowerCase() === genre)).slice(0,8)} loading={loading} error={error}/>}
    </section>
  );
}
