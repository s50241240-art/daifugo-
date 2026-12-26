import { getSupabase } from './supabase-client.js';
import { getOnlineMatch, submitOnlineAction, nextOnlineMatch, useOnlineToy } from './match-service.js';

const $ = id => document.getElementById(id);
const roomId = new URLSearchParams(location.search).get('room');
let state = null, hand = [], selected = new Set(), userId = null, hostUserId = null, balance = 10000, busy = false;
let channel = null, poller = null;
const say = (message, error = false) => {
  $('online-message').textContent = message;
  $('online-message').classList.toggle('error', error);
};
const cardText = card => card.rank === 'JOKER' ? 'JOKER' : `${card.suit}${card.rank}`;
const rankOrder = new Map(
  ['3','4','5','6','7','8','9','10','J','Q','K','A','2','JOKER']
    .map((rank, index) => [rank, index])
);

const suitOrder = new Map(
  ['♠','♥','♦','♣'].map((suit, index) => [suit, index])
);

function compareCards(a, b) {
  const rankDiff = (rankOrder.get(a.rank) ?? 99) - (rankOrder.get(b.rank) ?? 99);
  if (rankDiff !== 0) return rankDiff;

  const suitDiff = (suitOrder.get(a.suit) ?? 99) - (suitOrder.get(b.suit) ?? 99);
  if (suitDiff !== 0) return suitDiff;

  return String(a.id).localeCompare(String(b.id));
}
const effectCount = (cards, rank) => {
  const n = cards.filter(c => c.rank === rank).length;
  return n ? n + cards.filter(c => c.rank === 'JOKER').length : 0;
};

function askCards(cards, count, title) {
  if (!count) return [];
  const amount = Math.min(count, cards.length);
  if (!amount) return [];
  const lines = cards.map((c, i) => `${i + 1}: ${cardText(c)}`).join('\n');
  const raw = prompt(`${title}\n${lines}\n番号をカンマ区切りで${amount}枚入力してください`);
  if (raw === null) throw new Error('選択をキャンセルしました');
  const indexes = [...new Set(raw.split(/[ ,、]+/).map(v => Number(v.trim()) - 1)
    .filter(v => Number.isInteger(v) && v >= 0 && v < cards.length))];
  if (indexes.length !== amount) throw new Error(`${amount}枚選んでください`);
  return indexes.map(i => cards[i].id);
}
function askCardsScrollable(cards, count, title) {
  return new Promise((resolve, reject) => {
    const amount = Math.min(count, cards.length);
    if (!amount) {
      resolve([]);
      return;
    }

    const overlay = document.createElement('div');
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '99999',
      background: 'rgba(0,0,0,0.8)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '15px'
    });

    const panel = document.createElement('div');
    Object.assign(panel.style, {
      background: '#173d2b',
      color: 'white',
      padding: '18px',
      borderRadius: '12px',
      width: '100%',
      maxWidth: '420px',
      maxHeight: '85vh',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px'
    });

    const heading = document.createElement('h3');
    heading.textContent = title;

    const status = document.createElement('p');
    status.textContent = `0 / ${amount}枚 選択中`;

    const list = document.createElement('div');
    Object.assign(list.style, {
      overflowY: 'auto',
      display: 'grid',
      gridTemplateColumns: 'repeat(3, 1fr)',
      gap: '6px',
      minHeight: '0'
    });

    const chosen = new Set();
    const buttons = [];

    cards.forEach(card => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = cardText(card);

      Object.assign(button.style, {
        padding: '12px 5px',
        fontSize: '16px',
        background: 'white',
        color: ['♥', '♦'].includes(card.suit) ? 'red' : 'black',
        border: '2px solid #aaa',
        borderRadius: '7px'
      });

      button.addEventListener('click', () => {
        if (chosen.has(card.id)) {
          chosen.delete(card.id);
        } else {
          if (chosen.size >= amount) return;
          chosen.add(card.id);
        }

        button.style.background = chosen.has(card.id)
          ? '#f5d45b'
          : 'white';

        status.textContent = `${chosen.size} / ${amount}枚 選択中`;
        confirm.disabled = chosen.size !== amount;
      });

      buttons.push(button);
      list.append(button);
    });

    const controls = document.createElement('div');
    controls.style.display = 'flex';
    controls.style.gap = '10px';

    const cancel = document.createElement('button');
    cancel.textContent = 'キャンセル';

    const confirm = document.createElement('button');
    confirm.textContent = '決定';
    confirm.disabled = true;

    controls.append(cancel, confirm);
    panel.append(heading, status, list, controls);
    overlay.append(panel);
    document.body.append(overlay);

    cancel.onclick = () => {
      overlay.remove();
      reject(new Error('選択をキャンセルしました'));
    };

    confirm.onclick = () => {
      const result = cards
        .filter(card => chosen.has(card.id))
        .map(card => card.id);
      overlay.remove();
      resolve(result);
    };
  });
}
async function collectEffectOptions(cards) {
  const options = {};
  const chosen = new Set(cards.map(c => c.id));
  const remaining = hand.filter(c => !chosen.has(c.id));
  const tens = effectCount(cards, '10');
  if (tens) options.discard_ids = askCards(remaining, tens, '10捨て：捨てるカードを選択');
  const sevens = effectCount(cards, '7');
  if (sevens) {
    const targets = state.players.filter(p => p.seat !== myPlayer().seat && !p.finished);
    if (!targets.length) throw new Error('7渡しの相手がいません');
    const menu = targets.map((p, i) => `${i + 1}: ${p.name}（${p.card_count}枚）`).join('\n');
    const answer = prompt(`7渡し：渡す相手を選択\n${menu}`);
    const target = targets[Number(answer) - 1];
    if (!target) throw new Error('相手の選択が無効です');
    options.target_seat = target.seat;
    options.give_ids = askCards(remaining, sevens, '7渡し：渡すカードを選択');
  }
  const queens = effectCount(cards, 'Q');
  if (queens) {
    const ranks = ['3','4','5','6','7','8','9','10','J','Q','K','A','2','JOKER'];
    options.queen_ranks = [];
    for (let i = 0; i < queens; i++) {
      const answer = prompt(`クィーンボンバー ${i + 1}/${queens}\n消す数字を入力：${ranks.join(' / ')}\n※JOKERは明示的に選んだ場合だけ消えます`);
      if (answer === null) throw new Error('クィーンボンバーの選択をキャンセルしました');
      const rank = ranks.find(r => r.toUpperCase() === answer.trim().toUpperCase());
      if (!rank) throw new Error('数字の指定が正しくありません');
      options.queen_ranks.push(rank);
    }
  }
 const nines = effectCount(cards, '9');
if (nines) {
  options.pick_ids = await askCardsScrollable(
    state.discard_pile || [],
    nines,
    '9拾い：回収するカードを選択'
  );
}
  return options;
}

function myPlayer() { return state?.players?.find(p => p.user_id === userId); }
// チャット表示
async function loadChat() {
  const { data, error } = await getSupabase()
    .from('daifugo_chat_messages')
    .select('id, player_name, message, created_at')
    .eq('room_id', roomId)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) throw error;

  const area = $('chat-messages');
  area.replaceChildren();

  for (const item of data || []) {
    const div = document.createElement('div');
    div.className = 'chat-message';

    const name = document.createElement('b');
    name.textContent = item.player_name + '：';

    const message = document.createElement('span');
    message.textContent = item.message;

    div.append(name, message);
    area.append(div);
  }

  area.scrollTop = area.scrollHeight;
}

// チャット送信
async function sendChat() {
  const input = $('chat-input');
  const message = input.value.trim();

  if (!message) return;
  if (message.length > 200) {
    say('メッセージは200文字以内にしてください。', true);
    return;
  }

  $('chat-send').disabled = true;

  try {
    const { error } = await getSupabase().rpc('send_daifugo_chat', {
      p_room_id: roomId,
      p_message: message
    });

    if (error) throw error;

    input.value = '';
    await loadChat();
  } catch (error) {
    say(`チャット送信失敗：${error.message}`, true);
  } finally {
    $('chat-send').disabled = false;
  }
}
function render() {
  if (!state) return;
  const me = myPlayer();
  $('room-info').textContent = `部屋 ${state.code || ''} ／ ${state.players.length}人`;
  const avatars = ['character-white.png','character-yellow.png','character-blue.png','character-green.png','character-purple.png','character-pink.png'];
  $('players').replaceChildren(...state.players.map(p => {
    const d = document.createElement('article');
    d.className = `player seat-${p.seat}${p.seat === state.turn && state.phase === 'playing' ? ' active' : ''}${p.finished ? ' finished' : ''}`;
    const img = document.createElement('img'); img.className = 'character'; img.src = avatars[p.seat] || avatars[0]; img.alt = '';
    const info = document.createElement('div'); info.className = 'player-info';
    const name = document.createElement('b'); name.textContent = p.name;
    const count = document.createElement('div'); count.className = 'player-meta'; count.textContent = `${p.card_count}枚${p.finished ? `・${p.place}位` : ''}`;
    const bet = document.createElement('div'); bet.className = 'player-meta';
    bet.textContent = `賭け ${p.bet === null || p.bet === undefined ? '未決定' : `${Number(p.bet).toLocaleString()}円`}`;
    info.append(name, count, bet); d.append(img, info); return d;
  }));
  $('field').replaceChildren();
  if (state.field?.cards?.length) {
    for (const c of state.field.cards) {
      const span = document.createElement('span'); span.className = `field-card${['♥','♦'].includes(c.suit) ? ' red' : ''}`;
      span.textContent = cardText(c); $('field').append(span);
    }
  } else $('field').textContent = '場は空です';
  $('turn-info').textContent = state.phase === 'finished' ? 'ゲーム終了' : state.phase === 'betting' ? '全員の賭け金を決めています' :
    (me && me.seat === state.turn ? 'あなたの番' : `${state.players.find(p => p.seat === state.turn)?.name || '相手'}の番`);
  let nextButton = $('next-match');
if (!nextButton) {
  nextButton = document.createElement('button');
  nextButton.id = 'next-match';
  nextButton.textContent = '次の試合へ';
  nextButton.type = 'button';
  $('turn-info').after(nextButton);

  nextButton.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    render();
    try {
      await nextOnlineMatch(roomId);
      selected.clear();
      await refresh();
      say('次の試合を開始しました。');
    } catch (error) {
      say(`次の試合を開始できません：${error.message}`, true);
    } finally {
      busy = false;
      render();
    }
  });
}
nextButton.hidden = state.phase !== 'finished' || userId !== hostUserId;
nextButton.disabled = busy;
  $('rule-state').textContent = `${state.revolution ? '革命中' : '通常'} ／ ${state.jback ? 'Jバック有効' : 'Jバックなし'} ／ ${state.direction === -1 ? '逆回り' : '時計回り'}${state.lock_suit ? ` ／ ${state.lock_suit}縛り` : ''}`;
  $('discard-info').textContent = `捨て札：${(state.discard_pile || []).length}枚`;
  $('balance').textContent = `${Number(balance).toLocaleString()}円（ゲーム内）`;
    console.table(hand.map(c => ({
    id: c.id,
    rank: c.rank,
    suit: c.suit
  })));

  $('hand').replaceChildren(...hand.slice().sort(compareCards).map(c => {
    const b = document.createElement('button');
    b.className = `playing-card${['♥','♦'].includes(c.suit) ? ' red' : ''}${selected.has(c.id) ? ' selected' : ''}`;
    b.textContent = cardText(c); b.type = 'button'; b.disabled = busy || state.phase !== 'playing' || !me || me.seat !== state.turn;
    b.onclick = () => { selected.has(c.id) ? selected.delete(c.id) : selected.add(c.id); render(); };
    return b;
  }));
    // おもちゃの表示
  const toyArea = $('toy-area');
  const toyItem = $('toy-item');
  const toyTargets = $('toy-targets');
  const toyWarning = $('toy-warning');

  const toyEnabled = state.toy_enabled === true ||
    state.room?.toy_enabled === true;

  const canUseToy = toyEnabled &&
    !busy &&
    state.phase === 'playing' &&
    me &&
    me.seat === state.turn &&
    !state.opening;

  toyArea.hidden = !toyEnabled;
  toyArea.style.display = toyEnabled ? 'block' : 'none';

  toyWarning.textContent = state.toy_notice?.message || '';

  toyItem.style.opacity = canUseToy ? '1' : '0.45';
  toyItem.style.pointerEvents = canUseToy ? 'auto' : 'none';

  toyTargets.replaceChildren();

  if (canUseToy) {
    const targetLabel = document.createElement('div');
    targetLabel.textContent = '使用する相手を選んでください';
    toyTargets.append(targetLabel);

    state.players
      .filter(p => !p.finished)
      .forEach(p => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent =
          p.seat === me.seat ? `${p.name}（自分）` : p.name;

        button.disabled = busy;
        button.addEventListener('click', async () => {
          if (busy) return;

          busy = true;
          render();

          try {
            await useOnlineToy(roomId, p.seat);
            await refresh();
            say('おもちゃを使用しました。');
          } catch (error) {
            say(`おもちゃを使用できません：${error.message}`, true);
          } finally {
            busy = false;
            render();
          }
        });

        toyTargets.append(button);
      });
  }
  const canAct = !busy && me && me.seat === state.turn && state.phase === 'playing';
  $('play').disabled = !canAct || !selected.size;
  $('pass').disabled = !canAct || !state.field || state.field === null;
  $('clear-selection').disabled = busy || !selected.size;
  $('bet-panel').hidden = state.phase !== 'betting' || (me && me.bet !== null && me.bet !== undefined);
  $('bet-submit').disabled = busy || state.phase !== 'betting' || !me || (me.bet !== null && me.bet !== undefined);
  $('bet-state').textContent = state.phase === 'betting' ? (me?.bet == null ? '賭け金を決めてください' : '賭け金決定済み。ほかの参加者を待っています') : '';
  $('rankings').replaceChildren(...(state.rankings || []).map(r => {
    const li = document.createElement('li'); li.textContent = `${r.place}位：${r.name}`; return li;
  }));
  $('game-log').textContent = (state.log || []).slice(-12).reverse().join('\n');
  $('play').textContent = '選択したカードを出す';
}
$('toy-item').addEventListener('click', () => {
  if (!state || busy) return;

  const targets = $('toy-targets');
  targets.hidden = !targets.hidden;
});
async function refresh() {
  if (!roomId) throw new Error('部屋IDがありません。');
  const { data: { user } } = await getSupabase().auth.getUser();
  if (!user) throw new Error('ログイン状態を確認できません。ロビーから入り直してください。');
 userId = user.id;

const { data: room, error: roomError } = await getSupabase()
  .from('rooms')
  .select('host_user_id')
  .eq('id', roomId)
  .single();

if (roomError) throw roomError;
hostUserId = room.host_user_id;

const result = await getOnlineMatch(roomId);
  state = result.public_state;
state.toy_enabled = result.toy_enabled;
state.toy_notice = result.toy_notice;
hand = result.hand || [];
balance = Number(result.balance ?? 10000);
  render();
}
async function act(action, ids = [], options = {}) {
  if (busy) return;
  busy = true; render();
  try {
    await submitOnlineAction(roomId, action, ids, options);
    selected.clear(); await refresh(); say('操作を全員に同期しました。');
  } catch (error) { say(`操作できません：${error.message}`, true); }
  finally { busy = false; render(); }
}

$('play').addEventListener('click', async () => {
  const cards = hand.filter(c => selected.has(c.id));
  try {
  const options = await collectEffectOptions(cards);
  await act('play', [...selected], options);
}
  catch (error) { say(error.message, true); }
});
$('pass').addEventListener('click', () => act('pass'));
$('clear-selection').addEventListener('click', () => { selected.clear(); render(); });
$('bet-submit').addEventListener('click', () => {
  const amount = Number($('bet-amount').value);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > balance) { say('所持金以内の整数を入力してください。', true); return; }
  act('bet', [], { amount });
});
$('refresh').addEventListener('click', () => refresh().then(() => say('最新状態に更新しました。')).catch(e => say(e.message, true)));
// チャット送信ボタン
$('chat-send').addEventListener('click', sendChat);

$('chat-input').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    sendChat();
  }
});

// チャット自動更新
let chatPoller = null;
let chatChannel = null;

async function connectChat() {
  await loadChat();

  chatChannel = getSupabase()
    .channel(`chat-${roomId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'daifugo_chat_messages',
        filter: `room_id=eq.${roomId}`
      },
      () => loadChat().catch(error =>
        say(`チャット更新失敗：${error.message}`, true)
      )
    )
    .subscribe();

  chatPoller = setInterval(() => {
    loadChat().catch(() => {});
  }, 5000);
}
async function connect() {
  await refresh();
  await connectChat();
  channel = getSupabase().channel(`match-ui-${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'daifugo_match_public', filter: `room_id=eq.${roomId}` }, () => refresh().catch(e => say(e.message, true)))
    .subscribe();
  poller = setInterval(() => refresh().catch(() => {}), 2500);
  say('オンライン対戦に接続しました。');
}
window.addEventListener('beforeunload', () => {
  if (poller) clearInterval(poller);
  if (chatPoller) clearInterval(chatPoller);
if (chatChannel) getSupabase().removeChannel(chatChannel);
  if (channel) getSupabase().removeChannel(channel);
});
connect().catch(e => say(`接続できません：${e.message}`, true));
