-- M8: limite pe cod si pe IP pentru cast_vote. Semnatura si semantica returnului raman la fel
-- (true = vot acceptat, false = deja votat sau limita atinsa). Turnstile nu e inclus aici.

create table if not exists vote_attempts (
  id bigserial primary key,
  item_id uuid,
  item_type text,
  ip text,
  code text,
  is_festival boolean,
  created_at timestamptz default now()
);
alter table vote_attempts enable row level security;  -- fara politici: doar cast_vote (security definer) scrie
create index if not exists vote_attempts_item_ip_idx on vote_attempts (item_id, ip, created_at);
create index if not exists vote_attempts_item_code_idx on vote_attempts (item_id, code, created_at);

create or replace function cast_vote(item_id uuid, item_type text, device_id text, code text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  max_per_code_item constant int := 30;   -- vot de festival: max voturi acceptate per cod per video (juriul poate folosi un QR comun)
  max_per_ip_item   constant int := 30;   -- vot de acasa: max voturi per IP per video pe ora (Wi-Fi comun in sala)
  max_per_ip_total  constant int := 200;  -- vot de acasa: max voturi per IP pe ora, pe toate videoclipurile
  festival boolean;
  norm_code text;
  client_ip text;
  n int;
  cnt int;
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

  begin
    client_ip := nullif(trim(split_part(
      (current_setting('request.headers', true)::json)->>'x-forwarded-for', ',', 1)), '');
  exception when others then
    client_ip := null;
  end;
  client_ip := coalesce(client_ip, 'necunoscut');

  norm_code := case when cast_vote.code is null then null else upper(trim(cast_vote.code)) end;
  festival := norm_code is not null and exists (
    select 1 from public.codes c where c.code = norm_code
  );

  -- serializeaza voturile concurente pe aceeasi cheie, ca limita sa nu fie depasita in paralel
  perform pg_advisory_xact_lock(hashtext(case when festival then 'c:' || norm_code else 'i:' || client_ip end));

  if festival then
    select count(*) into cnt from public.vote_attempts a
      where a.item_id = cast_vote.item_id and a.code = norm_code and a.is_festival;
    if cnt >= max_per_code_item then
      return false;
    end if;
  else
    select count(*) into cnt from public.vote_attempts a
      where a.item_id = cast_vote.item_id and a.ip = client_ip and not a.is_festival
        and a.created_at > now() - interval '1 hour';
    if cnt >= max_per_ip_item then
      return false;
    end if;
    select count(*) into cnt from public.vote_attempts a
      where a.ip = client_ip and not a.is_festival
        and a.created_at > now() - interval '1 hour';
    if cnt >= max_per_ip_total then
      return false;
    end if;
  end if;

  insert into public.votes (item_id, item_type, device_id, is_festival)
  values (cast_vote.item_id, cast_vote.item_type, cast_vote.device_id, festival)
  on conflict on constraint votes_item_device_key do nothing;
  get diagnostics n = row_count;

  if n > 0 then
    insert into public.vote_attempts (item_id, item_type, ip, code, is_festival)
    values (cast_vote.item_id, cast_vote.item_type, client_ip,
            case when festival then norm_code end, festival);
  end if;
  return n > 0;
end;
$$;

revoke all on function cast_vote(uuid, text, text, text) from public;
grant execute on function cast_vote(uuid, text, text, text) to anon, authenticated;
