import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import useAnimeSource from "@/components/video/useAnimeSource";
import { Play, ChevronLeft, ChevronRight, Search, Eye, Zap } from "lucide-react";
import ServerSelector from "@/components/ServerSelector";
import EpisodeListing from "@/components/watch/EpisodeListing";
import { useAnimeDetail } from "@/hooks/useAnime";
import ScrambledText from "@/components/ScrambledText";
import { getEpisodeRecord } from "@/player/episodeData";
import { getAvailableServers } from "@/player/servers";
import { getContinueWatching, getResumeTarget, upsertContinueWatching } from "@/player/watchHistory";
import { saveProgress, snapshotLocalProgress } from "@/lib/library";
import { syncWatchHistory } from "@/lib/watchHistorySync";
import { getWatchProgress } from "@/lib/supabaseSync";

const AUDIO_CODES = { hindi: "hin", tamil: "tam", telugu: "tel", bengali: "ben", malayalam: "mal", kannada: "kan", english: "eng", japanese: "jpn", korean: "kor" };
// Provider origin constants: update THEOG_ORIGIN only if its official embed host changes.
const THEOG_ORIGIN = "https://embed.theogpiratebot.to";
const THUGTV_ORIGIN = "https://embed.thugtv.cc";
const PROVIDER_ORIGINS = { theog: THEOG_ORIGIN, thugtv: THUGTV_ORIGIN };
const PROGRESS_ORIGINS = new Set(["https://embed.theogpiratebot.to", "https://tgvidx.lovable.app", "https://embed.thugtv.cc", "https://0vidads.top"]);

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
  const { item: airingAnime } = useAnimeDetail(validAnimeId && !hasSuppliedTmdbId ? animeId : "");
  const resolvedType = animeSource.data?.mediaType === "movie" ? "movie" : "tv";
  const type = params.get("type") === "movie" || params.get("type") === "tv"
    ? params.get("type")
    : resolvedType;
  const resolvedTmdbId = String(hasSuppliedTmdbId ? suppliedTmdbId : animeSource.data?.tmdbId || "").trim();
  const directAniListId = !hasSuppliedTmdbId && /^[1-9]\d{0,8}$/.test(animeId) ? animeId : "";
  const animeHistoryId = validAnimeId && !hasSuppliedTmdbId ? animeId : "";
  const tmdbId = resolvedTmdbId || (directAniListId ? "anilist-" + directAniListId : "");
  const season = type === "tv" ? positive(params.get("season"), positive(animeSource.data?.season, 1)) : 0;
  const episode = type === "tv" ? positive(params.get("episode"), Math.max(1, 1 + (Number(animeSource.data?.episodeOffset) || 0))) : 0;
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

  const [serverKey, setServerKey] = useState(() => {
    const requested = params.get("server");
    if (requested) return requested;
    const history = getResumeTarget(type, tmdbId);
    if (history?.serverKey) return history.serverKey;
    try { return localStorage.getItem("player:defaultServerKey") || "elfura"; } catch { return "elfura"; }
  });
  const [playing, setPlaying] = useState(false);
  const [hostLanguage, setHostLanguage] = useState(() => { try { return localStorage.getItem("player:hostLanguage") || "sub"; } catch { return "sub"; } });
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [animeEpisodes, setAnimeEpisodes] = useState({ episodes: [], loading: false, error: "" });
  const [cloudAnimeProgress, setCloudAnimeProgress] = useState([]);
  useEffect(() => {
    let active = true;
    setCloudAnimeProgress([]);
    if (!animeHistoryId) return undefined;
    getWatchProgress("anime", animeHistoryId)
      .then((rows) => { if (active) setCloudAnimeProgress(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (active) setCloudAnimeProgress([]); });
    return () => { active = false; };
  }, [animeHistoryId]);
  useEffect(() => {
    if (!animeId || !validAnimeId || type !== "tv") {
      setAnimeEpisodes({ episodes: [], loading: false, error: "" });
      return undefined;
    }
    const controller = new AbortController();
    let alive = true;
    setAnimeEpisodes({ episodes: [], loading: true, error: "" });
    const normalize = (value) => String(value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const wanted = normalize(title);
    (async () => {
      try {
        const searchUrl = new URL("https://kitsu.io/api/edge/anime");
        searchUrl.searchParams.set("filter[text]", title);
        searchUrl.searchParams.set("page[limit]", "10");
        const response = await fetch(searchUrl, { signal: controller.signal, headers: { Accept: "application/vnd.api+json" } });
        if (!response.ok) throw new Error("Episode catalogue is temporarily unavailable.");
        const payload = await response.json();
        const match = (payload.data || []).find((entry) => {
          const attrs = entry.attributes || {};
          return [attrs.canonicalTitle, attrs.titles?.en, attrs.titles?.en_jp, attrs.titles?.ja_jp, attrs.title]
            .some((candidate) => normalize(candidate) === wanted);
        });
        const related = match?.relationships?.episodes?.links?.related;
        if (!related) throw new Error("No verified episode catalogue was found for this anime.");
        let nextUrl = new URL(related);
        const records = [];
        let pages = 0;
        while (nextUrl && pages < 10) {
          const page = await fetch(nextUrl, { signal: controller.signal, headers: { Accept: "application/vnd.api+json" } });
          if (!page.ok) throw new Error("Could not load the episode list.");
          const data = await page.json();
          for (const entry of data.data || []) {
            const attrs = entry.attributes || {};
            const number = Number(attrs.number ?? attrs.relativeNumber);
            if (!Number.isInteger(number) || number < 1) continue;
            records.push({
              number,
              season: Number(attrs.seasonNumber) > 0 ? Number(attrs.seasonNumber) : 1,
              title: attrs.canonicalTitle || attrs.titles?.en || attrs.titles?.en_jp || attrs.title || "",
              overview: attrs.synopsis || attrs.description || "",
              thumbnail: attrs.thumbnail?.original || attrs.thumbnail?.large || attrs.thumbnailImage?.original || attrs.thumbnailImage?.large || "",
            });
          }
          nextUrl = data.links?.next ? new URL(data.links.next, nextUrl) : null;
          pages += 1;
        }
        const episodes = [...new Map(records.map((entry) => [`${entry.season}:${entry.number}`, entry])).values()]
          .sort((a, b) => a.season - b.season || a.number - b.number);
        if (!episodes.length) throw new Error("No episode records are available for this anime yet.");
        if (alive) setAnimeEpisodes({ episodes, loading: false, error: "" });
      } catch (error) {
        if (alive && error.name !== "AbortError") setAnimeEpisodes({ episodes: [], loading: false, error: error.message || "Episode list unavailable." });
      }
    })();
    return () => { alive = false; controller.abort(); };
  }, [animeId, validAnimeId, type, title]);

  const [showDescription, setShowDescription] = useState(false);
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
  const providerProgressSeen = useRef(false);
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

  const localAnimeResume = animeHistoryId
    ? snapshotLocalProgress().find((row) => row.kind === "anime" && String(row.ref_id) === animeHistoryId
      && Number(row.season || 1) === (season || 1) && Number(row.actual_episode || row.episode || 1) === (episode || 1))
    : null;
  const cloudAnimeResume = animeHistoryId
    ? cloudAnimeProgress.find((row) => Number(row.season || 1) === (season || 1) && Number(row.episode || 1) === (episode || 1))
    : null;
  const cloudResumeEntry = cloudAnimeResume ? {
    position: Number(cloudAnimeResume.position_seconds) || 0,
    duration: Number(cloudAnimeResume.duration_seconds) || 0,
    updated_date: cloudAnimeResume.updated_at || "",
  } : null;
  const resumeEntry = animeHistoryId
    ? ([localAnimeResume, cloudResumeEntry].filter(Boolean).sort((a, b) => (Date.parse(b.updated_date || "") || 0) - (Date.parse(a.updated_date || "") || 0))[0] || null)
    : getContinueWatching().find((row) =>
      row.type === type && String(row.tmdbId) === tmdbId
      && (type !== "tv" || (Number(row.season) === season && Number(row.episode) === episode))
    );
  const resumeSeconds = Number(resumeEntry?.positionSec ?? resumeEntry?.position) || 0;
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

  const saveHistory = useCallback((positionSec = (positionRef.current || resumeSeconds), durationSec = (durationRef.current || resumeEntry?.durationSec || resumeEntry?.duration || 0)) => {
    if (!tmdbId || !selectedServer) return;
    if (animeHistoryId) {
      // Anime enters history only after actual playback progress, never on detail-page view.
      const position = Math.max(0, Math.floor(Number(positionSec) || 0));
      const duration = Math.max(0, Math.floor(Number(durationSec) || 0));
      if (position <= 0) return;
      void saveProgress({
        kind: "anime",
        ref_id: animeHistoryId,
        title,
        cover: posterPath,
        season: season || 1,
        episode: episode || 1,
        actualEpisode: episode || 1,
        position,
        duration,
        link: window.location.href,
      }).then(() => syncWatchHistory({ push: true, pull: false })).catch(() => {});
      return;
    }
    upsertContinueWatching({
      type, tmdbId, season, episode, serverKey: selectedServer.key,
      positionSec, durationSec, title, posterPath,
    });
  }, [type, tmdbId, animeHistoryId, season, episode, selectedServer, title, posterPath, resumeSeconds, resumeEntry?.durationSec, resumeEntry?.duration]);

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

  // Some third-party iframe hosts do not expose playback events to the parent page.
  // After the viewer explicitly presses Play, keep an approximate elapsed-time history
  // as a fallback; providers that send real progress events remain authoritative.
  useEffect(() => {
    if (!playing || !animeHistoryId || !selectedServer) return undefined;
    providerProgressSeen.current = false;
    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.min(20, Math.max(0, (now - lastTick) / 1000));
      lastTick = now;
      if (document.visibilityState !== "visible" || providerProgressSeen.current || elapsed <= 0) return;
      positionRef.current = Math.max(Math.floor(resumeSeconds), Math.floor(positionRef.current)) + Math.floor(elapsed);
      saveHistory(positionRef.current, durationRef.current || 0);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [playing, animeHistoryId, selectedServer, resumeSeconds, saveHistory]);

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
        providerProgressSeen.current = true;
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
          providerProgressSeen.current = true;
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
      let selectedOrigin = "";
      try { selectedOrigin = new URL(rawPlayerUrl).origin; } catch {}
      if ((!PROGRESS_ORIGINS.has(event.origin) && event.origin !== selectedOrigin) || !event.data || typeof event.data !== "object") return;
      const data = event.data;
      const position = Number(data.currentTime ?? data.position ?? data.positionSec ?? data.seconds);
      const duration = Number(data.duration ?? data.durationSec);
      if (!Number.isFinite(position) || position < 0) return;
      providerProgressSeen.current = true;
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
  }, [playing, selectedServer, rawPlayerUrl, autoNext, type, season, episode, saveHistory]);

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
      title, posterPath,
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
      title, posterPath,
    });
  };

  const changeSeason = (nextSeason) => updateEpisode(positive(nextSeason, 1), 1);
  const previousEpisode = () => {
    if (type !== "tv") return;
    if (episode > 1) updateEpisode(season, episode - 1);
    else if (season > 1) updateEpisode(season - 1, 24);
  };
  const nextEpisode = () => {
    if (type === "tv") updateEpisode(season, episode + 1);
  };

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

          {type === "tv" && animeId && (
            <aside className="xl:sticky xl:top-5"><EpisodeListing title={title} season={season || 1} currentEpisode={episode || 1} seasons={[...new Set(animeEpisodes.episodes.map((entry) => entry.season))]} episodes={animeEpisodes.episodes.filter((entry) => entry.season === (season || 1))} providersCount={availableServers.length} language={hostLanguage} loading={animeEpisodes.loading} error={animeEpisodes.error} description={animeSource.data?.description || airingAnime?.description || ""} nextAiring={airingAnime?.nextEpisode?.timeUntilAiring > 0 ? { episode: airingAnime.nextEpisode.episode, airingAt: Date.now() + airingAnime.nextEpisode.timeUntilAiring * 1000 } : null} onChangeSeason={(nextSeason) => updateEpisode(nextSeason, 1)} onSelectEpisode={(nextEpisode) => updateEpisode(season || 1, nextEpisode)} /></aside>
          )}

          {type === "tv" && !animeId && (
            <aside className="xl:sticky xl:top-5"><section aria-label="Episode listing" className="rounded-[20px] border border-white/10 bg-[#0b0b0b] p-4">
              <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/10 bg-[#111] px-3 py-1.5 text-xs text-white/80">S{season} · E{episode}</span><span className="rounded-full border border-white/10 bg-[#111] px-3 py-1.5 text-xs text-white/60">CC Sub</span><button type="button" className="rounded-full border border-white/10 bg-[#111] px-3 py-1.5 text-xs text-white/60">Player: Default ▾</button><label className="rounded-full border border-white/10 bg-[#111] px-3 py-1.5 text-xs text-white/70">S{season} ▾<select aria-label="Season" value={season} onChange={(event) => changeSeason(event.target.value)} className="ml-1 max-w-[75px] bg-transparent text-white outline-none">{Array.from({ length: Math.max(10, season) }, (_, index) => index + 1).map((value) => <option key={value} value={value} className="bg-black">Season {value}</option>)}</select></label></div>
              <h2 className="mt-4 font-serif text-[17px] font-semibold tracking-[.01em] text-white sm:text-[19px]"><ScrambledText duration={0.75} speed={0.3}>{title} Season {season}</ScrambledText></h2>
              <div className="mt-4 flex items-center justify-between gap-3"><div><p className="text-[9px] font-bold tracking-[.18em] text-white/40">DESCRIPTION</p><p className="mt-1 text-xs text-white/55">{showDescription ? (animeSource.data?.description || "Synopsis is not available for this title.") : "Spoilers hidden"}</p></div><button type="button" onClick={() => setShowDescription((v) => !v)} className="inline-flex items-center gap-1 rounded-full border border-white/10 px-3 py-1.5 text-xs text-white/65"><Eye className="h-3.5 w-3.5"/>{showDescription ? "Hide" : "Show"}</button></div>
              <div className="mt-4"><div className="flex justify-between text-[9px] font-bold tracking-[.16em] text-white/40"><span>PROGRESS</span><span>{episode}/24 · {episode} watched</span></div><div className="mt-2 flex gap-[3px]">{Array.from({ length: 24 }, (_, n) => <span key={n} className={"h-1.5 flex-1 rounded-sm " + (n < episode ? "bg-white" : "bg-white/10")}/>)}</div></div>
              <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={previousEpisode} disabled={season === 1 && episode === 1} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-[#111] p-3 text-left disabled:opacity-30"><ChevronLeft className="h-4 w-4 shrink-0 text-white/60"/><span className="min-w-0"><span className="block text-[9px] tracking-[.15em] text-white/40">PREVIOUS</span><span className="mt-1 block truncate text-xs text-white/80">Episode {Math.max(1, episode - 1)}</span></span></button><button type="button" onClick={nextEpisode} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-[#111] p-3 text-left"><span className="min-w-0 flex-1"><span className="block text-[9px] tracking-[.15em] text-white/40">NEXT</span><span className="mt-1 block truncate text-xs text-white/80">Episode {episode + 1}</span></span><img src={epBanners[String(episode + 1)] || posterPath} alt="" className="h-11 w-11 shrink-0 rounded-md object-cover"/><ChevronRight className="h-4 w-4 shrink-0 text-white/60"/></button></div>
              <div className="mt-5 flex items-center justify-between"><h3 className="text-sm font-bold text-white">Episodes</h3><span className="text-[10px] text-white/40">24 episodes</span></div><label className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-[#111] px-3 py-2.5"><Search className="h-4 w-4 text-white/40"/><input value={episodeSearch} onChange={(event) => setEpisodeSearch(event.target.value)} placeholder="Search episodes ..." className="w-full bg-transparent text-xs text-white outline-none placeholder:text-white/35"/></label>
              <div className="mt-3 max-h-[min(60vh,560px)] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:#555_transparent]">{Array.from({ length: 24 }, (_, index) => index + 1).filter((n) => ("episode " + n + " " + (animeSource.data?.episodes?.[String(n)]?.title || "")).toLowerCase().includes(episodeSearch.toLowerCase())).map((n) => {const active = episode === n; const thumb = epBanners[String(n)] || posterPath; const episodeTitle = animeSource.data?.episodes?.[String(n)]?.title || "Episode " + n; return <button key={n} type="button" aria-pressed={active} onClick={() => updateEpisode(season, n)} className={"relative flex min-h-[96px] w-full items-center overflow-hidden rounded-xl border text-left " + (active ? "border-white/30" : "border-white/10 hover:border-white/20")}>{thumb && <img src={thumb} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover"/>}<span className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,.94)_0%,rgba(0,0,0,.78)_48%,rgba(0,0,0,.30)_100%)]"/><span className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 to-transparent"/><span className="relative z-10 min-w-0 flex-1 p-3"><span className="block truncate text-xs font-semibold text-white">Episode {n} - {episodeTitle}</span><span className="mt-1 block text-[9px] uppercase tracking-wider text-amber-300/80">Episode {n} · English Sub</span><span className="mt-1 block truncate text-[10px] text-white/60">{episodeTitle}</span><span className="mt-2 flex flex-wrap gap-1.5"><span className="rounded-full border border-white/25 px-2 py-0.5 text-[8px] text-white/70">{availableServers.length} Providers</span>{active && <span className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-2 py-0.5 text-[8px] text-white"><Zap className="h-2.5 w-2.5"/>Now Playing</span>}</span></span><ChevronRight className="relative z-10 mr-3 h-4 w-4 shrink-0 text-white/60"/></button>;})}</div>
            </section></aside>
          )}
        </div>
      </div>
    </main>
  );
}
