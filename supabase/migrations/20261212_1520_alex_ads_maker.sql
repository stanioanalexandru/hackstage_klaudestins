-- Ads maker pentru echipă (/admin/ads): echipa urcă un lot de filmări, poarta de calitate din analiza/
-- respinge ce e neclar, negru, ars sau zguduit, iar montajul face reclamele doar din momentele bune.
-- Doar adaugă (coloane, tabel, politici); nu șterge nimic. Idempotent.

-- Rezultatul porții de calitate, scris de analiza/worker.py:
-- {"ok": bool, "reasons": [{"code", "s", "of"}], "warnings": [...], "usable_s": int, "of_s": int,
--  "sec": {"motion": [...], "sound": [...], "rise": [...], "image": [...], "usable": [...]}}  (numere pe secundă, 0-1)
-- null = clip analizat înainte de poartă (tratat ca bun).
alter table clips add column if not exists quality jsonb;

-- Un lot = filmările urcate o dată din /admin/ads, cu piesa pe care se face reclama.
create table if not exists batches (
  id uuid primary key default gen_random_uuid(),
  song_id uuid references songs(id),
  zone text check (zone in ('main_stage','cafenea','distractie','plaja','camping')),
  -- uploading: echipa încă urcă; analyzing: urcat tot, analiza lucrează;
  -- queued: job creat pentru montaj (starea mai departe e în jobs); failed: prea puține momente bune
  status text not null default 'uploading' check (status in ('uploading','analyzing','queued','failed')),
  error text,
  is_test boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);

alter table clips add column if not exists batch_id uuid references batches(id) on delete set null;
alter table jobs add column if not exists batch_id uuid references batches(id) on delete set null;
-- deciziile judecătorului AI pentru un lot (ce a ales și de ce), scrise de montaj și arătate în /admin/ads
alter table jobs add column if not exists plan jsonb;
-- un singur job pe lot, chiar dacă două tururi ale worker-ului îl termină deodată
create unique index if not exists jobs_batch_once on jobs(batch_id) where batch_id is not null;
create index if not exists clips_batch on clips(batch_id) where batch_id is not null;

alter table batches enable row level security;
drop policy if exists batches_staff_select on batches;
create policy batches_staff_select on batches for select to authenticated using (is_staff());
drop policy if exists batches_staff_insert on batches;
create policy batches_staff_insert on batches for insert to authenticated with check (is_staff());
drop policy if exists batches_staff_update on batches;
create policy batches_staff_update on batches for update to authenticated using (is_staff()) with check (is_staff());

-- Echipa creează rânduri în clips direct (fără cod de festival): filmările festivalului, source = camera.
drop policy if exists clips_staff_insert on clips;
create policy clips_staff_insert on clips for insert to authenticated with check (is_staff());
