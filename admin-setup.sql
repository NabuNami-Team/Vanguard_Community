-- Vanguard: บัญชี Admin (เก็บแยกจากผู้เล่น) วางใน Supabase > SQL Editor แล้ว Run
-- รหัสผ่านไม่ได้อยู่ในตารางนี้ Supabase Auth เก็บแบบเข้ารหัสให้อยู่แล้ว

create table if not exists public.admin_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);

-- เปิด RLS และไม่สร้าง policy = ผู้เล่นอ่าน/แก้ตารางนี้ตรงๆ ไม่ได้เลย
alter table public.admin_accounts enable row level security;

-- ตรวจว่าคนที่ล็อกอินอยู่เป็น Admin ไหม (ฝั่งเซิร์ฟเวอร์เป็นคนตัดสิน)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.admin_accounts where user_id = auth.uid()) $$;

create or replace function public.admin_name() returns text
language sql stable security definer set search_path = public as $$
  select display_name from public.admin_accounts where user_id = auth.uid() $$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_name() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_name() to authenticated;

-- วิธีตั้ง Admin คนแรก:
-- 1) สมัครบัญชีปกติในเว็บก่อน (ยืนยันอีเมลให้เรียบร้อย)
-- 2) เอาบรรทัดข้างล่างนี้ ลบ -- ข้างหน้าออก แก้อีเมลกับชื่อ แล้ว Run
-- insert into public.admin_accounts(user_id, display_name)
--   select id, 'Admin หลัก' from auth.users where email = 'อีเมลของคุณ@gmail.com';

-- ถอด Admin:
-- delete from public.admin_accounts where user_id = (select id from auth.users where email = 'อีเมล@gmail.com');

