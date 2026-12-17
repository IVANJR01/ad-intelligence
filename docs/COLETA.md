# Coleta de anúncios (Etapa 2)

## Fluxo

1. **Pesquisas** (`/app/searches`): cada workspace já nasce com pesquisas prontas para
   SST (Segurança do Trabalho, Software SST, PGR, PCMSO, EPIs…), nichos gerais (marketing digital,
   cursos, infoprodutos, renda extra, emagrecimento, beleza, e-commerce, SaaS B2B) e dois segmentos de
   **alto risco**: "Apostas e jogos" e "Ofertas black / alto risco".
2. Clicar numa pesquisa abre a **Biblioteca de Anúncios oficial** já filtrada (Brasil, ativos, todos os
   anúncios, todas as mídias). O sistema não acessa a Biblioteca sozinho.
3. **Registrar** (`/app/ads/new`): cole o link do anúncio (`…/ads/library/?id=…`), anunciante, textos,
   CTA, plataformas, formato, data de início mostrada pela Meta e, se quiser, um print (até 4 MB).
4. **Importar CSV** (`/app/ads/import`): até 500 linhas. Modelo em [exemplo-importacao.csv](exemplo-importacao.csv).

## Deduplicação e histórico (função `register_ad` no banco)

Tudo acontece numa única transação:

1. **Anunciante:** procura pelo ID da página. Se não houver ID, procura pelo nome normalizado. Se não achar, cria.
2. **Anúncio:** procura pelo ID da Biblioteca. Se não houver ID, procura um anúncio do mesmo anunciante com o mesmo conteúdo. Se não achar, cria.
3. **Versão:** compara o hash do conteúdo normalizado (texto, título, CTA, link e mídias). Se o conteúdo for diferente, cria uma nova versão.
4. **Observação:** sempre grava uma, com data, status, origem e quem registrou.

Uma observação "Não encontrado" atualiza o status, mas **não apaga nem marca o anúncio como removido**.

## "Em alta"

A tela compara duas janelas iguais (7, 14 ou 30 dias) e conta os anúncios e anunciantes **distintos**
observados como ativos em cada segmento.

- **Volume mínimo:** 5 anúncios e 2 anunciantes. Abaixo disso, a tela mostra "dados insuficientes".
- **Classificação:**
  - emergente: nada no período anterior e volume mínimo no atual;
  - crescente: alta de 30% ou mais;
  - em declínio: queda de 30% ou mais;
  - estável: entre esses dois limites.
- **"Recorrente":** depende de várias janelas e entra na Etapa 6.

## Ofertas black: sinais de risco

`src/lib/risk-signals.ts` procura padrões no texto do anúncio:

- promessa garantida;
- resultado rápido;
- dinheiro fácil;
- urgência;
- antes e depois;
- alegação de cura;
- apostas;
- "método secreto".

São **heurísticas para filtrar e estudar o mercado**, mostradas como "sinais". Não são prova de fraude.

O sistema não cria cloaking, não contorna as regras da Meta e não gera copy enganosa.
