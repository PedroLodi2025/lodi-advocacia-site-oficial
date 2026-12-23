# S6-D-H-E — parametrização do preview

O perfil `preview` exige projeto Firebase, origem do site e origem de mídia separados. A branch `main` mantém as configurações existentes. Builds Cloudflare de outras branches (`CF_PAGES_BRANCH != main`) recusam configuração ausente. As Pages Functions bloqueiam hosts não oficiais sem perfil isolado e adicionam `X-Robots-Tag: noindex, nofollow` ao preview. O sitemap do preview fica vazio. A publicação editorial permanece desativada até configuração explícita.

## Variáveis de build do cliente (Pages, ambiente Preview)

- `VITE_EDITORIAL_ENVIRONMENT=preview`
- `VITE_FIREBASE_PROJECT_ID`: projeto Firebase exclusivo de homologação.
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`: configuração Web do mesmo aplicativo de homologação. A chave Web é pública; nunca usar chave de serviço ou token aqui.
- `VITE_MEDIA_API_URL`: origem HTTPS do Worker de mídia exclusivo de homologação.
- `VITE_EDITORIAL_DRAFTS_MODE=production` e `VITE_EDITORIAL_PRODUCTION_ENABLED=true`: persistência remota no projeto separado.
- `VITE_EDITORIAL_PANEL_ENABLED=true|false`, `VITE_EDITORIAL_PUBLICATIONS_ENABLED=true|false`, `VITE_EDITORIAL_INDEXING_ENABLED=false`: flags explícitas. Recomenda-se iniciar com publicação desligada.

## Bindings das Pages Functions (ambiente Preview)

- `EDITORIAL_ENVIRONMENT=preview`
- `FIREBASE_PROJECT_ID` e `FIREBASE_API_KEY` correspondentes ao projeto separado.
- `PUBLIC_SITE_ORIGIN`: origem HTTPS do preview.
- `PUBLIC_MEDIA_ORIGIN`: mesma origem HTTPS do Worker de mídia de homologação.
- `EDITORIAL_PUBLICATIONS_ENABLED=true|false` e `EDITORIAL_INDEXING_ENABLED=false`.

As Functions usam o projeto e a origem de mídia configurados ao ler snapshots e compor SEO. Em preview, as rotas de artigo retornam `noindex` inclusive quando houver publicação local. A configuração incompleta retorna 503. O HTML estático recebe o cabeçalho de não indexação pelo middleware.

## Worker de mídia

Usar Worker e bucket R2 *separados*, com configuração própria baseada em `worker/wrangler.preview.example.toml`. Exigir `EDITORIAL_ENVIRONMENT=preview`, `FIREBASE_PROJECT_ID` de homologação, `PREVIEW_SITE_ORIGIN`, `PREVIEW_MEDIA_ORIGIN`, `ALLOWED_ORIGINS` e binding `MEDIA_BUCKET` próprio. O Worker recusa ambiente de preview incompleto ou associado aos domínios oficiais. O exemplo deixa `MEDIA_API_ENABLED=false` até homologação expressa. O código não consegue verificar o nome real do bucket vinculado: esse vínculo deve ser conferido no painel antes de habilitar mídia. Nenhuma configuração desse exemplo foi implantada.

## Recursos pendentes e limites

Ainda são necessários projeto Firebase isolado com Auth/Firestore e Rules adequadas, Worker e bucket R2 separados, branch de preview habilitada no Pages, variáveis dos dois ambientes, proteção de acesso ao preview e validação dos custos. A configuração atual do Pages não publica previews. O cabeçalho `noindex` não substitui controle de acesso. O preview não foi testado contra infraestrutura real. Artigos históricos e emuladores locais não foram modificados.

Validação local (Node 22.24.0): 225 testes principais aprovados, incluindo quatro novos cenários de isolamento; typechecks de frontend, testes e Worker aprovados; build de produção e build de preview com valores sintéticos aprovados. Build de preview incompleto recusado. `git diff --check` aprovado. Testes de Rules não foram executados, pois as regras não mudaram. Nenhum endpoint produtivo foi acessado.
