-- Vanguard: ระบบ Battle (รันหลัง setup.sql) วางใน Supabase > SQL Editor แล้ว Run
-- รันซ้ำได้ ไม่ลบข้อมูลอื่น (ลบเฉพาะตาราง battles เดิม)
-- กติกา: ผู้สร้างสร้างรหัส -> อีกฝ่ายสแกน -> ทั้งสองกดผู้ชนะ
--   ถ้าตรงกัน ผู้แพ้เสียพ้อยท์ตาม % ของเกรดตัวเอง (ตาราง grades คอลัมน์ loss)
--   ถ้าไม่ตรงกัน ยกเลิก ไม่มีใครได้หรือเสียพ้อยท์ / Admin เข้าร่วมไม่ได้

drop table if exists public.battles cascade;
create table public.battles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  creator uuid not null references public.profiles(id) on delete cascade,
  opponent uuid references public.profiles(id) on delete cascade,
  creator_pick uuid, opponent_pick uuid,            -- ผู้ชนะตามที่แต่ละฝ่ายกด
  status text not null default 'wait' check (status in ('wait','fight','done','void')),
  loser uuid, lost int,
  created_at timestamptz not null default now(), finished_at timestamptz
);
create index on public.battles (creator, created_at desc);
create index on public.battles (opponent, created_at desc);
alter table public.battles enable row level security;   -- ไม่มี policy = เข้าถึงผ่านฟังก์ชันเท่านั้น

-- สร้างรหัส Battle
create or replace function public.create_battle() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if public.is_admin() then raise exception 'admin cannot battle'; end if;
  update public.battles set status = 'void' where status in ('wait','fight') and created_at < now() - interval '2 hours';
  update public.battles set status = 'void' where creator = auth.uid() and status = 'wait';
  if exists(select 1 from public.battles where status = 'fight' and (creator = auth.uid() or opponent = auth.uid()))
    then raise exception 'already in battle'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.battles(code, creator) values (c, auth.uid());
  return c;
end $$;

create or replace function public.cancel_battle() returns void
language sql security definer set search_path = public as $$
  update public.battles set status = 'void' where creator = auth.uid() and status = 'wait' $$;

-- สแกน/กรอกรหัสเพื่อเข้าร่วม
create or replace function public.join_battle(c text) returns void
language plpgsql security definer set search_path = public as $$
declare b public.battles;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if public.is_admin() then raise exception 'admin cannot battle'; end if;
  update public.battles set status = 'void' where status in ('wait','fight') and created_at < now() - interval '2 hours';
  if exists(select 1 from public.battles where status = 'fight' and (creator = auth.uid() or opponent = auth.uid()))
    then raise exception 'already in battle'; end if;
  select * into b from public.battles where code = upper(trim(c)) and status = 'wait' for update;
  if not found or b.creator = auth.uid() then raise exception 'battle not found'; end if;
  update public.battles set status = 'void' where creator = auth.uid() and status = 'wait';
  update public.battles set opponent = auth.uid(), status = 'fight' where id = b.id;
end $$;

-- กดผล: i_won = true (ฉันชนะ) / false (อีกฝ่ายชนะ)
create or replace function public.report_battle(i_won boolean) returns void
language plpgsql security definer set search_path = public as $$
declare b public.battles; w uuid; l uuid; lp int;
begin
  select * into b from public.battles
    where status = 'fight' and (creator = auth.uid() or opponent = auth.uid())
    order by created_at desc limit 1 for update;
  if not found then raise exception 'battle not found'; end if;
  w := case when i_won then auth.uid() when b.creator = auth.uid() then b.opponent else b.creator end;
  if b.creator = auth.uid() then
    if b.creator_pick is not null then raise exception 'already reported'; end if;
    update public.battles set creator_pick = w where id = b.id; b.creator_pick := w;
  else
    if b.opponent_pick is not null then raise exception 'already reported'; end if;
    update public.battles set opponent_pick = w where id = b.id; b.opponent_pick := w;
  end if;
  if b.creator_pick is null or b.opponent_pick is null then return; end if;   -- รออีกฝ่าย
  if b.creator_pick <> b.opponent_pick then                                  -- ผลไม่ตรงกัน = ยกเลิก
    update public.battles set status = 'void', finished_at = now() where id = b.id; return;
  end if;
  l := case when b.creator_pick = b.creator then b.opponent else b.creator end;
  select floor(p.pts * (public.grade_of(p.pts)).loss / 100)::int into lp from public.profiles p where p.id = l;
  update public.battles set status = 'done', loser = l, lost = lp, finished_at = now() where id = b.id;
  if lp > 0 then perform public.add_pts(l, -lp, 'Battle: แพ้'); end if;
end $$;

-- Battle ล่าสุดของฉัน (หน้าเว็บเช็กทุก 3 วินาที)
create or replace function public.my_battle() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('code', b.code, 'status', b.status, 'creator', c.username, 'opponent', o.username,
    'i_creator', b.creator = auth.uid(),
    'my_pick', case when (case when b.creator = auth.uid() then b.creator_pick else b.opponent_pick end) is null then null
                    when (case when b.creator = auth.uid() then b.creator_pick else b.opponent_pick end) = auth.uid() then 'me'
                    else 'opp' end,
    'result', case when b.status = 'done' then (case when b.loser = auth.uid() then 'lose' else 'win' end)
                   when b.status = 'void' then 'void' end,
    'lost', b.lost)
  from public.battles b join public.profiles c on c.id = b.creator left join public.profiles o on o.id = b.opponent
  where b.creator = auth.uid() or b.opponent = auth.uid()
  order by b.created_at desc limit 1 $$;

revoke all on function public.create_battle(), public.cancel_battle(), public.join_battle(text),
  public.report_battle(boolean), public.my_battle() from public, anon;
grant execute on function public.create_battle(), public.cancel_battle(), public.join_battle(text),
  public.report_battle(boolean), public.my_battle() to authenticated;
      
