import { useCallback, useEffect, useState } from "react";
import { listSaved, toggleSaved } from "@/lib/library";
import { addToWatchlist, removeFromWatchlist, currentUser } from "@/lib/supabaseSync";

export function useWatchlist(kind) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const rows = await listSaved(kind);
      setItems(rows);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const isSaved = useCallback(
    (animeId) => items.some((row) => row.anime_id === animeId),
    [items]
  );

  const toggle = useCallback(
    async (anime) => {
      const active = await toggleSaved(anime, kind);
      currentUser().then(user => { if (!user) return; const mediaId = String(anime.id ?? anime.anime_id ?? ""); const mediaType = kind === "manga" ? "manga" : "anime"; if (active) addToWatchlist({ media_type: mediaType, media_id: mediaId, title: anime.display || anime.title || "", poster_url: anime.cover || "", status: kind === "watching" ? "watching" : "plan_to_watch" }).catch(() => {}); else removeFromWatchlist(mediaType, mediaId).catch(() => {}); }).catch(() => {});
      await refresh();
      return active;
    },
    [kind, refresh]
  );

  return { items, loading, isSaved, toggle, refresh };
}
