-- 大富豪オンライン：部屋作成・参加の安全なRPC
-- Supabase SQL Editorでこのファイル全体を実行してください。

create or replace function public.create_daifugo_room(p_name text, p_max_players integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_code text;
begin
  if v_user is null then raise exception 'ログインが必要です'; end if;
  if p_max_players < 2 or p_max_players > 6 then raise exception '人数は2〜6人です'; end if;
  if length(trim(coalesce(p_name,''))) = 0 or length(trim(p_name)) > 16 then raise exception '名前は1〜16文字です'; end if;
  loop
    v_code := upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 6));
    exit when not exists(select 1 from public.rooms where code = v_code);
  end loop;
  insert into public.rooms(code, host_user_id, max_players, status)
  values(v_code, v_user, p_max_players, 'waiting') returning * into v_room;
  insert into public.room_players(room_id,user_id,player_name,seat,is_host)
  values(v_room.id,v_user,trim(p_name),0,true);
  insert into public.game_states(room_id,public_state)
  values(v_room.id,jsonb_build_object('phase','waiting','players',jsonb_build_array()));
  return jsonb_build_object('room_id',v_room.id,'code',v_room.code,'max_players',v_room.max_players,'seat',0);
end;
$$;

create or replace function public.join_daifugo_room(p_code text, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_seat integer;
begin
  if v_user is null then raise exception 'ログインが必要です'; end if;
  if length(trim(coalesce(p_name,''))) = 0 or length(trim(p_name)) > 16 then raise exception '名前は1〜16文字です'; end if;
  select * into v_room from public.rooms where code = upper(trim(p_code)) for update;
  if not found then raise exception '部屋コードが見つかりません'; end if;
  if v_room.status <> 'waiting' then raise exception 'この部屋は募集を終了しています'; end if;
  if exists(select 1 from public.room_players where room_id=v_room.id and user_id=v_user) then
    select seat into v_seat from public.room_players where room_id=v_room.id and user_id=v_user;
    return jsonb_build_object('room_id',v_room.id,'code',v_room.code,'seat',v_seat,'max_players',v_room.max_players);
  end if;
  select coalesce(min(gs.seat),0) into v_seat
  from generate_series(0,v_room.max_players-1) as gs(seat)
  where not exists(select 1 from public.room_players rp where rp.room_id=v_room.id and rp.seat=gs.seat);
  if (select count(*) from public.room_players where room_id=v_room.id) >= v_room.max_players then raise exception '部屋が満員です'; end if;
  insert into public.room_players(room_id,user_id,player_name,seat,is_host)
  values(v_room.id,v_user,trim(p_name),v_seat,false);
  return jsonb_build_object('room_id',v_room.id,'code',v_room.code,'seat',v_seat,'max_players',v_room.max_players);
end;
$$;

revoke all on function public.create_daifugo_room(text,integer) from public;
revoke all on function public.join_daifugo_room(text,text) from public;
grant execute on function public.create_daifugo_room(text,integer) to authenticated;
grant execute on function public.join_daifugo_room(text,text) to authenticated;

-- 参加者一覧のリアルタイム通知を有効化（既に登録済みなら何もしない）
do $$
begin
  alter publication supabase_realtime add table public.room_players;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
