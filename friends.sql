-- Vanguard friends.sql: ระบบเพื่อน + แชทส่วนตัวระหว่างเพื่อน (รันหลัง chat.sql และ admin.sql)
drop table if exists public.friendships cascade;

-- เก็บคู่เพื่อนแบบเรียง user_a < user_b เพื่อไม่ให้ซ้ำ
create table public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  requested_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index on public.friendships (user_b);

-- ส่งคำขอเป็นเพื่อน (ถ้าอีกฝ่ายเคยขอเรามาแล้ว = เป็นเพื่อนกันทันที) คืนค่า 'sent' หรือ 'accepted'
create function public.friend_request(uname text) returns text
language plpgsql security definer set search_path = public as $$
declare t uuid; a uuid; b uuid; f public.friendships;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select id into t from public.profiles where lower(username) = lower(trim(uname));
  if t is null then raise exception 'player not found'; end if;
  if t = auth.uid() then raise exception 'cannot add yourself'; end if;
  a := least(auth.uid(), t); b := greatest(auth.uid(), t);
  select * into f from public.friendships where user_a = a and user_b = b;
  if found then
    if f.status = 'accepted' then raise exception 'already friends'; end if;
    if f.requested_by = auth.uid() then raise exception 'already requested'; end if;
    update public.friendships set status = 'accepted' where user_a = a and user_b = b;
    return 'accepted';
  end if;
  if (select count(*) from public.friendships where requested_by = auth.uid() and status = 'pending') >= 20
    then raise exception 'too many requests'; end if;
  if (select count(*) from public.friendships where status = 'accepted' and auth.uid() in (user_a, user_b)) >= 100
    then raise exception 'friend limit'; end if;
  insert into public.friendships(user_a, user_b, requested_by) values (a, b, auth.uid());
  return 'sent';
end $$;

-- ยอมรับคำขอที่อีกฝ่ายส่งมา
create function public.friend_accept(uname text) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid; n int;
begin
  select id into t from public.profiles where lower(username) = lower(trim(uname));
  if t is null then raise exception 'player not found'; end if;
  if (select count(*) from public.friendships where status = 'accepted' and auth.uid() in (user_a, user_b)) >= 100
    then raise exception 'friend limit'; end if;
  update public.friendships set status = 'accepted'
   where user_a = least(auth.uid(), t) and user_b = greatest(auth.uid(), t)
     and status = 'pending' and requested_by = t;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no request'; end if;
end $$;

-- ปฏิเสธคำขอ / ยกเลิกคำขอที่เราส่ง / ลบเพื่อน (ใช้ฟังก์ชันเดียวกัน)
create function public.friend_remove(uname text) returns void
language sql security definer set search_path = public as $$
  delete from public.friendships
  where user_a = least(auth.uid(), (select id from public.profiles where lower(username) = lower(trim(uname))))
    and user_b = greatest(auth.uid(), (select id from public.profiles where lower(username) = lower(trim(uname)))) $$;

-- รายการเพื่อน + คำขอ (state: friend / incoming = เขาขอมา / outgoing = เราขอไป)
create function public.friends_list() returns table(username text, state text, pts int, grade text)
language sql stable security definer set search_path = public as $$
  select p.username,
         case when f.status = 'accepted' then 'friend' when f.requested_by = auth.uid() then 'outgoing' else 'incoming' end,
         p.pts, (public.grade_of(p.pts)).name
  from public.friendships f
  join public.profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b)
  order by f.status desc, lower(p.username) $$;

-- แชทส่วนตัว: เพิ่มห้อง 'f:<ชื่อเพื่อน>' ให้ฟังก์ชันแชทเดิม (ต้องเป็นเพื่อนกันแล้วเท่านั้น)
create or replace function public.chat_room(r text) returns text
language plpgsql stable security definer set search_path = public as $$
declare gid bigint; t uuid;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if r = 'world' then return 'world'; end if;
  if r = 'guild' then
    select guild_id into gid from public.guild_members where user_id = auth.uid();
    if gid is null then raise exception 'not in guild'; end if;
    return 'g:' || gid;
  end if;
  if r like 'c:%' then
    if not exists(select 1 from public.chat_group_members
                  where user_id = auth.uid() and group_id = substr(r, 3)::bigint) then
      raise exception 'not in group'; end if;
    return r;
  end if;
  if r like 'f:%' then
    select id into t from public.profiles where lower(username) = lower(substr(r, 3));
    if t is null or not exists(select 1 from public.friendships where status = 'accepted'
         and user_a = least(auth.uid(), t) and user_b = greatest(auth.uid(), t)) then
      raise exception 'not friends'; end if;
    return 'd:' || least(auth.uid(), t)::text || ':' || greatest(auth.uid(), t)::text;
  end if;
  raise exception 'bad room';
end $$;

alter table public.friendships enable row level security;
revoke all on function public.friend_request(text), public.friend_accept(text), public.friend_remove(text),
  public.friends_list() from public, anon;
grant execute on function public.friend_request(text), public.friend_accept(text), public.friend_remove(text),
  public.friends_list() to authenticated;

