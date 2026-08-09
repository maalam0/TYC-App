-- Esquema inicial — App de Calendarização e Gestão de Projetos (Correção de Cor)
-- Ver ESPECIFICACAO.md na raiz do repositório para o contexto de negócio.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('admin', 'equipa', 'externo');
create type public.project_type as enum ('publicidade', 'cinema_fase1', 'cinema_fase2', 'series');
create type public.priority as enum ('maxima', 'media');
create type public.project_status as enum ('por_marcar', 'agendado', 'em_conflito', 'concluido');
create type public.period as enum ('manha', 'tarde');
create type public.booking_kind as enum ('fixo', 'flexivel');
create type public.booking_status as enum ('confirmado', 'realocado', 'em_conflito', 'cancelado');
create type public.conflict_status as enum ('aberto', 'resolvido');

-- ---------------------------------------------------------------------------
-- profiles — perfil da app associado a auth.users (secção 4 e 5)
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role public.user_role not null default 'externo',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    coalesce((new.raw_user_meta_data->>'role')::public.user_role, 'externo')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Funções auxiliares (security definer para evitar recursão nas policies de RLS)
create or replace function public.current_role()
returns public.user_role
language sql
security definer
stable
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.current_role() = 'admin';
$$;

-- ---------------------------------------------------------------------------
-- projects — "Trabalho" (secção 5)
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  client text,
  type public.project_type not null,
  priority public.priority not null,
  status public.project_status not null default 'por_marcar',
  budget numeric,
  private_notes text,
  window_start date,
  window_end date,
  blocks_needed int not null default 2 check (blocks_needed > 0),
  location text,
  visible_fields jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_priority_matches_type check (
    (type in ('publicidade', 'cinema_fase2') and priority = 'maxima')
    or (type in ('cinema_fase1', 'series') and priority = 'media')
  ),
  constraint projects_window_required_for_media check (
    priority = 'maxima' or (window_start is not null and window_end is not null)
  )
);

create index projects_status_idx on public.projects(status);
create index projects_priority_idx on public.projects(priority);

-- ---------------------------------------------------------------------------
-- project_collaborators — quem tem acesso "externo" a um projeto (secção 4)
-- ---------------------------------------------------------------------------

create table public.project_collaborators (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (project_id, user_id)
);

-- ---------------------------------------------------------------------------
-- bookings — "Bloco agendado" (secção 5)
-- ---------------------------------------------------------------------------

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  date date not null,
  period public.period not null,
  kind public.booking_kind not null,
  status public.booking_status not null default 'confirmado',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bookings_project_idx on public.bookings(project_id);
create index bookings_date_idx on public.bookings(date);

-- Pressuposto (ver README "Por decidir"): o estúdio é um recurso único —
-- só uma reserva ativa pode ocupar um bloco de meio-dia.
create unique index bookings_block_capacity_idx
  on public.bookings(date, period)
  where status in ('confirmado', 'realocado');

-- ---------------------------------------------------------------------------
-- calendar_sync — mapeamento Booking <-> evento Google Calendar (secção 5, 6)
-- ---------------------------------------------------------------------------

create table public.calendar_sync (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  google_event_id text not null,
  google_calendar_id text not null default 'primary',
  last_synced_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- conflicts — realocações sem solução automática (secção 3.4, 7)
-- ---------------------------------------------------------------------------

create table public.conflicts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  reason text not null,
  status public.conflict_status not null default 'aberto',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id)
);

create index conflicts_status_idx on public.conflicts(status);

-- ---------------------------------------------------------------------------
-- project_attachments — ficheiros anexados a um projeto (secção 5)
-- Ficheiros em si vivem no Storage bucket "project-attachments" (ver 0002).
-- ---------------------------------------------------------------------------

create table public.project_attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- google_credentials — ligação OAuth2 da empresa ao Google Calendar (secção 6)
-- ---------------------------------------------------------------------------

create table public.google_credentials (
  id uuid primary key default gen_random_uuid(),
  connected_by uuid references public.profiles(id),
  access_token text not null,
  refresh_token text,
  scope text,
  token_type text,
  expiry_date bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
create trigger bookings_set_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();
create trigger google_credentials_set_updated_at before update on public.google_credentials
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
--
-- A maior parte das escritas da app passa pelo backend (Server Actions com a
-- service role key), que faz a sua própria verificação de role antes de
-- mutar dados (ver src/lib/auth/session.ts) — ver requisito da secção 8
-- ("protegidos por permissões ao nível do backend, não só escondidos na
-- interface"). Estas policies são a segunda camada de defesa, aplicada
-- sempre que uma leitura acontece com a sessão do próprio utilizador
-- (ex.: Supabase Realtime no calendário).
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_collaborators enable row level security;
alter table public.bookings enable row level security;
alter table public.calendar_sync enable row level security;
alter table public.conflicts enable row level security;
alter table public.project_attachments enable row level security;
alter table public.google_credentials enable row level security;

-- profiles
create policy "profiles_select_authenticated" on public.profiles
  for select using (auth.role() = 'authenticated');
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());
create policy "profiles_self_update" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- projects
create policy "projects_select_admin_equipa" on public.projects
  for select using (public.current_role() in ('admin', 'equipa'));
create policy "projects_select_externo_colaborador" on public.projects
  for select using (
    public.current_role() = 'externo'
    and exists (
      select 1 from public.project_collaborators pc
      where pc.project_id = projects.id and pc.user_id = auth.uid()
    )
  );
create policy "projects_write_admin_equipa" on public.projects
  for all using (public.current_role() in ('admin', 'equipa'))
  with check (public.current_role() in ('admin', 'equipa'));

-- project_collaborators
create policy "collaborators_write_admin_equipa" on public.project_collaborators
  for all using (public.current_role() in ('admin', 'equipa'))
  with check (public.current_role() in ('admin', 'equipa'));
create policy "collaborators_select_self" on public.project_collaborators
  for select using (user_id = auth.uid());

-- bookings
create policy "bookings_select_admin_equipa" on public.bookings
  for select using (public.current_role() in ('admin', 'equipa'));
create policy "bookings_select_externo_colaborador" on public.bookings
  for select using (
    public.current_role() = 'externo'
    and exists (
      select 1 from public.project_collaborators pc
      where pc.project_id = bookings.project_id and pc.user_id = auth.uid()
    )
  );
create policy "bookings_write_admin_equipa" on public.bookings
  for all using (public.current_role() in ('admin', 'equipa'))
  with check (public.current_role() in ('admin', 'equipa'));

-- calendar_sync (uso técnico interno)
create policy "calendar_sync_admin_equipa" on public.calendar_sync
  for all using (public.current_role() in ('admin', 'equipa'))
  with check (public.current_role() in ('admin', 'equipa'));

-- conflicts
create policy "conflicts_select_admin_equipa" on public.conflicts
  for select using (public.current_role() in ('admin', 'equipa'));
create policy "conflicts_resolve_admin" on public.conflicts
  for update using (public.is_admin()) with check (public.is_admin());

-- project_attachments
create policy "attachments_select_admin_equipa" on public.project_attachments
  for select using (public.current_role() in ('admin', 'equipa'));
create policy "attachments_select_externo_colaborador" on public.project_attachments
  for select using (
    public.current_role() = 'externo'
    and exists (
      select 1 from public.project_collaborators pc
      where pc.project_id = project_attachments.project_id and pc.user_id = auth.uid()
    )
  );
create policy "attachments_write_admin_equipa" on public.project_attachments
  for all using (public.current_role() in ('admin', 'equipa'))
  with check (public.current_role() in ('admin', 'equipa'));

-- google_credentials
create policy "google_credentials_admin_only" on public.google_credentials
  for all using (public.is_admin()) with check (public.is_admin());
