# PRIANIME — Private Access Gate & Admin CMS

## Product direction
Build PRIANIME as a private, cinematic anime club using the existing repository as the starting point. Brand must read **PRIANIME** (uppercase). The lock screen should follow the supplied reference image's composition: full-screen grayscale/dark anime background, centered charcoal panel, lock icon, PRIANIME heading, short private-site message, crimson-outline access-code field, bright Unlock button, divider, dark Join Discord Server button, community/user line and small access-note footer. Use original implementation and only user-owned/licensed media; the uploaded background video will be integrated in a later step.

## Requested stack and services
- Supabase: Postgres, Supabase Auth, RLS, server-only access-code verification, settings/content persistence, realtime updates.
- Vercel: deploy the web app and server routes.
- GitHub repo: `princebirpa-collab/prianime`, default branch `main`.
- Current repo is a React + Vite SPA; do not silently replace it with Next.js or rewrite existing anime/player functionality. Plan the secure gate and CMS integration against the current architecture, or propose a separate Next.js migration explicitly before changing framework.

## Gate behavior
- Public landing route remains accessible.
- App routes are locked while the gate is enabled; valid access code unlocks a secure server-issued HttpOnly session.
- Codes are generated/revoked/expired/limited from admin; store only HMAC hashes, never plaintext.
- No hardcoded access code, client-only unlock bypass, secret in client JS, or service-role key in any NEXT_PUBLIC variable.
- Server-side validation, durable rate limiting, session expiry/revocation and safe redirect handling.
- Gate can be enabled/disabled from admin; maintenance mode supports editable message and admin bypass.
- Access gate is a private-community front door, not DRM or a claim that third-party metadata is protected.

## Admin CMS
- Supabase Auth admin login, server-side role checks, owner/admin/moderator/user roles.
- Access-code manager: generate, label, usage limit, expiry, revoke, masked preview and redemption history.
- Gate settings: heading/copy, brand, field/button labels, Discord URL/label, community label, note, session duration, background media URL.
- Content studio: announcements, featured anime, hero slides, banners and pages; drafts/publish/unpublish; published content updates public site.
- Users, moderation, reports, audit log and settings.
- Every mutation validates input, checks role server-side, logs action and returns typed errors.

## Security and quality
- Enable RLS on exposed tables; sensitive access-code/session/rate-limit/audit data has no anon/authenticated policies.
- Service-role and access-code pepper remain server-only.
- Validate forms and API payloads; use secure cookies, proper rate limits and generic invalid-code errors.
- Add tests for gate unlock, invalid/expired/revoked/limited codes, rate limiting, admin authorization and publish/unpublish.
- Keep responsive, keyboard-accessible UI and reduced-motion support.
- No copied Z-ANIME source, logo, media, music, private data or unlicensed streaming embeds. Anime playback remains restricted to authorized/owned sources.

## Default copy and links
- Brand: PRIANIME
- Tagline: Your private anime theatre.
- Gate text: This site is private. Enter your access code to continue.
- Input: Access code
- Button: Unlock
- Discord label: Join Discord Server
- Community label: PRIANIME Community
- Note: To receive an access code, be active on our Discord server.
- Discord URL: https://discord.com/channels/1553122175546949782/1566128804055883866
- Footer: © PRIANIME. All rights reserved.

## Environment variables
```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ACCESS_CODE_PEPPER=
GATE_SESSION_COOKIE=prianime_access
GATE_DEFAULT_SESSION_DAYS=30
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_DISCORD_URL=https://discord.com/channels/1553122175546949782/1566128804055883866
```
Use the framework-appropriate public Supabase URL/key for the existing Vite app if staying on Vite. Never expose service role or pepper. Keep real secrets out of GitHub and provide only `.env.example`.

## Build order
1. Review current Vite/React app and preserve all existing anime, player, library, API and routes.
2. Establish Supabase schema, RPC, RLS and safe server-side gate APIs.
3. Implement the PRIANIME lock screen and session flow; background video is intentionally a later phase.
4. Add admin auth, codes, gate settings and CMS.
5. Wire public landing/app routes to published content and secure gate checks.
6. Test, run lint/typecheck/build, deploy through Vercel and verify the live gate/API behavior.
7. Add the supplied background video only after the gate foundation and behavior are confirmed.

## Acceptance checklist
- [ ] Public landing works; gated app routes show the PRIANIME lock screen.
- [ ] Valid admin-created code unlocks through server verification and secure cookie.
- [ ] Invalid, expired, revoked, used-up and rate-limited codes fail safely.
- [ ] Gate and maintenance toggles work; admin bypass is role-verified.
- [ ] Admin changes to gate copy/settings and published content appear on public site.
- [ ] RLS and server authorization prevent public access to admin/sensitive tables.
- [ ] No secrets or hardcoded access codes in GitHub/client bundles.
- [ ] Existing anime/player flows remain intact.
- [ ] Tests and production build pass; Vercel deployment is live and verified.
