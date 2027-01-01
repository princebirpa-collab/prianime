import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import useAnimeSource from "@/components/video/useAnimeSource";
import { Play, ChevronLeft } from "lucide-react";
import ServerSelector from "@/components/ServerSelector";
import ScrambledText from "@/components/ScrambledText";
import EpisodeListing from "@/components/watch/EpisodeListing";
import { useTvSeason, useTvSeasons } from "@/hooks/useTvSeason";
import { getEpisodeRecord } from "@/player/episodeData";
import { getAvailableServers } from "@/player/servers";
import { getContinueWatching, getResumeTarget, upsertContinueWatching } from "@/player/watchHistory";
import { listProgress, mergeCloudProgress } from "@/lib/library";
import { getWatchProgress } from "@/lib/supabaseSync";

const AUDIO_CODES = { hindi: "hin", tamil: "tam", telugu: "tel", bengali: "ben", malayalam: "mal", kannada: "kan", english: "eng", japanese: "jpn", korean: "kor" };
// Provider origin constants: update THEOG_ORIGIN only if its official embed host changes.
const THEOG_ORIGIN = "https://embed.theogpiratebot.to";
const THUGTV_ORIGIN = "https://embed.thugtv.cc";
const PROVIDER_ORIGINS = { theog: THEOG_ORIGIN, thugtv: THUGTV_ORIGIN };
const PROGRESS_ORIGINS = new Set(["https://embed.theogpiratebot.to", "https://tgvidx.lovable.app", "https://embed.thugtv.cc"]);

async function checkReachable(origin, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(origin + "/", { mode: "no-cors", cache: "no-store", signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

function positive(value, fallback = 1) {
  const number = Number.parseInt(value, 10);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

function readBool(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === "true";
  } catch { return fallback; }
}

export default function Player() {
  const [params, setParams] = useSearchParams();
  const animeId = String(params.get("anime") || "").trim();
  const validAnimeId = /^(?:[1-9]\d{0,8}|mal-[1-9]\d{0,11}|kitsu-[1-9]\d{0,11})$/.test(animeId);
  const suppliedTmdbId = String(params.get("id") || params.get("tmdbId") || params.get("tmdb") || params.get("tmdb_id") || ((params.get("type") === "movie" || params.get("type") === "tv") && /^[1-9]\d{0,11}$/.test(animeId) ? animeId : "")).trim();
  const hasSuppliedTmdbId = /^[1-9]\d{0,11}$/.test(suppliedTmdbId);
  const animeSource = useAnimeSource(validAnimeId && !hasSuppliedTmdbId ? animeId : "");
  const hasAnimeHistoryKey = Boolean(validAnimeId && !hasSuppliedTmdbId);
  const [animeResumeState, setAnimeResumeState] = useState({ id: "", row: null, pending: hasAnimeHistoryKey });
  // Stale row (pichle anime ka) ignore karo; jab tak is animeId ki legacy
  // history load na ho, history save ko gate karo.
  const animeResumeReady = !hasAnimeHistoryKey || (animeResumeState.id === animeId && !animeResumeState.pending);
  const animeResumeRow = hasAnimeHistoryKey && animeResumeState.id === animeId ? animeResumeState.row : null;
  const resolvedType = animeSource.data?.mediaType === "movie" ? "movie" : "tv";
  const type = params.get("type") === "movie" || params.get("type") === "tv"
    ? params.get("type")
    : resolvedType;
  const resolvedTmdbId = String(hasSuppliedTmdbId ? suppliedTmdbId : animeSource.data?.tmdbId || "").trim();
  const directAniListId = !hasSuppliedTmdbId && /^[1-9]\d{0,8}$/.test(animeId) ? animeId : "";
  const tmdbId = resolvedTmdbId || (directAniListId ? "anilist-" + directAniListId : "");
  const offsetDefaultEpisode = Math.max(1, 1 + (Number(animeSource.data?.episodeOffset) || 0));
  // "Jahan chhoda wahan se continue": URL me episode/season na ho to us title ki
  // last watched history se episode/season lo (movie ki position niche
  // resumeSeconds se iframe URL me lagti hai).
  const historyResume = tmdbId
    ? getContinueWatching().find((row) => row.type === type && String(row.tmdbId) === tmdbId) || null
    : null;
  const fallbackSeason = positive(historyResume?.season, positive(animeResumeRow?.season, positive(animeSource.data?.season, 1)));
  const season = type === "tv" ? positive(params.get("season"), fallbackSeason) : 0;
  const seasonHistory = historyResume && Number(historyResume.season) === season ? historyResume : null;
  const seasonAnime = animeResumeRow && Number(animeResumeRow.season) === season ? animeResumeRow : null;
  const fallbackEpisode = seasonHistory
    ? positive(seasonHistory.episode, 1)
    : seasonAnime
      ? positive(seasonAnime.actual_episode || seasonAnime.episode, 1)
      : offsetDefaultEpisode;
  const episode = type === "tv" ? positive(params.get("episode"), fallbackEpisode) : 0;
  const title = params.get("title") || "PRI-ANI-ANIME";
  const posterPath = params.get("poster") || "";
  // Optional episode-specific artwork map: { episodes: { "1": "https://...jpg", "2": "https://...jpg" } }.
  // Keep the title poster as a safe fallback whenever an episode image is missing.
  const epBanners = animeSource.data?.episodes && typeof animeSource.data.episodes === "object"
    ? animeSource.data.episodes
    : {};
  const baseEpisodeRecord = useMemo(() => getEpisodeRecord(type, tmdbId, season, episode), [type, tmdbId, season, episode]);
  const episodeRecord = useMemo(() => ({
    ...baseEpisodeRecord,
    title,
    anilistId: /^[1-9]\d{0,8}$/.test(animeId) ? animeId : "",
  }), [baseEpisodeRecord, title, animeId]);
  const availableServers = useMemo(() => getAvailableServers(episodeRecord), [episodeRecord]);
  const tvMetaQuery = useTvSeasons(type === "tv" ? resolvedTmdbId : "");
  const tvSeasonQuery = useTvSeason(type === "tv" ? resolvedTmdbId : "", season);
  const seasonEpisodes = useMemo(() => {
    const rows = Array.isArray(tvSeasonQuery.data?.episodes) ? tvSeasonQuery.data.episodes : [];
    if (!rows.length) {
      // Fallback jab TMDB configured nahi hai (ya lookup fail hua): pehle jaisa
      // 24-episode list, titles/artwork animeSource.episodes map se.
      return Array.from({ length: 24 }, (_, index) => {
        const number = index + 1;
        const entry = animeSource.data?.episodes?.[String(number)];
        const banner = epBanners[String(number)];
        return {
          number,
          display: number,
          title: (entry && typeof entry === "object" && entry.title) || `Episode ${number}`,
          overview: "",
          thumbnail: typeof banner === "string" ? banner : (banner?.url || ""),
        };
      });
    }
    const offset = Number(animeSource.data?.episodeOffset) || 0;
    const offsetSeason = Number(animeSource.data?.season ?? 1) === season && offset > 0;
    return rows
      .map((item) => {
        const number = Number(item.number) || 0;
        const display = offsetSeason && number > offset ? number - offset : number;
        return {
          number,
          display,
          title: item.title || `Episode ${display}`,
          overview: item.overview || "",
          thumbnail: item.still || epBanners[String(number)] || epBanners[String(display)] || "",
        };
      })
      .filter((item) => item.number > 0);
  }, [tvSeasonQuery.data, animeSource.data, season, epBanners]);
  const seasonList = useMemo(() => {
    const values = (tvMetaQuery.data?.seasons || []).map((item) => Number(item.season)).filter((value) => Number.isInteger(value) && value >= 1);
    if (values.length) return values;
    return Array.from({ length: Math.max(10, season) }, (_, index) => index + 1);
  }, [tvMetaQuery.data, season]);
  const listingTitle = title && title !== "PRI-ANI-ANIME" ? title : (tvMetaQuery.data?.title || title);
  const listingDescription = tvMetaQuery.data?.overview || tvSeasonQuery.data?.overview || animeSource.data?.description || "";
  // History/Continue Watching me anime links (bina title/poster params) ke liye
  // bhi asli title + poster save ho — placeholder "PRI-ANI-ANIME" nahi.
  const savedTitle = (title && title !== "PRI-ANI-ANIME" ? title : "") || tvMetaQuery.data?.title || "Untitled";
  const savedPoster = posterPath || tvMetaQuery.data?.poster || "";

  // Legacy anime history rows (useAnimePlayback wale `kind: "anime"` rows) ka
  // episode/position fallback, taaki purani history bhi wahin se resume ho.
  useEffect(() => {
    if (!hasAnimeHistoryKey) {
      setAnimeResumeState({ id: "", row: null, pending: false });
      return undefined;
    }
    let alive = true;
    setAnimeResumeState({ id: animeId, row: null, pending: true });
    (async () => {
      const localRows = await listProgress("anime").catch(() => []);
      if (!alive) return;
      const local = localRows.find((row) => String(row.ref_id) === String(animeId)) || null;
      setAnimeResumeState({ id: animeId, row: local, pending: false });
      if (local) return;
      // Local me row nahi mili (naya device): Supabase se pull karke try karo.
      const cloudRows = await getWatchProgress("anime", animeId).catch(() => []);
      if (!alive || !cloudRows.length) return;
      mergeCloudProgress(cloudRows);
      const merged = await listProgress("anime").catch(() => []);
      if (!alive) return;
      const next = merged.find((row) => String(row.ref_id) === String(animeId)) || null;
      if (next) setAnimeResumeState((prev) => (prev.id === animeId ? { id: animeId, row: next, pending: false } : prev));
    })();
    return () => { alive = false; };
  }, [animeId, hasAnimeHistoryKey]);

  const [serverKey, setServerKey] = useState(() => {
    const requested = params.get("server");
    if (requested) return requested;
    const history = getResumeTarget(type, tmdbId);
    if (history?.serverKey) return history.serverKey;
    try { return localStorage.getItem("player:defaultServerKey") || "elfura"; } catch { return "elfura"; }
  });
  const [playing, setPlaying] = useState(false);
  const [hostLanguage, setHostLanguage] = useState(() => { try { return localStorage.getItem("player:hostLanguage") || "sub"; } catch { return "sub"; } });
  const [serverPanelRequest, setServerPanelRequest] = useState(0);
  const [autoNext, setAutoNext] = useState(() => readBool("auto_next", true));
  const [autoSkip, setAutoSkip] = useState(() => readBool("auto_skip_intro_outro", false));
  const [audioLanguage, setAudioLanguage] = useState(() => {
    try { return localStorage.getItem("player:audioLanguage") || "hindi"; } catch { return "hindi"; }
  });
  const [providerNotice, setProviderNotice] = useState("");
  const [providerStatus, setProviderStatus] = useState({ theog: "checking", thugtv: "checking" });
  const [providerRetry, setProviderRetry] = useState(0);
  const frameRef = useRef(null);
  const playerFrameRef = useRef(null);
  const playerFrameShellRef = useRef(null);
  const positionRef = useRef(0);
  const durationRef = useRef(0);
  const lastProgressSave = useRef(0);
  const iframeWatchdogRef = useRef(null);

  const probeProvider = useCallback(async (provider) => {
    const origin = PROVIDER_ORIGINS[provider];
    if (!origin) return false;
    setProviderStatus((current) => ({ ...current, [provider]: "checking" }));
    const reachable = await checkReachable(origin);
    setProviderStatus((current) => ({ ...current, [provider]: reachable ? "online" : "offline" }));
    return reachable;
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all(Object.keys(PROVIDER_ORIGINS).map(async (provider) => {
      const reachable = await checkReachable(PROVIDER_ORIGINS[provider]);
      if (!cancelled) setProviderStatus((current) => ({ ...current, [provider]: reachable ? "online" : "offline" }));
    }));
    return () => { cancelled = true; };
  }, [providerRetry]);

  const historyServerKey = tmdbId ? getResumeTarget(type, tmdbId)?.serverKey : null;
  const desiredServerKey = params.get("server") || historyServerKey || serverKey;
  const isSelectableServer = (server) => server && server.status !== "disabled" && typeof server.buildUrl === "function" && Boolean(server.buildUrl(episodeRecord));
  const selectedServer = availableServers.find((server) => server.key === desiredServerKey && isSelectableServer(server))
    || availableServers.find((server) => server.key === "elfura" && isSelectableServer(server))
    || availableServers.find(isSelectableServer);
  const selectedProvider = selectedServer?.key === "elfura" ? "theog" : selectedServer?.key === "thugtv" ? "thugtv" : null;
  const providerOffline = selectedProvider && providerStatus[selectedProvider] === "offline";
  const providerWarning = selectedProvider === "theog"
    ? "TheogPirate is temporarily unreachable (provider-side DNS outage). ThugTV servers are working."
    : "ThugTV is temporarily unreachable. Try again or select another available server.";

  const resumeEntry = getContinueWatching().find((row) =>
    row.type === type && String(row.tmdbId) === tmdbId
    && (type !== "tv" || (Number(row.season) === season && Number(row.episode) === episode))
  );
  const legacyAnimeMatch = animeResumeRow
    && (type !== "tv" || (Number(animeResumeRow.season) === season && Number(animeResumeRow.actual_episode || animeResumeRow.episode) === episode))
    ? animeResumeRow
    : null;
  const legacyAnimePosition = Number(legacyAnimeMatch?.position) || 0;
  const legacyAnimeDuration = Number(legacyAnimeMatch?.duration) || 0;
  const legacyAnimeResume = legacyAnimePosition > 0
    && !(legacyAnimeDuration > 0 && legacyAnimeDuration - legacyAnimePosition <= 10)
    ? legacyAnimePosition : 0;
  const resumeSeconds = resumeEntry?.positionSec || legacyAnimeResume;
  const providerEpisodeRecord = selectedServer?.key === "thugtv"
    ? { ...episodeRecord, thugtvOptions: { ...(episodeRecord.thugtvOptions || {}), server: "citadel" } }
    : episodeRecord;
  const rawPlayerUrl = selectedServer?.buildUrl(providerEpisodeRecord) || "";
  const playerUrl = useMemo(() => {
    if (!rawPlayerUrl) return "";
    if (!resumeSeconds || !selectedServer?.resumeParam) return rawPlayerUrl;
    const url = new URL(rawPlayerUrl);
    url.searchParams.set(selectedServer.resumeParam, String(Math.floor(resumeSeconds)));
    return url.href;
  }, [rawPlayerUrl, resumeSeconds, selectedServer]);

  const saveHistory = useCallback((positionSec = (positionRef.current || resumeSeconds), durationSec = (durationRef.current || resumeEntry?.durationSec || legacyAnimeDuration || 0)) => {
    if (!tmdbId || !selectedServer || !animeResumeReady) return;
    upsertContinueWatching({
      type, tmdbId, season, episode, serverKey: selectedServer.key,
      positionSec, durationSec, title: savedTitle, posterPath: savedPoster,
    });
  }, [type, tmdbId, season, episode, selectedServer, savedTitle, savedPoster, resumeSeconds, resumeEntry?.durationSec, legacyAnimeDuration, animeResumeReady]);

  useEffect(() => {
    if (!selectedServer) return;
    if (serverKey !== selectedServer.key) setServerKey(selectedServer.key);
    // Do not replace a user's saved default merely because an unavailable
    // historical key required a temporary safe fallback for this title.
    const next = new URLSearchParams(params);
    if (next.get("server") !== selectedServer.key) {
      next.set("server", selectedServer.key);
      setParams(next, { replace: true });
    }
    saveHistory();
  }, [selectedServer, serverKey, params, setParams, saveHistory]);

  useEffect(() => {
    if (!selectedProvider) return;
    probeProvider(selectedProvider);
  }, [selectedProvider, probeProvider]);

  useEffect(() => {
    if (providerStatus.theog !== "offline" && providerStatus.thugtv !== "offline") return undefined;
    const timer = window.setInterval(() => {
      if (providerStatus.theog === "offline") probeProvider("theog");
      if (providerStatus.thugtv === "offline") probeProvider("thugtv");
    }, 30000);
    return () => window.clearInterval(timer);
  }, [providerStatus, probeProvider]);

  useEffect(() => {
    // Temporary session fallback only: keep the saved localStorage preference intact.
    if (providerStatus.theog !== "offline" || params.get("server") || historyServerKey || serverKey !== "elfura") return;
    const fallback = availableServers.find((server) => server.key === "thugtv" && isSelectableServer(server));
    if (!fallback) return;
    setServerKey("thugtv");
    const next = new URLSearchParams(params);
    next.set("server", "thugtv");
    setParams(next, { replace: true });
    setProviderNotice("TheogPirate is temporarily unreachable; playing on ThugTV · Citadel. TheogPirate will come back automatically.");
  }, [providerStatus.theog, params, historyServerKey, serverKey, availableServers, setParams]);

  useEffect(() => {
    if (!playing || !selectedProvider || providerStatus[selectedProvider] === "offline") return undefined;
    iframeWatchdogRef.current = window.setTimeout(() => {
      setProviderStatus((current) => ({ ...current, [selectedProvider]: "offline" }));
      setProviderNotice(selectedProvider === "theog"
        ? "TheogPirate is temporarily unreachable (provider-side DNS outage). ThugTV servers are working."
        : "ThugTV did not load in 10 seconds. Please retry or choose another server.");
    }, 10000);
    return () => {
      if (iframeWatchdogRef.current) window.clearTimeout(iframeWatchdogRef.current);
      iframeWatchdogRef.current = null;
    };
  }, [playing, selectedProvider, playerUrl, providerStatus]);

  useEffect(() => {
    if (!tmdbId) return;
    saveHistory();
    const pagehide = () => saveHistory();
    window.addEventListener("pagehide", pagehide);
    return () => window.removeEventListener("pagehide", pagehide);
  }, [tmdbId, saveHistory]);

  useEffect(() => {
    try {
      localStorage.setItem("player:hostLanguage", hostLanguage);
      localStorage.setItem("auto_next", String(autoNext));
      localStorage.setItem("auto_skip_intro_outro", String(autoSkip));
      localStorage.setItem("player:audioLanguage", audioLanguage);
    } catch {}
  }, [autoNext, autoSkip, audioLanguage, hostLanguage]);

  useEffect(() => {
    if (!playing || selectedServer?.key !== "mystream") return undefined;
    const target = "https://ravok.buzz";
    const timer = window.setInterval(() => {
      frameRef.current?.contentWindow?.postMessage({
        autoSkip: { intro: autoSkip, outro: autoSkip },
        audioLanguage: AUDIO_CODES[audioLanguage] || "hin",
      }, target);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, selectedServer, autoSkip, audioLanguage]);

  useEffect(() => {
    if (!playing || !selectedServer) return undefined;
    const onMessage = (event) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (selectedServer.key === "thugtv") {
        if (event.origin !== "https://embed.thugtv.cc" || !event.data || typeof event.data !== "object") return;
        const data = event.data;
        if (data.source !== "thugtv" || String(data.tmdbId ?? "") !== tmdbId || data.mediaType !== type) return;
        if (data.type === "episode") {
          const nextSeason = Number(data.season);
          const nextEpisode = Number(data.episode);
          if (type === "tv" && Number.isSafeInteger(nextSeason) && nextSeason > 0 && Number.isSafeInteger(nextEpisode) && nextEpisode > 0) {
            updateEpisode(nextSeason, nextEpisode);
          }
          return;
        }
        if (type === "tv" && (Number(data.season) !== season || Number(data.episode) !== episode)) return;
        if (data.type === "blocked" || data.type === "unavailable") {
          const reason = String(data.reason || "").toLowerCase();
          if (data.type === "unavailable") {
            setProviderNotice("ThugTV reports that this title or episode is unavailable on its provider.");
          } else if (["adblock", "popups", "sandbox"].includes(reason)) {
            setProviderNotice("ThugTV needs its provider ads; viewer content blocking/popups may stop it. No app-side blocking.");
          }
          return;
        }
        setProviderNotice("");
        if (!["play", "pause", "progress", "ended"].includes(data.type)) return;
        if (type === "tv" && (Number(data.season) !== season || Number(data.episode) !== episode)) return;
        const position = Number(data.currentTime);
        const duration = Number(data.duration);
        if (!Number.isFinite(position) || position < 0 || !Number.isFinite(duration) || duration <= 0 || position > duration) return;
        positionRef.current = Math.floor(position);
        durationRef.current = Math.floor(duration);
        if (data.type === "pause" || data.type === "ended") {
          saveHistory(positionRef.current, durationRef.current);
        } else if (data.type === "progress") {
          const now = Date.now();
          if (now - lastProgressSave.current >= 5000) {
            lastProgressSave.current = now;
            saveHistory(positionRef.current, durationRef.current);
          }
        }
        if (data.type === "ended" && autoNext && type === "tv") updateEpisode(season, episode + 1);
        return;
      }
      if (selectedServer.key === "vidrift" && event.origin === "https://embed.vidrift.net") {
        if (!event.data || typeof event.data !== "object") return;
        const data = event.data;
        if (data.type === "vidrift:exit") { setPlaying(false); return; }
        if ((String(data.tmdbId ?? "") !== tmdbId && String(data.anilist ?? "") !== directAniListId) || (data.mediaType != null && data.mediaType !== type)) return;
        if (type === "tv" && data.season != null && data.episode != null
          && (Number(data.season) !== season || Number(data.episode) !== episode)) {
          if (data.type !== "vidrift:nextup-play") return;
        }
        if (data.type === "vidrift:episode") {
          if (type === "tv") updateEpisode(positive(data.season, season), positive(data.episode, episode));
          return;
        }
        if (data.type === "vidrift:nextup-play") {
          if (type === "tv") updateEpisode(positive(data.season, season), positive(data.episode, episode) + 1);
          return;
        }
        if (data.type === "vidrift:progress" || data.type === "vidrift:state" || data.type === "vidrift:ended") {
          const position = Number(data.currentTime);
          const duration = Number(data.duration);
          if (!Number.isFinite(position) || position < 0) return;
          positionRef.current = Math.floor(position);
          if (Number.isFinite(duration) && duration > 0 && position <= duration) durationRef.current = Math.floor(duration);
          if (data.type === "vidrift:ended" || data.paused === true) {
            saveHistory(positionRef.current, durationRef.current);
          } else {
            const now = Date.now();
            if (now - lastProgressSave.current >= 5000) {
              lastProgressSave.current = now;
              saveHistory(positionRef.current, durationRef.current);
            }
          }
          return;
        }
        return;
      }
      if (selectedServer.key === "mystream" && event.origin === "https://ravok.buzz") {
        if (event.data === "video_playback_completed" && autoNext && type === "tv") {
          updateEpisode(season, episode + 1);
        }
        return;
      }
      if (!PROGRESS_ORIGINS.has(event.origin) || !event.data || typeof event.data !== "object") return;
      const data = event.data;
      const position = Number(data.currentTime ?? data.position ?? data.positionSec ?? data.seconds);
      const duration = Number(data.duration ?? data.durationSec);
      if (!Number.isFinite(position) || position < 0) return;
      positionRef.current = position;
      if (Number.isFinite(duration) && duration > 0) durationRef.current = duration;
      const now = Date.now();
      if (now - lastProgressSave.current >= 5000) {
        lastProgressSave.current = now;
        saveHistory(positionRef.current, durationRef.current);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [playing, selectedServer, autoNext, type, season, episode, saveHistory]);

  const updateEpisode = (nextSeason, nextEpisode) => {
    const next = new URLSearchParams(params);
    next.set("type", "tv");
    if (!directAniListId) next.set("id", tmdbId);
    else next.delete("id");
    next.set("season", String(nextSeason));
    next.set("episode", String(nextEpisode));
    const nextRecord = {
      ...getEpisodeRecord("tv", tmdbId, nextSeason, nextEpisode),
      anilistId: directAniListId,
      title,
    };
    const nextServers = getAvailableServers(nextRecord);
    const nextServerKey = nextServers.some((server) => server.key === serverKey) ? serverKey : "elfura";
    next.set("server", nextServerKey);
    setServerKey(nextServerKey);
    setParams(next);
    positionRef.current = 0;
    durationRef.current = 0;
    upsertContinueWatching({
      type: "tv", tmdbId, season: nextSeason, episode: nextEpisode,
      serverKey: nextServerKey, positionSec: 0, durationSec: 0,
      title: savedTitle, posterPath: savedPoster,
    });
  };

  const selectServer = (key) => {
    const candidate = availableServers.find((server) => server.key === key && isSelectableServer(server));
    if (!candidate) return;
    setServerKey(key);
    if (!directAniListId) {
      try { localStorage.setItem("player:defaultServerKey", key); } catch {}
    }
    const next = new URLSearchParams(params);
    next.set("server", key);
    setParams(next);
    upsertContinueWatching({
      type, tmdbId, season, episode, serverKey: key,
      positionSec: positionRef.current, durationSec: durationRef.current,
      title: savedTitle, posterPath: savedPoster,
    });
  };

  const changeSeason = (nextSeason) => updateEpisode(positive(nextSeason, 1), 1);

  if (animeId && validAnimeId && !hasSuppliedTmdbId && !directAniListId && animeSource.isPending) {
    return <main className="grid min-h-screen place-items-center bg-[#050508] px-5 text-white"><div className="text-center"><p className="text-xs uppercase tracking-[.25em] text-white/50">PRI-ANI-ANIME PLAYER</p><h1 className="mt-4 text-2xl font-semibold">Preparing anime players…</h1><p className="mt-2 text-sm text-white/50">Matching this catalogue title to a verified movie or TV entry.</p></div></main>;
  }

  if (animeId && !tmdbId) {
    return <main className="grid min-h-screen place-items-center bg-[#050508] px-5 text-white"><div className="max-w-lg text-center"><p className="text-xs uppercase tracking-[.25em] text-amber-400">PRI-ANI-ANIME PLAYER</p><h1 className="mt-4 text-3xl font-semibold">No verified player match yet</h1><p className="mt-2 text-sm leading-6 text-white/55">{animeSource.error?.message || "This anime is not currently mapped to a verified TMDB title. No unrelated stream will be loaded."}</p><div className="mt-6 flex justify-center gap-3"><Link to={`/anime/${encodeURIComponent(animeId)}`} className="rounded-lg border border-white/15 px-4 py-2 text-sm">Anime details</Link><Link to="/browse" className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-black">Browse anime</Link></div></div></main>;
  }

  if ((!/^\d+$/.test(resolvedTmdbId) || Number(resolvedTmdbId) <= 0) && !directAniListId) {
    return <main className="grid min-h-screen place-items-center bg-black px-5 text-white"><div className="text-center"><p className="text-xs uppercase tracking-[.25em] text-amber-400">PRI-ANI-ANIME PLAYER</p><h1 className="mt-4 text-3xl font-semibold">A valid TMDB ID is required</h1><p className="mt-2 text-sm text-white/50">Use /player?type=movie&amp;id=550 or /player?type=tv&amp;id=1399&amp;season=1&amp;episode=1</p></div></main>;
  }

  return (
    <main className="min-h-screen bg-black px-3 py-5 text-white sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-7xl">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div><ScrambledText className="text-[9px] font-semibold uppercase tracking-[.28em] text-amber-400" duration={0.65} speed={0.3}>PRI-ANI-ANIME</ScrambledText><h1 className="mt-1 font-serif text-[18px] font-semibold tracking-[.01em] text-white sm:text-[20px]"><ScrambledText duration={0.75} speed={0.3}>{title}</ScrambledText></h1></div>
          <div className="flex items-center gap-2"><button type="button" onClick={() => setServerPanelRequest((value) => value + 1)} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.04] px-3 py-2 text-xs font-semibold text-white/80 transition hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"><ChevronLeft className="h-4 w-4" /> Back to servers</button><span className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] uppercase tracking-wider text-white/50">{type === "tv" ? `Season ${season} · Episode ${episode}` : "Movie"}</span></div>
        </header>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div ref={playerFrameShellRef} className="relative py-2 sm:py-3">
              <section ref={playerFrameRef} className="relative z-10 aspect-video w-full overflow-visible rounded-xl border border-white/15 bg-black shadow-[0_0_0_1px_rgba(255,255,255,.025)]" aria-label="Video player">
                <div className="absolute inset-0 overflow-hidden rounded-xl bg-black ring-1 ring-white/5">
                  {!playing ? (
                    <div className="absolute inset-0 grid place-items-center overflow-hidden bg-black">
                      {posterPath && <img src={posterPath} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35 blur-[1px]" />}
                      <div className="absolute inset-0 bg-black/65" />
                      <div className="relative z-10 flex flex-col items-center gap-3 text-center">
                        <button type="button" onClick={() => setPlaying(true)} aria-label="Play video" className="grid h-16 w-16 place-items-center rounded-full border border-white/20 bg-white text-black  transition hover:scale-105 hover:bg-white/85 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30"><Play className="ml-1 h-7 w-7 fill-current" /></button>
                        <span className="text-xs font-semibold uppercase tracking-[.22em] text-white/75">Click to load player</span>
                        {resumeSeconds > 0 && <span className="text-[11px] text-white/55">Resume available · {Math.floor(resumeSeconds / 60)} min watched</span>}
                      </div>
                    </div>
                  ) : providerOffline ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                      <p role="alert" className="max-w-xl text-sm leading-6 text-amber-100/85">{providerWarning}</p>
                      <div className="flex flex-wrap justify-center gap-2">
                        <button type="button" onClick={() => setProviderRetry((value) => value + 1)} className="rounded-lg border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/10">Retry TheogPirate</button>
                        <button type="button" onClick={() => selectServer("thugtv")} className="rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white/80 hover:border-white/20">Switch to ThugTV · Citadel</button>
                      </div>
                    </div>
                  ) : playerUrl ? (
                    <iframe ref={frameRef} key={selectedServer.key + playerUrl} src={playerUrl} title={selectedServer.label} onLoad={() => {
                      if (iframeWatchdogRef.current) window.clearTimeout(iframeWatchdogRef.current);
                      iframeWatchdogRef.current = null;
                      if (selectedProvider) setProviderStatus((current) => ({ ...current, [selectedProvider]: "online" }));
                      if (selectedServer.key === "vidrift") {
                        const target = frameRef.current?.contentWindow;
                        if (!target) return;
                        target.postMessage({ type: "vidrift:get-state" }, "https://embed.vidrift.net");
                        if (type === "tv") {
                          target.postMessage({
                            type: "vidrift:nextup-info",
                            next: { season, episode: episode + 1 },
                          }, "https://embed.vidrift.net");
                        }
                      }
                    }} className="absolute inset-0 h-full w-full border-0" allowFullScreen allow={selectedServer.allow || "autoplay; encrypted-media; fullscreen; picture-in-picture"} {...(selectedServer.sandbox ? { sandbox: selectedServer.sandbox } : {})} referrerPolicy={selectedServer.referrerPolicy || "no-referrer"} />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/60">This server has no valid URL for this episode. Select another server.</div>
                  )}
                </div>
              </section>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0b0b0b] p-3"><span className="text-xs font-semibold text-white/65">Video Hosts</span>{["sub","dub"].map((lang) => <button key={lang} type="button" onClick={() => setHostLanguage(lang)} className={"rounded-full border px-3 py-1.5 text-xs font-semibold " + (hostLanguage === lang ? "border-white bg-white text-black" : "border-white/10 bg-[#111] text-white/70")}>{lang === "sub" ? "English Sub" : "English Dub"}</button>)}<span className="mx-1 hidden h-6 w-px bg-white/10 sm:block"/><span className="text-[10px] font-bold tracking-[.16em] text-white/45">SERVER</span><div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">{availableServers.filter(isSelectableServer).map((server) => <button key={server.key} type="button" onClick={() => selectServer(server.key)} className={"shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium " + (selectedServer?.key === server.key ? "border-white bg-white text-black" : "border-white/10 bg-[#111] text-white/70 hover:border-white/25")}>{server.label}</button>)}</div><button type="button" onClick={() => setServerPanelRequest((value) => value + 1)} className="shrink-0 rounded-full border border-white/10 bg-[#111] px-3 py-1.5 text-xs text-white/70 hover:border-white/25">All Servers</button></div>
            <ServerSelector servers={availableServers} activeKey={selectedServer?.key} onSelect={selectServer} mainKey="elfura" openRequest={serverPanelRequest} />
            {selectedServer && (
              <section aria-label="Selected server details" className="mt-3 rounded-xl border border-white/10 bg-white/[.025] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-[.22em] text-white/40">Selected playback source</p>
                    <h2 className="mt-1 truncate text-sm font-semibold text-white/90">{selectedServer.label}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(selectedServer.badges || []).map((badge) => <span key={badge} className="rounded-full border border-white/10 bg-black/30 px-2 py-1 text-[9px] uppercase tracking-wider text-white/55">{badge}</span>)}
                    </div>
                  </div>
                  <span className="rounded-full border border-white/10 px-2.5 py-1 text-[9px] uppercase tracking-wider text-white/45">Provider status: {selectedServer.status || "unknown"}</span>
                </div>
              </section>
            )}

            {selectedServer?.key === "thugtv" && (
              <p className="mt-3 rounded-lg border border-white/10 bg-white/[.025] px-3 py-2 text-xs leading-5 text-white/45">
                Hindi Dub selection is unavailable until ThugTV documents and verifies the embedded audio parameter for this player.
              </p>
            )}

            {providerNotice && (
              <p role="status" className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/[.06] px-3 py-2 text-xs leading-5 text-amber-100/80">{providerNotice}</p>
            )}

            {selectedServer?.key === "mystream" && (
              <section className="mt-5 flex flex-wrap items-center gap-4 rounded-xl border border-white/10 bg-white/[.025] p-4">
                <label className="flex items-center gap-2 text-xs text-white/75"><input type="checkbox" checked={autoNext} onChange={(event) => setAutoNext(event.target.checked)} className="accent-white" /> Auto Next</label>
                <label className="flex items-center gap-2 text-xs text-white/75"><input type="checkbox" checked={autoSkip} onChange={(event) => setAutoSkip(event.target.checked)} className="accent-red-500" /> Skip Intro / Outro</label>
                <label className="flex items-center gap-2 text-xs text-white/75">Audio
                  <select value={audioLanguage} onChange={(event) => setAudioLanguage(event.target.value)} className="rounded-lg border border-white/15 bg-zinc-950 px-2 py-1.5 text-xs text-white">{Object.keys(AUDIO_CODES).map((language) => <option key={language} value={language}>{language[0].toUpperCase() + language.slice(1)}</option>)}</select>
                </label>
              </section>
            )}
          </div>

          {type === "tv" && (
            <aside className="xl:sticky xl:top-5">
              <EpisodeListing
                title={listingTitle}
                season={season}
                currentEpisode={episode}
                seasons={seasonList}
                episodes={seasonEpisodes}
                language={hostLanguage === "dub" ? "dub" : "sub"}
                providersCount={availableServers.length}
                description={listingDescription}
                poster={episodeRecord.backdrop || posterPath || tvMetaQuery.data?.poster || animeSource.data?.cover || animeSource.data?.poster || ""}
                loading={tvSeasonQuery.isPending && !seasonEpisodes.length}
                onSelectEpisode={(nextEpisodeNumber) => updateEpisode(season, nextEpisodeNumber)}
                onChangeSeason={changeSeason}
              />
            </aside>
          )}
        </div>
      </div>
    </main>
  );
}