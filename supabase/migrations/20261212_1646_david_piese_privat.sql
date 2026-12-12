-- Bucket privat pentru piesele artiștilor: fără nicio politică, deci îl citește și scrie doar worker-ul (cheia secretă).
-- `media` e public și nu e potrivit pentru melodii cu drepturi de autor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('piese', 'piese', false, 52428800, '{audio/*}')
on conflict (id) do update set public = false;
