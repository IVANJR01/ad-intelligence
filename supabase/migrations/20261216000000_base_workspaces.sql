-- =====================================================================
-- AD INTELLIGENCE - Etapa 1: base multi-organização (workspaces), papéis,
-- perfis, logs e políticas RLS.
--
-- Regra de ouro: TODA tabela de dados de negócio tem workspace_id e RLS
-- habilitado. Nenhum usuário enxerga dados de um workspace do qual não é
-- membro. A escrita depende do papel (owner > admin > analyst > viewer).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.workspace_role as enum ('owner', 'admin', 'analyst', 'viewer');

-- Converte papel em número para comparar "papel mínimo".
create or replace function public.role_rank(r public.workspace_role)
returns int
language sql
immutable
set search_path = ''
as $$
  select case r
    when 'owner' then 4
    when 'admin' then 3
    when 'analyst' then 2
    when 'viewer' then 1
  end;
$$;

-- ---------------------------------------------------------------------
-- Função utilitária: updated_at automático
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles: dados públicos mínimos do usuário (1:1 com auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente quando um usuário se cadastra.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- workspaces (organizações) e membros
-- ---------------------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.workspace_role not null default 'viewer',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index workspace_members_user_idx on public.workspace_members (user_id);

-- ---------------------------------------------------------------------
-- Funções de autorização usadas pelas políticas RLS.
-- SECURITY DEFINER evita recursão de RLS ao consultar workspace_members.
-- ---------------------------------------------------------------------
create or replace function public.is_workspace_member(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(ws uuid, min_role public.workspace_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
      and public.role_rank(m.role) >= public.role_rank(min_role)
  );
$$;

-- Impede que um workspace fique sem nenhum owner.
create or replace function public.ensure_workspace_has_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ws uuid := coalesce(old.workspace_id, new.workspace_id);
begin
  -- Se o próprio workspace está sendo apagado (cascade), não bloqueia.
  if not exists (select 1 from public.workspaces w where w.id = ws) then
    return null;
  end if;
  if not exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.role = 'owner'
  ) then
    raise exception 'O workspace precisa ter pelo menos um owner.'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create constraint trigger workspace_members_keep_owner
  after update or delete on public.workspace_members
  deferrable initially deferred
  for each row execute function public.ensure_workspace_has_owner();

-- Somente um owner pode conceder, alterar ou remover o papel owner.
create or replace function public.guard_owner_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Chamadas internas (service_role / funções do sistema) não têm auth.uid().
  if (select auth.uid()) is null then
    return coalesce(new, old);
  end if;

  -- Primeiro membro de um workspace recém-criado (create_workspace).
  if tg_op = 'INSERT' and not exists (
    select 1 from public.workspace_members m where m.workspace_id = new.workspace_id
  ) then
    if exists (
      select 1 from public.workspaces w
      where w.id = new.workspace_id and w.created_by = (select auth.uid())
    ) then
      return new;
    end if;
  end if;

  if (tg_op = 'INSERT' and new.role = 'owner')
     or (tg_op = 'UPDATE' and (old.role = 'owner' or new.role = 'owner'))
     or (tg_op = 'DELETE' and old.role = 'owner') then
    if not public.has_workspace_role(coalesce(new.workspace_id, old.workspace_id), 'owner') then
      raise exception 'Apenas um owner pode alterar o papel de owner.'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger workspace_members_guard_owner
  before insert or update or delete on public.workspace_members
  for each row execute function public.guard_owner_changes();

-- ---------------------------------------------------------------------
-- RPC: criar workspace (cria o workspace e o criador como owner, atômico)
-- ---------------------------------------------------------------------
create or replace function public.create_workspace(p_name text)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  ws public.workspaces;
begin
  if uid is null then
    raise exception 'Não autenticado.' using errcode = 'insufficient_privilege';
  end if;

  insert into public.workspaces (name, created_by)
  values (btrim(p_name), uid)
  returning * into ws;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws.id, uid, 'owner');

  return ws;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: adicionar membro por e-mail (somente admin ou owner)
-- O usuário convidado precisa já ter conta.
-- ---------------------------------------------------------------------
create or replace function public.add_workspace_member(
  p_workspace_id uuid,
  p_email text,
  p_role public.workspace_role default 'viewer'
)
returns public.workspace_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
  row_out public.workspace_members;
begin
  if not public.has_workspace_role(p_workspace_id, 'admin') then
    raise exception 'Sem permissão para adicionar membros.' using errcode = 'insufficient_privilege';
  end if;
  if p_role = 'owner' and not public.has_workspace_role(p_workspace_id, 'owner') then
    raise exception 'Apenas um owner pode adicionar outro owner.' using errcode = 'insufficient_privilege';
  end if;

  select u.id into target from auth.users u where lower(u.email) = lower(btrim(p_email));
  if target is null then
    raise exception 'Nenhum usuário com esse e-mail. Peça para a pessoa criar a conta primeiro.'
      using errcode = 'no_data_found';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (p_workspace_id, target, p_role)
  on conflict (workspace_id, user_id) do nothing
  returning * into row_out;

  if row_out is null then
    raise exception 'Essa pessoa já é membro do workspace.' using errcode = 'unique_violation';
  end if;

  return row_out;
end;
$$;

-- ---------------------------------------------------------------------
-- app_logs: registro de eventos e erros por workspace (auditoria)
-- Escrita somente pelo servidor (service_role) ou pela função log_event.
-- ---------------------------------------------------------------------
create table public.app_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  level text not null check (level in ('debug', 'info', 'warn', 'error')),
  event text not null check (char_length(event) <= 120),
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index app_logs_workspace_created_idx on public.app_logs (workspace_id, created_at desc);

create or replace function public.log_event(
  p_workspace_id uuid,
  p_level text,
  p_event text,
  p_context jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_workspace_id is not null and not public.is_workspace_member(p_workspace_id) then
    raise exception 'Sem acesso a este workspace.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.app_logs (workspace_id, user_id, level, event, context)
  values (p_workspace_id, (select auth.uid()), p_level, p_event, coalesce(p_context, '{}'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.app_logs enable row level security;

-- profiles: vejo o meu e o de quem divide workspace comigo; edito só o meu.
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.workspace_members mine
      join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
      where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.id
    )
  );

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- workspaces: membros leem; admin edita; owner apaga; criação só via RPC.
create policy workspaces_select on public.workspaces
  for select to authenticated
  using (public.is_workspace_member(id));

create policy workspaces_update on public.workspaces
  for update to authenticated
  using (public.has_workspace_role(id, 'admin'))
  with check (public.has_workspace_role(id, 'admin'));

create policy workspaces_delete on public.workspaces
  for delete to authenticated
  using (public.has_workspace_role(id, 'owner'));

-- workspace_members: membros veem a lista; admin gerencia; cada um pode sair.
create policy members_select on public.workspace_members
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy members_insert on public.workspace_members
  for insert to authenticated
  with check (public.has_workspace_role(workspace_id, 'admin'));

create policy members_update on public.workspace_members
  for update to authenticated
  using (public.has_workspace_role(workspace_id, 'admin'))
  with check (public.has_workspace_role(workspace_id, 'admin'));

create policy members_delete on public.workspace_members
  for delete to authenticated
  using (
    public.has_workspace_role(workspace_id, 'admin')
    or user_id = (select auth.uid())
  );

-- app_logs: somente admin/owner leem os logs do próprio workspace.
create policy app_logs_select on public.app_logs
  for select to authenticated
  using (workspace_id is not null and public.has_workspace_role(workspace_id, 'admin'));

-- ---------------------------------------------------------------------
-- Permissões (privilégios de tabela). anon não acessa nada.
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.workspaces, public.workspace_members, public.app_logs from anon;
revoke insert, update, delete on public.app_logs from authenticated;
revoke insert on public.workspaces from authenticated;

revoke execute on function public.create_workspace(text) from public, anon;
revoke execute on function public.add_workspace_member(uuid, text, public.workspace_role) from public, anon;
revoke execute on function public.log_event(uuid, text, text, jsonb) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.add_workspace_member(uuid, text, public.workspace_role) to authenticated;
grant execute on function public.log_event(uuid, text, text, jsonb) to authenticated;
