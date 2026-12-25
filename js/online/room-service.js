import { getSupabase, ensureAnonymousSession } from './supabase-client.js';

const normalizeName = value => String(value ?? '').trim().slice(0, 16);

export async function createRoom({ playerName, maxPlayers, toyEnabled }) {
  await ensureAnonymousSession();

  const name = normalizeName(playerName);

  if (!name) throw new Error('プレイヤー名を入力してください。');

  if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 6) {
    throw new Error('人数は2〜6人で指定してください。');
  }

  const { data, error } = await getSupabase().rpc('create_daifugo_room_with_options', {
    p_name: name,
    p_max_players: maxPlayers,
    p_toy_enabled: Boolean(toyEnabled)
  });

  if (error) throw error;
  return data;
}

export async function joinRoom({ roomCode, playerName }) {
  await ensureAnonymousSession();

  const name = normalizeName(playerName);
  const code = String(roomCode ?? '').trim().toUpperCase();

  if (!name) throw new Error('プレイヤー名を入力してください。');
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new Error('部屋コードは6文字で入力してください。');
  }

  const { data, error } = await getSupabase().rpc('join_daifugo_room', {
    p_code: code,
    p_name: name
  });

  if (error) throw error;
  return data;
}

export async function getRoom(roomId) {
  const { data, error } = await getSupabase()
    .from('rooms')
    .select('id,code,host_user_id,max_players,status,created_at,toy_enabled')
    .eq('id', roomId)
    .single();

  if (error) throw error;
  return data;
}

export async function getRoomPlayers(roomId) {
  const { data, error } = await getSupabase()
    .from('room_players')
    .select('id,user_id,player_name,seat,is_host,joined_at')
    .eq('room_id', roomId)
    .order('seat');

  if (error) throw error;
  return data;
}
