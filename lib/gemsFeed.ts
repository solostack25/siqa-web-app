// The Gems feed order comes from the database (public.gems_feed): speakers you
// follow, new Gems, topics you liked, and like rate, with Gems you've already
// seen moved to the back and one speaker kept from filling the screen. This
// file turns its ids into full Gem rows, in that order.

import { supabase } from './supabase';
import { getSessionKey } from './views';

export type FeedMode = 'for_you' | 'following';
export type FeedReason = 'following' | 'topic' | 'new' | 'popular';

export const GEM_SELECT = `
  id, title, video_url, thumbnail_url, platform, platform_video_id,
  like_count, comment_count, view_count, topics, comments_enabled,
  speakers(id, display_name, state, profile_id, avatar_url, is_verified, is_claimed)
`;

/** Short line under the speaker's name saying why this Gem is here. */
export const REASON_LABEL: Record<FeedReason, string | null> = {
  following: 'You follow',
  topic: 'Similar to Gems you liked',
  new: 'New this week',
  popular: null,
};

export async function fetchGemsPage<T extends { id: string }>(
  mode: FeedMode,
  exclude: string[],
  limit = 20,
): Promise<(T & { feed_reason?: FeedReason })[]> {
  const session = await getSessionKey().catch(() => null);
  const { data: ranked, error } = await supabase.rpc('gems_feed', {
    p_mode: mode,
    p_session: session,
    p_exclude: exclude,
    p_limit: limit,
  });
  if (error || !ranked?.length) return [];
  const ids = (ranked as { id: string; reason: FeedReason }[]).map((r) => r.id);
  const reasons = new Map((ranked as { id: string; reason: FeedReason }[]).map((r) => [r.id, r.reason]));
  const { data } = await supabase.from('videos').select(GEM_SELECT).in('id', ids);
  const byId = new Map(((data as any[]) ?? []).map((v) => [v.id, v]));
  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((v: any) => ({ ...v, feed_reason: reasons.get(v.id) })) as any;
}
