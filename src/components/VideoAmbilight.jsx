import { useMemo } from "react";

export default function VideoAmbilight({ posterPath = "", shellRef }) {
  const safePoster = useMemo(() => {
    if (!posterPath) return "";
    try {
      const parsed = new URL(posterPath, window.location.origin);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
    } catch {
      return "";
    }
  }, [posterPath]);

  return (
    <div
      className="pointer-events-none absolute inset-x-[-7%] inset-y-[-18%] -z-10 overflow-hidden opacity-80"
      aria-hidden="true"
      data-pri-ambilight="automatic"
    >
      {safePoster ? (
        <img
          src={safePoster}
          alt=""
          className="h-full w-full scale-110 object-cover opacity-75 blur-[72px] saturate-150"
          loading="eager"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="h-full w-full bg-[radial-gradient(ellipse_at_center,rgba(208,168,57,.38),transparent_68%)] blur-3xl" />
      )}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_15%,#000_78%)]" />
    </div>
  );
}
