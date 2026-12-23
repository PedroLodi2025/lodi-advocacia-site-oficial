# S6-D-H-G — homologação remota isolada

Data: 23/12/2026. Estado: **criação, upload, publicação, leitura por slug e arquivamento homologados no preview isolado**.

## Branch, deployment e proteção

- A branch `editorial-preview` deriva de `9f4842fac5313bde804f13055ec483883581be29`. Os commits `f0614f254e605d7f3ba3a5916a7fa62ba9cd915a`, `e933190a3c250ef174f1e780340447065a89eea8`, `cbe15cc2fac9955cdf9d4f631b3cadf55dc3fb37`, `59ff864`, `66d0410`, `82938580` e `e135aab` configuram o preview isolado e corrigem sua identificação, confirmação, validação de mídia, mensagem de sucesso e leitura por slug. Foram enviados somente para `origin/editorial-preview`.
- Deployments de correção do toast e do slug: `582d8da5-fc5a-47a3-a61d-ca988dc228eb` (`66d0410`) e `d599d70b-3018-4cb7-bae5-a70d2449e4b2` (`82938580`), ambos concluídos. Alias `editorial-preview.lodi-advocacia.pages.dev`.
- O proprietário confirmou a aplicação Cloudflare Access associada ao Pages, com uma regra Allow limitada ao proprietário. O navegador autenticado carregou a home e `/admin`; a conta fictícia do Firebase de preview também autenticou. Sem sessão, alias e URL de deployment retornam HTTP 302 para Access. O domínio oficial retornou HTTP 200 sem redirecionamento.
- Pages mantém `main` como branch produtiva e inclui somente `editorial-preview` nos previews. `main` e `origin/recovery/site-modernization` permaneceram em `5776a79bd315215f9f6123d876c5b1aefb23e0e1`.
- O ambiente Preview usa o projeto Firebase separado `lodi-editorial-preview-79fd5`, o Worker `lodi-editorial-preview-media` e o bucket `lodiadvocacia-editorial-preview`. Publicação está habilitada somente no Preview; indexação permanece desativada. Produção não foi modificada.

## Gateway de mídia

- Pages `/v1/media/*` invoca o Worker separado por Service Binding `PREVIEW_MEDIA_SERVICE`. A rota falha fechada fora do Preview, com origem não autorizada ou sem binding. Escritas exigem a origem do preview e as URLs retornadas usam a mesma origem Pages.
- Worker implantado na versão `cdcd7449-cf9c-47ce-8a20-150d42bef5ea`, com `workers.dev` e URLs de preview desligados. Seu único binding R2 aponta ao bucket de homologação. Não houve acesso ao bucket produtivo.

## Correção de rótulos e validações

- A primeira implantação foi ignorada antes de habilitar o preview; isso causou a tela “Deployment Not Found”. O Pages criou depois deployments válidos, e o alias passou a apontar ao atual acima.
- A homologação visual revelou rótulos incorretos de produção no editor apesar da configuração isolada. Agora a identificação e o aviso/modal de publicação deixam explícito que os dados e a publicação ficam somente no preview protegido e não alteram o site oficial.
- A primeira tentativa de aprovar o artigo sintético chegou à validação final do snapshot e foi recusada por allowlist de URL incompleta. O modelo aceitava `media.lodiadvocacia.com.br`, enquanto o Worker isolado retorna URLs `editorial-preview.lodi-advocacia.pages.dev/v1/media/artigos/editorial/<sha256>.webp`. Após ajustar o modelo e as Rules exclusivas do preview, a nova tentativa publicou o snapshot e a imagem própria ficou disponível pela URL durável do preview.
- Criado `firestore.preview.rules`, cópia isolada das Rules com permissão apenas para esse host e caminho de mídia determinístico. `firebase.preview.json` agora aponta para esse arquivo. As Rules foram implantadas com ID explícito `lodi-editorial-preview-79fd5`; `firestore.rules` e as Rules produtivas não foram alteradas.
- A validação TypeScript aceita o host exato do preview. A suíte principal passou com 230 testes; testes de regras passaram 37/37 com Rules gerais e 37/37 com Rules de preview, ambos em `demo-lodi-advocacia-tests:18085`. `check`, `check:tests`, `check:worker`, build e `git diff --check` passaram. Persistem os avisos conhecidos de Browserslist antigo e chunk acima de 500 kB.
- O navegador confirmou login, persistência do rascunho após atualização e texto de confirmação limitado ao preview. A primeira tentativa chegou à validação do snapshot, mas não criou publicação. Após aplicar a allowlist de URL, a segunda tentativa criou o snapshot da versão 1; o cartão passou a exibir `Publicado`. Leitura autenticada do Firestore confirmou o snapshot `published`, 3 blocos, 4 FAQs, slug e canonical corretos, com host de imagem do preview. As verificações posteriores da rota, mídia e SEO estão registradas abaixo.

## Correção da leitura por slug no runtime Cloudflare

- A home do preview exibiu o artigo e a imagem própria publicada. A navegação direta e o botão de leitura retornaram HTTP 404. O ajuste de extração do slug no commit `82938580` (deployment `d599d70b-3018-4cb7-bae5-a70d2449e4b2`) não resolveu a falha.
- A execução da Pages Function em `workerd` (Miniflare instalado, data de compatibilidade do preview `2026-12-14`) reproduziu o 404. O `fetch` nativo havia sido armazenado e invocado como método de um objeto de configuração, o que causou `Illegal invocation` no Cloudflare. A exceção interceptada impedia a leitura e produzia o falso 404. Node.js não reproduz essa incompatibilidade.
- A configuração agora encaminha a chamada por uma função de seta. Com o mesmo Firebase de homologação e o mesmo slug reais, `workerd` retornou HTTP 200 na consulta e na rota, com título, canonical e `X-Robots-Tag: noindex, nofollow`. O teste usou a função da rota e uma resposta HTML sintética do binding ASSETS. A homologação no navegador protegido continua pendente.
- A regressão simula um `fetch` que rejeita o contexto incorreto. Foram aprovados 18 testes de SEO, isolamento e gateway de mídia, os três typechecks, build e `git diff --check`. Não houve mudanças nas Rules nessa correção.
- O deployment `fc58a9b2-ebc0-4489-bab7-f62364f2bf5f`, commit `e135aab6edc6c0f7f7e05f355e9512d38de45b0e`, concluiu com sucesso na branch exclusiva `editorial-preview`. A navegação real no Firefox com a sessão Access do proprietário mostrou o artigo, o banner, o breadcrumb, o primeiro bloco e sua imagem. O HTML inicial consultado pelo modo de código-fonte do navegador contém title, description, canonical, Open Graph, Twitter Card, JSON-LD e `noindex,nofollow`, com URLs do preview. O sitemap retornou `<urlset/>`, como previsto para a homologação sem indexação.
- Sem autenticação, o alias e a URL por hash do novo deployment responderam HTTP 302 para Access. O domínio oficial respondeu HTTP 200. `main`, `origin/main` e `origin/recovery/site-modernization` continuam em `5776a79bd315215f9f6123d876c5b1aefb23e0e1`. O artigo foi arquivado no preview após a conferência.
- O artigo foi arquivado pelo administrador fictício autenticado exclusivamente no projeto `lodi-editorial-preview-79fd5`. A Rules aceitou a transição `published → archived`, preservando o snapshot e alterando somente `status`, `unpublished_at` e `unpublished_by`; a autoria do arquivamento corresponde ao UID autenticado. A consulta pública `status == published` deixou de retornar o slug. O teste da Pages Function no `workerd` retornou HTTP 404 para a rota individual, sem HTML do artigo nem canonical de publicação. A consulta não encontrou outros snapshots publicados no projeto.
- O Firestore produtivo não participou da operação. A alteração foi direcionada ao projeto de preview confirmado, e `main` e `origin/main` permaneceram no baseline informado. O bucket, Worker, demais Rules e outros dados não foram escritos durante o arquivamento.

## Encerramento e rollback

- Fluxo completo de publicação e arquivamento concluído para o artigo fictício. O snapshot permanece no Firebase de preview como `archived` para auditoria administrativa.
- Rollback: desabilitar a branch `editorial-preview` na allowlist Pages para interromper novas implantações. Manter o Access enquanto houver deployments acessíveis. Se necessário, desativar `MEDIA_API_ENABLED` no Worker de preview e remover os deployments de homologação após autorização específica, preservando o Firebase e o R2 de teste para análise. Produção permanece independente desse procedimento.

Fontes: [Cloudflare Pages — acesso a previews](https://developers.cloudflare.com/pages/configuration/preview-deployments/), [Pages Functions — Service Bindings](https://developers.cloudflare.com/pages/functions/bindings/), [Cloudflare Zero Trust — configuração](https://developers.cloudflare.com/cloudflare-one/setup/).

Referência da correção: [Cloudflare Workers — Illegal invocation](https://developers.cloudflare.com/workers/observability/errors/#illegal-invocation-errors).
