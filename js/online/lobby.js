
import { hasSupabaseConfig } from './config.js';
import { createRoom, joinRoom, getRoom, getRoomPlayers } from './room-service.js';
import { subscribeToRoom } from './realtime.js';
import { startOnlineMatch } from './match-service.js';
import { getSupabase } from './supabase-client.js';

const $ = id => document.getElementById(id);
let activeRoomId = null;
let stopSubscription = null;
let refreshTimer = null;
let isRefreshing = false;
let currentRoom = null;
let currentPlayers = [];
let isNavigatingToGame = false;

function message(text, isError = false) {
  $('message').textContent = text;
  $('message').style.border = isError ? '1px solid #d66' : '1px solid #b99a53';
}

function roomIdFromResult(data) {
  const value = Array.isArray(data) ? data[0] : data;
  return value?.room_id ?? value?.id ?? value?.room?.id ?? null;
}

function goToGame() {
  if (!activeRoomId || isNavigatingToGame) return;

  isNavigatingToGame = true;

  if (stopSubscription) stopSubscription();
  if (refreshTimer) clearInterval(refreshTimer);

  location.href = `online-game.html?room=${encodeURIComponent(activeRoomId)}`;
}

function renderPlayers(players) {
  $('players').replaceChildren(...players.map(player => {
    const li = document.createElement('li');
    li.textContent = `${player.player_name}${player.is_host ? '（ホスト）' : ''}`;
    return li;
  }));
}

async function refreshRoom() {
  if (!activeRoomId || isRefreshing || isNavigatingToGame) return;

  isRefreshing = true;

  try {
    const [room, players] = await Promise.all([
      getRoom(activeRoomId),
      getRoomPlayers(activeRoomId)
    ]);

    currentRoom = room;
    currentPlayers = players;

    // ホストがゲームを開始したら、全員の画面をゲーム画面へ移動
    if (room.status === 'playing') {
      goToGame();
      return;
    }

    $('display-code').textContent = room.code;
    $('room-summary').textContent =
      `状態：${room.status} ／ ${players.length}人参加・最大${room.max_players}人`;

    renderPlayers(players);
    updateStartButton();
  } catch (error) {
    message(`ロビー更新に失敗：${error.message}`, true);
  } finally {
    isRefreshing = false;
  }
}

async function showRoom(roomId, fallback = {}) {
  activeRoomId = roomId;

  const [room, players] = await Promise.all([
    getRoom(roomId),
    getRoomPlayers(roomId)
  ]);

  currentRoom = room;
  currentPlayers = players;

  // 参加した時点ですでにゲームが始まっていた場合
  if (room.status === 'playing') {
    goToGame();
    return;
  }

  $('lobby').style.display = 'block';
  $('display-code').textContent = room.code || fallback.code || '取得できません';

  $('room-summary').textContent =
    `状態：${room.status} ／ ${players.length}人参加・最大${room.max_players}人`;

  renderPlayers(players);
  updateStartButton();
  message('ロビーに接続しました。友達に部屋コードを伝えてな！');

  if (stopSubscription) stopSubscription();
  if (refreshTimer) clearInterval(refreshTimer);

  stopSubscription = subscribeToRoom(roomId, {
    onRoom: () => refreshRoom(),
    onPlayers: () => refreshRoom(),
    onStatus: status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        message('リアルタイム通知が不安定です。自動更新で確認します。', true);
      }
    }
  });

  // 通知が届かない場合も2秒ごとに状態を確認
  refreshTimer = setInterval(refreshRoom, 2000);

  refreshRoom();
}

function updateStartButton() {
  const button = $('start-game');
  if (!button || !currentRoom) return;

  getSupabase().auth.getUser().then(({ data }) => {
    const isHost = data.user?.id === currentRoom.host_user_id;
    button.disabled = !isHost || currentPlayers.length < 2;

    button.textContent = isHost
      ? (currentPlayers.length < 2 ? '2人以上で開始できます' : 'ゲーム開始')
      : 'ホストが開始します';
  }).catch(() => {
    button.disabled = true;
  });
}

$('start-game')?.addEventListener('click', async () => {
  const button = $('start-game');
  button.disabled = true;

  try {
    message('ゲームを準備しています…');
    await startOnlineMatch(activeRoomId);
    goToGame();
  } catch (error) {
    message(`ゲーム開始に失敗：${error.message}`, true);
    button.disabled = false;
  }
});

$('create-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;

  try {
    message('部屋を作成しています…');

    const data = await createRoom({
      playerName: $('create-name').value,
      maxPlayers: Number($('max-players').value)
    });

    const id = roomIdFromResult(data);
    if (!id) throw new Error('部屋IDを取得できませんでした。');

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
    if (!id) throw new Error('部屋IDを取得できませんでした。');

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
    message(`部屋コード：${code}`);
  }
});

window.addEventListener('beforeunload', () => {
  if (stopSubscription) stopSubscription();
  if (refreshTimer) clearInterval(refreshTimer);
});

if (!hasSupabaseConfig()) {
  message('Supabase接続設定が未入力です。', true);
} else {
  message('Supabase接続設定を読み込みました。');
}
