import { getSupabase, ensureAnonymousSession } from './supabase-client.js';

export async function startOnlineMatch(roomId) {
  await ensureAnonymousSession();
  const { data, error } = await getSupabase().rpc('start_daifugo_match', { p_room_id: roomId });
  if (error) throw error;
  return data;
}

export async function getOnlineMatch(roomId) {
  await ensureAnonymousSession();
  const { data, error } = await getSupabase().rpc('get_daifugo_match', { p_room_id: roomId });
  if (error) throw error;
  return data;
}

export async function submitOnlineAction(roomId, action, cardIds = [], options = {}) {
  const { data, error } = await getSupabase().rpc('act_daifugo_match', {
    p_room_id: roomId,
    p_action: action,
    p_card_ids: cardIds,
    p_options: options
  });
  if (error) throw error;
  return data;
}

export async function nextOnlineMatch(roomId) {
  const { data, error } = await getSupabase().rpc('next_daifugo_match', {
    p_room_id: roomId
  });
  if (error) throw error;
  return data;
}

export async function useOnlineToy(roomId, targetSeat) {
  const { data, error } = await getSupabase().rpc('use_daifugo_toy', {
    p_room_id: roomId,
    p_target_seat: targetSeat
  });

  if (error) throw error;
  return data;
}
