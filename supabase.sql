-- Anime gemelle: schema per Supabase (incolla nel SQL Editor ed esegui).
-- La tabella non è leggibile dal client: tutto passa da tre funzioni.

create table if not exists public.entries (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  token_hash    bytea not null,
  bond_key      text  not null check (bond_key ~ '^[0-9a-f]{64}$'),
  -- i tuoi dati
  self_country  text  not null check (self_country ~ '^[A-Z]{2}$'),
  self_age      int   not null check (self_age between 13 and 110),
  self_zodiac   text  not null,
  self_moment   text,             -- null = non so
  self_signup   text check (self_signup ~ '^\d{4}-\d{2}$'),  -- null = non so
  -- cosa dice la tua card "anima gemella" (cioè i dati dell'altra persona)
  card_country  text  not null check (card_country ~ '^[A-Z]{2}$'),
  card_age      int   not null check (card_age between 13 and 110),
  card_zodiac   text  not null,
  card_moment   text,
  card_signup   text check (card_signup ~ '^\d{4}-\d{2}$'),
  nickname      text  not null check (length(nickname) between 1 and 40),
  contact       text  not null check (length(contact) between 3 and 120)
);
create index if not exists entries_bond_key_idx on public.entries (bond_key);

alter table public.entries enable row level security;   -- nessuna policy: niente accesso diretto
revoke all on public.entries from anon, authenticated;

-- La card di chi cerca descrive davvero l'altra persona?
-- Età con tolleranza di 1 anno (compleanno tra Wrapped e oggi); campi "non so" = jolly.
create or replace function public.profile_fits(
  c_country text, c_age int, c_zodiac text, c_moment text, c_signup text,
  s_country text, s_age int, s_zodiac text, s_moment text, s_signup text
) returns boolean language sql immutable as $$
  select c_country = s_country
     and abs(c_age - s_age) <= 1
     and c_zodiac = s_zodiac
     and (c_moment is null or s_moment is null or c_moment = s_moment)
     and (c_signup is null or s_signup is null or c_signup = s_signup)
$$;

create or replace function public.find_matches(p_id uuid)
returns table (nickname text, contact text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.nickname, b.contact, b.created_at
  from entries a join entries b
    on b.bond_key = a.bond_key and b.id <> a.id
  where a.id = p_id
    and profile_fits(a.card_country, a.card_age, a.card_zodiac, a.card_moment, a.card_signup,
                     b.self_country, b.self_age, b.self_zodiac, b.self_moment, b.self_signup)
    and profile_fits(b.card_country, b.card_age, b.card_zodiac, b.card_moment, b.card_signup,
                     a.self_country, a.self_age, a.self_zodiac, a.self_moment, a.self_signup)
  order by b.created_at
$$;
revoke all on function public.find_matches(uuid) from public, anon, authenticated;

create or replace function public.submit_entry(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_id uuid;
begin
  if (select count(*) from entries where bond_key = p->>'bond_key') >= 25 then
    raise exception 'troppe iscrizioni con questa card';
  end if;
  insert into entries (token_hash, bond_key,
    self_country, self_age, self_zodiac, self_moment, self_signup,
    card_country, card_age, card_zodiac, card_moment, card_signup, nickname, contact)
  values (sha256(convert_to(v_token, 'UTF8')), p->>'bond_key',
    p->>'self_country', (p->>'self_age')::int, p->>'self_zodiac',
    nullif(p->>'self_moment', ''), nullif(p->>'self_signup', ''),
    p->>'card_country', (p->>'card_age')::int, p->>'card_zodiac',
    nullif(p->>'card_moment', ''), nullif(p->>'card_signup', ''),
    trim(p->>'nickname'), trim(p->>'contact'))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'token', v_token);
end $$;

create or replace function public.check_entry(p_id uuid, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a entries;
begin
  select * into a from entries where id = p_id and token_hash = sha256(convert_to(p_token, 'UTF8'));
  if not found then raise exception 'iscrizione non trovata'; end if;
  return jsonb_build_object(
    'matches', coalesce((select jsonb_agg(to_jsonb(m)) from find_matches(p_id) m), '[]'::jsonb),
    -- persone con la stessa card "legame" ma dati che non tornano (utile per scovare errori di battitura)
    'near_misses', (select count(*) from entries b where b.bond_key = a.bond_key and b.id <> a.id)
                   - (select count(*) from find_matches(p_id))
  );
end $$;

create or replace function public.delete_entry(p_id uuid, p_token text)
returns boolean language sql security definer set search_path = public as $$
  with d as (delete from entries where id = p_id and token_hash = sha256(convert_to(p_token, 'UTF8')) returning 1)
  select exists (select 1 from d)
$$;

grant execute on function public.submit_entry(jsonb), public.check_entry(uuid, text), public.delete_entry(uuid, text) to anon;
