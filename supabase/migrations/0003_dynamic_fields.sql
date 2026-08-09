-- Campos configuráveis por trabalho (pedido do cliente: os campos de cada
-- trabalho e a visibilidade por role devem poder ser geridos sem alterar
-- código). Substitui as colunas fixas `client`, `budget`, `private_notes`
-- e `location` por um sistema de definições de campo geríveis pelo admin.

create type public.field_type as enum ('text', 'number', 'textarea', 'date', 'select', 'boolean');

create table public.field_definitions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  label text not null,
  field_type public.field_type not null,
  -- opções possíveis, só usado quando field_type = 'select'
  options text[] not null default '{}',
  -- tipos de projeto onde este campo aparece; array vazio = todos os tipos
  applicable_types public.project_type[] not null default '{}',
  -- roles que veem este campo por defeito quando um projeto não define
  -- um override em `projects.visible_fields` (o admin vê sempre tudo)
  default_visible_roles public.user_role[] not null default '{admin,equipa}',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger field_definitions_set_updated_at before update on public.field_definitions
  for each row execute function public.set_updated_at();

alter table public.projects add column custom_fields jsonb not null default '{}'::jsonb;

-- Migra dados existentes (se já houver projetos criados) para o novo formato
-- antes de remover as colunas fixas.
update public.projects
set custom_fields = jsonb_strip_nulls(jsonb_build_object(
  'client', to_jsonb(client),
  'budget', to_jsonb(budget),
  'private_notes', to_jsonb(private_notes),
  'location', to_jsonb(location)
));

alter table public.projects
  drop column client,
  drop column budget,
  drop column private_notes,
  drop column location;

-- Semente: os 4 campos que antes eram fixos passam a definições editáveis,
-- preservando o comportamento de visibilidade por defeito que já existia.
insert into public.field_definitions (key, label, field_type, default_visible_roles, sort_order) values
  ('client', 'Cliente', 'text', '{admin,equipa}', 10),
  ('budget', 'Orçamento (€)', 'number', '{admin}', 20),
  ('location', 'Localização', 'text', '{admin,equipa,externo}', 30),
  ('private_notes', 'Notas privadas', 'textarea', '{admin}', 40);

alter table public.field_definitions enable row level security;

create policy "field_definitions_select_authenticated" on public.field_definitions
  for select using (auth.role() = 'authenticated');
create policy "field_definitions_admin_write" on public.field_definitions
  for all using (public.is_admin()) with check (public.is_admin());
