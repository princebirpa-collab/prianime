import { requireSupabase } from './supabaseClient';

export async function getMyProfile() {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data, error } = await db.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return data;
}
export async function saveMyProfile(patch) {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('Please sign in first.');
  const { data, error } = await db.from('profiles').upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() }).select().single();
  if (error) throw error;
  return data;
}
export async function saveWatchProgress(progress) {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { synced: false, reason: 'signed_out' };
  const { error } = await db.from('watch_progress').upsert({ user_id: user.id, ...progress, updated_at: new Date().toISOString() });
  if (error) throw error;
  return { synced: true };
}
export async function getWatchProgress(mediaType, mediaId) {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return [];
  const { data, error } = await db.from('watch_progress').select('*').eq('user_id', user.id).eq('media_type', mediaType).eq('media_id', String(mediaId)).order('updated_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function getMyWatchlist() {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return [];
  const { data, error } = await db.from('watchlist').select('*').eq('user_id', user.id).order('added_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function addToWatchlist(item) {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('Please sign in to sync your watchlist.');
  const { error } = await db.from('watchlist').upsert({ user_id: user.id, ...item });
  if (error) throw error;
}
export async function removeFromWatchlist(mediaType, mediaId) {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('Please sign in first.');
  const { error } = await db.from('watchlist').delete().eq('user_id', user.id).eq('media_type', mediaType).eq('media_id', String(mediaId));
  if (error) throw error;
}
export async function getComments(mediaType, mediaId) {
  const db = requireSupabase();
  const { data, error } = await db.from('comments').select('*, profiles(display_name,username,avatar_url), comment_reactions(reaction,user_id)').eq('media_type', mediaType).eq('media_id', String(mediaId)).order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function postComment({ mediaType, mediaId, title, body }) {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('Please sign in to comment.');
  const { data, error } = await db.from('comments').insert({ user_id: user.id, media_type: mediaType, media_id: String(mediaId), title, body }).select().single();
  if (error) throw error;
  return data;
}
export async function toggleCommentReaction(commentId, reaction) {
  const db = requireSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('Please sign in to react.');
  const { data: existing, error: readError } = await db.from('comment_reactions').select('comment_id').eq('comment_id', commentId).eq('user_id', user.id).eq('reaction', reaction).maybeSingle();
  if (readError) throw readError;
  if (existing) {
    const { error } = await db.from('comment_reactions').delete().eq('comment_id', commentId).eq('user_id', user.id).eq('reaction', reaction);
    if (error) throw error;
    return false;
  }
  const { error } = await db.from('comment_reactions').insert({ comment_id: commentId, user_id: user.id, reaction });
  if (error) throw error;
  return true;
}
export const COMMENT_REACTIONS = ['like', 'dislike', '❤️', '😂', '🔥', '😍', '😮', '😭', '👏', '💯'];
