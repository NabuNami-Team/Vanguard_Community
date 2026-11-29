-- Vanguard setup v2 ชุดที่ 1: บัญชี + ระบบเควส (วางใน Supabase > SQL Editor)
-- ลำดับ: 1) รัน admin-setup.sql ก่อน  2) รันไฟล์นี้
-- ถ้าเคยรัน setup.sql รุ่นเก่า ให้เอา -- หน้า 2 บรรทัดข้างล่างออกแล้วรันครั้งเดียว (ข้อมูลเก่าจะหาย)
-- drop table if exists public.user_quests, public.quests, public.profiles cascade;
-- drop function if exists public.my_quests(), public.progress_quest(int), public.claim_quest(int);

-- ===== เกรด (แก้ตัวเลขที่ตารางนี้ได้เลย ไม่ต้องแก้โค้ด) =====
create table public.grades (min_pts int primary key, name text not null, quota int not null, loss numeric not null);
insert into public.grades values
  (0,'เริ่มต้น',250,2.5),(1500,'เกรด 1',300,2.5),(3000,'เกรด 2',900,2.5),
  (5000,'เกรด 3',1500,5),(10000,'เกรด 4',3000,5),(50000,'Champion',4500,7.5);
alter table public.grades enable row level security;
create policy "read grades" on public.grades for select using (true);

-- ===== ผู้เล่น =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  pts int not null default 0 check (pts >= 0),
  created_at timestamptz not null default now());
create unique index profiles_username_key on public.profiles (lower(username));
create index profiles_pts_idx on public.profiles (pts desc);
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for select using (id = auth.uid());

create table public.point_log (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta int not null, reason text not null, at timestamptz not null default now());
create index on public.point_log (user_id, at desc);
alter table public.point_log enable row level security;
create policy "own log" on public.point_log for select using (user_id = auth.uid());

-- ===== เควส =====
create table public.quests (
  id bigserial primary key,
  creator uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  description text not null default '' check (char_length(description) <= 120),
  pts int not null check (pts > 0),
  fmt text not null check (fmt in ('D','V_NEW','G','V_OLD')),
  kind text not null default 'normal' check (kind in ('normal','special','secret')),
  day_key text not null,
  paid_to uuid references public.profiles(id),
  created_at timestamptz not null default now());
create index on public.quests (created_at desc);
create table public.quest_accepts (
  quest_id bigint not null references public.quests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (quest_id, user_id),
  unique (user_id));                       -- รับได้ทีละ 1 เควส
create table public.quota_spent (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day_key text not null, spent int not null default 0,
  primary key (user_id, day_key));
alter table public.quests enable row level security;        -- ไม่มี policy = เข้าถึงผ่านฟังก์ชันด้านล่างเท่านั้น
alter table public.quest_accepts enable row level security;
alter table public.quota_spent enable row level security;

-- ===== ฟังก์ชันพื้นฐาน =====
create or replace function public.bkk_day() returns text language sql stable as $$
  select to_char((now() at time zone 'Asia/Bangkok') - interval '5 hours', 'YYYY-MM-DD') $$;   -- รีเซ็ตตี 5

create or replace function public.grade_of(p int) returns public.grades language sql stable as $$
  select g from public.grades g where g.min_pts <= p order by g.min_pts desc limit 1 $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, username) values (new.id, new.raw_user_meta_data->>'username');
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.username_taken(u text) returns boolean
language sql security definer set search_path = public as $$
  select exists(select 1 from public.profiles where lower(username) = lower(u)) $$;

create or replace function public.email_for_username(u text) returns text
language sql security definer set search_path = public, auth as $$
  select au.email from public.profiles p join auth.users au on au.id = p.id
  where lower(p.username) = lower(u) limit 1 $$;

-- เพิ่ม/ลดพ้อยท์ + บันทึกประวัติ (เรียกได้เฉพาะจากฟังก์ชันอื่นในเซิร์ฟเวอร์)
create or replace function public.add_pts(u uuid, d int, why text) returns void
language sql security definer set search_path = public as $$
  update public.profiles set pts = greatest(0, pts + d) where id = u;
  insert into public.point_log(user_id, delta, reason) values (u, d, why) $$;
revoke all on function public.add_pts(uuid,int,text) from public, anon, authenticated;

-- ===== สถานะของฉัน (ใช้แสดงแถบบนและโควตา) =====
create or replace function public.my_status() returns table(
  username text, pts int, grade text, gidx int, cur_min int, next_pts int,
  quota int, quota_left int, loss numeric, adm boolean)
language sql stable security definer set search_path = public as $$
  select p.username, p.pts, g.name,
    (select count(*)::int - 1 from public.grades x where x.min_pts <= p.pts),
    g.min_pts,
    (select min(x.min_pts) from public.grades x where x.min_pts > p.pts),
    g.quota,
    greatest(0, g.quota - coalesce((select s.spent from public.quota_spent s
      where s.user_id = p.id and s.day_key = public.bkk_day()), 0)),
    g.loss,
    public.is_admin()
  from public.profiles p, lateral public.grade_of(p.pts) g
  where p.id = auth.uid() $$;

-- ===== ระบบเควส =====
create or replace function public.create_quest(t text, d text, p int, f text, k text) returns bigint
language plpgsql security definer set search_path = public as $$
declare lim int; used int; qid bigint;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if not public.is_admin() then                      -- Admin ตั้งกี่พ้อยท์ก็ได้
    select g.quota into lim from public.profiles pr, lateral public.grade_of(pr.pts) g where pr.id = auth.uid();
    select s.spent into used from public.quota_spent s where s.user_id = auth.uid() and s.day_key = public.bkk_day();
    if coalesce(used, 0) + p > lim then raise exception 'quota exceeded'; end if;
    insert into public.quota_spent(user_id, day_key, spent) values (auth.uid(), public.bkk_day(), p)
      on conflict (user_id, day_key) do update set spent = public.quota_spent.spent + p;
  end if;
  insert into public.quests(creator, title, description, pts, fmt, kind, day_key)
    values (auth.uid(), t, d, p, f, k, public.bkk_day()) returning id into qid;
  return qid;
end $$;

create or replace function public.accept_quest(q bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if not exists(select 1 from public.quests where id = q and paid_to is null and creator <> auth.uid())
    then raise exception 'cannot accept this quest'; end if;
  insert into public.quest_accepts(quest_id, user_id) values (q, auth.uid());   -- ซ้ำ = มีเควสที่รับอยู่แล้ว
end $$;

create or replace function public.cancel_accept(q bigint) returns void
language sql security definer set search_path = public as $$
  delete from public.quest_accepts where quest_id = q and user_id = auth.uid() $$;

-- ผู้สร้างพิมพ์ชื่อผู้ทำสำเร็จ แล้วกดยืนยัน -> พ้อยท์ไปที่ผู้ทำ (จ่ายได้ครั้งเดียว)
create or replace function public.pay_quest(q bigint, uname text) returns void
language plpgsql security definer set search_path = public as $$
declare qq public.quests; w uuid;
begin
  select * into qq from public.quests where id = q and creator = auth.uid() and paid_to is null for update;
  if not found then raise exception 'not your open quest'; end if;
  select p.id into w from public.profiles p join public.quest_accepts a on a.user_id = p.id
    where a.quest_id = q and lower(p.username) = lower(uname);
  if w is null then raise exception 'that player has not accepted'; end if;
  update public.quests set paid_to = w where id = q;
  delete from public.quest_accepts where quest_id = q;
  perform public.add_pts(w, qq.pts, 'เควส: ' || qq.title);
end $$;

create or replace function public.delete_quest(q bigint) returns void
language plpgsql security definer set search_path = public as $$
declare qq public.quests;
begin
  select * into qq from public.quests where id = q and creator = auth.uid() and paid_to is null;
  if not found then raise exception 'not your open quest'; end if;
  delete from public.quests where id = q;
  if qq.day_key = public.bkk_day() and not public.is_admin() then   -- ลบวันเดียวกัน = คืนโควตา
    update public.quota_spent set spent = greatest(0, spent - qq.pts)
      where user_id = auth.uid() and day_key = qq.day_key;
  end if;
end $$;

-- กระดานเควส (เควสลับซ่อนชื่อ/รายละเอียดจากคนที่ยังไม่ได้รับ)
create or replace function public.board() returns table(
  id bigint, title text, description text, pts int, fmt text, kind text,
  by_name text, mine boolean, accepted boolean, paid_to text, accepters text[])
language sql stable security definer set search_path = public as $$
  select q.id,
    case when q.kind = 'secret' and q.creator <> auth.uid() and not a.acc then 'เควสลับ ???' else q.title end,
    case when q.kind = 'secret' and q.creator <> auth.uid() and not a.acc then '' else q.description end,
    q.pts, q.fmt, q.kind, c.username, q.creator = auth.uid(), a.acc, pp.username,
    case when q.creator = auth.uid()
      then array(select p.username from public.quest_accepts z join public.profiles p on p.id = z.user_id where z.quest_id = q.id)
      else '{}'::text[] end
  from public.quests q
  join public.profiles c on c.id = q.creator
  left join public.profiles pp on pp.id = q.paid_to
  cross join lateral (select exists(select 1 from public.quest_accepts z where z.quest_id = q.id and z.user_id = auth.uid()) as acc) a
  where q.paid_to is null or q.creator = auth.uid() or q.paid_to = auth.uid()
  order by q.id desc limit 200 $$;

-- ===== สิทธิ์เรียกใช้ =====
revoke all on function public.create_quest(text,text,int,text,text), public.accept_quest(bigint),
  public.cancel_accept(bigint), public.pay_quest(bigint,text), public.delete_quest(bigint),
  public.board(), public.my_status() from public, anon;
grant execute on function public.create_quest(text,text,int,text,text), public.accept_quest(bigint),
  public.cancel_accept(bigint), public.pay_quest(bigint,text), public.delete_quest(bigint),
  public.board(), public.my_status() to authenticated;
grant execute on function public.username_taken(text), public.email_for_username(text) to anon, authenticated;
  
