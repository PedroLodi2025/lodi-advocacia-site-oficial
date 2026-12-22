# S6-D-G-F — SEO e indexação dos artigos editoriais

## Decisão de arquitetura

A etapa usa **Cloudflare Pages Functions** no mesmo projeto estático do Pages, sem Next.js, servidor Node permanente, dependência nova, migração arquitetural ou alteração de DNS. O Worker existente está vinculado ao hostname de mídia `media.lodiadvocacia.com.br`; servir o domínio principal por ele exigiria novo roteamento/domínio, fora do escopo e sem autorização. As Functions ficam no diretório padrão `functions/` e leem os arquivos estáticos do build pelo binding `ASSETS`.

A leitura pública não usa o IndexedDB nem o SDK Firebase no navegador: a Function consulta a API REST pública do Firestore, aplica as mesmas regras de visibilidade/validação do modelo editorial compartilhado e devolve HTML inicial com metadados. A flag de produção do frontend permanece desativada; a Function também só responde com conteúdo quando `EDITORIAL_PUBLICATIONS_ENABLED=true` está configurado no ambiente do Pages.

## Implementação

- `functions/artigos/[slug].ts`: rota `/artigos/:slug`.
  - Com a flag desligada, retorna 404 com `noindex,nofollow` e não consulta o Firestore.
  - Carrega o snapshot publicado pelo slug via REST, valida o modelo completo (`validateEditorialPublication`), exige snapshot publicado, íntegro, com ativos públicos duráveis e sem conflito com artigos históricos/legados.
  - Injeta no HTML inicial (template `index.html` do `ASSETS`) título, description, robots `index,follow`, canonical absoluto, Open Graph, Twitter Card, `article:published_time`, `article:modified_time`, `article:section` e JSON-LD `BlogPosting` com `headline`, datas, imagem absoluta, autor e publisher confirmados.
  - Imagens próprias em `/__editorial_media__/` (IndexedDB) não são consideradas públicas duráveis; o artigo retorna 404 e não é indexado. Imagens R2 do Worker usam URL absoluta `https://media.lodiadvocacia.com.br/...`; imagens do catálogo usam o domínio principal.
  - Artigos inexistentes, arquivados, rascunhos, snapshots incompletos/inválidos, colisões com o legado e a rota com a flag desligada retornam **HTTP 404** com `X-Robots-Tag: noindex, nofollow`, sem conteúdo do artigo.
- `functions/sitemap.xml.ts`: rota `/sitemap.xml`.
  - Lê o sitemap estático base (`client/public/sitemap.xml`) pelo `ASSETS`, preservando todas as páginas institucionais, de serviços e temáticas existentes.
  - Com a flag ligada, acrescenta somente artigos publicados, válidos, indexáveis e sem conflito legado, com deduplicação e `lastmod`.
  - Com a flag desligada ou falha fail-closed na consulta, devolve o sitemap base sem artigos editoriais.
- `client/src/lib/editorialSeo.ts`: geração pura do head HTML, JSON-LD, página 404/noindex, política de ativo público durável e inserção no sitemap.
- `client/src/lib/editorialSeoServer.ts`: cliente REST do Firestore com decodificação dos tipos REST, validação reutilizada e consultas de publicações/legado.
- `client/src/lib/editorialPublicationVisibility.ts`: regras puras de visibilidade e conflito extraídas de `editorialPublic.ts`, reutilizadas pelo cliente e pelas Functions, sem duplicar a lógica.
- `client/public/sitemap.xml`: base estática com `/`, `/privacidade`, cinco páginas de serviços e cinco páginas temáticas públicas (incluindo os destinos dos quatro artigos históricos).
- `client/public/robots.txt`: mantém os grupos existentes, bloqueia `/admin` e `/auth` e declara `Sitemap: https://lodiadvocacia.com.br/sitemap.xml`.
- Cliente: `EDITORIAL_INDEXING_ENABLED` (desligada por padrão; exige build de produção e `VITE_EDITORIAL_INDEXING_ENABLED=true`), `buildEditorialPublicationPage` aceita `robots` explícito (padrão local continua `noindex,nofollow`) e `og:type` passa a `article`. A navegação SPA e os artigos históricos não foram alterados.

## Variáveis de ativação futura (não configuradas nesta etapa)

No ambiente do projeto Cloudflare Pages:

- `EDITORIAL_PUBLICATIONS_ENABLED=true` — ativa as Functions de artigo e sitemap dinâmico; ausente/qualquer outro valor mantém desativado.
- `FIREBASE_API_KEY` — chave pública do app web Firebase usada nas consultas REST; sem ela as consultas falham fechadas e nenhum artigo é indexado.
- Opcionais: `FIREBASE_PROJECT_ID` (padrão `lodiadvocacia-79fd5`), `FIRESTORE_API_BASE_URL` (padrão API oficial), `PUBLIC_SITE_ORIGIN` (padrão `https://lodiadvocacia.com.br`).

No build do frontend, a indexação visual só é ativada explicitamente com `VITE_EDITORIAL_INDEXING_ENABLED=true` em produção. A feature flag da publicação editorial existente foi preservada e continua desativada por padrão.

## Homologação executada

- Suíte principal: **215/215 aprovados**, incluindo 9 testes novos de SEO que cobrem:
  - metadados/HTML inicial sem JavaScript, canonical individual, imagem absoluta, OG/Twitter e JSON-LD válido;
  - escape de HTML e JSON-LD; unicidade de title/description no template;
  - rejeição de ausente, rascunho/arquivado, snapshot inválido, IndexedDB local e conflito legado;
  - sitemap estático, preservação das páginas existentes, inclusão/exclusão de artigos e ausência de `/admin`, `/auth` e `pages.dev`;
  - `robots.txt` com sitemap e bloqueio administrativo;
  - Function de artigo e de sitemap com flag desligada (404/noindex e sitemap base sem consulta ao Firestore) e com flag ligada;
  - opção explícita de robots e `og:type=article` no adaptador visual.
- Regras Firestore isoladas em `demo-lodi-advocacia-tests:18085`: **35/35 aprovados**.
- Typechecks de frontend, testes/Functions e Worker; build de produção; `git diff --check`: aprovados. Avisos existentes de Browserslist e chunk mantidos.

Os testes das Functions usam o handler real e respostas REST/ASSETS simuladas; **não houve deploy nem homologação em Cloudflare Pages real**. Portanto ainda devem ser confirmados em preview autorizado: binding `ASSETS`, precedência das Functions sobre o fallback `_redirects` (`/* /index.html 200`), disponibilidade das variáveis e comportamento de cache.

## Limitações e pendências para ativação oficial

- Homologar as Functions e as variáveis no Cloudflare Pages real, incluindo preview e domínio principal.
- Publicar/validar as regras Firestore no projeto real antes de ativar a leitura pública via REST; a etapa não publicou regras nem acessou dados produtivos.
- Definir e homologar o fluxo de ativação controlada (`EDITORIAL_PUBLICATIONS_ENABLED` no Pages, build do frontend e flags correspondentes), mantendo a feature flag desligada por padrão até autorização.
- A limitação conhecida das FAQs/referências nas Firestore Rules permanece como registrada na FIX-02 e não foi reaberta nesta etapa.
- Somente os artigos editoriais dinâmicos recebem HTML inicial individual nesta etapa; as páginas institucionais/temáticas já existentes mantêm seu HTML SPA atual e foram preservadas no sitemap. Se for necessário HTML inicial individual para elas, isso deve ser tratado em etapa própria.
- A limpeza automática de objetos R2 órfãos não foi implementada, conforme restrição.

## Estado do ambiente

Nenhum commit, push, merge, deploy, publicação de regras, instalação de dependências, alteração de DNS ou acesso produtivo foi realizado. Os emuladores manuais e dados locais existentes foram preservados.
