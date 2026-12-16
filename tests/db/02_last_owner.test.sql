-- O último owner não pode sair nem ser rebaixado (verificado no commit).
begin;
do $$
declare
  dani uuid := tests.create_user('dani@x.test');
  ws uuid;
begin
  perform tests.login_as(dani);
  ws := (public.create_workspace('Solo')).id;
  delete from public.workspace_members where workspace_id = ws and user_id = dani;
  set constraints all immediate;
  raise exception 'FALHOU: último owner conseguiu sair';
exception when check_violation then
  raise notice 'OK: 02_last_owner';
end $$;
rollback;

-- Apagar o workspace inteiro (owner) funciona e remove os membros.
begin;
do $$
declare
  eva uuid := tests.create_user('eva@x.test');
  ws uuid;
  n int;
begin
  perform tests.login_as(eva);
  ws := (public.create_workspace('Temporário')).id;
  delete from public.workspaces where id = ws;
  get diagnostics n = row_count;
  perform tests.assert(n = 1, 'owner apaga o workspace');
  set constraints all immediate;
  perform tests.logout();
  perform tests.assert((select count(*) from public.workspace_members where workspace_id = ws) = 0, 'membros removidos em cascata');
  raise notice 'OK: 02_delete_workspace';
end $$;
rollback;
