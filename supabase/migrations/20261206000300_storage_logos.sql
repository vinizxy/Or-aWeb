-- Logos das marcenarias: bucket público para leitura (aparece na proposta),
-- escrita só na pasta da própria empresa: logos/<empresa_id>/logo.<ext>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create policy logos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] in (select e::text from public.minhas_empresas() e));

create policy logos_trocar on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] in (select e::text from public.minhas_empresas() e))
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] in (select e::text from public.minhas_empresas() e));

create policy logos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] in (select e::text from public.minhas_empresas() e));
