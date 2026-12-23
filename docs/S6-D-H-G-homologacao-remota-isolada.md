# S6-D-H-G — homologação remota isolada

Data: 23/12/2026. Estado: **configuração parcial; deployment Pages bloqueado até confirmar a proteção nativa de previews**.

## Baseline e proteção

- Branch local `editorial-preview` criada a partir de `9f4842fac5313bde804f13055ec483883581be29`. As alterações locais da S6-D-H-E/F foram preservadas. Nenhum commit, push ou deploy do Pages foi realizado nesta etapa.
- O token temporário foi lido sem eco, validado e usado apenas em memória do processo e arquivo temporário RAM com modo `0600`. A API autorizou leitura e criação de aplicações e políticas Access. O token e o caminho temporário foram removidos do `/dev/shm` ao final.
- Criada a aplicação `Lodi Editorial Preview - Pages previews`, para `*.lodi-advocacia.pages.dev`, com política `allow` apenas para o e-mail do proprietário. A API confirmou domínio e política; o domínio oficial `lodiadvocacia.com.br` não pertence ao alvo.
- A aplicação genérica não comprovou interceptação das URLs administradas pelo Pages: a sondagem HTTP não mostrou redirecionamento de Access. A documentação do Pages exige habilitar **Settings → General → Enable access policy**, que protege os URLs hash dos deployments. Por isso, previews foram devolvidos ao estado `none`; não houve publicação. A página Settings → General foi aberta no navegador para essa configuração.
- O middleware existente adiciona `X-Robots-Tag: noindex, nofollow` e o sitemap de preview é vazio. O Pages também documenta `noindex` automático em deployments de preview, mas a verificação HTTP depende de um deployment protegido. `noindex` não substitui Access.

## Mídia sem endpoint público do Worker

- Criada a rota Pages `/v1/media/*` para invocar o Worker separado por Service Binding `PREVIEW_MEDIA_SERVICE`. Em produção, ou sem perfil de preview, origem exata e binding, a rota falha fechada. Escritas exigem `Origin` do preview. As URLs de mídia devolvidas pelo Worker são convertidas para a mesma origem do Pages, sem alterar as chaves dos objetos. As respostas do gateway usam `no-store` e `noindex`.
- O Worker `lodi-editorial-preview-media` foi implantado na versão `cdcd7449-cf9c-47ce-8a20-150d42bef5ea`; a API está habilitada, mas `workers.dev` e URLs de preview continuam desligados. Seu único binding R2 é `lodiadvocacia-editorial-preview`. **Não é necessário endpoint público próprio**: Pages chama por Service Binding. A chamada local foi validada; o fluxo remoto precisa de deployment Pages.
- O ambiente Pages Preview agora tem Service Binding `PREVIEW_MEDIA_SERVICE → lodi-editorial-preview-media`; `VITE_MEDIA_API_URL` e `PUBLIC_MEDIA_ORIGIN` apontam para a origem planejada do Pages, e `PREVIEW_WORKER_ORIGIN` para o Worker isolado. A configuração de produção foi comparada antes/depois e não mudou.

## Validações e publicação pendente

- Testes locais do gateway: 4/4 aprovados. Suíte principal: 229/229 aprovados. Typechecks frontend, testes e Worker aprovados. Build de produção Vite e compilação das Pages Functions com Wrangler aprovados; `git diff --check` aprovado. O build Vite manteve o aviso preexistente de chunk superior a 500 kB.
- Ainda não foram executados os cenários remotos de login, artigo fictício, upload, publicação, leitura por slug, HTML inicial, metadados, sitemap, arquivamento e acesso indevido. Dados fictícios do Firebase foram preservados.
- Para prosseguir: habilitar a política nativa de Access nas configurações gerais do Pages e validar que o proprietário consegue autenticar e que uma sessão anônima é bloqueada nos previews hash e alias. O controle de branches permanece `none`. Após confirmar isso, habilitar somente `editorial-preview`, fazer commit e push dessa branch e testar o deployment. Se a proteção nativa não puder ser ativada sem cobrança, manter previews desativados.
- Rollback do preview futuro: desabilitar a branch de preview no Pages e a API do Worker separado; manter produção e dados fictícios intactos; remover eventual deployment/Access de preview apenas com avaliação específica. Nesta etapa não há deployment novo a reverter.

Fontes: [Cloudflare Pages — acesso a previews](https://developers.cloudflare.com/pages/configuration/preview-deployments/), [Pages Functions — Service Bindings](https://developers.cloudflare.com/pages/functions/bindings/), [Cloudflare Zero Trust — configuração](https://developers.cloudflare.com/cloudflare-one/setup/).
