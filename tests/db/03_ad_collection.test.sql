-- Coleta: presets, deduplicação, versões, observações, permissões e isolamento.
begin;
do $$
declare
  ana  uuid := tests.create_user('ana@a.test');
  vic  uuid := tests.create_user('vic@a.test');   -- viewer
  ze   uuid := tests.create_user('ze@b.test');    -- outra empresa
  ws_a uuid; ws_b uuid;
  seg uuid;
  r1 jsonb; r2 jsonb; r3 jsonb; r4 jsonb; r5 jsonb;
  ad uuid;
  n int;
  failed boolean;
  rec record;
begin
  perform tests.login_as(ana);
  ws_a := (public.create_workspace('Empresa A')).id;
  perform public.add_workspace_member(ws_a, 'vic@a.test', 'viewer');

  -- Presets criados automaticamente
  select count(*) into n from public.market_segments where workspace_id = ws_a and is_preset;
  perform tests.assert(n = 13, 'deve criar 13 segmentos predefinidos, criou ' || n);
  select count(*) into n from public.keywords k join public.market_segments s on s.id = k.segment_id
    where k.workspace_id = ws_a and s.slug = 'software-sst';
  perform tests.assert(n >= 5, 'segmento Software SST deve ter pesquisas prontas');
  select id into seg from public.market_segments where workspace_id = ws_a and slug = 'software-sst';
  perform tests.assert((select risk from public.market_segments where workspace_id = ws_a and slug = 'ofertas-black') = 'high',
    'ofertas black marcado como alto risco');

  -- 1º registro: cria anunciante, anúncio, versão 1 e observação
  r1 := public.register_ad(ws_a, jsonb_build_object(
    'advertiser_name', 'SST Fácil', 'meta_page_id', '123456789', 'meta_ad_id', '1111111111',
    'body', 'Gestão de EPIs   sem planilha', 'headline', 'Teste grátis', 'cta', 'Saiba mais',
    'platforms', jsonb_build_array('facebook', 'instagram'), 'format', 'video',
    'segment_id', seg, 'meta_start_date', '2026-11-01', 'source', 'manual',
    'observed_at', (now() - interval '3 days')::text));
  perform tests.assert((r1 ->> 'ad_created')::boolean and (r1 ->> 'version_created')::boolean, 'primeiro registro cria anúncio e versão');
  ad := (r1 ->> 'ad_id')::uuid;

  -- 2º: mesmo ID da Biblioteca e mesmo texto (espaços/maiúsculas diferentes) => duplicado, só nova observação
  r2 := public.register_ad(ws_a, jsonb_build_object(
    'advertiser_name', 'SST FÁCIL', 'meta_page_id', '123456789', 'meta_ad_id', '1111111111',
    'body', 'gestão de EPIs sem planilha', 'headline', 'Teste  grátis', 'cta', 'saiba mais', 'source', 'import'));
  perform tests.assert(not (r2 ->> 'ad_created')::boolean, 'mesmo meta_ad_id não cria anúncio novo');
  perform tests.assert(not (r2 ->> 'version_created')::boolean, 'texto normalizado igual não cria versão nova');
  perform tests.assert((r2 ->> 'ad_id')::uuid = ad, 'retorna o mesmo anúncio');

  -- 3º: mesmo anúncio com texto alterado => versão 2
  r3 := public.register_ad(ws_a, jsonb_build_object(
    'advertiser_name', 'SST Fácil', 'meta_page_id', '123456789', 'meta_ad_id', '1111111111',
    'body', 'Gestão de EPIs e inspeções sem planilha', 'headline', 'Teste grátis', 'cta', 'Saiba mais'));
  perform tests.assert((r3 ->> 'version_created')::boolean, 'texto novo cria versão nova');
  select * into rec from public.ad_creatives where id = ad;
  perform tests.assert(rec.version_count = 2, 'version_count = 2');
  perform tests.assert(rec.observation_count = 3, 'observation_count = 3, veio ' || rec.observation_count);
  perform tests.assert(rec.current_version_id = (r3 ->> 'version_id')::uuid, 'versão atual = última');
  perform tests.assert(rec.first_observed_at < rec.last_observed_at, 'primeira observação < última');
  perform tests.assert(rec.last_status = 'active', 'status ativo');
  perform tests.assert(rec.source = 'manual', 'origem original preservada');
  perform tests.assert(rec.platforms = array['facebook', 'instagram'], 'plataformas mantidas');
  perform tests.assert((select count(*) from public.advertisers where workspace_id = ws_a) = 1, 'anunciante não duplicado');

  -- 4º: sem ID da Biblioteca, mesmo conteúdo da versão 1 e mesmo anunciante => mesmo anúncio
  r4 := public.register_ad(ws_a, jsonb_build_object(
    'advertiser_name', 'sst fácil', 'body', 'Gestão de EPIs sem planilha', 'headline', 'Teste grátis', 'cta', 'Saiba mais'));
  perform tests.assert((r4 ->> 'ad_id')::uuid = ad, 'dedup por conteúdo + anunciante, sem meta_ad_id');

  -- "não encontrado" registra observação mas não remove nada
  perform public.observe_ad(ad, 'not_found', 'não apareceu na busca de hoje');
  select * into rec from public.ad_creatives where id = ad;
  perform tests.assert(rec.last_status = 'not_found' and rec.last_seen_active_at is not null,
    'not_found atualiza status, mantém última vez visto ativo');
  perform tests.assert(exists(select 1 from public.ad_creatives where id = ad), 'anúncio continua cadastrado');

  -- Validação: sem anunciante / sem conteúdo
  failed := false;
  begin perform public.register_ad(ws_a, jsonb_build_object('body', 'x'));
  exception when check_violation then failed := true; end;
  perform tests.assert(failed, 'exige anunciante');
  failed := false;
  begin perform public.register_ad(ws_a, jsonb_build_object('advertiser_name', 'X'));
  exception when check_violation then failed := true; end;
  perform tests.assert(failed, 'exige conteúdo');

  -- Atividade por segmento
  r5 := public.register_ad(ws_a, jsonb_build_object('advertiser_name', 'Outra SST', 'body', 'Software SST completo', 'segment_id', seg));
  select * into rec from public.segment_activity(ws_a, 14) where segment_id = seg;
  perform tests.assert(rec.current_ads = 2 and rec.current_advertisers = 2, 'atividade conta anúncios e anunciantes distintos');

  -- Usuário não pode editar colunas calculadas
  failed := false;
  begin update public.ad_creatives set observation_count = 999 where id = ad;
  exception when insufficient_privilege then failed := true; end;
  perform tests.assert(failed, 'não edita observation_count à mão');
  -- Nem inserir observação direto (só via RPC)
  failed := false;
  begin insert into public.ad_observations (workspace_id, ad_id, status, source) values (ws_a, ad, 'active', 'manual');
  exception when insufficient_privilege then failed := true; end;
  perform tests.assert(failed, 'insert direto em ad_observations negado');
  -- Presets não podem ser apagados
  delete from public.market_segments where id = seg;
  get diagnostics n = row_count;
  perform tests.assert(n = 0, 'segmento predefinido não pode ser apagado');
  perform tests.logout();

  -- Viewer lê mas não registra
  perform tests.login_as(vic);
  perform tests.assert((select count(*) from public.ad_creatives) = 2, 'viewer vê os anúncios do workspace');
  failed := false;
  begin perform public.register_ad(ws_a, jsonb_build_object('advertiser_name', 'X', 'body', 'y'));
  exception when insufficient_privilege then failed := true; end;
  perform tests.assert(failed, 'viewer não registra anúncios');
  failed := false;
  begin perform public.observe_ad(ad, 'active');
  exception when insufficient_privilege then failed := true; end;
  perform tests.assert(failed, 'viewer não registra observações');
  perform tests.logout();

  -- Outra empresa: não vê nada e não consegue usar os IDs da empresa A
  perform tests.login_as(ze);
  ws_b := (public.create_workspace('Empresa B')).id;
  perform tests.assert((select count(*) from public.ad_creatives) = 0, 'empresa B não vê anúncios de A');
  perform tests.assert((select count(*) from public.ad_versions) = 0, 'empresa B não vê versões de A');
  perform tests.assert((select count(*) from public.ad_observations) = 0, 'empresa B não vê observações de A');
  perform tests.assert((select count(*) from public.advertisers) = 0, 'empresa B não vê anunciantes de A');
  perform tests.assert((select count(*) from public.market_segments where workspace_id = ws_a) = 0, 'empresa B não vê segmentos de A');
  perform tests.assert((select coalesce(sum(current_ads), 0) from public.segment_activity(ws_a, 14)) = 0,
    'segment_activity de A retorna vazio para B');
  failed := false;
  begin perform public.register_ad(ws_a, jsonb_build_object('advertiser_name', 'X', 'body', 'y'));
  exception when insufficient_privilege then failed := true; end;
  perform tests.assert(failed, 'B não registra no workspace A');
  failed := false;
  begin perform public.observe_ad(ad, 'active');
  exception when insufficient_privilege then failed := true; end;
  perform tests.assert(failed, 'B não observa anúncio de A');
  failed := false;
  begin perform public.register_ad(ws_b, jsonb_build_object('advertiser_name', 'X', 'body', 'y', 'segment_id', seg));
  exception when check_violation then failed := true; end;
  perform tests.assert(failed, 'B não usa segmento de A');
  -- Mesmo meta_ad_id em outro workspace é um registro independente
  r1 := public.register_ad(ws_b, jsonb_build_object('advertiser_name', 'SST Fácil', 'meta_ad_id', '1111111111', 'body', 'abc'));
  perform tests.assert((r1 ->> 'ad_created')::boolean, 'dedup é por workspace');
  perform tests.logout();

  raise notice 'OK: 03_ad_collection';
end $$;
rollback;
