# AD INTELLIGENCE

Plataforma SaaS de inteligência competitiva de anúncios (Meta Ads: Facebook e Instagram).
Registra anúncios observados, guarda o histórico, identifica padrões e gera oportunidades de marketing
com evidências. Primeiro caso de uso: **Segurança do Trabalho (SST)**.

> Regra do projeto: nada de números inventados. Todo indicador vem de dados coletados e cada anúncio guarda a sua origem.

## Status

| Etapa | Conteúdo | Situação |
|---|---|---|
| 1 | Base: login, workspaces (organizações), papéis, RLS, logs | ✅ pronta |
| 2 | Coleta: pesquisas prontas (SST, nichos gerais, ofertas black), captura manual, importação CSV, deduplicação, versões, observações, sinais de risco, "Em alta" | ✅ pronta |
| 3 | Radar de anúncios e anúncios persistentes (filtros avançados, faixas configuráveis) | próxima |
| 4 | IA de criativos | — |
| 5 | Inteligência competitiva | — |
| 6 | Radar de tendências | — |
| 7 | Oportunidades e relatórios | — |
| 8 | Monitoramento automático | — |
| 9 | Conector da API Meta e produção | — |

Como coletar: [docs/COLETA.md](docs/COLETA.md). Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) e limites da Meta em [docs/META_API.md](docs/META_API.md).

## Tecnologias

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, RLS) · Zod · Vitest · Vercel

## Como rodar no seu computador

Pré‑requisitos: Node.js 22+ e um projeto Supabase (na nuvem ou local com Docker).

```bash
npm install
cp .env.example .env.local      # preencha com a URL e a chave publishable do Supabase
npm run dev                     # abre em http://localhost:3000
```

### Banco de dados

As tabelas e regras de segurança ficam em `supabase/migrations/`.

- **Supabase na nuvem:** instale a CLI (`npx supabase`), rode `npx supabase link --project-ref SEU_REF` e depois `npx supabase db push`.
- **Supabase local (Docker):** `npx supabase start` aplica as migrations automaticamente.

No painel do Supabase, em *Authentication > URL Configuration*, coloque a URL do site em **Site URL** e
adicione `https://SEU-SITE/auth/callback` em **Redirect URLs** (para o link de confirmação de e‑mail).

## Testes

```bash
npm test          # testes unitários (validações, rotas, logger)
npm run test:db   # migrations + testes de isolamento entre organizações (RLS) num Postgres temporário
npm run check     # lint + tipos + testes unitários
```

`npm run test:db` precisa do Postgres instalado (`initdb`/`pg_ctl`) **ou** da variável `DATABASE_URL`
apontando para um Postgres vazio. O CI do GitHub roda tudo automaticamente em cada Pull Request.

## Publicação (Vercel)

1. Importe o repositório na Vercel.
2. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL`.
3. Aplique as migrations no projeto Supabase de produção (`npx supabase db push`).

## Estrutura

```
src/
  app/(auth)/        login e cadastro
  app/auth/          callback de e-mail e logout
  app/app/           área logada (dashboard, onboarding, equipe)
  components/        componentes de interface
  lib/               Supabase, validações, logger, regras de rota
  proxy.ts           renova sessão e protege /app
supabase/migrations/ schema do banco + RLS
tests/unit/          testes Vitest
tests/db/            testes de RLS em SQL
docs/                arquitetura e limites da Meta
```
