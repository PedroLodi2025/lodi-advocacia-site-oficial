# S6-D-G-I — habilitação do modo de produção editorial

## Escopo

Implementação mínima do modo `production` do Lodi Editorial, separação da IA local em relação ao ambiente de persistência, proteção contra ativação acidental, arquivamento de publicações pelo administrador e correção da data exibida nos cards. Nenhuma conexão com Firebase/Worker/R2 reais, deploy, publicação de regras, commit ou limpeza de dados foi executada.

## Mudanças realizadas

### 1. Configuração explícita do ambiente editorial

`client/src/lib/editorialFeatureFlag.ts` centraliza um resolvedor puro (`resolveEditorialRuntimeConfig`) com os modos `memory`, `emulator` e `production`:

- `VITE_EDITORIAL_DRAFTS_MODE`: `memory` (padrão), `emulator` ou `production`.
- `VITE_EDITORIAL_PRODUCTION_ENABLED=true`: autorização explícita para usar o Firebase real no modo `production`.
- `VITE_EDITORIAL_PUBLICATIONS_ENABLED=true`: autorização explícita de leitura/publicação pública; permanece desligada por padrão e é independente da escolha do modo.
- `VITE_MEDIA_API_URL`: obrigatório para publicar oficialmente (mídia durável via Worker);
- `VITE_EDITORIAL_INDEXING_ENABLED=true`: indexação somente com build de produção e publicação explicitamente autorizada.
- `VITE_EDITORIAL_AI_LOCAL_ENABLED=true`: disponibilidade da IA local no servidor de desenvolvimento, independente do modo de persistência.

Combinações incompatíveis falham fechadas com mensagem clara, sem fallback silencioso para memória:

- `production` + `VITE_FIREBASE_EMULATOR=true`;
- `production` sem `VITE_EDITORIAL_PRODUCTION_ENABLED=true`;
- `VITE_EDITORIAL_PRODUCTION_ENABLED=true` fora do modo `production`;
- modo de armazenamento desconhecido.

`client/src/lib/firebase.ts` só conecta emuladores no modo `emulator` (ou com pedido explícito fora de `production`). O modo `emulator` continua usando o Firestore Emulator local; `memory` continua isolado para testes.

### 2. Reutilização do contrato Firestore em produção

`client/src/lib/editorialDrafts.ts`:

- `firestoreDraftStore` foi extraído para `createFirestoreDraftStore(database)`, reutilizado pelos modos `emulator` e `production` sem duplicar lógica.
- `resolveEditorialDraftStore` seleciona o store por runtime, aplica a validação de configuração e não cai para memória quando a configuração produtiva está incompleta.
- No modo `production`, a operação `publish` exige, além da configuração do runtime, `publicationsEnabled` e mídia durável configurada; caso contrário lança erro antes de tocar no Firestore/Worker.
- Mensagens de erro e toast deixam de afirmar “ambiente local/emulador” quando o modo selecionado é `production`.
- A confirmação humana de publicação existente foi mantida e o texto do modal/etiquetas do painel agora distinguem homologação local de publicação oficial. Indicadores mostram `Memória local`, `Firestore Emulator local` ou `Firebase de produção`.

### 3. IA local preservada e separada do ambiente de persistência

- `EditorialEditor` deixou de condicionar o assistente a `EDITORIAL_DRAFTS_MODE === 'emulator'` e passou a usar `EDITORIAL_AI_LOCAL_ENABLED` (além de `DEV` e `user.isAdmin`).
- O middleware continua `apply: 'serve'`, restrito a `127.0.0.1`, com validação de `Host`, `Origin`, cookie de sessão, autorização administrativa e limites existentes; o `llama-server` permanece local e não vai para o bundle público.
- `scripts/editorial-ai/local-api.ts` ganhou configuração explícita de autenticação (`EDITORIAL_AI_AUTH_MODE=emulator|production`):
  - `emulator` mantém `127.0.0.1:9099/8085`, e-mail `@demo.test` e perfil admin no emulador;
  - `production` usa os endpoints públicos do Identity Toolkit/Secure Token/Firestore com `FIREBASE_API_KEY` e `FIREBASE_PROJECT_ID` fornecidos fora do Git, exige perfil `role=admin` e valida audiência/expiração/sub da sessão. Sem configuração válida, verificação falha fechada.
- `verifyDemoAdminToken`/`verifyLocalSessionProof` foram preservados como invólucros do modo emulator.

### 4. Perfil local explícito

`scripts/editorial-local-profile.ts` e `scripts/editorial-local.ts`:

- `npm run editorial:local` / `--profile emulator`: sobe/restaura emuladores, inicia IA e Vite com `VITE_EDITORIAL_AI_LOCAL_ENABLED=true` e `EDITORIAL_AI_AUTH_MODE=emulator`.
- `npm run editorial:local:production` / `--profile production`: perfil explícito para futura conexão autenticada real. Não sobe Auth/Firestore Emulators, não executa `emulator:restore`, define `draftsMode=production`, `productionEnabled=true`, `firebaseEmulator=false`, AI local habilitada e auth de IA em `production`; exige `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY` e `VITE_MEDIA_API_URL` fora do Git. Não define `VITE_EDITORIAL_PUBLICATIONS_ENABLED` por padrão (publicação oficial continua desligada até autorização explícita). Esse perfil não foi executado nesta etapa para não acessar serviços reais.

### 5. Ajustes funcionais pontuais

- **Arquivamento:** adicionado `archive(slug, archivedBy)` ao contrato `EditorialDraftStore`, implementado em memória e Firestore (`status=archived`, `unpublished_at`, `unpublished_by`, validação do snapshot, transação). O painel exibe `Arquivar` apenas para publicações ativas, com modal de confirmação; o artigo deixa de aparecer publicamente/SEO/sitemap, mantém o snapshot e só pode ser republicado em revisão posterior aprovada. As Rules já cobriam a transição e não precisaram ser alteradas.
- **Data dos cards:** criado `formatArticleDate` (`client/src/lib/articleDates.ts`), usado no card da home e na tabela legada do painel. Usa `created_at` quando é timestamp e interpreta `YYYY-MM-DD` como data civil local, evitando o deslocamento de um dia causado por `new Date('YYYY-MM-DD')` em UTC.
- **Artigos históricos no ambiente manual:** a coleção legada `articles` do Firestore Emulator manual está vazia (`{}`). O script `restore-local-editorial.mjs` só cria perfil administrativo e rascunho fictício; não há fixtures dos quatro artigos históricos no emulador manual. Isso não é regressão de código: rotas, imagens e destinos históricos permanecem cobertos pelas suítes; nenhum dado foi alterado ou semeado nesta etapa.

## Homologação executada

- Suíte principal: **221/221 aprovados** (inclui `tests/editorial-production.test.ts` com separação de modos, rejeição de combinações, ausência de fallback, guarda de publicação/mídia, perfil local produtivo simulado, IA local + auth real simulada, arquivamento e data).
- Regras Firestore isoladas em `demo-lodi-advocacia-tests:18085`: **36/36 aprovados**, incluindo `createFirestoreDraftStore` real contra emulador com criação, edição, publicação e arquivamento.
- Typechecks de frontend, testes/Functions e Worker; build de produção; `git diff --check`: aprovados. Avisos existentes de Browserslist e chunk mantidos.

## Configuração futura (não configurar valores secretos no repositório)

Ambiente local de homologação (emuladores):

- `VITE_EDITORIAL_PANEL_ENABLED=true`
- `VITE_EDITORIAL_DRAFTS_MODE=emulator`
- `VITE_FIREBASE_EMULATOR=true`
- `VITE_EDITORIAL_AI_LOCAL_ENABLED=true`
- `EDITORIAL_AI_AUTH_MODE=emulator`
- Opcional para leitura pública local: `VITE_EDITORIAL_PUBLICATIONS_ENABLED=true`
- `EDITORIAL_AI_API_KEY`, `EDITORIAL_AI_EXECUTABLE`, `EDITORIAL_AI_MODEL` (ou `scripts/editorial-ai/config.local.env` ignorado)

Futura execução local contra Firebase/Worker produtivos (perfil `production`, não executada):

- `FIREBASE_PROJECT_ID=lodiadvocacia-79fd5`
- `FIREBASE_API_KEY` (chave pública do app web, fora do Git)
- `VITE_MEDIA_API_URL=https://media.lodiadvocacia.com.br`
- `VITE_EDITORIAL_AI_LOCAL_ENABLED=true`, `EDITORIAL_AI_AUTH_MODE=production`, `EDITORIAL_AI_API_KEY`, `EDITORIAL_AI_EXECUTABLE`, `EDITORIAL_AI_MODEL`
- Publicação/leitura oficial: somente quando autorizado, `VITE_EDITORIAL_PUBLICATIONS_ENABLED=true`; indexação somente em build de produção com `VITE_EDITORIAL_INDEXING_ENABLED=true`; Pages Function exige `EDITORIAL_PUBLICATIONS_ENABLED=true` e `FIREBASE_API_KEY` no ambiente do Pages (ver `S6-D-G-F-seo-indexacao.md`).

## Procedimento de ativação e rollback

1. Homologar em preview local o perfil `editorial:local` (emuladores) e depois o perfil `production` apontando para Firebase/Worker de homologação autorizados, sem ativar `VITE_EDITORIAL_PUBLICATIONS_ENABLED`.
2. Conferir criação/edição/arquivamento no painel com admin real; confirmar que o modal de publicação mostra o texto de site oficial e que o botão permanece desabilitado sem mídia/publicação autorizadas.
3. Publicar Rules e Worker conforme checklist de `S6-D-G-G-homologacao-final.md`; manter Pages com `EDITORIAL_PUBLICATIONS_ENABLED` ausente.
4. Autorizar publicação (`VITE_EDITORIAL_PUBLICATIONS_ENABLED=true`) e validar snapshot, URLs duráveis, rota pública e SEO; por último ativar a flag de indexação.
5. Rollback: remover `VITE_EDITORIAL_PUBLICATIONS_ENABLED`/`VITE_EDITORIAL_INDEXING_ENABLED` e republicar o frontend; para emergência, `EDITORIAL_PUBLICATIONS_ENABLED=false` no Pages (404/noindex e sitemap base); não excluir dados/snapshots. Arquivamento lógico permanece disponível para retirada individual.

## Limitações e pendências dependentes de homologação produtiva

- Firebase Auth/Identity Toolkit/Firestore e Worker/R2 reais não foram acessados; os fluxos de produção/auth real foram validados apenas com adaptadores/fetch simulados e emulador isolado.
- O perfil local `production` ainda depende de homologação real de credenciais públicas/chave, CORS do Worker, Worker publicado e Rules publicadas.
- Limitações conhecidas mantidas: validação individual de FAQs/referências nas Rules e objetos R2 órfãos sem limpeza automática; não reabertas.
- Não há exclusão física nem interface de desarquivamento; a retirada pública usa arquivamento lógico.
- A IA local continua indisponível no site público; o assistente depende do servidor local de desenvolvimento e de suas proteções de loopback/sessão.
