import { useState } from "react";

/**
 * Reusable, responsive third-party embed player.
 * Some providers refuse to play when their iframe has a sandbox attribute.
 * Keep the frame unsandboxed and defensively remove any sandbox attribute
 * before the provider document starts running.
 */
export default function EmbedIframe({ src, title = "Embedded video player" }) {
  const [loading, setLoading] = useState(true);

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-border/60 bg-black aspect-video">
      {loading && (
        <div className="absolute inset-0 grid place-items-center bg-card" aria-hidden="true">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary/30 border-t-primary" />
        </div>
      )}
      <iframe
        ref={(frame) => {
          if (frame?.hasAttribute("sandbox")) frame.removeAttribute("sandbox");
        }}
        src={src}
        title={title}
        loading="lazy"
        onLoad={() => setLoading(false)}
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-read; clipboard-write"
        allowFullScreen
        referrerPolicy="origin"
        className="absolute inset-0 h-full w-full border-0"
      />
    </div>
  );
}
