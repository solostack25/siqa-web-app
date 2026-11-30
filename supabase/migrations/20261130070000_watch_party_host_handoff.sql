-- Watch parties keep going when the host leaves: someone else in the room takes over.
--
-- The host's room checks in every 15 seconds (studio_party_heartbeat). Signed-in guests
-- in the room call studio_party_claim_host every 15 seconds; it only does something when
-- the host hasn't checked in for 45 seconds (closed the tab, lost signal) or stepped down
-- (studio_party_step_down, "Leave, keep it going"). The first guest to claim becomes the
-- host: they get the play/pause controls, recording controls and End party.

alter table studio.sessions add column if not exists wp_host_seen_at timestamptz;

create or replace function public.studio_party_heartbeat(p_session uuid)
returns void language sql security definer set search_path = '' as $$
  update studio.sessions set wp_host_seen_at = now()
   where id = p_session and host_id = auth.uid() and watch_video_id is not null and status <> 'ended';
$$;
revoke all on function public.studio_party_heartbeat(uuid) from public, anon;
grant execute on function public.studio_party_heartbeat(uuid) to authenticated;

-- Host leaves without ending: hand over right away (the next claim wins).
create or replace function public.studio_party_step_down(p_session uuid)
returns void language sql security definer set search_path = '' as $$
  update studio.sessions set wp_host_seen_at = now() - interval '1 hour'
   where id = p_session and host_id = auth.uid() and watch_video_id is not null and status <> 'ended';
$$;
revoke all on function public.studio_party_step_down(uuid) from public, anon;
grant execute on function public.studio_party_step_down(uuid) to authenticated;

-- A guest (by the party's invite or watch token) takes over a party whose host is gone.
-- Returns the session and who hosts now; claimed = true when the caller just became host.
create or replace function public.studio_party_claim_host(p_token text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_name text;
  v_claimed boolean := false;
  r studio.sessions;
begin
  if auth.uid() is null then return null; end if;
  select s.id into v_id from studio.sessions s
   where (s.guest_token = p_token or s.watch_token = p_token)
     and s.watch_video_id is not null and s.status <> 'ended'
   limit 1;
  if v_id is null then return null; end if;

  select coalesce(nullif(trim(p.full_name), ''), 'Guest') into v_name from public.profiles p where p.id = auth.uid();

  update studio.sessions s
     set host_id = auth.uid(), host_name = v_name, wp_host_seen_at = now()
   where s.id = v_id
     and s.host_id is distinct from auth.uid()
     -- Only parties whose host room checks in (null = an older host page that never
     -- checks in, which must not be taken over by mistake).
     and s.wp_host_seen_at is not null
     and s.wp_host_seen_at < now() - interval '45 seconds'
  returning * into r;
  v_claimed := found;
  if not v_claimed then select * into r from studio.sessions where id = v_id; end if;

  return json_build_object(
    'session_id', r.id,
    'claimed', v_claimed,
    'is_host', r.host_id = auth.uid(),
    'host_name', r.host_name
  );
end $$;
revoke all on function public.studio_party_claim_host(text) from public, anon;
grant execute on function public.studio_party_claim_host(text) to authenticated;
