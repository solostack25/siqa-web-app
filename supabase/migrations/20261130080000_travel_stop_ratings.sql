-- Travel mode: Siqa travelers rate a stop's restrooms (Clean / OK / Skip it).
-- One rating per person per place (Google place id); changing your mind updates it.
-- Totals are public; who rated what is not.

create table if not exists public.travel_stop_ratings (
  place_id text not null check (length(place_id) between 3 and 300),
  profile_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rating text not null check (rating in ('clean', 'ok', 'skip')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (place_id, profile_id)
);
alter table public.travel_stop_ratings enable row level security;

drop policy if exists "own ratings: read" on public.travel_stop_ratings;
create policy "own ratings: read" on public.travel_stop_ratings for select to authenticated using (profile_id = auth.uid());

create or replace function public.travel_rate_stop(p_place text, p_rating text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to rate'; end if;
  if p_rating not in ('clean', 'ok', 'skip') then raise exception 'bad rating'; end if;
  insert into public.travel_stop_ratings (place_id, profile_id, rating)
  values (p_place, auth.uid(), p_rating)
  on conflict (place_id, profile_id) do update set rating = excluded.rating, updated_at = now();
end $$;
revoke all on function public.travel_rate_stop(text, text) from public, anon;
grant execute on function public.travel_rate_stop(text, text) to authenticated;

create or replace function public.travel_stop_rating_counts(p_ids text[])
returns table (place_id text, clean int, ok int, skip int, mine text)
language sql stable security definer set search_path = '' as $$
  select r.place_id,
         count(*) filter (where r.rating = 'clean')::int,
         count(*) filter (where r.rating = 'ok')::int,
         count(*) filter (where r.rating = 'skip')::int,
         max(case when r.profile_id = auth.uid() then r.rating end)
  from public.travel_stop_ratings r
  where r.place_id = any (p_ids[1:200])
  group by r.place_id;
$$;
grant execute on function public.travel_stop_rating_counts(text[]) to anon, authenticated;
