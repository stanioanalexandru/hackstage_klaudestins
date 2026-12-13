-- Acces pentru juriu fără cod: butonul „Jury” din aplicația publică cere contul de juriu prin jury_login()
-- și se loghează cu el. Parola NU e în git: rândul se pune din afara repo-ului, cu cheia secretă.
-- Închiderea accesului după jurizare: delete from jury_access;  (și dezactivezi contul juriu@pulse-demo.ro)
create table if not exists jury_access (
  id int primary key default 1 check (id = 1),
  email text not null,
  password text not null,
  created_at timestamptz default now()
);
alter table jury_access enable row level security;
-- fără politici: tabelul nu se citește direct, doar prin funcția de mai jos

create or replace function jury_login()
returns table (email text, password text)
language sql
stable
security definer
set search_path = public
as $$
  select j.email, j.password from public.jury_access j where j.id = 1;
$$;
revoke all on function jury_login() from public;
grant execute on function jury_login() to anon, authenticated;
