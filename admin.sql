-- Vanguard admin.sql: เครื่องมือ Admin (รันหลัง chat.sql) ทุกฟังก์ชันเช็ก is_admin() ฝั่งเซิร์ฟเวอร์

create function public.admin_player(uname text) returns table(username text, pts int, grade text, muted boolean, adm boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  select p.username, p.pts, (public.grade_of(p.pts)).name,
         coalesce((select m.until > now() from public.chat_mutes m where m.user_id = p.id), false),
         exists(select 1 from public.admin_accounts a where a.user_id = p.id)
  from public.profiles p where lower(p.username) = lower(trim(uname));
end $$;

-- เพิ่ม/หักพ้อยท์ (ใส่ค่าลบเพื่อหัก) บันทึกลงประวัติพ้อยท์ของผู้เล่นด้วย
create function public.admin_adjust_pts(uname text, delta int, why text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if delta = 0 or abs(delta) > 100000 then raise exception 'bad amount'; end if;
  select id into u from public.profiles where lower(username) = lower(trim(uname));
  if u is null then raise exception 'player not found'; end if;
  perform public.add_pts(u, delta, 'Admin: ' || left(coalesce(nullif(trim(why), ''), 'ปรับพ้อยท์'), 60));
end $$;

create function public.admin_unmute(uname text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.chat_mutes where user_id = (select id from public.profiles where lower(username) = lower(trim(uname)));
end $$;

create function public.admin_open_quests() returns table(id bigint, title text, by_name text, pts int, kind text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  select q.id, q.title, c.username, q.pts, q.kind
  from public.quests q join public.profiles c on c.id = q.creator
  where q.paid_to is null order by q.id desc limit 100;
end $$;

create function public.admin_delete_quest(q bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.quests where id = q and paid_to is null;
end $$;

revoke all on function public.admin_player(text), public.admin_adjust_pts(text,int,text), public.admin_unmute(text),
  public.admin_open_quests(), public.admin_delete_quest(bigint) from public, anon;
grant execute on function public.admin_player(text), public.admin_adjust_pts(text,int,text), public.admin_unmute(text),
  public.admin_open_quests(), public.admin_delete_quest(bigint) to authenticated;

