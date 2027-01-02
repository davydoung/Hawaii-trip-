begin;
-- Keep full-resolution files separate from small gallery previews. Both buckets remain private.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('island-trip-originals','island-trip-originals',false,50000000,array['image/jpeg','image/png','image/heic','image/heif','image/webp','image/avif','image/gif','image/tiff','image/bmp']::text[])
on conflict (id) do nothing;
create or replace function public.island_gallery_originals(p_id uuid)
returns table(path text,uploaded_at timestamptz,bytes bigint,mime text)
language sql security invoker set search_path='' as $$
 select o.name::text,o.created_at,
 case when (o.metadata->>'size') ~ '^[0-9]{1,12}$' then (o.metadata->>'size')::bigint else 0 end,
 coalesce(o.metadata->>'mimetype','')
 from storage.objects o
 where o.bucket_id='island-trip-originals'
 and pg_catalog.left(o.name,37)=p_id::text||'/'
 order by o.created_at desc,o.name
 limit 1001
$$;
revoke all on function public.island_gallery_originals(uuid) from public,anon,authenticated;
grant execute on function public.island_gallery_originals(uuid) to service_role;
create or replace function public.island_gallery_storage_usage()
returns bigint language sql security invoker set search_path='' as $$
 select coalesce(sum(case when (o.metadata->>'size') ~ '^[0-9]{1,12}$' then (o.metadata->>'size')::bigint else 0 end),0)::bigint
 from storage.objects o where o.bucket_id in ('island-trip-photos','island-trip-originals')
$$;
revoke all on function public.island_gallery_storage_usage() from public,anon,authenticated;
grant execute on function public.island_gallery_storage_usage() to service_role;
commit;
