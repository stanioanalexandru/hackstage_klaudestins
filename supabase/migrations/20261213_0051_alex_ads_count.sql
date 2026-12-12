-- Câte reclame cere omul (Studio, Ads maker): 1–3 pe job, variantele A, B, C în ordine. Implicit 3, ca înainte.
-- Studio face mai multe job-uri când se cer peste 3. Nu șterge și nu schimbă nimic existent.
alter table jobs add column if not exists ads_count smallint not null default 3 check (ads_count between 1 and 3);
alter table batches add column if not exists ads_count smallint not null default 3 check (ads_count between 1 and 3);
