# Arquitetura

Documento completo de arquitetura aprovado: https://claude.ai/artifact/KKFmSrtq1GhhEViVvVEFXw

## Visão geral

```
Navegador ──► Next.js (Vercel)
                ├─ proxy.ts: renova sessão Supabase e protege /app
                ├─ Server Components: leem dados com o token do usuário (RLS aplica)
                └─ Server Actions: validam com Zod, chamam tabelas/RPCs, registram logs
                         │
                         ▼
               Supabase Postgres (RLS em todas as tabelas)
                ├─ Auth (usuários)
                ├─ Storage (criativos, Etapa 2)
                └─ pg_cron (monitoramento, Etapa 8)
```

## Multi-organização e permissões (Etapa 1)

- `workspaces`: cada empresa/equipe. Criação só via RPC `create_workspace` (cria o owner na mesma transação).
- `workspace_members`: papel por pessoa: `owner` > `admin` > `analyst` > `viewer`.
- `profiles`: nome do usuário, criado automaticamente no cadastro.
- `app_logs`: auditoria por workspace; só admin/owner leem; escrita via `log_event` ou servidor.

Funções usadas nas políticas (SECURITY DEFINER, `search_path` vazio):

- `is_workspace_member(ws)`
- `has_workspace_role(ws, papel_minimo)`

Garantias testadas em `tests/db/`:

- Usuário de uma organização não vê, edita nem apaga dados de outra.
- Ninguém se adiciona sozinho em outro workspace.
- Viewer não edita nada; admin não vira owner nem remove owner.
- O último owner não pode sair (workspace nunca fica sem dono).
- Usuário anônimo não acessa nenhuma tabela.

## Padrão para as próximas tabelas

Toda tabela de negócio (anúncios, observações, análises…) deve:

1. Ter `workspace_id uuid not null references workspaces(id) on delete cascade`.
2. Habilitar RLS.
3. Leitura: `is_workspace_member(workspace_id)`.
4. Escrita: `has_workspace_role(workspace_id, 'analyst')` (ou `admin` para configurações).
5. Ganhar testes de isolamento em `tests/db/`.

## Segredos

- O navegador só recebe a chave *publishable* do Supabase.
- Tokens de integrações (Meta, IA) ficarão no Supabase Vault / variáveis de servidor, nunca no cliente.
- O logger remove automaticamente campos com nomes sensíveis (senha, token, chave, cookie).
