-- Bucket privado para criativos (imagens/vídeos). Caminho: {workspace_id}/...
-- Só existe no Supabase (schema storage); ignorado no Postgres de teste.
do $outer$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'schema storage ausente: pulando bucket de criativos';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('creatives', 'creatives', false, 52428800,
          array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime'])
  on conflict (id) do nothing;

  execute $p$
    create policy creatives_read on storage.objects for select to authenticated
    using (bucket_id = 'creatives' and public.is_workspace_member(((storage.foldername(name))[1])::uuid))
  $p$;
  execute $p$
    create policy creatives_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'creatives' and public.has_workspace_role(((storage.foldername(name))[1])::uuid, 'analyst'))
  $p$;
  execute $p$
    create policy creatives_delete on storage.objects for delete to authenticated
    using (bucket_id = 'creatives' and public.has_workspace_role(((storage.foldername(name))[1])::uuid, 'admin'))
  $p$;
end
$outer$;
