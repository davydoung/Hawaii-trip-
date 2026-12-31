-- Island Ledger: run this once in Supabase SQL Editor.
-- Public API access is restricted to capability-checked functions. No direct table access.
begin;
create schema if not exists island_private;
revoke all on schema island_private from public, anon, authenticated;
create table if not exists island_private.trips (
  id uuid primary key,
  owner_hash bytea not null,
  viewer_hash bytea not null,
  revision integer not null default 1,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table island_private.trips enable row level security;
revoke all on island_private.trips from public, anon, authenticated;
create or replace function island_private.valid_trip(p_data jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_typeof(p_data)='object'
    and pg_catalog.octet_length(p_data::text) <= 1500000
    and pg_catalog.jsonb_typeof(p_data->'expenses')='array'
    and pg_catalog.jsonb_typeof(p_data->'title')='string'
    and pg_catalog.jsonb_typeof(p_data->'budget')='number'
    and pg_catalog.length(p_data->>'title') between 1 and 80, false)
$$;
revoke all on function island_private.valid_trip(jsonb) from public, anon, authenticated;

create or replace function public.island_trip_create(p_id uuid, p_owner text, p_viewer text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_owner is null or p_viewer is null or p_owner !~ '^[0-9a-f]{64}$' or p_viewer !~ '^[0-9a-f]{64}$' or p_owner=p_viewer or not island_private.valid_trip(p_data) then
    raise exception 'Invalid trip data or access token.';
  end if;
  insert into island_private.trips(id, owner_hash, viewer_hash, data)
  values (p_id, pg_catalog.sha256(pg_catalog.convert_to(p_owner,'UTF8')), pg_catalog.sha256(pg_catalog.convert_to(p_viewer,'UTF8')), p_data);
  return pg_catalog.jsonb_build_object('role','owner','revision',1,'data',p_data);
end $$;

create or replace function public.island_trip_read(p_id uuid, p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t island_private.trips%rowtype; h bytea; access_role text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Trip unavailable or invalid access link.'; end if;
  h:=pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8'));
  select * into t from island_private.trips where id=p_id and (owner_hash=h or viewer_hash=h);
  if not found then raise exception 'Trip unavailable or invalid access link.'; end if;
  access_role:=case when t.owner_hash=h then 'owner' else 'viewer' end;
  return pg_catalog.jsonb_build_object('role',access_role,'revision',t.revision,'data',t.data);
end $$;

create or replace function public.island_trip_write(p_id uuid, p_token text, p_revision integer, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t island_private.trips%rowtype; h bytea;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' or not island_private.valid_trip(p_data) then raise exception 'Invalid request.'; end if;
  h:=pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8'));
  update island_private.trips set data=p_data, revision=revision+1, updated_at=now()
    where id=p_id and owner_hash=h and revision=p_revision returning * into t;
  if not found then raise exception 'Owner access required or the trip was updated elsewhere. Retry your change.'; end if;
  return pg_catalog.jsonb_build_object('role','owner','revision',t.revision,'data',t.data);
end $$;

revoke all on function public.island_trip_create(uuid,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.island_trip_read(uuid,text) from public, anon, authenticated;
revoke all on function public.island_trip_write(uuid,text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.island_trip_create(uuid,text,text,jsonb) to anon, authenticated;
grant execute on function public.island_trip_read(uuid,text) to anon, authenticated;
grant execute on function public.island_trip_write(uuid,text,integer,jsonb) to anon, authenticated;
commit;
