# PRI-ANIME v2 Foundation

## Current stack reality
The application is currently React + Vite with serverless API handlers and legacy Base44 SDK/entity integrations. This batch deliberately preserves the stack and playback components instead of performing a risky framework migration in-place.

## Reliability baseline
- Branded full-screen loader replaces blank/small spinners for authentication, public settings, and route chunk loading.
- Loader is accessible (status/live-region) and motion-reduced-aware.
- Loader text explicitly identifies PRI-ANIME / The Gilded Theatre.

## v2 migration sequence
1. Inventory legacy SDK calls and map each data entity/API to an owner and security boundary.
2. Introduce server-owned persistence with migrations and typed validation, first for profiles/preferences and watch progress.
3. Add auth/session enforcement and ownership checks to every write; guest storage must not be mistaken for cloud sync.
4. Reconcile community/reel/video moderation and reporting workflows.
5. Add provider timeouts, caching, rate limits and health metrics.
6. Preserve existing VidStuck/player behavior and isolate player regressions in tests.
7. Test route integrity, accessibility, provider fallback and production rollback before migration/deployment.

## Data model proposal (migration-required)
users, profiles, preferences, catalog_cache, library_items, watch_history, posts, comments, reactions, reports, moderation_actions, reels, creator_uploads, notifications, game_scores, audit_logs.
Every user-owned row must include an owner key and indexes for common lookup patterns. Moderation and audit records must be immutable or append-only where feasible. Never persist credentials or API keys in client storage.

## Deployment
Feature work stays in a branch and is reviewed in a PR. Merge only after build, lint and regression checks; preview deploys must not be described as production.
