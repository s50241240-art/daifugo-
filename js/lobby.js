
import { hasSupabaseConfig } from './config.js';
import { createRoom, joinRoom, getRoom, getRoomPlayers } from './room-service.js';
import { subscribeToRoom } from './realtime.js';

const $ = id => document.getElementById(id);
let activeRoomId = null;
let stopSubscription = null;

function message(text, isError = false) {
  $('message').textContent = text;
  $('message').style.border = isError ? '1px solid #d66' : '1px solid #b99a53';
}

function roomIdFromResult(data) {
  const value = Array.isArray(data) ? data[0] : data;
  return value?.room_id ?? value?.id ?? value?.room?.id ?? null;
}

async function showRoom(roomId, fallback = {}) {
  activeRoomId = roomId;
  const [room, players] = await Promise.all([
    getRoom(roomId),
    getRoomPlayers(roomId)
  ]);

  $('lobby').style.display = 'block';
  $('display-code').textContent = room.code || fallback.code || '取得できません';
$('room-summary').textContent =
  `状態：${room.status} ／ ${players.length}人参加・最大${room.max_players}人 ／ おもちゃ：${room.toy_enabled ? 'あり' : 'なし'}`;

  $('players').replaceChildren(...players.map(player => {
    const li = document.createElement('li');
    li.textContent = `${player.player_name}${player.is_host ? '（ホスト）' : ''}`;
    return li;
  }));

  message('ロビーに接続しました。友達に部屋コードを伝えてな！');

  if (stopSubscription) stopSubscription();
  stopSubscription = subscribeToRoom(roomId, {
    onRoom: () => refreshRoom(),
    onPlayers: () => refreshRoom(),
    onStatus: status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        message('リアルタイム接続が不安定です。ページを再読み込みしてな。', true);
      }
    }
  });
}

async function refreshRoom() {
  if (!activeRoomId) return;
  try {
    const [room, players] = await Promise.all([
      getRoom(activeRoomId),
      getRoomPlayers(activeRoomId)
    ]);
    $('display-code').textContent = room.code;
 $('room-summary').textContent =
  `状態：${room.status} ／ ${players.length}人参加・最大${room.max_players}人 ／ おもちゃ：${room.toy_enabled ? 'あり' : 'なし'}`;
    $('players').replaceChildren(...players.map(player => {
      const li = document.createElement('li');
      li.textContent = `${player.player_name}${player.is_host ? '（ホスト）' : ''}`;
      return li;
    }));
  } catch (error) {
    message(`ロビー更新に失敗：${error.message}`, true);
  }
}

$('create-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    message('部屋を作成しています…');
   const data = await createRoom({
  playerName: $('create-name').value,
  maxPlayers: Number($('max-players').value),
  toyEnabled: $('toy-enabled').value === 'true'
});
    const id = roomIdFromResult(data);
    if (!id) throw new Error('room_idを取得できません。');
    await showRoom(id, data);
  } catch (error) {
    message(`部屋を作成できませんでした：${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

$('join-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    message('部屋に参加しています…');
    const data = await joinRoom({
      playerName: $('join-name').value,
      roomCode: $('room-code').value
    });
    const id = roomIdFromResult(data);
    if (!id) throw new Error('room_idを取得できません。');
    await showRoom(id, data);
  } catch (error) {
    message(`参加できませんでした：${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

$('copy-code').addEventListener('click', async () => {
  const code = $('display-code').textContent;
  try {
    await navigator.clipboard.writeText(code);
    message('部屋コードをコピーしたで！');
  } catch {
    message(`部屋コード：${code}（このコードを友達に伝えてな）`);
  }
});

window.addEventListener('beforeunload', () => {
  if (stopSubscription) stopSubscription();
});

if (!hasSupabaseConfig()) {
  message('Supabase接続設定がまだ未入力です。config.jsを確認してな。', true);
} else {
  message('Supabase接続設定を読み込みました。部屋作成にはSupabase側のSQL設定も必要です。');
}
