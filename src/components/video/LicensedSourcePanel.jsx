import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, PlayCircle, RefreshCw } from "lucide-react";

/**
 * UI-only source status panel for authorized/licensed video sources.
 * This intentionally does not resolve, proxy, or embed third-party stream URLs.
 */
export default function LicensedSourcePanel({ title = "Video source", status = "idle", message, onRetry }) {
  const [expanded, setExpanded] = useState(false);
  const labels = {
    idle: "Ready",
    loading: "Connecting",
    ready: "Source verified",
    unavailable: "Unavailable",
    error: "Connection error",
  };
  const normalized = labels[status] ? status : "idle";
  return (
    <section aria-live="polite" className="mt-4 border border-white/10 bg-[#0b0b0d] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        {normalized === "loading" ? <Loader2 className="mt-0.5 h-4 w-4 animate-spin text-white/70" /> :
          normalized === "ready" ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" /> :
          normalized === "error" || normalized === "unavailable" ? <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-400" /> :
          <PlayCircle className="mt-0.5 h-4 w-4 text-white/60" />}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-[.22em] text-white/50">{title}</p>
          <p className="mt-1 text-sm text-white/85">{labels[normalized]}</p>
          {message && <p className="mt-2 text-xs leading-relaxed text-white/60">{message}</p>}
        </div>
        {onRetry && (normalized === "error" || normalized === "unavailable") &&
          <button type="button" onClick={onRetry} className="inline-flex items-center gap-2 border border-white/15 px-3 py-2 text-xs text-white/70 hover:border-white/40 hover:text-white">
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>}
      </div>
      <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}
        className="mt-3 text-[10px] uppercase tracking-[.16em] text-white/45 hover:text-white/75">
        {expanded ? "Hide details" : "Source details"}
      </button>
      {expanded && <p className="mt-2 border-t border-white/10 pt-3 text-xs leading-relaxed text-white/55">
        Only authorized sources should be configured. The panel displays connection state and does not contact or proxy a source.
      </p>}
    </section>
  );
}
