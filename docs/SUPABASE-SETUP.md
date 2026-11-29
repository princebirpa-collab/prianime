# Supabase integration (foundation)

Supabase is planned as PRI-ANIME's primary persistence/auth layer. This branch contains an RLS-protected schema foundation; it is not connected to a Supabase project yet.

## Setup
1. Create or select a Supabase project.
2. Apply `supabase/migrations/202611290001_prianime_core.sql` through the Supabase SQL editor or CLI.
3. Configure Vite variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key only; never use a secret/service-role key in browser code).
4. Check RLS and Storage policies with Supabase advisors before enabling user-facing flows.

## Foundation tables
Profiles, user library, watch progress, public community posts/comments/reactions, user-owned reports, notifications, creator video metadata, game scores.

## Not wired yet
Auth UI/session lifecycle, client SDK installation, Storage bucket policies and upload pipeline, report moderation/admin, realtime subscriptions, post pagination, Supabase-backed analytics, data migration from Base44/local storage, and provider caching. These require a connected project and integration testing.

Public creator video records are metadata only. Upload and distribution must be rights-cleared. No streaming-source scraping.
