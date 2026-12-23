# S6-D-H-F — preparação do preview com custo zero

Data: 22/12/2026. Nenhum recurso produtivo foi alterado.

## Cloudflare R2

- Conta confirmada pelo Wrangler autenticado e pela captura do proprietário.
- Captura do período 20/12–20/01: 412,02 kB de armazenamento agregado, zero operações A/B e US$ 0,00 de uso faturável. Buckets preexistentes: `cyberpost-media` (vazio) e `lodiadvocacia-media` (8 objetos, 412,02 kB).
- Criado apenas `lodiadvocacia-editorial-preview`, classe Standard, sem objetos. Listagem posterior confirmou os três buckets e preservação dos dois anteriores. O Worker produtivo e seus bindings não foram alterados.
- A franquia R2 Standard é compartilhada pela conta: 10 GB-mês, 1 milhão de operações classe A e 10 milhões classe B por mês. Os primeiros 100 mil buckets estão incluídos. O bucket vazio está dentro desses limites, mas uso futuro que exceda a franquia pode gerar cobrança na assinatura R2 existente. Não há garantia de custo zero para operações futuras. Fonte: [preços oficiais R2](https://developers.cloudflare.com/r2/pricing/).

## Firebase e Google Cloud

- Firebase CLI autenticado mostra apenas `lodiadvocacia-79fd5` como projeto Firebase acessível. A API Cloud Billing confirma que esse projeto não tem faturamento vinculado.
- A conta tinha nove projetos Google Cloud ativos antes desta etapa. Após autorização específica do proprietário, foi feita uma única tentativa de criação pelo Firebase CLI, sem opção de faturamento. O projeto `lodi-editorial-preview-79fd5` foi criado com sucesso e confirmado como `ACTIVE` nas APIs Google Cloud e Firebase; depois apareceu no Firebase CLI. Há agora dez projetos Google Cloud ativos visíveis e dois projetos Firebase acessíveis.
- A API Cloud Billing confirmou `billingEnabled=false` e ausência de conta de cobrança vinculada ao novo projeto. Assim, ele permanece sem faturamento pago; nenhuma associação a cobrança, contratação ou upgrade foi executada. O plano Spark oferece Auth e uma base Firestore gratuita por projeto, com limites próprios. Fonte: [planos Firebase](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans).

## Pendências

O projeto e o bucket separados estão configurados para homologação. A cota individual de criação de novos projetos continua desconhecida; não houve segunda tentativa de criação de projeto.

## Configuração de homologação concluída

- Criado um aplicativo Web `Lodi Editorial Preview` exclusivamente em `lodi-editorial-preview-79fd5`. A configuração Web do aplicativo foi obtida do próprio projeto, sem chave de serviço ou credencial privada no repositório.
- Habilitada a API Firestore apenas nesse projeto. Criado o banco `(default)` Standard em `southamerica-east1`, sem PITR e com proteção contra exclusão. A API Cloud Billing confirmou ausência de faturamento vinculado antes das operações.
- Habilitado Auth com e-mail e senha no projeto de homologação. Criada uma conta administrativa fictícia e o perfil correspondente em `users/{uid}`. Cadastro e exclusão de usuários pelo cliente foram desabilitados após a criação. Credenciais de teste guardadas somente no arquivo local `~/.local/share/lodi-advocacia/preview-admin.json`, com permissão `0600`; nunca incluídas no Git. Login e leitura autorizada do perfil foram confirmados; leitura anônima retornou 403.
- Publicadas **somente nesse projeto** as Rules locais de `firestore.rules`, usando `firebase.preview.json` com `--project lodi-editorial-preview-79fd5`. A release remota foi conferida contra o arquivo local. Antes da publicação, os 36 testes de regras passaram no emulador isolado `demo-lodi-advocacia-tests`, porta 18085. Nenhuma Rule produtiva foi publicada.
- Criado o Worker separado `lodi-editorial-preview-media` a partir de `worker/wrangler.preview.toml`. O retorno da API Cloudflare confirmou o binding `MEDIA_BUCKET` exclusivamente para `lodiadvocacia-editorial-preview`. A API de mídia permanece desabilitada, assim como `workers.dev` e URLs de preview: o Worker não oferece endpoint público nesta fase. O Worker produtivo e os buckets anteriores ficaram preservados.
- Configuradas 19 variáveis **somente** no ambiente Pages Preview, incluindo Firebase Web do projeto separado, origens futuras do preview e da mídia e as flags de painel, publicação e indexação. Publicação e indexação editoriais permanecem desativadas. A configuração de produção, a branch `main` e o controle de previews (`none`) foram comparados antes e depois e permaneceram idênticos. Nenhum push ou deploy do Pages foi realizado.

## Próximos passos e limites

- Criar e publicar uma branch de preview apenas em etapa posterior, após definir controle de acesso efetivo. O `X-Robots-Tag` e o sitemap vazio não substituem autenticação da página. A URL planejada `editorial-preview.lodi-advocacia.pages.dev` ainda não está ativa.
- Habilitar e homologar o endpoint do Worker separado somente quando houver proteção de acesso e teste completo do fluxo de mídia. A URL planejada do Worker ainda não está ativa; imagens próprias não podem ser publicadas remotamente nesta fase.
- Validar o fluxo de artigo fictício, SEO inicial e leitura pública em preview após a publicação controlada. O painel remoto e o R2 definitivo não foram homologados de ponta a ponta.
- A assinatura R2 existente pode cobrar uso agregado além da franquia. Até esta etapa, nenhum upgrade, associação de faturamento, cadastro de pagamento ou alteração produtiva foi realizado. Não se garante custo zero para tráfego futuro sem acompanhar as cotas.
