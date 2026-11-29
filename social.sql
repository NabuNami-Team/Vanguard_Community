-- Vanguard social.sql: กิลด์ + อันดับ + รีเซ็ตพ้อยท์ปีใหม่
-- รันหลัง setup.sql (รันซ้ำได้ แต่จะลบกิลด์ที่มีอยู่ทิ้งแล้วสร้างใหม่)

drop table if exists public.guild_requests, public.guild_members, public.guilds cascade;

create table public.guilds (
  id bigserial primary key,
  name text not null check (char_length(name) between 2 and 30),
  code text not null unique,
  leader uuid not null references public.profiles(id),
  by_admin boolean not null default false,      -- กิลด์ที่ Admin สร้าง ไม่นับอันดับ
  created_at timestamptz not null default now()
);
create unique index guilds_name_key on public.guilds (lower(name));
-- 1 คนอยู่ได้ 1 กิลด์ (user_id เป็น primary key)
create table public.guild_members (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  guild_id bigint not null references public.guilds(id) on delete cascade,
  role text not null default 'member' check (role in ('leader','deputy','member')),
  joined_at timestamptz not null default now()
);
create index on public.guild_members (guild_id);
create table public.guild_requests (
  guild_id bigint not null references public.guilds(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);

-- ===== กิลด์ (สมาชิกสูงสุด 30 คน บังคับที่ฐานข้อมูล) =====
create function public.create_guild(n text) returns bigint
language plpgsql security definer set search_path = public as $$
declare gid bigint;
begin
  if exists(select 1 from public.guild_members where user_id = auth.uid()) then raise exception 'already in guild'; end if;
  insert into public.guilds(name, code, leader, by_admin)
    values (left(trim(n), 30), 'G' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5)), auth.uid(), public.is_admin())
    returning id into gid;
  insert into public.guild_members(user_id, guild_id, role) values (auth.uid(), gid, 'leader');
  delete from public.guild_requests where user_id = auth.uid();
  return gid;
end $$;

create function public.join_guild_code(c text) returns void
language plpgsql security definer set search_path = public as $$
declare g public.guilds;
begin
  if exists(select 1 from public.guild_members where user_id = auth.uid()) then raise exception 'already in guild'; end if;
  select * into g from public.guilds where code = upper(trim(c)) for update;
  if not found then raise exception 'guild not found'; end if;
  if (select count(*) from public.guild_members where guild_id = g.id) >= 30 then raise exception 'guild full'; end if;
  insert into public.guild_members(user_id, guild_id) values (auth.uid(), g.id);
  delete from public.guild_requests where user_id = auth.uid();
end $$;

create function public.request_join(gid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists(select 1 from public.guild_members where user_id = auth.uid()) then raise exception 'already in guild'; end if;
  if not exists(select 1 from public.guilds where id = gid) then raise exception 'guild not found'; end if;
  if (select count(*) from public.guild_requests where user_id = auth.uid()) >= 5 then raise exception 'too many requests'; end if;
  insert into public.guild_requests(guild_id, user_id) values (gid, auth.uid()) on conflict do nothing;
end $$;

create function public.cancel_request(gid bigint) returns void
language sql security definer set search_path = public as $$
  delete from public.guild_requests where guild_id = gid and user_id = auth.uid() $$;

-- หัวหน้าหรือรองอนุมัติ/ปฏิเสธคำขอ
create function public.approve_request(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gm public.guild_members;
begin
  select * into gm from public.guild_members where user_id = auth.uid() and role in ('leader','deputy');
  if not found then raise exception 'not allowed'; end if;
  perform 1 from public.guilds where id = gm.guild_id for update;
  if not exists(select 1 from public.guild_requests where guild_id = gm.guild_id and user_id = uid) then raise exception 'no request'; end if;
  if (select count(*) from public.guild_members where guild_id = gm.guild_id) >= 30 then raise exception 'guild full'; end if;
  if exists(select 1 from public.guild_members where user_id = uid) then raise exception 'already in guild'; end if;
  insert into public.guild_members(user_id, guild_id) values (uid, gm.guild_id);
  delete from public.guild_requests where user_id = uid;
end $$;

create function public.reject_request(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gm public.guild_members;
begin
  select * into gm from public.guild_members where user_id = auth.uid() and role in ('leader','deputy');
  if not found then raise exception 'not allowed'; end if;
  delete from public.guild_requests where guild_id = gm.guild_id and user_id = uid;
end $$;

-- เฉพาะหัวหน้า: แต่งตั้ง/ปลดรอง และโอนหัวหน้า
create function public.set_deputy(uid uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.guild_members set role = case when on_ then 'deputy' else 'member' end
   where user_id = uid and role <> 'leader'
     and guild_id = (select guild_id from public.guild_members where user_id = auth.uid() and role = 'leader');
  if not found then raise exception 'not allowed'; end if;
end $$;

create function public.transfer_leader(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gid bigint;
begin
  select guild_id into gid from public.guild_members where user_id = auth.uid() and role = 'leader';
  if gid is null then raise exception 'not allowed'; end if;
  update public.guild_members set role = 'leader' where user_id = uid and guild_id = gid and user_id <> auth.uid();
  if not found then raise exception 'not allowed'; end if;
  update public.guild_members set role = 'deputy' where user_id = auth.uid();
  update public.guilds set leader = uid where id = gid;
end $$;

create function public.leave_guild() returns void
language plpgsql security definer set search_path = public as $$
declare gm public.guild_members; n int;
begin
  select * into gm from public.guild_members where user_id = auth.uid();
  if not found then return; end if;
  select count(*) into n from public.guild_members where guild_id = gm.guild_id;
  if gm.role = 'leader' and n > 1 then raise exception 'transfer leadership first'; end if;
  if n = 1 then delete from public.guilds where id = gm.guild_id;
  else delete from public.guild_members where user_id = auth.uid(); end if;
end $$;

create function public.my_guild() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'code', g.code, 'role', m.role, 'by_admin', g.by_admin,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('name', p.username, 'role', x.role, 'uid', p.id, 'pts', p.pts,
                  'adm', a.user_id is not null) order by (x.role = 'leader') desc, (x.role = 'deputy') desc, p.pts desc), '[]')
                from public.guild_members x join public.profiles p on p.id = x.user_id
                left join public.admin_accounts a on a.user_id = p.id where x.guild_id = g.id),
    'requests', case when m.role in ('leader','deputy')
      then (select coalesce(jsonb_agg(jsonb_build_object('name', p.username, 'uid', p.id) order by r.created_at), '[]')
            from public.guild_requests r join public.profiles p on p.id = r.user_id where r.guild_id = g.id)
      else '[]'::jsonb end)
  from public.guild_members m join public.guilds g on g.id = m.guild_id where m.user_id = auth.uid() $$;

create function public.open_guilds() returns table(id bigint, name text, cnt int, requested boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, (select count(*)::int from public.guild_members m where m.guild_id = g.id) as c,
    exists(select 1 from public.guild_requests r where r.guild_id = g.id and r.user_id = auth.uid())
  from public.guilds g
  where (select count(*) from public.guild_members m where m.guild_id = g.id) < 30
  order by c desc, g.id limit 50 $$;

-- ===== อันดับ (ไม่นับ Admin / กิลด์ที่ Admin สร้าง) ส่งแถวของตัวเองมาด้วยเสมอ =====
create function public.rank_players(lim int)
returns table(pos bigint, name text, pts int, grade text, gidx int, me boolean)
language sql stable security definer set search_path = public as $$
  with r as (
    select p.id, p.username, p.pts, row_number() over (order by p.pts desc, p.created_at, p.id) as pos
    from public.profiles p where not exists(select 1 from public.admin_accounts a where a.user_id = p.id))
  select r.pos, r.username, r.pts, (public.grade_of(r.pts)).name,
         (select count(*)::int - 1 from public.grades g where g.min_pts <= r.pts), r.id = auth.uid()
  from r where r.pos <= lim or r.id = auth.uid() order by r.pos $$;

create function public.rank_guilds(lim int)
returns table(pos bigint, name text, cnt int, pts bigint, mine boolean)
language sql stable security definer set search_path = public as $$
  with g as (
    select gu.id, gu.name, count(*)::int as cnt,
           coalesce(sum(case when a.user_id is null then p.pts else 0 end), 0) as pts
    from public.guilds gu join public.guild_members m on m.guild_id = gu.id join public.profiles p on p.id = m.user_id
    left join public.admin_accounts a on a.user_id = p.id where not gu.by_admin group by gu.id, gu.name),
  r as (select g.*, row_number() over (order by g.pts desc, g.id) as pos from g)
  select r.pos, r.name, r.cnt, r.pts::bigint, r.id = (select guild_id from public.guild_members where user_id = auth.uid())
  from r where r.pos <= lim or r.id = (select guild_id from public.guild_members where user_id = auth.uid()) order by r.pos $$;

-- ===== รีเซ็ตพ้อยท์ทุกคนเป็น 0 (ทุก 1 ม.ค. 05:00 เวลาไทย) เกรดจึงเริ่มใหม่ด้วย =====
create or replace function public.reset_season() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.point_log(user_id, delta, reason) select id, -pts, 'รีเซ็ตพ้อยท์ประจำปี' from public.profiles where pts > 0;
  update public.profiles set pts = 0 where pts > 0;
end $$;
revoke all on function public.reset_season() from public, anon, authenticated;

-- ตั้งเวลาอัตโนมัติ: 22:00 UTC วันที่ 31 ธ.ค. = 05:00 วันที่ 1 ม.ค. เวลาไทย
-- ถ้า pg_cron ยังไม่เปิด ให้ไปที่ Database > Extensions เปิด pg_cron แล้วรันบล็อกนี้ซ้ำ
do $$ begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('season-reset', '0 22 31 12 *', 'select public.reset_season()');
exception when others then
  raise notice 'ยังตั้งเวลารีเซ็ตไม่ได้: เปิด pg_cron ที่ Database > Extensions แล้วรันบล็อกนี้ซ้ำ';
end $$;

-- ===== ความปลอดภัย =====
alter table public.guilds enable row level security;
alter table public.guild_members enable row level security;
alter table public.guild_requests enable row level security;
revoke all on function public.create_guild(text), public.join_guild_code(text), public.request_join(bigint),
  public.cancel_request(bigint), public.approve_request(uuid), public.reject_request(uuid),
  public.set_deputy(uuid, boolean), public.transfer_leader(uuid), public.leave_guild(), public.my_guild(),
  public.open_guilds(), public.rank_players(int), public.rank_guilds(int) from public, anon;
grant execute on function public.create_guild(text), public.join_guild_code(text), public.request_join(bigint),
  public.cancel_request(bigint), public.approve_request(uuid), public.reject_request(uuid),
  public.set_deputy(uuid, boolean), public.transfer_leader(uuid), public.leave_guild(), public.my_guild(),
  public.open_guilds(), public.rank_players(int), public.rank_guilds(int) to authenticated;
  
