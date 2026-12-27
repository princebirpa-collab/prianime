import { listSaved, listProgress } from "@/lib/library";
import { buildTasteProfile } from "@/lib/tasteEngine";

export async function getTasteProfile() {
  try {
    const [favorites, watchlist, history] = await Promise.all([
      listSaved("favorite").catch(() => []),
      listSaved("watchlist").catch(() => []),
      listProgress("anime").catch(() => []),
    ]);
    const saved = [...favorites, ...watchlist].map((row) => ({
      ...row, id: row.anime_id, display: row.title, cover: row.cover, genres: row.genres || [],
    }));
    const watched = history.map((row) => ({
      ...row, id: row.ref_id, display: row.title, cover: row.cover, genres: row.genres || [],
    }));
    return buildTasteProfile(saved, watched);
  } catch {
    return buildTasteProfile();
  }
}
