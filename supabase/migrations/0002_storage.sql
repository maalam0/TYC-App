-- Bucket privado para anexos de projeto (orçamentos, referências, etc.).
-- Os ficheiros só são acedidos através de signed URLs geradas pelo backend
-- (ver src/lib/actions/attachments.ts), nunca por leitura pública direta.

insert into storage.buckets (id, name, public)
values ('project-attachments', 'project-attachments', false)
on conflict (id) do nothing;

create policy "attachments_storage_admin_equipa_read"
  on storage.objects for select
  using (
    bucket_id = 'project-attachments'
    and public.current_role() in ('admin', 'equipa')
  );

create policy "attachments_storage_admin_equipa_write"
  on storage.objects for all
  using (
    bucket_id = 'project-attachments'
    and public.current_role() in ('admin', 'equipa')
  )
  with check (
    bucket_id = 'project-attachments'
    and public.current_role() in ('admin', 'equipa')
  );
