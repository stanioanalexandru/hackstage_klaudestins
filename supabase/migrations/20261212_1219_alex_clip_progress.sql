-- Ecranul de după upload din /urca: cine are id-ul clipului (îl primește de la register_clip)
-- vede doar starea analizei, scorul și momentele clipului lui, chiar dacă nu e încă aprobat.
-- Nu expune fișierul, codul, handle-ul sau alte clipuri. Idempotent.

create or replace function clip_progress(clip_id uuid)
returns table (status text, e_score real, moments jsonb, approved boolean)
language sql
stable
security definer
set search_path = public
as $$
  select c.status, c.e_score, c.moments, c.approved
  from public.clips c
  where c.id = clip_progress.clip_id;
$$;

revoke all on function clip_progress(uuid) from public;
grant execute on function clip_progress(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
