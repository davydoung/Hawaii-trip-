begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('island-trip-photos','island-trip-photos',false,750000,array['image/jpeg']::text[])
on conflict (id) do nothing;
-- Read metadata only; all object writes/deletes go through the Storage API.
create or replace function public.island_gallery_list(p_id uuid)
returns table (path text,uploaded_at timestamptz)
language sql security invoker set search_path='' as $$
 select o.name::text, o.created_at
 from storage.objects o
 where o.bucket_id='island-trip-photos'
   and pg_catalog.left(o.name,37)=p_id::text||'/'
 order by o.created_at desc, o.name
 limit 1001
$$;
revoke all on function public.island_gallery_list(uuid) from public,anon,authenticated;
grant execute on function public.island_gallery_list(uuid) to service_role;
-- Let the server-only gallery service call the existing token-checked trip reader.
grant usage on schema island_private to service_role;
grant execute on function island_private.read_trip(uuid,text) to service_role;
commit;
