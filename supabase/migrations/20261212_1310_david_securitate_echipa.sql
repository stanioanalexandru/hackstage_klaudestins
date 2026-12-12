-- Securitate: doar conturile din `staff` sunt echipa (admin + studio).
-- Înainte, orice cont logat era tratat ca echipă, iar înregistrarea în Supabase e deschisă:
-- oricine își putea face cont și putea aproba clipuri, vedea clipurile neaprobate sau crea job-uri.
-- Nu schimbă niciun câmp din contract. Idempotent.

create table if not exists staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz default now()
);
alter table staff enable row level security;
-- fără politici: aplicația nu poate citi sau scrie `staff`; se administrează din SQL editor

create or replace function is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.staff s where s.user_id = auth.uid());
$$;
revoke all on function is_staff() from public;
grant execute on function is_staff() to anon, authenticated;

drop policy if exists clips_staff_select on clips;
create policy clips_staff_select on clips for select to authenticated using (is_staff());
drop policy if exists clips_staff_update on clips;
create policy clips_staff_update on clips for update to authenticated using (is_staff()) with check (is_staff());

drop policy if exists songs_staff_insert on songs;
create policy songs_staff_insert on songs for insert to authenticated with check (is_staff());
drop policy if exists songs_staff_update on songs;
create policy songs_staff_update on songs for update to authenticated using (is_staff()) with check (is_staff());

drop policy if exists jobs_staff_select on jobs;
create policy jobs_staff_select on jobs for select to authenticated using (is_staff());
drop policy if exists jobs_staff_insert on jobs;
create policy jobs_staff_insert on jobs for insert to authenticated with check (is_staff());

-- Cont nou în echipă (după ce e creat în Authentication → Users):
--   insert into staff (user_id) select id from auth.users where email = '<email>' on conflict do nothing;
