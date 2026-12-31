begin;
create schema if not exists island_private;
revoke all on schema island_private from public, anon, authenticated;
create table if not exists island_private.trips (
 id uuid primary key,
 owner_hash bytea not null check (octet_length(owner_hash)=32),
 viewer_hash bytea not null check (octet_length(viewer_hash)=32),
 revision integer not null default 1,
 data jsonb not null,
 updated_at timestamptz not null default now(),
 check (owner_hash<>viewer_hash)
);
alter table island_private.trips enable row level security;
revoke all on table island_private.trips from public, anon, authenticated;

create or replace function island_private.valid_trip(p_data jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare e jsonb;
begin
 if p_data is null or pg_catalog.jsonb_typeof(p_data)<>'object' or pg_catalog.octet_length(p_data::text)>1500000 then return false; end if;
 if coalesce(pg_catalog.jsonb_typeof(p_data->'title'),'')<>'string' or pg_catalog.length(p_data->>'title') not between 1 and 80 then return false; end if;
 if coalesce(pg_catalog.jsonb_typeof(p_data->'budget'),'')<>'number' or coalesce(p_data->>'budget','') !~ '^[0-9]{1,11}$' then return false; end if;
 if (p_data->>'budget')::bigint > 9999999999 then return false; end if;
 if coalesce(pg_catalog.jsonb_typeof(p_data->'expenses'),'')<>'array' then return false; end if;
 if pg_catalog.jsonb_array_length(p_data->'expenses')>2000 then return false; end if;
 for e in select value from pg_catalog.jsonb_array_elements(p_data->'expenses') loop
   if pg_catalog.jsonb_typeof(e)<>'object' or coalesce(e->>'id','') !~ '^[0-9a-fA-F-]{36}$'
      or coalesce(pg_catalog.jsonb_typeof(e->'description'),'')<>'string' or pg_catalog.length(e->>'description') not between 1 and 120
      or coalesce(pg_catalog.jsonb_typeof(e->'cents'),'')<>'number' or coalesce(e->>'cents','') !~ '^[0-9]{1,9}$'
      or coalesce(e->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(e->>'category','') not in ('Food & drinks','Accommodation','Transportation','Activities','Shopping','Flights','Other')
      or pg_catalog.length(coalesce(e->>'payer',''))>80 or pg_catalog.length(coalesce(e->>'notes',''))>500
   then return false; end if;
   if (e->>'cents')::bigint not between 1 and 999999999 then return false; end if;
 end loop;
 if exists(select 1 from pg_catalog.jsonb_array_elements(p_data->'expenses') x group by x->>'id' having count(*)>1) then return false; end if;
 return true;
end $$;
revoke all on function island_private.valid_trip(jsonb) from public, anon, authenticated;

create or replace function island_private.read_trip(p_id uuid,p_token text)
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
create or replace function island_private.write_trip(p_id uuid,p_token text,p_revision integer,p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t island_private.trips%rowtype; h bytea;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' or not island_private.valid_trip(p_data) then raise exception 'Invalid request.'; end if;
 h:=pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8'));
 update island_private.trips set data=p_data,revision=revision+1,updated_at=now()
 where id=p_id and owner_hash=h and revision=p_revision returning * into t;
 if not found then raise exception 'Owner access required or the trip was updated elsewhere. Retry your change.'; end if;
 return pg_catalog.jsonb_build_object('role','owner','revision',t.revision,'data',t.data);
end $$;
revoke all on function island_private.read_trip(uuid,text) from public,anon,authenticated;
revoke all on function island_private.write_trip(uuid,text,integer,jsonb) from public,anon,authenticated;
grant usage on schema island_private to anon,authenticated;
grant execute on function island_private.read_trip(uuid,text) to anon,authenticated;
grant execute on function island_private.write_trip(uuid,text,integer,jsonb) to anon,authenticated;

create or replace function public.island_trip_read(p_id uuid,p_token text)
returns jsonb language sql security invoker set search_path = '' as $$ select island_private.read_trip(p_id,p_token) $$;
create or replace function public.island_trip_write(p_id uuid,p_token text,p_revision integer,p_data jsonb)
returns jsonb language sql security invoker set search_path = '' as $$ select island_private.write_trip(p_id,p_token,p_revision,p_data) $$;
revoke all on function public.island_trip_read(uuid,text) from public,anon,authenticated;
revoke all on function public.island_trip_write(uuid,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.island_trip_read(uuid,text) to anon,authenticated;
grant execute on function public.island_trip_write(uuid,text,integer,jsonb) to anon,authenticated;
commit;
