-- A4: view-urile de scor pentru clasament și admin (PLAN.md, „Scorul din clasament”).
-- Scor clip    = 0.4 V + 0.3 E + 0.3 R
-- Scor reclamă = 0.6 V + 0.4 R
-- V = 0.6 * v_festival / max v_festival + 0.4 * v_acasa / max v_acasa  (un grup fără voturi dă 0)
-- R = (vizionări >= 3 s + 1) / (afișări + 2)
-- security_invoker: view-ul respectă RLS-ul tabelelor, deci publicul vede doar clipurile aprobate, `ready`, neascunse.
-- Idempotent: se poate rula de mai multe ori.

create or replace view clip_scores with (security_invoker = true) as
with v as (
  select item_id,
         count(*) filter (where is_festival) as votes_festival,
         count(*) filter (where not is_festival) as votes_home
  from votes where item_type = 'clip' group by item_id
), w as (
  select item_id, count(*) as views, count(*) filter (where hooked) as hooked_views
  from feed_views where item_type = 'clip' group by item_id
), base as (
  select c.id, c.handle, c.zone, c.proxy_url, c.thumb_url, c.pinned, c.approved, c.hidden, c.status, c.is_test,
         coalesce(c.e_score, 0)::float8 as e,
         coalesce(v.votes_festival, 0) as votes_festival,
         coalesce(v.votes_home, 0) as votes_home,
         coalesce(w.views, 0) as views,
         coalesce(w.hooked_views, 0) as hooked_views
  from clips c
  left join v on v.item_id = c.id
  left join w on w.item_id = c.id
), m as (
  select max(votes_festival) as mf, max(votes_home) as mh from base
), s as (
  select b.*,
         0.6 * case when m.mf > 0 then b.votes_festival::float8 / m.mf else 0 end
       + 0.4 * case when m.mh > 0 then b.votes_home::float8 / m.mh else 0 end as v,
         (b.hooked_views + 1)::float8 / (b.views + 2) as r
  from base b cross join m
)
select id, handle, zone, proxy_url, thumb_url, pinned, approved, hidden, status, is_test,
       votes_festival, votes_home, views, hooked_views,
       v, e, r, 0.4 * v + 0.3 * e + 0.3 * r as scor
from s;

create or replace view ad_scores with (security_invoker = true) as
with v as (
  select item_id,
         count(*) filter (where is_festival) as votes_festival,
         count(*) filter (where not is_festival) as votes_home
  from votes where item_type = 'ad' group by item_id
), w as (
  select item_id, count(*) as views, count(*) filter (where hooked) as hooked_views
  from feed_views where item_type = 'ad' group by item_id
), base as (
  select a.id, a.job_id, a.variant, a.hook_emotion, a.file_url, a.thumb_url,
         coalesce(a.is_test, false) as is_test,
         coalesce(v.votes_festival, 0) as votes_festival,
         coalesce(v.votes_home, 0) as votes_home,
         coalesce(w.views, 0) as views,
         coalesce(w.hooked_views, 0) as hooked_views
  from ads a
  left join v on v.item_id = a.id
  left join w on w.item_id = a.id
), m as (
  select max(votes_festival) as mf, max(votes_home) as mh from base
), s as (
  select b.*,
         0.6 * case when m.mf > 0 then b.votes_festival::float8 / m.mf else 0 end
       + 0.4 * case when m.mh > 0 then b.votes_home::float8 / m.mh else 0 end as v,
         (b.hooked_views + 1)::float8 / (b.views + 2) as r
  from base b cross join m
)
select id, job_id, variant, hook_emotion, file_url, thumb_url, is_test,
       votes_festival, votes_home, views, hooked_views,
       v, r, 0.6 * v + 0.4 * r as scor
from s;

grant select on clip_scores, ad_scores to anon, authenticated;

notify pgrst, 'reload schema';
