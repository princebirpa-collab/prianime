create table if not exists public.watch_progress (
 user_id uuid not null references auth.users(id) on delete cascade,
 media_type text not null default 'anime', media_id text not null, title text, poster_url text,
 season int not null default 1 check(season>=1), episode int not null default 1 check(episode>=1),
 position_seconds int not null default 0 check(position_seconds>=0), duration_seconds int not null default 0 check(duration_seconds>=0),
 completed boolean not null default false, updated_at timestamptz not null default now(),
 constraint watch_progress_pkey primary key(user_id,media_type,media_id,season,episode)
);
alter table public.watch_progress add column if not exists media_type text not null default 'anime';
alter table public.watch_progress add column if not exists title text;
alter table public.watch_progress add column if not exists poster_url text;
alter table public.watch_progress add column if not exists season int not null default 1;
alter table public.watch_progress add column if not exists episode int not null default 1;
alter table public.watch_progress add column if not exists position_seconds int not null default 0;
alter table public.watch_progress add column if not exists duration_seconds int not null default 0;
alter table public.watch_progress add column if not exists completed boolean not null default false;
alter table public.watch_progress add column if not exists updated_at timestamptz not null default now();
create unique index if not exists watch_progress_owner_media_episode_key on public.watch_progress(user_id,media_type,media_id,season,episode);
create index if not exists watch_progress_recent_idx on public.watch_progress(user_id,updated_at desc);
alter table public.watch_progress enable row level security;
drop policy if exists "watch_progress_own" on public.watch_progress;
drop policy if exists "watch_progress_select_own" on public.watch_progress;
drop policy if exists "watch_progress_insert_own" on public.watch_progress;
drop policy if exists "watch_progress_update_own" on public.watch_progress;
drop policy if exists "watch_progress_delete_own" on public.watch_progress;
create policy "watch_progress_select_own" on public.watch_progress for select to authenticated using(auth.uid()=user_id);
create policy "watch_progress_insert_own" on public.watch_progress for insert to authenticated with check(auth.uid()=user_id);
create policy "watch_progress_update_own" on public.watch_progress for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy "watch_progress_delete_own" on public.watch_progress for delete to authenticated using(auth.uid()=user_id);
grant select,insert,update,delete on public.watch_progress to authenticated;
