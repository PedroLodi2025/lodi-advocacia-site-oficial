# S6-D-G-CHECKPOINT — consolidação editorial

## Resumo do checkpoint

Consolida o ciclo S6-D-G-B até S6-D-G-I no 71º commit da branch `recovery/site-modernization`, a partir do checkpoint anterior `50c0677a4abea325ae3f002d9666995b24b85dbb`.

**Validação automatizada registrada: 257 testes aprovados** — 221 da suíte principal + 36 de regras Firestore no emulador isolado `demo-lodi-advocacia-tests` (porta `18085`). Typechecks de frontend, testes/Functions e Worker, build de produção e `git diff --check` também aprovados.

Este documento registra homologação local/automatizada. **Não declara homologação efetiva de Firebase, Worker, R2 ou Cloudflare Pages produtivos**, que não foram acessados nesta etapa.

## Funcionalidades implementadas no ciclo

| Etapa | Entrega consolidada |
| --- | --- |
| S6-D-G-B / FIX-01 / FIX-02 | Segurança de snapshots e publicações no Firestore: validação de conteúdo, autoria, revisão, slug, estados, arquivamento, limites de payload e correção do limite de 1.000 expressões nas Rules. Limitação conhecida registrada: FAQs e referências não são validadas individualmente nas Rules. |
| S6-D-G-C | Preparação de imagens próprias, estágio privado, chaves estáveis, retomada idempotente, prevenção de duplicidade, seleção de referências jurídicas e integração ao fluxo local de publicação. |
| S6-D-G-D | Leitura pública local em `/artigos/:slug` com snapshots publicados, home e leitura complementar; bloqueio de rascunhos/incompletos/arquivados; preservação dos quatro artigos históricos e feature flag desativada por padrão. |
| S6-D-G-E | Armazenamento durável de imagens editoriais pelo Worker/R2 existente: `POST /v1/media/editorial/staging` privado e `POST /v1/media/editorial/promote` idempotente, autenticação admin, transação de promoção das URLs no rascunho/snapshot e guarda de ativos compartilhados. Testado com handler real do Worker e R2 simulado. |
| S6-D-G-F | SEO e indexação: Cloudflare Pages Functions para `/artigos/:slug` (`title`, description, canonical, Open Graph, Twitter Card, JSON-LD `BlogPosting`) e `/sitemap.xml` dinâmico; 404/noindex para indisponíveis; sitemap estático com páginas existentes; robots atualizado; feature flag de indexação desligada por padrão. Testado com REST/ASSETS simulados; sem deploy em Pages. |
| S6-D-G-G | Homologação final integrada por mapeamento das suítes, preservação do legado estrito e checklist de ativação/rollback produtivos. |
| S6-D-G-I | Modo `production` explícito e fail-closed, `createFirestoreDraftStore` reutilizável, publicação oficial condicionada a autorização explícita + mídia durável + confirmação humana, IA local desacoplada do modo de persistência com autenticação configurável `emulator|production`, perfil local `editorial:local:production`, arquivamento de artigos publicados pelo administrador e correção da data dos cards. |

### Ajustes funcionais incluídos no fechamento

- Arquivamento lógico de artigos publicados pelo administrador, com remoção da exibição pública/SEO/sitemap e preservação do snapshot; republicação somente em revisão posterior.
- Data dos cards formatada com `formatArticleDate`, usando timestamp em fuso local ou data civil `YYYY-MM-DD` sem deslocamento UTC.
- Diagnóstico do ambiente manual: a coleção legada `articles` do Firestore Emulator manual está vazia porque as fixtures locais só criam perfil administrativo e rascunho fictício; trata-se de ausência de fixtures, não de regressão das rotas/artigos históricos.

## Homologação manual registrada

O proprietário homologou manualmente, no ambiente local, a criação, o salvamento, a aprovação, a publicação e a leitura pública local dos artigos (S6-D-G-I), após a preparação do ambiente descrita em S6-D-G-H. O ambiente local permaneceu em emuladores (`Auth 9099`, `Firestore 8085`), Vite (`5174`) e IA local via `llama-server` (`12401`, Gemma 4 12B Q4_0 em Vulkan), sem acesso produtivo.

## Pendências exclusivas de produção

- Homologar Firebase Auth/Firestore, Worker de mídia, bucket R2 e URLs públicas definitivas em ambiente autorizado.
- Publicar e validar as Firestore Rules e o Worker de mídia; confirmar CORS, credenciais públicas e variáveis do Pages.
- Homologar Cloudflare Pages Functions em preview real (binding `ASSETS`, precedência sobre `_redirects`, cache) e o SEO externo (WhatsApp/Facebook, Rich Results, Search Console).
- Configurar e validar o perfil local `production` e a autenticação administrativa real do middleware de IA sem expor o `llama-server`.
- Seguir o checklist e a ordem segura de ativação/rollback de `S6-D-G-G-homologacao-final.md`; manter publicação oficial e indexação desligadas por padrão até autorização.
- Limitações conhecidas mantidas (não reabertas): validação individual de FAQs/referências nas Rules e objetos R2 órfãos sem limpeza automática; não há exclusão física nem interface de desarquivamento.

## Arquivos e estado Git

O commit consolida as alterações locais de S6-D-G-B a S6-D-G-I: cliente React/TSX, regras Firestore, Worker/R2, Functions de SEO, scripts de perfil local/IA, testes, documentação das etapas e este checkpoint. Não são versionados credenciais/segredos, `config.local.env`, logs, dados de emuladores, modelos GGUF ou imagens particulares.
