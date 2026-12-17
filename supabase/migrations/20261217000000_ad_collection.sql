-- =====================================================================
-- AD INTELLIGENCE - Etapa 2: coleta de anúncios.
-- Segmentos, pesquisas salvas, anunciantes, anúncios (deduplicados),
-- versões dos criativos e observações (histórico).
--
-- Princípios:
--  * Cada anúncio guarda sua ORIGEM (source).
--  * "Não encontrado" numa observação nunca significa "removido".
--  * Tempo ativo é sinal de persistência, não prova de venda.
-- =====================================================================

create type public.ad_source as enum ('manual', 'import', 'meta_api', 'third_party');
create type public.ad_format as enum ('image', 'video', 'carousel', 'text', 'unknown');
create type public.observation_status as enum ('active', 'not_found', 'inactive');
create type public.search_type as enum ('keyword', 'advertiser');
create type public.segment_risk as enum ('normal', 'high');

-- Normaliza texto para comparar criativos (minúsculas, espaços únicos).
create or replace function public.normalize_text(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(regexp_replace(lower(coalesce(t, '')), '\s+', ' ', 'g')), '');
$$;

-- Hash do conteúdo de um criativo: corpo + título + CTA + link + mídias.
create or replace function public.creative_hash(
  p_body text, p_headline text, p_cta text, p_landing_url text, p_media text[]
)
returns text
language sql
immutable
set search_path = ''
as $$
  select md5(
    coalesce(public.normalize_text(p_body), '') || '|' ||
    coalesce(public.normalize_text(p_headline), '') || '|' ||
    coalesce(public.normalize_text(p_cta), '') || '|' ||
    coalesce(public.normalize_text(p_landing_url), '') || '|' ||
    coalesce(array_to_string(array(select x from unnest(p_media) x order by x), ','), '')
  );
$$;

-- ---------------------------------------------------------------------
-- market_segments
-- ---------------------------------------------------------------------
create table public.market_segments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  slug text not null check (slug ~ '^[a-z0-9-]{2,80}$'),
  description text check (description is null or char_length(description) <= 500),
  risk public.segment_risk not null default 'normal',
  is_preset boolean not null default false,
  created_at timestamptz not null default now(),
  unique (workspace_id, slug),
  unique (workspace_id, id)
);

-- ---------------------------------------------------------------------
-- keywords (pesquisas salvas)
-- ---------------------------------------------------------------------
create table public.keywords (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  segment_id uuid,
  term text not null check (char_length(btrim(term)) between 2 and 100),
  search_type public.search_type not null default 'keyword',
  country text not null default 'BR' check (country ~ '^[A-Z]{2}$'),
  is_preset boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, segment_id) references public.market_segments (workspace_id, id) on delete set null (segment_id),
  unique (workspace_id, search_type, country, term),
  unique (workspace_id, id)
);

-- ---------------------------------------------------------------------
-- advertisers
-- ---------------------------------------------------------------------
create table public.advertisers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  normalized_name text generated always as (public.normalize_text(name)) stored,
  meta_page_id text check (meta_page_id is null or meta_page_id ~ '^[0-9]{3,30}$'),
  page_url text check (page_url is null or page_url ~* '^https?://'),
  segment_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, segment_id) references public.market_segments (workspace_id, id) on delete set null (segment_id),
  unique (workspace_id, id)
);

create unique index advertisers_ws_page_uidx on public.advertisers (workspace_id, meta_page_id) where meta_page_id is not null;
create unique index advertisers_ws_name_uidx on public.advertisers (workspace_id, normalized_name) where meta_page_id is null;

create trigger advertisers_updated_at before update on public.advertisers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- ad_creatives (o anúncio único, deduplicado)
-- ---------------------------------------------------------------------
create table public.ad_creatives (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  advertiser_id uuid not null,
  segment_id uuid,
  source public.ad_source not null,
  meta_ad_id text check (meta_ad_id is null or meta_ad_id ~ '^[0-9]{5,30}$'),
  library_url text check (library_url is null or library_url ~* '^https?://'),
  format public.ad_format not null default 'unknown',
  platforms text[] not null default '{}'
    check (platforms <@ array['facebook', 'instagram', 'messenger', 'audience_network', 'threads']),
  meta_start_date date,
  first_observed_at timestamptz,
  last_observed_at timestamptz,
  last_seen_active_at timestamptz,
  last_status public.observation_status,
  current_version_id uuid,
  version_count int not null default 0,
  observation_count int not null default 0,
  risk_flags text[] not null default '{}',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, advertiser_id) references public.advertisers (workspace_id, id) on delete cascade,
  foreign key (workspace_id, segment_id) references public.market_segments (workspace_id, id) on delete set null (segment_id),
  unique (workspace_id, id)
);

create unique index ad_creatives_ws_meta_uidx on public.ad_creatives (workspace_id, meta_ad_id) where meta_ad_id is not null;
create index ad_creatives_ws_last_obs_idx on public.ad_creatives (workspace_id, last_observed_at desc);
create index ad_creatives_ws_segment_idx on public.ad_creatives (workspace_id, segment_id);
create index ad_creatives_advertiser_idx on public.ad_creatives (advertiser_id);

create trigger ad_creatives_updated_at before update on public.ad_creatives
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- ad_versions (cada variação de texto/mídia)
-- ---------------------------------------------------------------------
create table public.ad_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  ad_id uuid not null,
  version_no int not null check (version_no >= 1),
  body text check (body is null or char_length(body) <= 10000),
  headline text check (headline is null or char_length(headline) <= 500),
  cta text check (cta is null or char_length(cta) <= 100),
  landing_url text check (landing_url is null or landing_url ~* '^https?://'),
  media_paths text[] not null default '{}',
  content_hash text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, ad_id) references public.ad_creatives (workspace_id, id) on delete cascade,
  unique (ad_id, version_no),
  unique (ad_id, content_hash),
  unique (workspace_id, id)
);

create index ad_versions_ws_hash_idx on public.ad_versions (workspace_id, content_hash);

alter table public.ad_creatives
  add constraint ad_creatives_current_version_fk
  foreign key (workspace_id, current_version_id) references public.ad_versions (workspace_id, id)
  on delete set null (current_version_id) deferrable initially deferred;

-- ---------------------------------------------------------------------
-- ad_observations (histórico: cada vez que o anúncio foi verificado)
-- ---------------------------------------------------------------------
create table public.ad_observations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  ad_id uuid not null,
  version_id uuid,
  keyword_id uuid,
  observed_at timestamptz not null default now(),
  status public.observation_status not null,
  source public.ad_source not null,
  notes text check (notes is null or char_length(notes) <= 2000),
  observed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, ad_id) references public.ad_creatives (workspace_id, id) on delete cascade,
  foreign key (workspace_id, version_id) references public.ad_versions (workspace_id, id) on delete set null (version_id),
  foreign key (workspace_id, keyword_id) references public.keywords (workspace_id, id) on delete set null (keyword_id),
  check (observed_at <= now() + interval '1 hour')
);

create index ad_observations_ad_idx on public.ad_observations (ad_id, observed_at desc);
create index ad_observations_ws_obs_idx on public.ad_observations (workspace_id, observed_at desc);

-- Atualiza os resumos do anúncio a cada observação.
create or replace function public.apply_observation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ad_creatives a set
    first_observed_at = least(coalesce(a.first_observed_at, new.observed_at), new.observed_at),
    last_observed_at = greatest(coalesce(a.last_observed_at, new.observed_at), new.observed_at),
    last_status = case
      when a.last_observed_at is null or new.observed_at >= a.last_observed_at then new.status
      else a.last_status end,
    last_seen_active_at = case
      when new.status = 'active' then greatest(coalesce(a.last_seen_active_at, new.observed_at), new.observed_at)
      else a.last_seen_active_at end,
    observation_count = a.observation_count + 1
  where a.id = new.ad_id;
  return new;
end;
$$;

create trigger ad_observations_apply after insert on public.ad_observations
  for each row execute function public.apply_observation();

-- ---------------------------------------------------------------------
-- RPC register_ad: registra um anúncio observado de qualquer origem.
-- Faz em uma transação: anunciante (encontra/cria) -> anúncio (deduplica)
-- -> versão (nova se o conteúdo mudou) -> observação.
-- Exige papel analyst ou superior no workspace.
-- ---------------------------------------------------------------------
create or replace function public.register_ad(p_workspace_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_adv_id uuid;
  v_ad public.ad_creatives;
  v_ad_created boolean := false;
  v_version public.ad_versions;
  v_version_created boolean := false;
  v_hash text;
  v_media text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'media_paths', '[]'::jsonb))), '{}');
  v_platforms text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'platforms', '[]'::jsonb))), '{}');
  v_risk text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'risk_flags', '[]'::jsonb))), '{}');
  v_source public.ad_source := coalesce(nullif(p ->> 'source', ''), 'manual')::public.ad_source;
  v_status public.observation_status := coalesce(nullif(p ->> 'status', ''), 'active')::public.observation_status;
  v_observed_at timestamptz := coalesce(nullif(p ->> 'observed_at', '')::timestamptz, now());
  v_page_id text := nullif(btrim(p ->> 'meta_page_id'), '');
  v_meta_ad_id text := nullif(btrim(p ->> 'meta_ad_id'), '');
  v_segment uuid := nullif(p ->> 'segment_id', '')::uuid;
  v_keyword uuid := nullif(p ->> 'keyword_id', '')::uuid;
  v_obs_id uuid;
begin
  if not public.has_workspace_role(p_workspace_id, 'analyst') then
    raise exception 'Sem permissão para registrar anúncios neste workspace.' using errcode = 'insufficient_privilege';
  end if;
  if public.normalize_text(p ->> 'advertiser_name') is null and v_page_id is null then
    raise exception 'Informe o anunciante.' using errcode = 'check_violation';
  end if;
  if public.normalize_text(p ->> 'body') is null and public.normalize_text(p ->> 'headline') is null
     and cardinality(v_media) = 0 and v_meta_ad_id is null then
    raise exception 'Informe o texto, o título, uma mídia ou o ID do anúncio.' using errcode = 'check_violation';
  end if;
  if v_segment is not null and not exists (
    select 1 from public.market_segments s where s.id = v_segment and s.workspace_id = p_workspace_id) then
    raise exception 'Segmento inválido.' using errcode = 'check_violation';
  end if;

  -- 1. Anunciante
  if v_page_id is not null then
    select id into v_adv_id from public.advertisers
      where workspace_id = p_workspace_id and meta_page_id = v_page_id;
  end if;
  if v_adv_id is null and public.normalize_text(p ->> 'advertiser_name') is not null then
    select id into v_adv_id from public.advertisers
      where workspace_id = p_workspace_id
        and normalized_name = public.normalize_text(p ->> 'advertiser_name')
        and (meta_page_id is null or v_page_id is null)
      order by (meta_page_id is null) desc
      limit 1;
    if v_adv_id is not null and v_page_id is not null then
      update public.advertisers set meta_page_id = v_page_id
        where id = v_adv_id and meta_page_id is null;
    end if;
  end if;
  if v_adv_id is null then
    insert into public.advertisers (workspace_id, name, meta_page_id, page_url, segment_id)
    values (p_workspace_id, coalesce(btrim(p ->> 'advertiser_name'), 'Página ' || v_page_id), v_page_id,
            nullif(btrim(p ->> 'page_url'), ''), v_segment)
    returning id into v_adv_id;
  end if;

  v_hash := public.creative_hash(p ->> 'body', p ->> 'headline', p ->> 'cta', p ->> 'landing_url', v_media);

  -- 2. Anúncio: pelo ID da Biblioteca; sem ID, por conteúdo igual do mesmo anunciante.
  if v_meta_ad_id is not null then
    select * into v_ad from public.ad_creatives
      where workspace_id = p_workspace_id and meta_ad_id = v_meta_ad_id;
  end if;
  if v_ad.id is null then
    select a.* into v_ad from public.ad_creatives a
      join public.ad_versions v on v.ad_id = a.id
      where a.workspace_id = p_workspace_id and a.advertiser_id = v_adv_id and v.content_hash = v_hash
        and (v_meta_ad_id is null or a.meta_ad_id is null)
      limit 1;
    if v_ad.id is not null and v_meta_ad_id is not null then
      update public.ad_creatives set meta_ad_id = v_meta_ad_id where id = v_ad.id
        returning * into v_ad;
    end if;
  end if;

  if v_ad.id is null then
    insert into public.ad_creatives (
      workspace_id, advertiser_id, segment_id, source, meta_ad_id, library_url, format,
      platforms, meta_start_date, risk_flags, created_by)
    values (
      p_workspace_id, v_adv_id, v_segment, v_source, v_meta_ad_id, nullif(btrim(p ->> 'library_url'), ''),
      coalesce(nullif(p ->> 'format', ''), 'unknown')::public.ad_format,
      v_platforms, nullif(p ->> 'meta_start_date', '')::date, v_risk, uid)
    returning * into v_ad;
    v_ad_created := true;
  else
    update public.ad_creatives set
      segment_id = coalesce(segment_id, v_segment),
      library_url = coalesce(library_url, nullif(btrim(p ->> 'library_url'), '')),
      format = case when format = 'unknown' then coalesce(nullif(p ->> 'format', ''), 'unknown')::public.ad_format else format end,
      platforms = (select coalesce(array_agg(distinct x order by x), '{}') from unnest(platforms || v_platforms) x),
      meta_start_date = coalesce(meta_start_date, nullif(p ->> 'meta_start_date', '')::date),
      risk_flags = (select coalesce(array_agg(distinct x order by x), '{}') from unnest(risk_flags || v_risk) x)
    where id = v_ad.id
    returning * into v_ad;
  end if;

  -- 3. Versão
  select * into v_version from public.ad_versions where ad_id = v_ad.id and content_hash = v_hash;
  if v_version.id is null then
    insert into public.ad_versions (
      workspace_id, ad_id, version_no, body, headline, cta, landing_url, media_paths, content_hash, created_by)
    values (
      p_workspace_id, v_ad.id, v_ad.version_count + 1, nullif(btrim(p ->> 'body'), ''),
      nullif(btrim(p ->> 'headline'), ''), nullif(btrim(p ->> 'cta'), ''), nullif(btrim(p ->> 'landing_url'), ''),
      v_media, v_hash, uid)
    returning * into v_version;
    v_version_created := true;
    update public.ad_creatives
      set version_count = version_count + 1, current_version_id = v_version.id
      where id = v_ad.id;
  end if;

  -- 4. Observação
  insert into public.ad_observations (
    workspace_id, ad_id, version_id, keyword_id, observed_at, status, source, notes, observed_by)
  values (
    p_workspace_id, v_ad.id, v_version.id, v_keyword, v_observed_at, v_status, v_source,
    nullif(btrim(p ->> 'notes'), ''), uid)
  returning id into v_obs_id;

  return jsonb_build_object(
    'ad_id', v_ad.id,
    'advertiser_id', v_adv_id,
    'version_id', v_version.id,
    'observation_id', v_obs_id,
    'ad_created', v_ad_created,
    'version_created', v_version_created
  );
end;
$$;

-- Registra uma nova verificação de um anúncio já cadastrado.
create or replace function public.observe_ad(
  p_ad_id uuid, p_status public.observation_status, p_notes text default null, p_observed_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ad public.ad_creatives;
  v_id uuid;
begin
  select * into v_ad from public.ad_creatives where id = p_ad_id;
  if v_ad.id is null or not public.has_workspace_role(v_ad.workspace_id, 'analyst') then
    raise exception 'Anúncio não encontrado ou sem permissão.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.ad_observations (workspace_id, ad_id, version_id, observed_at, status, source, notes, observed_by)
  values (v_ad.workspace_id, v_ad.id, case when p_status = 'active' then v_ad.current_version_id end,
          coalesce(p_observed_at, now()), p_status, 'manual', nullif(btrim(p_notes), ''), (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Atividade por segmento em duas janelas iguais (base do "Em alta").
-- Conta anúncios e anunciantes DISTINTOS observados como ativos.
-- ---------------------------------------------------------------------
create or replace function public.segment_activity(p_workspace_id uuid, p_days int default 14)
returns table (
  segment_id uuid,
  segment_name text,
  segment_risk public.segment_risk,
  current_ads bigint,
  previous_ads bigint,
  current_advertisers bigint,
  current_observations bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with obs as (
    select o.ad_id, o.observed_at, a.segment_id, a.advertiser_id
    from public.ad_observations o
    join public.ad_creatives a on a.id = o.ad_id
    where o.workspace_id = p_workspace_id
      and o.status = 'active'
      and o.observed_at >= now() - make_interval(days => 2 * greatest(p_days, 1))
  )
  select
    s.id, s.name, s.risk,
    count(distinct obs.ad_id) filter (where obs.observed_at >= now() - make_interval(days => greatest(p_days, 1))),
    count(distinct obs.ad_id) filter (where obs.observed_at < now() - make_interval(days => greatest(p_days, 1))),
    count(distinct obs.advertiser_id) filter (where obs.observed_at >= now() - make_interval(days => greatest(p_days, 1))),
    count(*) filter (where obs.observed_at >= now() - make_interval(days => greatest(p_days, 1)))
  from public.market_segments s
  left join obs on obs.segment_id = s.id
  where s.workspace_id = p_workspace_id
  group by s.id, s.name, s.risk;
$$;

-- ---------------------------------------------------------------------
-- Pesquisas predefinidas
-- ---------------------------------------------------------------------
create or replace function public.seed_workspace_presets(p_workspace_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  seg uuid;
begin
  for r in
    select * from (values
      ('seguranca-do-trabalho', 'Segurança do Trabalho', 'normal', array['segurança do trabalho', 'engenharia de segurança', 'saúde ocupacional']),
      ('software-sst', 'Software SST', 'normal', array['software sst', 'sistema sst', 'gestão de epi', 'gestão de epis', 'pgr', 'pcmso', 'esocial sst']),
      ('sistema-de-gestao', 'Sistema de gestão', 'normal', array['sistema de gestão', 'erp']),
      ('saas-b2b', 'SaaS B2B', 'normal', array['saas', 'software para empresas']),
      ('marketing-digital', 'Marketing digital', 'normal', array['marketing digital', 'gestor de tráfego', 'tráfego pago']),
      ('cursos-online', 'Cursos online', 'normal', array['curso online', 'certificado']),
      ('infoprodutos', 'Infoprodutos', 'normal', array['infoproduto', 'ebook', 'mentoria']),
      ('renda-extra', 'Renda extra', 'normal', array['renda extra', 'trabalhe em casa']),
      ('emagrecimento', 'Emagrecimento e saúde', 'normal', array['emagrecer', 'emagrecimento', 'suplemento']),
      ('beleza', 'Beleza e estética', 'normal', array['skincare', 'estética', 'cabelo']),
      ('ecommerce', 'E-commerce e varejo', 'normal', array['frete grátis', 'promoção', 'loja online']),
      ('apostas', 'Apostas e jogos', 'high', array['aposta', 'bet', 'cassino']),
      ('ofertas-black', 'Ofertas black / alto risco', 'high', array['resultado garantido', 'método secreto', 'ganhe dinheiro rápido', 'perca peso rápido'])
    ) as t(slug, name, risk, terms)
  loop
    insert into public.market_segments (workspace_id, name, slug, risk, is_preset,
      description)
    values (p_workspace_id, r.name, r.slug, r.risk::public.segment_risk, true,
      case when r.risk = 'high'
        then 'Segmento de alto risco: use para observar e estudar. Sinais de risco são heurísticos, não prova de fraude.'
      end)
    on conflict (workspace_id, slug) do update set name = excluded.name
    returning id into seg;

    insert into public.keywords (workspace_id, segment_id, term, search_type, country, is_preset)
    select p_workspace_id, seg, term, 'keyword', 'BR', true
    from unnest(r.terms) term
    on conflict (workspace_id, search_type, country, term) do nothing;
  end loop;
end;
$$;

-- create_workspace passa a criar as pesquisas predefinidas.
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

  perform public.seed_workspace_presets(ws.id);
  return ws;
end;
$$;

-- Workspaces que já existiam recebem os presets.
do $$
declare w record;
begin
  for w in select id from public.workspaces loop
    perform public.seed_workspace_presets(w.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- Leitura: membros. Escrita: analyst+ (segmentos/pesquisas) e somente via
-- RPC para anúncios, versões e observações (garante dedup e histórico).
-- ---------------------------------------------------------------------
alter table public.market_segments enable row level security;
alter table public.keywords enable row level security;
alter table public.advertisers enable row level security;
alter table public.ad_creatives enable row level security;
alter table public.ad_versions enable row level security;
alter table public.ad_observations enable row level security;

create policy segments_select on public.market_segments for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy segments_insert on public.market_segments for insert to authenticated
  with check (public.has_workspace_role(workspace_id, 'analyst') and not is_preset);
create policy segments_update on public.market_segments for update to authenticated
  using (public.has_workspace_role(workspace_id, 'analyst') and not is_preset)
  with check (public.has_workspace_role(workspace_id, 'analyst') and not is_preset);
create policy segments_delete on public.market_segments for delete to authenticated
  using (public.has_workspace_role(workspace_id, 'admin') and not is_preset);

create policy keywords_select on public.keywords for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy keywords_insert on public.keywords for insert to authenticated
  with check (public.has_workspace_role(workspace_id, 'analyst') and not is_preset);
create policy keywords_update on public.keywords for update to authenticated
  using (public.has_workspace_role(workspace_id, 'analyst'))
  with check (public.has_workspace_role(workspace_id, 'analyst'));
create policy keywords_delete on public.keywords for delete to authenticated
  using (public.has_workspace_role(workspace_id, 'analyst') and not is_preset);

create policy advertisers_select on public.advertisers for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy advertisers_update on public.advertisers for update to authenticated
  using (public.has_workspace_role(workspace_id, 'analyst'))
  with check (public.has_workspace_role(workspace_id, 'analyst'));

create policy ads_select on public.ad_creatives for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy ads_update on public.ad_creatives for update to authenticated
  using (public.has_workspace_role(workspace_id, 'analyst'))
  with check (public.has_workspace_role(workspace_id, 'analyst'));
create policy ads_delete on public.ad_creatives for delete to authenticated
  using (public.has_workspace_role(workspace_id, 'admin'));

create policy versions_select on public.ad_versions for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy observations_select on public.ad_observations for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- Privilégios: anon nada; escrita direta só onde há política.
revoke all on public.market_segments, public.keywords, public.advertisers,
  public.ad_creatives, public.ad_versions, public.ad_observations from anon;
revoke insert, delete on public.advertisers from authenticated;
revoke insert on public.ad_creatives from authenticated;
revoke insert, update, delete on public.ad_versions, public.ad_observations from authenticated;
-- Colunas calculadas pelo sistema não podem ser editadas à mão.
revoke update on public.ad_creatives from authenticated;
grant update (segment_id, format, platforms, library_url, meta_start_date, risk_flags) on public.ad_creatives to authenticated;
revoke update on public.keywords from authenticated;
grant update (is_active, segment_id) on public.keywords to authenticated;

revoke execute on function public.register_ad(uuid, jsonb) from public, anon;
revoke execute on function public.observe_ad(uuid, public.observation_status, text, timestamptz) from public, anon;
revoke execute on function public.seed_workspace_presets(uuid) from public, anon, authenticated;
revoke execute on function public.apply_observation() from public, anon, authenticated;
revoke execute on function public.segment_activity(uuid, int) from public, anon;
grant execute on function public.register_ad(uuid, jsonb) to authenticated;
grant execute on function public.observe_ad(uuid, public.observation_status, text, timestamptz) to authenticated;
grant execute on function public.segment_activity(uuid, int) to authenticated;
