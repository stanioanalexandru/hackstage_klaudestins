-- M2: schema initiala PULSE. Campurile si valorile fixe urmeaza PLAN.md, "Contractul de date".
-- Idempotent: se poate rula de mai multe ori.

-- ===== Tabele =====
create table if not exists codes (
  code text primary key,
  created_at timestamptz default now()
);

create table if not exists songs (
  id uuid primary key default gen_random_uuid(),
  title text,
  artist text,
  file_name text,
  chorus_s real,
  bpm real
);

create table if not exists clips (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'telefon' check (source in ('telefon','camera')),
  code text null references codes(code),
  handle text,
  zone text check (zone in ('main_stage','cafenea','distractie','plaja','camping')),
  consent boolean not null default false,
  raw_path text,
  proxy_url text,
  thumb_url text,
  duration_s real,
  e_score real,
  moments jsonb not null default '[]',
  song_id uuid null references songs(id),
  song_offset_s real,
  status text not null default 'uploaded' check (status in ('uploaded','processing','ready','failed')),
  approved boolean not null default false,
  hidden boolean not null default false,
  pinned boolean not null default false,
  is_test boolean not null default false,
  created_at timestamptz default now()
);

create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  song_id uuid references songs(id),
  hook_clip_id uuid null references clips(id),
  status text default 'queued' check (status in ('queued','running','done','failed')),
  error text,
  created_at timestamptz default now()
);

create table if not exists ads (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references jobs(id),
  variant text check (variant in ('A','B','C')),
  hook_emotion text,
  clip_ids uuid[],
  file_url text,
  thumb_url text,
  is_test boolean default false,
  created_at timestamptz default now()
);

create table if not exists votes (
  item_id uuid,
  item_type text check (item_type in ('clip','ad')),
  device_id text,
  is_festival boolean,
  created_at timestamptz default now(),
  constraint votes_item_device_key unique (item_id, item_type, device_id)
);

create table if not exists feed_views (
  id bigserial primary key,
  item_id uuid,
  item_type text check (item_type in ('clip','ad')),
  device_id text,
  watch_ms int,
  hooked boolean,
  created_at timestamptz default now()
);

create index if not exists clips_status_idx on clips (status);
create index if not exists votes_item_id_idx on votes (item_id);

-- ===== RLS =====
alter table codes enable row level security;
alter table clips enable row level security;
alter table songs enable row level security;
alter table jobs enable row level security;
alter table ads enable row level security;
alter table votes enable row level security;
alter table feed_views enable row level security;

-- codes: fara politici (doar functiile security definer o citesc)

drop policy if exists clips_public_select on clips;
create policy clips_public_select on clips for select to anon, authenticated
  using (approved and not hidden and status = 'ready');
drop policy if exists clips_staff_select on clips;
create policy clips_staff_select on clips for select to authenticated using (true);
drop policy if exists clips_staff_update on clips;
create policy clips_staff_update on clips for update to authenticated using (true) with check (true);

drop policy if exists songs_public_select on songs;
create policy songs_public_select on songs for select to anon, authenticated using (true);
drop policy if exists songs_staff_insert on songs;
create policy songs_staff_insert on songs for insert to authenticated with check (true);
drop policy if exists songs_staff_update on songs;
create policy songs_staff_update on songs for update to authenticated using (true) with check (true);

drop policy if exists ads_public_select on ads;
create policy ads_public_select on ads for select to anon, authenticated using (true);

drop policy if exists jobs_staff_select on jobs;
create policy jobs_staff_select on jobs for select to authenticated using (true);
drop policy if exists jobs_staff_insert on jobs;
create policy jobs_staff_insert on jobs for insert to authenticated with check (true);

-- device_id e un id aleator, fara date personale; clasamentul citeste voturile
drop policy if exists votes_public_select on votes;
create policy votes_public_select on votes for select to anon, authenticated using (true);

drop policy if exists feed_views_select on feed_views;
create policy feed_views_select on feed_views for select to anon, authenticated using (true);
drop policy if exists feed_views_insert on feed_views;
create policy feed_views_insert on feed_views for insert to anon, authenticated with check (true);

-- ===== Functii =====
-- Parametrii au numele din contract; in corp coloanele se calificeaza cu numele functiei.
create or replace function register_clip(code text, raw_path text, zone text, handle text, consent boolean)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if register_clip.consent is not true then
    raise exception 'Consimtamantul este obligatoriu';
  end if;
  if register_clip.code is null or not exists (
    select 1 from public.codes c where c.code = upper(trim(register_clip.code))
  ) then
    raise exception 'Cod invalid';
  end if;
  insert into public.clips (source, code, raw_path, zone, handle, consent, status)
  values ('telefon', upper(trim(register_clip.code)), register_clip.raw_path,
          register_clip.zone, register_clip.handle, true, 'uploaded')
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function cast_vote(item_id uuid, item_type text, device_id text, code text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  festival boolean;
  n int;
begin
  if cast_vote.item_type is null or cast_vote.item_type not in ('clip','ad') then
    raise exception 'item_type invalid';
  end if;
  if cast_vote.item_id is null then
    raise exception 'item_id lipsa';
  end if;
  if cast_vote.device_id is null or trim(cast_vote.device_id) = '' then
    raise exception 'device_id lipsa';
  end if;
  festival := cast_vote.code is not null and exists (
    select 1 from public.codes c where c.code = upper(trim(cast_vote.code))
  );
  insert into public.votes (item_id, item_type, device_id, is_festival)
  values (cast_vote.item_id, cast_vote.item_type, cast_vote.device_id, festival)
  on conflict on constraint votes_item_device_key do nothing;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function register_clip(text, text, text, text, boolean) from public;
revoke all on function cast_vote(uuid, text, text, text) from public;
grant execute on function register_clip(text, text, text, text, boolean) to anon, authenticated;
grant execute on function cast_vote(uuid, text, text, text) to anon, authenticated;

-- ===== Storage =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('uploads', 'uploads', false, 52428800, '{video/*}'),
  ('media', 'media', true, null, null)
on conflict (id) do nothing;

drop policy if exists uploads_anon_insert on storage.objects;
create policy uploads_anon_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'uploads');
drop policy if exists media_public_select on storage.objects;
create policy media_public_select on storage.objects for select to anon, authenticated
  using (bucket_id = 'media');

-- ===== 50 de coduri (8 caractere, fara 0/O/1/I/l) =====
do $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
  i int;
begin
  while (select count(*) from public.codes) < 50 loop
    c := '';
    for i in 1..8 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    insert into public.codes (code) values (c) on conflict do nothing;
  end loop;
end;
$$;
