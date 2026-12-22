# S6-D-G-G — homologação final integrada

## Escopo

Consolidação da homologação funcional do Lodi Editorial e preparação do próximo checkpoint Git. Nenhuma nova funcionalidade, refatoração, commit, push, merge, deploy, acesso produtivo, instalação, alteração de DNS ou limpeza de dados foi executada.

## Funcionalidades homologadas (dados fictícios / ambiente local)

A homologação integrada reutilizou as suítes existentes. O mapa abaixo relaciona cada etapa do fluxo ao teste que a cobre; a aprovação é automatizada/local, não substitui a conferência humana final.

| Etapa | Cobertura efetiva |
| --- | --- |
| Autenticação e autorização administrativa | `tests/security.test.ts`, `tests/auth-state.test.ts`, casos de admin/anônimo/usuário comum e perfis em `tests/firestore-rules.emulator.test.ts` |
| Criação manual, edição, salvamento e exclusão de rascunho | `tests/editorial-editor.test.ts`, `tests/editorial-model.test.ts`, ciclo completo nas regras emuladas |
| Pesquisa jurídica, RAG e conferência | `tests/legal-research.test.ts`, `tests/editorial-preview.test.ts` |
| Geração assistida pela IA local e supervisão do processo | `tests/editorial-ai-local.test.ts`, `tests/editorial-ai-manager.test.ts` (inclui middleware exclusivo de desenvolvimento e ausência de exposição pública) |
| Importação e processamento de imagem própria | `tests/editorial-media.test.ts`, `tests/editorial-publication-package.test.ts`, `tests/editorial-durable-media.test.ts` |
| Seleção de referências jurídicas | `tests/legal-research.test.ts`, `tests/editorial-publication-package.test.ts`, regras de `legal_references` em `tests/firestore-rules.emulator.test.ts` |
| Pré-visualização administrativa protegida | `tests/editorial-preview.test.ts`, `tests/editorial-editor.test.ts` |
| Aprovação e publicação local | `tests/editorial-editor.test.ts`, `tests/editorial-publication-package.test.ts`, `tests/editorial-durable-media.test.ts`, ciclo editorial em `tests/firestore-rules.emulator.test.ts` |
| Publicação com mídia durável e retomada | `tests/editorial-durable-media.test.ts` (Worker real + R2 simulado), `tests/editorial-publication-package.test.ts` |
| Exibição na home, rota individual e leitura complementar | `tests/editorial-public.test.ts`, `tests/navigation.test.ts` |
| Metadados SEO iniciais, JSON-LD e sitemap | `tests/editorial-seo.test.ts` (Pages Functions com REST/ASSETS simulados) |
| Arquivamento e retirada da exibição pública | regras de arquivamento e leitura anônima em `tests/firestore-rules.emulator.test.ts`; ocultação/lista/sitemap em `tests/editorial-public.test.ts` e `tests/editorial-seo.test.ts` |
| Históricos, páginas institucionais/temáticas e legado | `tests/legal-page.test.ts`, `tests/navigation.test.ts`, `tests/editorial-public.test.ts`, `tests/firestore-rules.emulator.test.ts` |
| Isolamento da IA local no build | `assistantEnabled` exige `DEV` + modo emulator; middleware `apply: 'serve'`; busca no bundle de produção não encontrou `/api/editorial-ai`, `12401` ou `EDITORIAL_AI_API_KEY` |

## Validações efetivamente executadas

| Comando | Resultado |
| --- | --- |
| `npm test` | **215/215 aprovados** (15 conjuntos, 0 falhas) |
| `npm run test:rules` | **35/35 aprovados** em `demo-lodi-advocacia-tests`, loopback `18085` |
| `npm run check` | aprovado |
| `npm run check:tests` | aprovado (inclui `functions/**/*.ts`) |
| `npm run check:worker` | aprovado |
| `npm run build` | aprovado; `dist/public` contém `sitemap.xml`, `robots.txt` e fallback SPA |
| `git diff --check` | aprovado |
| `git status --short` | verificado; alterações locais preservadas |

Total efetivo: **250 testes** (215 principais + 35 de regras). Avisos existentes de Browserslist e tamanho do chunk permanecem; não há falha funcional conhecida nas validações executadas.

## Validações manuais ainda necessárias

- Revisão jurídica humana final de cada artigo, incluindo textos, imagens, ALT, FAQ e referências selecionadas.
- Execução manual completa no navegador com o servidor real da IA local (`llama-server`, porta `12401`, atualmente inativo), pois a etapa não iniciou o modelo; os testes de IA usam o contrato/simulação local.
- Conferência visual em desktop/mobile do editor, pré-visualização, home, rota individual e leitura complementar.
- Smoke em preview real do Cloudflare Pages: binding `ASSETS`, precedência das Functions sobre `_redirects`, cache e variáveis de ambiente.
- Validação externa de compartilhamento (WhatsApp/Facebook) e de dados estruturados (Rich Results/schema validator) após deploy autorizado.
- Smoke autenticado em R2/Firebase reais quando houver autorização para ambiente produtivo.

## Preservação do legado e flags

- Os quatro artigos históricos, suas rotas e imagens permanecem mapeados e protegidos contra colisão editorial.
- Páginas institucionais e temáticas continuam com suas rotas e ativos; o sitemap estático as preserva.
- O painel administrativo legado permanece disponível sem o editor novo por padrão.
- Não há duplicidade editorial: colisões de ID/slug/URL legada e destinos históricos são rejeitadas antes da publicação/leitura/SEO.
- Feature flags de produção continuam desligadas por padrão; não há `.env` local. O bundle de produção não expõe o middleware/porta da IA local e o editor assistido permanece restrito a desenvolvimento/emulador.
- A homologação local não representa homologação de R2, Firebase, Worker ou Cloudflare Pages produtivos.

## Pendências exclusivas de produção / bloqueios antes da ativação oficial

1. **Escrita editorial confiável em produção:** hoje `EDITORIAL_DRAFTS_MODE` só possui modos `memory` e `emulator`, e a leitura pública do frontend exige `DEV` + emulador. Ativar publicação oficial exige uma etapa autorizada própria para persistência/editor em produção e revisão dos gates, sem ocorrer nesta homologação.
2. **Lacuna conhecida das Rules:** FAQ e referências não são validadas individualmente pelo servidor; um administrador autorizado ainda pode escrever dados inválidos diretamente. Decisão arquitetural futura/escrita confiável permanece necessária, sem reabertura nesta etapa.
3. **R2/Worker produtivos:** homologar deploy, bucket, URL pública definitiva e staging privado; objetos órfãos não têm exclusão automática (limitação mantida).
4. **Cloudflare Pages Functions produtivas:** validar deploy e precedência sobre `_redirects`, além das variáveis de servidor/build.
5. **Firestore Rules produtivas:** publicar regras versionadas com backup e validação pós-deploy; `FIREBASE_API_KEY` público do Pages Function precisa ser configurado no ambiente (não versionado).
6. **SEO externo e ativação controlada:** validar preview, compartilhamento, JSON-LD e sitemap no domínio real após autorização.
7. **Operação de arquivamento:** não há interface administrativa de despublicação nesta etapa; a transição lógica está coberta nas Rules e o ocultamento público foi validado.

## Checklist objetivo de ativação (não executar sem autorização)

### Pré-condições
- [ ] Aprovar a etapa de escrita/editorial de produção (bloqueio 1) e decidir o tratamento da lacuna de FAQs/referências.
- [ ] Confirmar secrets/variáveis fora do Git e revisar permissões das contas Cloudflare/Firebase.
- [ ] Fazer backup/exportação dos dados e obter os snapshots anteriores das Rules e deployments.

### Cloudflare Pages
- [ ] Projeto GitHub/Pages, branch de produção, Node.js 22, comando `npm run build`, saída `dist/public`.
- [ ] Detectar `functions/` na raiz do projeto e validar as Functions em preview antes da produção.
- [ ] Configurar `EDITORIAL_PUBLICATIONS_ENABLED=true` somente quando a leitura pública oficial for autorizada.
- [ ] Configurar `FIREBASE_API_KEY` (chave pública do app web) e, se necessário, `FIREBASE_PROJECT_ID`, `FIRESTORE_API_BASE_URL`, `PUBLIC_SITE_ORIGIN`.
- [ ] Build vars: `VITE_MEDIA_API_URL=https://media.lodiadvocacia.com.br`; manter `VITE_FIREBASE_EMULATOR` ausente/falso; ativar `VITE_EDITORIAL_INDEXING_ENABLED` e `VITE_EDITORIAL_PANEL_ENABLED` apenas na ordem/etapa aprovadas.
- [ ] Conferir domínios `lodiadvocacia.com.br`/`www` e domínios autorizados do Firebase Auth; não publicar subdomínios antigos.

### Worker de mídia e R2
- [ ] Revisar `worker/wrangler.production.toml`: binding `MEDIA_BUCKET` → `lodiadvocacia-media`, domínio `media.lodiadvocacia.com.br`, `MEDIA_API_ENABLED=true`.
- [ ] Conferir `FIREBASE_PROJECT_ID`, `ALLOWED_ORIGINS` (`https://lodiadvocacia.com.br,https://www.lodiadvocacia.com.br`), `UPLOAD_RATE_LIMIT`, `UPLOAD_RATE_WINDOW_SECONDS`, `ADMIN_EMERGENCY_BLOCK_UIDS`; JWKS padrão.
- [ ] Deploy do Worker com smoke de autenticação/admin, upload, estágio privado negado publicamente, promoção idempotente e leitura pública somente de `visibility=public-authorized`.
- [ ] Confirmar disponibilidade de `https://media.lodiadvocacia.com.br/v1/media/artigos/editorial/{sha256}.webp`; preservar objetos existentes e política de não exclusão.

### Firestore
- [ ] Revisar e publicar `firestore.rules` (incluindo promoção durável `local -> r2` e leitura pública apenas `published`) no projeto correto, nunca pelo `.firebaserc` demo.
- [ ] Garantir perfis `users/{uid}` com `role=admin` apenas para pessoas autorizadas e bloqueios/desativações operacionais.
- [ ] Confirmar que snapshots publicados usam URLs públicas duráveis (não `/__editorial_media__/`), que históricos em `articles` permanecem intactos e que regras foram validadas no emulador isolado.

### Ordem segura de ativação das feature flags
1. Backup e janela de manutenção; publicar Rules com flags de publicação desligadas e validar negações/leituras.
2. Deploy do Worker em configuração de produção com smoke de mídia; manter frontend/Pages com flags editoriais desligadas.
3. Deploy do Pages com Functions presentes e `EDITORIAL_PUBLICATIONS_ENABLED` ausente/falso; validar site legado, 404/noindex em `/artigos/*`, sitemap base e artigos históricos.
4. Habilitar o fluxo editorial de produção em ambiente interno/preview (pré-condição 1) e publicar um artigo de teste aprovado com mídia durável; conferir snapshot, URLs e autorização.
5. Habilitar a leitura pública no frontend (na etapa que liberar o gate de produção), depois `EDITORIAL_PUBLICATIONS_ENABLED=true` no Pages e validar HTML inicial, 404, sitemap e compartilhamento em preview.
6. Somente ao final, ativar `VITE_EDITORIAL_INDEXING_ENABLED=true`, remover `noindex` do fluxo público, enviar sitemap ao Search Console e acompanhar indexação/compartilhamento.

## Procedimento de rollback

- **Exposição pública/SEO:** definir `EDITORIAL_PUBLICATIONS_ENABLED=false` no Pages (Functions voltam a 404/noindex e sitemap base) e desligar `VITE_EDITORIAL_INDEXING_ENABLED`/flags de publicação no build, republicando a versão anterior do Pages se necessário.
- **Worker/R2:** definir `MEDIA_API_ENABLED=false`, incluir UID em `ADMIN_EMERGENCY_BLOCK_UIDS` se houver suspeita de abuso, rollback do deployment do Worker; não excluir objetos R2 nem dados de artigos.
- **Firestore:** restaurar a versão anterior das Rules a partir do backup aprovado; não excluir documentos/snapshots; para retirar um artigo, usar transição lógica controlada já prevista (`status=archived`) quando houver operação autorizada.
- **Frontend:** rollback para o deployment anterior do Pages; preservar dados já persistidos e registrar o incidente sem limpeza automática.

## Estado final do Git e próximo checkpoint

- Branch: `recovery/site-modernization`.
- HEAD: `50c0677a4abea325ae3f002d9666995b24b85dbb`.
- Histórico: 70 commits.
- Working tree com as alterações locais das etapas S6-D-G-B a S6-D-G-F preservadas; nenhum arquivo staged, nenhum commit/deploy/push/merge realizado nesta etapa.
- Sugestão para o 71º commit:
  `feat(editorial): consolidate publication security, durable media and SEO (S6-D-G)`

## Estado do ambiente local

Vite (`5174`), Auth Emulator (`9099`) e Firestore Emulator manual (`8085`) permaneceram ativos e sem limpeza. O emulador isolado de testes (`18085`) foi iniciado/encerrado pelo script de regras. `llama-server` (`12401`) não estava ativo e não foi iniciado. Nenhum dado manual ou produtivo foi acessado ou alterado.
