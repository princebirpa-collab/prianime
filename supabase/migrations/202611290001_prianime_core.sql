-- PRI-ANIME Supabase backend foundation. All exposed tables use RLS.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username is null or username ~ '^[A-Za-z0-9_]{3,24}$'),
  display_name text not null default 'Anime fan' check (char_length(display_name)<=50),
  avatar_url text,
  bio text not null default '' check (char_length(bio)<=280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.user_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_source text not null check(anime_source in ('anilist','kitsu','tmdb','mal')),
  anime_id text not null,
  entry_type text not null default 'watchlist' check(entry_type in ('watchlist','favorite')),
  created_at timestamptz not null default now(),
  unique(user_id,anime_source,anime_id,entry_type)
);
create table if not exists public.watch_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_source text not null check(media_source in ('anilist','kitsu','tmdb','mal')),
  media_id text not null,
  season_number integer not null default 0 check(season_number>=0),
  episode_number integer not null default 0 check(episode_number>=0),
  position_seconds integer not null default 0 check(position_seconds>=0),
  duration_seconds integer not null default 0 check(duration_seconds>=0),
  updated_at timestamptz not null default now(),
  unique(user_id,media_source,media_id,season_number,episode_number)
);
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 4000),
  media_source text,
  media_id text,
  spoiler boolean not null default false,
  visibility text not null default 'public' check(visibility in ('public','unlisted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table if not exists public.post_reactions (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null default 'like' check(reaction in ('like','fire','laugh','heart')),
  created_at timestamptz not null default now(),
  primary key(post_id,user_id,reaction)
);
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  content_type text not null check(content_type in ('post','comment','profile','video')),
  content_id uuid not null,
  reason text not null check(char_length(reason) between 5 and 1000),
  status text not null default 'pending' check(status in ('pending','reviewed','dismissed')),
  created_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(char_length(kind)<=50),
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.creator_videos (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(char_length(title) between 1 and 160),
  description text not null default '' check(char_length(description)<=3000),
  storage_path text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected','removed')),
  created_at timestamptz not null default now()
);
create table if not exists public.game_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_key text not null check(char_length(game_key)<=64),
  score bigint not null check(score>=0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists watch_progress_user_updated_idx on public.watch_progress(user_id,updated_at desc);
create index if not exists user_library_user_idx on public.user_library(user_id,created_at desc);
create index if not exists community_posts_created_idx on public.community_posts(created_at desc);
create index if not exists post_comments_post_idx on public.post_comments(post_id,created_at);
create index if not exists post_reactions_post_idx on public.post_reactions(post_id);
create index if not exists notifications_user_idx on public.notifications(user_id,created_at desc);
create index if not exists creator_videos_creator_idx on public.creator_videos(creator_id,created_at desc);
create index if not exists game_scores_leaderboard_idx on public.game_scores(game_key,score desc,created_at);

alter table public.profiles enable row level security;
alter table public.user_library enable row level security;
alter table public.watch_progress enable row level security;
alter table public.community_posts enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_reactions enable row level security;
alter table public.content_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.creator_videos enable row level security;
alter table public.game_scores enable row level security;

create policy "profiles public read" on public.profiles for select to anon, authenticated using (true);
create policy "profiles owner insert" on public.profiles for insert to authenticated with check ((select auth.uid())=id);
create policy "profiles owner update" on public.profiles for update to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);

create policy "library owner access" on public.user_library for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "progress owner access" on public.watch_progress for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create policy "public posts read" on public.community_posts for select to anon,authenticated using (visibility='public');
create policy "post author insert" on public.community_posts for insert to authenticated with check ((select auth.uid())=author_id);
create policy "post author update" on public.community_posts for update to authenticated using ((select auth.uid())=author_id) with check ((select auth.uid())=author_id);
create policy "post author delete" on public.community_posts for delete to authenticated using ((select auth.uid())=author_id);

create policy "comments read" on public.post_comments for select to anon,authenticated using (exists(select 1 from public.community_posts p where p.id=post_id and p.visibility='public'));
create policy "comment author insert" on public.post_comments for insert to authenticated with check ((select auth.uid())=author_id and exists(select 1 from public.community_posts p where p.id=post_id and p.visibility='public'));
create policy "comment author delete" on public.post_comments for delete to authenticated using ((select auth.uid())=author_id);

create policy "reactions read" on public.post_reactions for select to anon,authenticated using (true);
create policy "reaction owner access" on public.post_reactions for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create policy "reports private owner" on public.content_reports for select to authenticated using ((select auth.uid())=reporter_id);
create policy "reports insert owner" on public.content_reports for insert to authenticated with check ((select auth.uid())=reporter_id);

create policy "notification owner" on public.notifications for select to authenticated using ((select auth.uid())=user_id);
create policy "notification update owner" on public.notifications for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create policy "creator video own read" on public.creator_videos for select to authenticated using ((select auth.uid())=creator_id);
create policy "creator video create" on public.creator_videos for insert to authenticated with check ((select auth.uid())=creator_id);
create policy "creator video update" on public.creator_videos for update to authenticated using ((select auth.uid())=creator_id and status='pending') with check ((select auth.uid())=creator_id and status='pending');

create policy "scores read" on public.game_scores for select to anon,authenticated using (true);
create policy "score insert owner" on public.game_scores for insert to authenticated with check ((select auth.uid())=user_id);
