-- Testes de isolamento entre organizações e de permissões por papel.
begin;

do $$
declare
  alice uuid := tests.create_user('alice@empresa-a.test');
  bob   uuid := tests.create_user('bob@empresa-b.test');
  carol uuid := tests.create_user('carol@empresa-a.test');
  ws_a uuid;
  ws_b uuid;
  n int;
  failed boolean;
begin
  -- Perfil criado automaticamente no cadastro
  perform tests.assert((select count(*) from public.profiles where id in (alice, bob, carol)) = 3,
    'perfil deve ser criado pelo trigger de cadastro');

  -- Alice cria o workspace A e vira owner
  perform tests.login_as(alice);
  ws_a := (public.create_workspace('Empresa A')).id;
  perform tests.assert((select role from public.workspace_members where workspace_id = ws_a and user_id = alice) = 'owner',
    'criador vira owner');
  perform tests.logout();

  -- Bob cria o workspace B
  perform tests.login_as(bob);
  ws_b := (public.create_workspace('Empresa B')).id;

  -- ISOLAMENTO: Bob não vê o workspace A nem seus membros
  select count(*) into n from public.workspaces;
  perform tests.assert(n = 1, 'bob deve ver apenas 1 workspace, viu ' || n);
  select count(*) into n from public.workspace_members where workspace_id = ws_a;
  perform tests.assert(n = 0, 'bob não pode ver membros do workspace A');
  select count(*) into n from public.profiles where id = alice;
  perform tests.assert(n = 0, 'bob não pode ver o perfil da alice');

  -- Bob não consegue se colocar dentro do workspace A
  failed := false;
  begin
    insert into public.workspace_members (workspace_id, user_id, role) values (ws_a, bob, 'admin');
  exception when insufficient_privilege then failed := true;
  end;
  perform tests.assert(failed, 'bob não pode se inserir no workspace A');

  -- Bob não consegue renomear nem apagar o workspace A (RLS: 0 linhas)
  update public.workspaces set name = 'hackeado' where id = ws_a;
  get diagnostics n = row_count;
  perform tests.assert(n = 0, 'bob não pode renomear o workspace A');
  delete from public.workspaces where id = ws_a;
  get diagnostics n = row_count;
  perform tests.assert(n = 0, 'bob não pode apagar o workspace A');

  -- Bob não consegue adicionar membros no workspace A via RPC
  failed := false;
  begin
    perform public.add_workspace_member(ws_a, 'bob@empresa-b.test', 'admin');
  exception when insufficient_privilege then failed := true;
  end;
  perform tests.assert(failed, 'bob não pode usar add_workspace_member no workspace A');

  -- Bob não consegue inserir workspace direto (só via RPC)
  failed := false;
  begin
    insert into public.workspaces (name) values ('direto');
  exception when insufficient_privilege then failed := true;
  end;
  perform tests.assert(failed, 'insert direto em workspaces deve ser negado');

  -- Bob não pode gravar log em workspace alheio
  failed := false;
  begin
    perform public.log_event(ws_a, 'info', 'teste', '{}');
  exception when insufficient_privilege then failed := true;
  end;
  perform tests.assert(failed, 'bob não pode gravar log no workspace A');
  perform tests.logout();

  -- PAPÉIS: Alice adiciona Carol como viewer
  perform tests.login_as(alice);
  perform public.add_workspace_member(ws_a, 'carol@empresa-a.test', 'viewer');
  perform public.log_event(ws_a, 'info', 'workspace.member_added', jsonb_build_object('email', 'carol'));
  perform tests.logout();

  perform tests.login_as(carol);
  select count(*) into n from public.workspace_members where workspace_id = ws_a;
  perform tests.assert(n = 2, 'carol (viewer) vê os 2 membros do workspace A');
  select count(*) into n from public.profiles where id = alice;
  perform tests.assert(n = 1, 'carol vê o perfil da colega alice');

  -- Viewer não edita o workspace
  update public.workspaces set name = 'mudado' where id = ws_a;
  get diagnostics n = row_count;
  perform tests.assert(n = 0, 'viewer não pode renomear o workspace');

  -- Viewer não se promove
  update public.workspace_members set role = 'admin' where workspace_id = ws_a and user_id = carol;
  get diagnostics n = row_count;
  perform tests.assert(n = 0, 'viewer não pode se promover');

  -- Viewer não lê logs
  select count(*) into n from public.app_logs;
  perform tests.assert(n = 0, 'viewer não lê logs');
  perform tests.logout();

  -- Alice promove Carol a admin; admin não pode criar owner
  perform tests.login_as(alice);
  update public.workspace_members set role = 'admin' where workspace_id = ws_a and user_id = carol;
  select count(*) into n from public.app_logs where workspace_id = ws_a;
  perform tests.assert(n = 1, 'owner lê os logs do workspace');
  perform tests.logout();

  perform tests.login_as(carol);
  failed := false;
  begin
    update public.workspace_members set role = 'owner' where workspace_id = ws_a and user_id = carol;
  exception when insufficient_privilege then failed := true;
  end;
  perform tests.assert(failed, 'admin não pode se tornar owner');

  failed := false;
  begin
    delete from public.workspace_members where workspace_id = ws_a and user_id = alice;
  exception when insufficient_privilege then failed := true;
  end;
  perform tests.assert(failed, 'admin não pode remover o owner');
  perform tests.logout();

  -- Anônimo não vê nada
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
  failed := false;
  begin
    select count(*) into n from public.workspaces;
  exception when insufficient_privilege then failed := true;
  end;
  perform tests.assert(failed, 'anon não tem acesso a workspaces');
  execute 'reset role';

  raise notice 'OK: 01_workspace_rls';
end $$;

rollback;
