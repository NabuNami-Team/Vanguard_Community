-- Vanguard chat.sql: แชท Community (รันหลัง social.sql)
-- ห้องแชท: โลก (ทุกคน) / กิลด์ (เฉพาะสมาชิก) / กลุ่มเล็กที่ผู้เล่นสร้างเองได้ฟรี (ไม่หักพ้อยท์)
drop table if exists public.chat_messages, public.chat_mutes, public.chat_group_members, public.chat_groups cascade;

create table public.chat_groups (
  id bigserial primary key,
  name text not null check (char_length(name) between 2 and 30),
  code text not null unique,                       -- รหัสเชิญเข้ากลุ่ม
  owner uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.chat_group_members (
  group_id bigint not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index on public.chat_group_members (user_id);
create table public.chat_messages (
  id bigserial primary key,
  room text not null,                              -- 'world' | 'g:<guild_id>' | 'c:<group_id>'
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.chat_messages (room, id desc);
create table public.chat_mutes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  until timestamptz not null
);

-- แปลงห้องที่ผู้เล่นขอ ('world' | 'guild' | 'c:<id>') เป็นห้องจริง พร้อมเช็กสิทธิ์
create function public.chat_room(r text) returns text
language plpgsql stable security definer set search_path = public as $$
declare gid bigint;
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
  raise exception 'bad room';
end $$;

-- ส่งข้อความ: ยาว 1-200 ตัว / ห่างกันอย่างน้อย 3 วินาที / ถูกปิดเสียงไม่ได้
create function public.send_message(r text, b text) returns void
language plpgsql security definer set search_path = public as $$
declare rm text; mu timestamptz;
begin
  rm := public.chat_room(r);
  b := left(trim(coalesce(b, '')), 200);
  if char_length(b) < 1 then raise exception 'empty message'; end if;
  select until into mu from public.chat_mutes where user_id = auth.uid();
  if mu is not null and mu > now() then raise exception 'muted'; end if;
  if exists(select 1 from public.chat_messages
            where user_id = auth.uid() and created_at > now() - interval '3 seconds') then
    raise exception 'slow down'; end if;
  insert into public.chat_messages(room, user_id, body) values (rm, auth.uid(), b);
end $$;

-- อ่านข้อความล่าสุด 60 รายการของห้อง
create function public.chat_list(r text) returns table(id bigint, name text, body text, at timestamptz, mine boolean, adm boolean)
language plpgsql stable security definer set search_path = public as $$
declare rm text := public.chat_room(r);
begin
  return query
  select t.id, t.username, t.body, t.created_at, t.mine, t.adm from (
    select m.id, p.username, m.body, m.created_at, (m.user_id = auth.uid()) as mine,
           exists(select 1 from public.admin_accounts a where a.user_id = m.user_id) as adm
    from public.chat_messages m join public.profiles p on p.id = m.user_id
    where m.room = rm and not m.deleted order by m.id desc limit 60) t
  order by t.id;
end $$;

-- ===== กลุ่มเล็ก (ฟรี) : สร้างได้คนละ 3 กลุ่ม / เข้าร่วมได้ 10 กลุ่ม / กลุ่มละ 20 คน =====
create function public.create_chat_group(n text) returns text
language plpgsql security definer set search_path = public as $$
declare c text; gid bigint;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if (select count(*) from public.chat_groups where owner = auth.uid()) >= 3 then raise exception 'too many groups'; end if;
  c := 'C' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 7));
  insert into public.chat_groups(name, code, owner) values (left(trim(n), 30), c, auth.uid()) returning id into gid;
  insert into public.chat_group_members(group_id, user_id) values (gid, auth.uid());
  return c;
end $$;

create function public.join_chat_group(c text) returns bigint
language plpgsql security definer set search_path = public as $$
declare g public.chat_groups;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select * into g from public.chat_groups where code = upper(trim(c));
  if not found then raise exception 'group not found'; end if;
  if exists(select 1 from public.chat_group_members where group_id = g.id and user_id = auth.uid()) then raise exception 'already in group'; end if;
  if (select count(*) from public.chat_group_members where group_id = g.id) >= 20 then raise exception 'group full'; end if;
  if (select count(*) from public.chat_group_members where user_id = auth.uid()) >= 10 then raise exception 'too many groups joined'; end if;
  insert into public.chat_group_members(group_id, user_id) values (g.id, auth.uid());
  return g.id;
end $$;

create function public.my_chat_groups() returns table(id bigint, name text, code text, is_owner boolean, members int)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.code, (g.owner = auth.uid()),
         (select count(*)::int from public.chat_group_members x where x.group_id = g.id)
  from public.chat_groups g join public.chat_group_members m on m.group_id = g.id
  where m.user_id = auth.uid() order by g.id $$;

create function public.leave_chat_group(g bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists(select 1 from public.chat_groups where id = g and owner = auth.uid()) then raise exception 'owner cannot leave'; end if;
  delete from public.chat_group_members where group_id = g and user_id = auth.uid();
end $$;

create function public.delete_chat_group(g bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from public.chat_groups where id = g and owner = auth.uid()) then raise exception 'not allowed'; end if;
  delete from public.chat_messages where room = 'c:' || g;
  delete from public.chat_groups where id = g;
end $$;

-- ===== Admin ดูแลแชท =====
create function public.admin_delete_message(m bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.chat_messages set deleted = true where id = m;
end $$;
create function public.admin_mute(uname text, minutes int) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select id into u from public.profiles where lower(username) = lower(trim(uname));
  if u is null then raise exception 'not allowed'; end if;
  insert into public.chat_mutes(user_id, until) values (u, now() + make_interval(mins => greatest(1, minutes)))
    on conflict (user_id) do update set until = excluded.until;
end $$;

-- ===== ความปลอดภัย =====
alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_mutes enable row level security;
revoke all on function public.chat_room(text), public.send_message(text,text), public.chat_list(text),
  public.create_chat_group(text), public.join_chat_group(text), public.my_chat_groups(),
  public.leave_chat_group(bigint), public.delete_chat_group(bigint),
  public.admin_delete_message(bigint), public.admin_mute(text,int) from public, anon;
grant execute on function public.send_message(text,text), public.chat_list(text),
  public.create_chat_group(text), public.join_chat_group(text), public.my_chat_groups(),
  public.leave_chat_group(bigint), public.delete_chat_group(bigint),
  public.admin_delete_message(bigint), public.admin_mute(text,int) to authenticated;

-- (ไม่บังคับ) ลบข้อความเก่ากว่า 14 วันทุกคืน ต้องเปิด pg_cron ที่ Database > Extensions ก่อน
-- select cron.schedule('chat-purge', '0 21 * * *', $$delete from public.chat_messages where created_at < now() - interval '14 days'$$);

