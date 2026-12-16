# Integração com a Meta: o que é possível de verdade

Pesquisa feita em dezembro de 2026 na documentação oficial.

## Ad Library API (`/ads_archive`)

- Retorna **anúncios sobre temas sociais, eleições ou política** de qualquer país.
- Retorna **anúncios comerciais somente quando foram veiculados na União Europeia** (exigência da DSA).
- **Anúncios comerciais veiculados só no Brasil não são retornados.** Isso inclui praticamente todos os anúncios de software SST brasileiros.
- Campos como gasto, impressões e distribuição demográfica só existem para anúncios políticos.
- Acesso exige verificação de identidade (facebook.com/ID), conta de desenvolvedor, app e token.
- Toda busca exige `ad_reached_countries` e `search_terms` (até 100 caracteres) ou `search_page_ids` (até 10 páginas).
- Excesso de chamadas retorna erro 613 (rate limit).

Fontes:
- https://developers.facebook.com/docs/graph-api/reference/ads_archive/
- https://transparency.meta.com/en-us/researchtools/ad-library-tools

## Consequência para o produto

| Fonte (`source`) | Uso | Situação |
|---|---|---|
| `manual` | Captura manual assistida: o usuário pesquisa na Biblioteca de Anúncios e registra o anúncio (link/ID, textos, CTA, mídia, data de início exibida) | principal para o Brasil (Etapa 2) |
| `import` | Importação de CSV/JSON de dados autorizados | Etapa 2 |
| `meta_api` | API oficial quando houver elegibilidade (anúncios com veiculação na UE, anúncios políticos) | Etapa 9 |
| `third_party` | Integrações de terceiros legalmente permitidas, sempre identificadas | futuro |

## O que o sistema não faz

- Não faz scraping automático do site da Biblioteca de Anúncios (viola os termos da Meta).
- Não contorna login, CAPTCHA ou qualquer proteção.
- Não afirma que um anúncio "vende" por estar ativo há muito tempo: isso é apresentado como **sinal de persistência**.
- Não presume que um anúncio foi removido só porque não apareceu numa nova observação.
