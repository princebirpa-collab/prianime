import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, History, Trash2 } from "lucide-react";
import "./jump-back-in.css";

const DEFAULT_VISIBLE = 5;
const SWIPE_THRESHOLD = 90;

/**
 * Zane-style "Jump back in" watch-history stack (clean-room PRIANIME build).
 *
 * rows: [{
 *   id, title, cover, episode?, season?, position?, duration?, progress?, // progress = 0..100 (optional)
 *   meta?, badge?, source? ("cloud" adds a Cloud badge), href? (passed back to onOpen)
 * }]
 * onOpen(row)   - front card click / Enter
 * onRemove(row) - drag front card onto the trash zone
 * onClear()     - "Clear all" button
 */
export default function JumpBackIn({
  rows = [],
  onOpen,
  onRemove,
  onClear,
  autoAdvanceMs = 3600,
  visible = DEFAULT_VISIBLE,
  heading = "Jump back in",
  className = "",
}) {
  const count = rows.length;
  const [front, setFront] = useState(0);
  const [drag, setDrag] = useState(null);
  const [hovered, setHovered] = useState(false);
  const [hidden, setHidden] = useState(false);
  const dragRef = useRef(null);
  const movedRef = useRef(false);
  const trashRef = useRef(null);

  useEffect(() => {
    setFront((current) => (count ? Math.min(current, count - 1) : 0));
  }, [count]);

  useEffect(() => {
    const update = () => setHidden(Boolean(document.hidden));
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    []
  );

  const step = useCallback((delta) => {
    setFront((current) => {
      if (count <= 1) return 0;
      return (current + delta + count) % count;
    });
  }, [count]);

  useEffect(() => {
    if (count <= 1 || hovered || drag || hidden || reducedMotion || !autoAdvanceMs) return undefined;
    const timer = window.setInterval(() => step(1), autoAdvanceMs);
    return () => window.clearInterval(timer);
  }, [count, hovered, drag, hidden, reducedMotion, autoAdvanceMs, step]);

  if (!count) return null;

  const frontRow = rows[front] || null;
  const limit = Math.min(visible, count);

  const pointInTrash = (clientX, clientY) => {
    const rect = trashRef.current?.getBoundingClientRect();
    if (!rect) return false;
    const pad = 22;
    return clientX >= rect.left - pad && clientX <= rect.right + pad && clientY >= rect.top - pad && clientY <= rect.bottom + pad;
  };

  const onPointerDown = (event) => {
    if (!frontRow || event.button !== 0) return;
    movedRef.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    setDrag({ dx: 0, dy: 0, overTrash: false });
  };

  const onPointerMove = (event) => {
    const start = dragRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) movedRef.current = true;
    setDrag({ dx, dy, overTrash: Boolean(onRemove) && pointInTrash(event.clientX, event.clientY) });
  };

  const finishDrag = (event) => {
    const start = dragRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const overTrash = Boolean(onRemove) && pointInTrash(event.clientX, event.clientY);
    dragRef.current = null;
    setDrag(null);
    if (overTrash && movedRef.current) {
      onRemove(frontRow);
      return;
    }
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      step(dx < 0 ? 1 : -1);
      return;
    }
    if (!movedRef.current) onOpen?.(frontRow);
  };

  const cancelDrag = (event) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDrag(null);
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "Enter" && frontRow) {
      event.preventDefault();
      onOpen?.(frontRow);
    }
  };

  return (
    <section
      className={`jb ${className}`.trim()}
      aria-roledescription="carousel"
      aria-label={heading}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="jb-head">
        <div className="jb-title">
          <History size={13} aria-hidden="true" />
          <h2>{heading}</h2>
        </div>
        <div className="jb-actions">
          <button type="button" className="jb-round" onClick={() => step(-1)} aria-label="Previous title" disabled={count <= 1}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" className="jb-round" onClick={() => step(1)} aria-label="Next title" disabled={count <= 1}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          {onClear && (
            <button type="button" className="jb-clear" onClick={() => onClear()}>
              Clear all
            </button>
          )}
        </div>
      </div>

      <div className="jb-body">
        <div className="jb-stage">
          {rows.map((row, index) => {
            const offset = (index - front + count) % count;
            if (offset >= limit) return null;
            const isFront = offset === 0;
            const style = { "--jb-offset": offset, zIndex: 50 - offset };
            if (isFront && drag) {
              style.transform = `translate3d(${drag.dx}px, ${drag.dy}px, 0) rotate(${drag.dx * 0.035}deg)`;
              style.transition = "none";
            }
            const episode = Number(row.episode) || 0;
            const progress = Number.isFinite(Number(row.progress))
              ? Math.max(0, Math.min(100, Number(row.progress)))
              : 0;
            return (
              <div
                key={row.id}
                className={`jb-card${isFront ? " is-front" : ""}${isFront && drag ? " is-dragging" : ""}${isFront && drag?.overTrash ? " is-trash" : ""}`}
                style={style}
                role="group"
                aria-label={`${row.title || "Untitled"}${episode > 0 ? `, episode ${episode}` : ""}${isFront ? ". Click to resume" : ". Click to bring to front"}`}
                onPointerDown={isFront ? onPointerDown : undefined}
                onPointerMove={isFront ? onPointerMove : undefined}
                onPointerUp={isFront ? finishDrag : undefined}
                onPointerCancel={isFront ? cancelDrag : undefined}
                onClick={isFront ? undefined : () => setFront(index)}
              >
                <div className="jb-card-inner">
                  {row.cover ? (
                    <img src={row.cover} alt="" draggable={false} loading="lazy" className="jb-poster" />
                  ) : (
                    <span className="jb-poster jb-poster-empty" aria-hidden="true" />
                  )}
                  <span className="jb-shade" aria-hidden="true" />
                  <span className="jb-top">
                    <span className="jb-badge">{episode > 0 ? `EP ${episode}` : row.badge || "RECENT"}</span>
                    {row.source === "cloud" && <span className="jb-badge jb-badge-accent">Cloud</span>}
                  </span>
                  <span className="jb-info">
                    {(Number(row.duration) > 0 || progress > 0) && (
                      <span className="jb-progress" aria-hidden="true">
                        <span style={{ width: `${progress}%` }} />
                      </span>
                    )}
                    <span className="jb-name">{row.title || "Untitled"}</span>
                    {row.meta && <span className="jb-meta">{row.meta}</span>}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {onRemove && (
          <div className="jb-side">
            <div className="jb-drop">
              <div ref={trashRef} className={`jb-trash${drag?.overTrash ? " is-hot" : ""}`} aria-hidden="true">
                <Trash2 size={20} />
              </div>
              <span className={`jb-side-label${drag ? " is-visible" : ""}`}>Drop to delete</span>
            </div>
          </div>
        )}
      </div>

      <p className="jb-hint">Drag front card · click to resume · drop on trash to remove</p>
    </section>
  );
}