# S6-D-H-G — homologação remota isolada

Data: 23/12/2026. Estado: **causa da falha de publicação identificada; Rules específicas de preview já aplicadas; nova implantação do cliente pendente**.

## Branch, deployment e proteção

- A branch `editorial-preview` deriva de `9f4842fac5313bde804f13055ec483883581be29`. Os commits `f0614f254e605d7f3ba3a5916a7fa62ba9cd915a`, `e933190a3c250ef174f1e780340447065a89eea8` e `cbe15cc` configuram o preview isolado e corrigem sua identificação e confirmação de publicação. Foram enviados somente para `origin/editorial-preview`.
- Deployment atual: `e7870f9a-3923-4292-b1e9-8e815058aa15`, commit `cbe15cc`, status `success`, alias `editorial-preview.lodi-advocacia.pages.dev`.
- O proprietário confirmou a aplicação Cloudflare Access associada ao Pages, com uma regra Allow limitada ao proprietário. O navegador autenticado carregou a home e `/admin`; a conta fictícia do Firebase de preview também autenticou. Sem sessão, alias e URL de deployment retornam HTTP 302 para Access. O domínio oficial retornou HTTP 200 sem redirecionamento.
- Pages mantém `main` como branch produtiva e inclui somente `editorial-preview` nos previews. `main` e `origin/recovery/site-modernization` permaneceram em `5776a79bd315215f9f6123d876c5b1aefb23e0e1`.
- O ambiente Preview usa o projeto Firebase separado `lodi-editorial-preview-79fd5`, o Worker `lodi-editorial-preview-media` e o bucket `lodiadvocacia-editorial-preview`. Publicação está habilitada somente no Preview; indexação permanece desativada. Produção não foi modificada.

## Gateway de mídia

- Pages `/v1/media/*` invoca o Worker separado por Service Binding `PREVIEW_MEDIA_SERVICE`. A rota falha fechada fora do Preview, com origem não autorizada ou sem binding. Escritas exigem a origem do preview e as URLs retornadas usam a mesma origem Pages.
- Worker implantado na versão `cdcd7449-cf9c-47ce-8a20-150d42bef5ea`, com `workers.dev` e URLs de preview desligados. Seu único binding R2 aponta ao bucket de homologação. Não houve acesso ao bucket produtivo.

## Correção de rótulos e validações

- A primeira implantação foi ignorada antes de habilitar o preview; isso causou a tela “Deployment Not Found”. O Pages criou depois deployments válidos, e o alias passou a apontar ao atual acima.
- A homologação visual revelou rótulos incorretos de produção no editor apesar da configuração isolada. Agora a identificação e o aviso/modal de publicação deixam explícito que os dados e a publicação ficam somente no preview protegido e não alteram o site oficial.
- A tentativa de aprovar o artigo sintético chegou à validação final do snapshot. A causa foi uma allowlist de URL incompleta: o modelo aceitava `media.lodiadvocacia.com.br`, enquanto o Worker isolado retorna URLs `editorial-preview.lodi-advocacia.pages.dev/v1/media/artigos/editorial/<sha256>.webp`. O snapshot não foi gravado. O rascunho permanece salvo; a confirmação de mídia promovida no R2 deve ser refeita ao retomar.
- Criado `firestore.preview.rules`, cópia isolada das Rules com permissão apenas para esse host e caminho de mídia determinístico. `firebase.preview.json` agora aponta para esse arquivo. As Rules foram implantadas com ID explícito `lodi-editorial-preview-79fd5`; `firestore.rules` e as Rules produtivas não foram alteradas.
- A validação TypeScript aceita o host exato do preview. A suíte principal passou com 230 testes; testes de regras passaram 37/37 com Rules gerais e 37/37 com Rules de preview, ambos em `demo-lodi-advocacia-tests:18085`. `check`, `check:tests`, `check:worker`, build e `git diff --check` passaram. Persistem os avisos conhecidos de Browserslist antigo e chunk acima de 500 kB.
- O navegador confirmou login, persistência do rascunho após atualização e texto de confirmação limitado ao preview. A publicação, leitura por slug, SEO, sitemap e arquivamento ainda aguardam o deployment da correção de URL e nova tentativa controlada.

## Próximos testes e rollback

- Após o novo deployment, reabrir o artigo sintético salvo (possivelmente no estado de revisão), repetir a aprovação uma vez, verificar a rota `/artigos/:slug`, imagem, metadados e sitemap, arquivar e confirmar que o domínio oficial não exibe o artigo.
- Rollback: desabilitar a branch `editorial-preview` na allowlist Pages, desligar `MEDIA_API_ENABLED` apenas no Worker de preview e, se necessário, remover o deployment e a aplicação Access dedicada. Não tocar `main`, projeto Firebase produtivo, Worker ou buckets existentes.

Fontes: [Cloudflare Pages — acesso a previews](https://developers.cloudflare.com/pages/configuration/preview-deployments/), [Pages Functions — Service Bindings](https://developers.cloudflare.com/pages/functions/bindings/), [Cloudflare Zero Trust — configuração](https://developers.cloudflare.com/cloudflare-one/setup/).
