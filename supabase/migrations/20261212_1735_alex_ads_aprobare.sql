-- Ads maker: reclamele din loturile organizatorilor intră în feed doar după „Approve” în /admin/ads.
-- Filmările de cameră au oameni din public care nu și-au dat acordul; nu blurăm automat (ar însemna să detectăm fețe,
-- Art. 9.5), deci un om din echipă se uită la fiecare reclamă înainte să fie publică.
-- Doar adaugă: o coloană și politici. Nu șterge nimic.

alter table ads add column if not exists approved boolean not null default false;

-- reclamele care există deja rămân în feed (au fost făcute din clipuri aprobate manual în /admin)
update ads set approved = true where approved = false and job_id in (select id from jobs where batch_id is null);

-- publicul vede doar reclamele aprobate; echipa vede tot
drop policy if exists ads_public_select on ads;
create policy ads_public_select on ads for select to anon, authenticated using (approved or is_staff());

-- echipa aprobă sau respinge din /admin/ads
drop policy if exists ads_staff_update on ads;
create policy ads_staff_update on ads for update to authenticated using (is_staff()) with check (is_staff());
