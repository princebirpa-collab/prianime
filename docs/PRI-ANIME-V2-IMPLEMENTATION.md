# PRI-ANIME v2 implementation roadmap and audit

## Current stack verified
- React 18 + Vite + JavaScript + React Router
- Existing TanStack Query
- Existing Base44 SDK dependency and AuthContext integration
- No migration to Next.js or database has been performed in this branch.

## Crawlability changes in this branch
- `public/robots.txt` is a plain-text robots policy with sitemap location.
- `public/sitemap.xml` lists only known public static routes. Dynamic title pages should be added only via a generated sitemap after validating source IDs and URL format.

## Required follow-up engineering (not yet shipped)
1. Remove intro gating from direct routes; session-scoped intro on homepage only, with keyboard focus management and reduced-motion support.
2. Audit Base44 configuration and remove any undefined app ID request paths; do not invent app IDs or expose secrets.
3. Audit analytics calls and disable/remove unsupported POST endpoint rather than silently retrying.
4. Move history persistence off initial render; use a same-origin endpoint and batching. Retain player compatibility.
5. Route-specific title/meta/canonical/OG and JSON-LD need SPA-aware implementation or SSR/prerendering. Vite SPA meta alone is not reliable for crawlers.
6. Add CDN caching to safe catalog responses, request batching, React Query cache policy, font self-hosting, poster responsive sizing and grid virtualization.
7. Accessibility: audit button accessible names, focus traps, Escape handling, reduced-motion, labels, keyboard interactions.
8. Licensed player features only: HLS, subtitles, quality, PiP, keyboard controls, resume and next episode where source permissions allow.
9. Backend/account sync requires selecting and provisioning a database/auth provider, migrations, access rules, validation, abuse protections, and test coverage before shipping.

## Safety and compatibility gates
- Preserve existing VidStuck/player files and integrations unless separately approved.
- Never embed API keys or secrets in client code or committed files.
- No unsupported streaming sources or scraping. Source catalog and player features must respect licensing.
- Before release: lint, build, route tests, API tests, accessibility checks, and preview deployment verification.
