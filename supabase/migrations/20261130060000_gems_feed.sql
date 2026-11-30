-- Gems feed ranking (replaces "first 20, shuffled").
--
-- Returns Gem ids in the order to show them, plus a short reason the app can
-- show ("You follow …"). Not built to keep people scrolling: no outrage or
-- watch-time signals, just who you follow, what's new, what you liked, and
-- what other people found worth liking, with things you've seen moved back.
--
-- Score per Gem:
--   +3.0  from a speaker you follow
--   +2.0  new, fading over about a week
--   +0.6  per topic it shares with Gems you liked or saved (max 3)
--   +1.5  x like rate (likes per view, smoothed so a few views can't win)
--   -20   you've seen it in the last 30 days (sent to the back, not hidden)
--   +0..0.8 a little randomness so the feed isn't the same every visit
-- Variety: each speaker's 2nd, 3rd, ... best Gem is pushed back a step, so
-- one speaker rarely fills the screen several times in a row.
--
-- p_mode     'for_you' or 'following' (only speakers you follow)
-- p_session  the device's view key (lib/views.ts) so signed-out viewers'
--            seen Gems go to the back too
-- p_exclude  ids already on screen (paging)

create or replace function public.gems_feed(
  p_mode text default 'for_you',
  p_session text default null,
  p_exclude uuid[] default '{}',
  p_limit int default 20
)
returns table (id uuid, reason text)
language sql
stable
security definer
set search_path = public
as $$
  with me as (select auth.uid() as uid),
  followed as (
    select s.id as speaker_id
    from speakers s
    join follows f on f.following_id = s.profile_id
    join me on f.follower_id = me.uid
  ),
  seen as (
    select distinct e.video_id
    from video_view_events e, me
    where e.created_at > now() - interval '30 days'
      and ((me.uid is not null and e.viewer_id = me.uid)
        or (p_session is not null and e.session_key = p_session))
  ),
  liked_topics as (
    select distinct t
    from videos v
    join (
      select video_id from video_likes, me where profile_id = me.uid
      union
      select video_id from video_saves, me where profile_id = me.uid
    ) l on l.video_id = v.id
    cross join lateral unnest(coalesce(v.topics, '{}')) as t
  ),
  cand as (
    select
      v.id,
      v.speaker_id,
      exists (select 1 from followed fo where fo.speaker_id = v.speaker_id) as is_followed,
      exists (select 1 from seen se where se.video_id = v.id) as is_seen,
      (select count(*) from unnest(coalesce(v.topics, '{}')) t where t in (select t from liked_topics)) as topic_hits,
      extract(epoch from now() - coalesce(v.published_at, v.created_at)) / 86400.0 as age_days,
      coalesce(v.like_count, 0) as likes,
      coalesce(v.view_count, 0) as views
    from videos v
    where v.is_published
      and v.format = 'short'
      and v.video_url is not null
      and not (v.id = any (coalesce(p_exclude, '{}')))
  ),
  scored as (
    select
      c.*,
      (case when c.is_followed then 3.0 else 0 end)
      + 2.0 * exp(-greatest(c.age_days, 0) / 7.0)
      + least(c.topic_hits, 3) * 0.6
      + 1.5 * (c.likes + 1)::numeric / (c.views + 20)
      - (case when c.is_seen then 20.0 else 0 end)
      + random() * 0.8 as score
    from cand c
    where p_mode is distinct from 'following' or c.is_followed
  ),
  spaced as (
    select s.*, s.score - (row_number() over (partition by s.speaker_id order by s.score desc) - 1) * 0.9 as final
    from scored s
  )
  select sp.id,
    case
      when sp.is_followed then 'following'
      when sp.topic_hits > 0 then 'topic'
      when sp.age_days < 7 then 'new'
      else 'popular'
    end as reason
  from spaced sp
  order by sp.final desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

grant execute on function public.gems_feed(text, text, uuid[], int) to anon, authenticated;
