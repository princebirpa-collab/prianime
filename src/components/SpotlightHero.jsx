import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { useSpotlights, useTitleLogo } from "@/lib/spotlightSource";
import "./spotlight-hero.css";

/**
 * SpotlightHero — Zane-style featured spotlight (clean-room implementation).
 *
 * - Data AUTOMATICALLY aata hai: `useSpotlights()` AniList/Supabase se
 *   trending + current season + popular + topRated merge karke max 17 items
 *   banata hai (koi manual featured list nahi).
 * - 3D poster card fan (7 cards, drag/swipe + click + arrow keys), auto-rotate
 *   8s on all screen sizes, hover/drag/tab-hidden par pause, reduced-motion par
 *   autoplay off.
 * - Blurred full-bleed banner backdrop crossfade + ghost index number.
 * - Title: TMDB PNG logo (optional, VITE_TMDB_API_KEY) ya serif title with
 *   last word italic in accent.
 *
 * Props (sab optional):
 *   items        — apni list do (pre-built spotlight objects) to fetch skip
 *   limit        — max items (default 17)
 *   accent       — "neutral" (default, PRIANIME B/W) | "cycle" (Zane 7-color)
 *                  | koi bhi CSS color ("#D0A839" etc.)
 *   detailBase   — detail route prefix (default "/anime")
 *   browseHref   — browse button link (default "/browse")
 *   className    — extra class on <section>
 */

const ACCENTS = ["#e8a24a", "#4a9de8", "#7ad4a0", "#c98ae8", "#e86a6a", "#f0d78c", "#5cbdb9"];
const NEUTRAL_ACCENT = "#e5e5e5";
const FAN_DESKTOP = [-3, -2, -1, 0, 1, 2, 3];

const STATUS_LABEL = {
  FINISHED: "COMPLETE",
  RELEASING: "AIRING",
  NOT_YET_RELEASED: "UPCOMING",
  CANCELLED: "CANCELLED",
  HIATUS: "HIATUS",
};

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia(query).matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [query]);
  return matches;
}

function fanOffsetsFor(count) {
  if (count >= 7) return FAN_DESKTOP;
  if (count >= 5) return [-2, -1, 0, 1, 2];
  if (count >= 3) return [-1, 0, 1];
  if (count === 2) return [0, 1];
  return [0];
}

// Zane COMIC UI: stable per-anime accent using FNV-1a hash of id|title.
function hueForItem(item) {
  const key = `${item?.id ?? ""}|${item?.title ?? ""}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 360;
}

function accentFor(accent, index, item) {
  // Zane ORIGINAL UI: seven accent colours cycle by active spotlight index.
  if (accent === "cycle") return ACCENTS[index % ACCENTS.length];
  // Zane COMIC UI: the same anime keeps its colour even if list order changes.
  if (accent === "anime" || accent === "hash") return `hsl(${hueForItem(item)} 70% 56%)`;
  if (accent && accent !== "neutral") return accent;
  return NEUTRAL_ACCENT;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export default function SpotlightHero({
  items: itemsProp,
  limit = 17,
  accent = "cycle",
  detailBase = "/anime",
  browseHref = "/browse",
  className = "",
}) {
  const hasExternalItems = Array.isArray(itemsProp);
  const { items: fetched, loading, error, retry } = useSpotlights({ limit, enabled: !hasExternalItems });
  const items = hasExternalItems ? itemsProp : fetched;
  const count = items.length;

  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [dragDir, setDragDir] = useState(0);

  const isMobile = useMediaQuery("(max-width: 767px)");
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const safeIndex = count > 0 ? Math.min(index, count - 1) : 0;
  const active = count > 0 ? items[safeIndex] : null;
  const logo = useTitleLogo(active);

  // Items change (retry / prop change) -> index reset
  useEffect(() => {
    setIndex((value) => (count > 0 && value >= count ? 0 : value));
  }, [count]);

  // Tab visibility -> autoplay pause
  useEffect(() => {
    const onVis = () => setTabHidden(Boolean(document.hidden));
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const step = useCallback(
    (delta) => {
      setIndex((value) => {
        if (count <= 0) return 0;
        const current = Math.min(value, count - 1);
        return (current + delta + count) % count;
      });
    },
    [count]
  );

  const paused = hovered || dragging || tabHidden || reduceMotion;

  // Auto-rotate: 8s desktop / 6s mobile; manual change se timer restart
  useEffect(() => {
    if (count <= 1 || paused) return undefined;
    const delay = isMobile ? 6000 : 8000; // Zane: 6s mobile, 8s desktop
    const timer = window.setInterval(() => {
      setIndex((value) => (value + 1) % count);
    }, delay);
    return () => window.clearInterval(timer);
  }, [count, paused, isMobile, safeIndex]);

  // ---- Card fan drag ------------------------------------------------------
  const fanRef = useRef(null);
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, lastDx: 0, pointerId: null });

  const threshold = isMobile ? 45 : 70;
  const maxDrag = isMobile ? 70 : 100;

  const setDragX = (px) => {
    if (fanRef.current) fanRef.current.style.setProperty("--pa-drag-x", `${px}px`);
  };

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      lastDx: 0,
      pointerId: event.pointerId,
    };
    setDragging(true);
    setDragDir(0);
    setDragX(0);
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    const rawDx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const dx = Math.max(-maxDrag, Math.min(maxDrag, rawDx));
    if (Math.abs(dx) > 6) drag.moved = true;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) event.preventDefault();
    const dir = Math.abs(dx) > 12 ? (dx < 0 ? 1 : -1) : 0;
    drag.lastDx = dx;
    setDragDir(dir);
    setDragX(dx);
  };

  const endDrag = (event) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    drag.active = false;
    setDragging(false);

    if (drag.moved) {
      if (Math.abs(drag.lastDx) > threshold) step(drag.lastDx < 0 ? 1 : -1);
    } else if (event && event.type === "pointerup") {
      // Tap on a side card -> focus that card. (Pointer capture click ko
      // retarget kar deta hai, isliye elementFromPoint se pick karte hain.)
      const el = document.elementFromPoint(event.clientX, event.clientY);
      const card = el?.closest?.("[data-pa-sp-idx]");
      if (card && fanRef.current?.contains(card)) {
        const picked = Number(card.getAttribute("data-pa-sp-idx"));
        if (Number.isFinite(picked) && picked !== safeIndex) setIndex(picked);
      }
    }

    drag.lastDx = 0;
    setDragDir(0);
    setDragX(0);
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    }
  };

  // ---- Fan cards ----------------------------------------------------------
  const fan = useMemo(() => {
    if (!count) return [];
    const offsets = fanOffsetsFor(count);
    return offsets.map((off) => ({
      off,
      idx: ((safeIndex + off) % count + count) % count,
      item: items[((safeIndex + off) % count + count) % count],
    }));
  }, [items, count, safeIndex]);

  // ---- Title words (logo na ho to serif title; last word italic accent) ---
  const titleParts = useMemo(() => {
    const words = String(active?.title || "").trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1) return { head: words.join(" "), last: "" };
    const last = words.pop();
    return { head: words.join(" "), last };
  }, [active?.title]);

  // ---- Render states ------------------------------------------------------
  if (loading && !count) {
    return (
      <section className={`pa-sp pa-sp--loading ${className}`.trim()} aria-busy="true" aria-label="Featured anime loading">
        <div className="pa-sp-skeleton">
          <span className="pa-sp-kicker">FEATURED</span>
          <span className="pa-sp-skeleton-line" />
        </div>
      </section>
    );
  }

  if (!count) {
    if (!error) return null;
    return (
      <section className={`pa-sp pa-sp--error ${className}`.trim()} role="alert">
        <p className="pa-sp-error-text">Featured anime load nahi ho paya.</p>
        {!hasExternalItems && (
          <button type="button" className="pa-sp-btn" onClick={retry}>
            RETRY ↻
          </button>
        )}
      </section>
    );
  }

  const accentColor = accentFor(accent, safeIndex, active);
  const meta = active.meta || {};
  const genres = (meta.genres || []).slice(0, 3);
  const statusLabel = meta.status ? STATUS_LABEL[meta.status] || meta.status : null;

  const styleVars = {
    "--pa-sp-accent": accentColor,
    "--pa-drag-x": "0px",
  };

  return (
    <section
      className={`pa-sp ${className}`.trim()}
      style={styleVars}
      aria-roledescription="carousel"
      aria-label="Featured anime"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={onKeyDown}
    >
      {/* Backdrop: crossfading banners + gradient veil + ghost number */}
      <div className="pa-sp-backdrop" aria-hidden="true">
        {items.map((item, i) => (
          <img
            key={`bg-${item.id}`}
            src={item.banner || item.poster}
            alt=""
            draggable={false}
            className={`pa-sp-bg ${i === safeIndex ? "is-active" : ""}`}
            loading={i === safeIndex ? "eager" : "lazy"}
            fetchPriority={i === safeIndex ? "high" : "low"}
            decoding="async"
          />
        ))}
        <div className="pa-sp-veil" />
        <span className="pa-sp-ghost">{pad2(safeIndex + 1)}</span>
      </div>

      {/* Top bar */}
      <header className="pa-sp-top">
        <div className="pa-sp-top-left">
          <span className="pa-sp-rule" aria-hidden="true" />
          <span className="pa-sp-kicker pa-sp-kicker--accent">
            FEATURED <span className="pa-sp-slash">/</span> {pad2(safeIndex + 1)}
          </span>
        </div>
        <span className="pa-sp-kicker pa-sp-total">{pad2(count)} TOTAL</span>
      </header>

      {/* Card fan */}
      <div className="pa-sp-stage">
        <div
          ref={fanRef}
          className={`pa-sp-fan ${dragging ? "is-dragging" : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {fan.map(({ off, idx, item }) => {
            const isCenter = off === 0;
            const isDragTarget = !isCenter && off === dragDir;
            const k = Math.abs(off);
            const rotate = off * (isMobile ? 5 : 8);
            const x = off * (isMobile ? 100 : 140);
            const y = k * (isMobile ? 18 : 30);
            const scale = isCenter ? 1 : 0.92 - k * 0.05;
            const opacity = isCenter ? 1 : Math.max(0.35, 1 - k * 0.22);
            const zIndex = 20 - k;

            return (
              <button
                key={`card-${item.id}-${off}`}
                type="button"
                className={`pa-sp-card ${isCenter ? "is-active" : ""}`}
                data-pa-sp-idx={idx}
                aria-label={`${item.title}${isCenter ? " (current)" : ""}`}
                aria-current={isCenter ? "true" : undefined}
                tabIndex={isCenter ? 0 : -1}
                draggable={false}
                style={{
                  transform: `translateX(calc(-50% + ${x}px${
                    isDragTarget ? " + var(--pa-drag-x, 0px)" : ""
                  })) translateY(${y}px) rotate(${rotate}deg) scale(${scale})`,
                  opacity,
                  zIndex,
                  filter: isCenter ? "none" : "brightness(0.75) saturate(0.9)",
                }}
                onClick={(event) => {
                  // Keyboard Enter/Space (pointer taps endDrag me handle hote hain)
                  if (event.detail === 0 && !isCenter) setIndex(idx);
                }}
              >
                <span className="pa-sp-card-inner">
                  <img src={item.poster || item.banner} alt="" draggable={false} loading="lazy" decoding="async" />
                  {!isCenter && <span className="pa-sp-card-shade" aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom content */}
      <div className="pa-sp-bottom">
        <div className="pa-sp-meta">
          <span className="pa-sp-pill">
            <span className="pa-sp-dot" aria-hidden="true" />
            {meta.format || "TV"}
          </span>
          {typeof meta.score === "number" && (
            <>
              <span className="pa-sp-sep" aria-hidden="true">|</span>
              <span>
                SCORE <span className="pa-sp-faint">—</span> {meta.score}%
              </span>
            </>
          )}
          {meta.episodes ? (
            <>
              <span className="pa-sp-sep" aria-hidden="true">|</span>
              <span>{meta.episodes} EP</span>
            </>
          ) : null}
          {meta.seasonYear ? (
            <>
              <span className="pa-sp-sep" aria-hidden="true">|</span>
              <span>{meta.seasonYear}</span>
            </>
          ) : null}
          {statusLabel && statusLabel !== "COMPLETE" && statusLabel !== "AIRING" && (
            <>
              <span className="pa-sp-sep" aria-hidden="true">|</span>
              <span>{statusLabel}</span>
            </>
          )}
        </div>

        {logo ? (
          <img
            key={`logo-${active.id}`}
            className="pa-sp-logo"
            src={logo}
            alt={active.title}
            draggable={false}
            onError={(event) => {
              // Broken logo -> styled title fallback
              event.currentTarget.style.display = "none";
              const fallback = event.currentTarget.nextElementSibling;
              if (fallback) fallback.style.display = "block";
            }}
          />
        ) : null}
        <h2
          key={`title-${active.id}`}
          className={`pa-sp-title ${String(active.title || "").length > 34 ? "pa-sp-title--long" : ""}`}
          style={logo ? { display: "none" } : undefined}
          aria-label={active.title}
        >
          {titleParts.head} {titleParts.last && <em>{titleParts.last}</em>}
        </h2>

        {genres.length > 0 && (
          <div className="pa-sp-genres">
            {genres.map((genre, i) => (
              <span key={genre} className="pa-sp-genre">
                {genre}
                {i < genres.length - 1 && (
                  <span className="pa-sp-dash" aria-hidden="true">
                    —
                  </span>
                )}
              </span>
            ))}
          </div>
        )}

        <div className="pa-sp-cta">
          <Link to={`${detailBase}/${active.id}`} className="pa-sp-btn pa-sp-btn--primary">
            <Play size={12} fill="currentColor" aria-hidden="true" />
            WATCH NOW
            <span className="pa-sp-arrow" aria-hidden="true">
              ↗
            </span>
          </Link>
          <Link to={browseHref} className="pa-sp-btn">
            BROWSE
            <span className="pa-sp-arrow" aria-hidden="true">
              ↗
            </span>
          </Link>
        </div>
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className="pa-sp-nav pa-sp-nav--prev"
            onClick={() => step(-1)}
            aria-label="Previous featured anime"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pa-sp-nav pa-sp-nav--next"
            onClick={() => step(1)}
            aria-label="Next featured anime"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </>
      )}

      <p className="pa-sp-sr" aria-live="polite">
        {active.title}
      </p>
    </section>
  );
}