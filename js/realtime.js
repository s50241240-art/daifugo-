
import { getSupabase } from './supabase-client.js';

/** Subscribe to room/lobby changes. Returns an unsubscribe function. */
export function subscribeToRoom(roomId, handlers = {}) {
  if (!roomId) throw new Error('roomIdが必要です。');
  const supabase = getSupabase();
  const channel = supabase.channel(`daifugo-room-${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, payload => handlers.onRoom?.(payload))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_players', filter: `room_id=eq.${roomId}` }, payload => handlers.onPlayers?.(payload))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_states', filter: `room_id=eq.${roomId}` }, payload => handlers.onGameState?.(payload))
    .subscribe(status => handlers.onStatus?.(status));
  return () => { supabase.removeChannel(channel); };
}

/** Subscribe only to the signed-in player's private hand row. */
export function subscribeToOwnHand(roomId, userId, onChange) {
  if (!roomId || !userId) throw new Error('roomIdとuserIdが必要です。');
  const supabase = getSupabase();
  const channel = supabase.channel(`daifugo-hand-${roomId}-${userId}`)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'player_hands',
      filter: `room_id=eq.${roomId}`
    }, payload => {
      const row = payload.new ?? payload.old;
      if (row?.user_id === userId) onChange?.(payload);
    })
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}
