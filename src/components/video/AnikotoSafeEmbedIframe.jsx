import { useState } from "react";

export default function AnikotoSafeEmbedIframe({ src, title = "Anime video player" }) {
  const [loading, setLoading] = useState(true);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border/60 bg-black">
      {loading && (
        <div className="absolute inset-0 grid place-items-center bg-card" aria-hidden="true">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary/30 border-t-primary" />
        </div>
      )}
      <iframe
        src={src}
        title={title}
        loading="lazy"
        onLoad={() => setLoading(false)}
        sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
        referrerPolicy="origin"
        className="absolute inset-0 h-full w-full"
      />
    </div>
  );
}
