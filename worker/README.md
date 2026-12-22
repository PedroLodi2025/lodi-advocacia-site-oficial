# S5-A — Worker local de mídia

Este diretório contém o Worker isolado do frontend. Ele não é incluído pelo build Vite e não possui binding remoto,
token ou chave S3 no repositório.

## Rotas

- `POST /v1/media/articles`: exige `Authorization: Bearer <Firebase ID Token>`, valida o token RS256 com as chaves
  públicas oficiais do Firebase, consulta `users/{uid}` pela API REST do Firestore e só aceita `role: admin`.
- `POST /v1/media/editorial/staging`: exige o mesmo token administrativo, `draftId` e WebP 1200 × 800 até 1 MiB; grava
  em `editorial/staging/{draftId}/{sha256}.webp` com visibilidade privada e idempotência por conteúdo.
- `POST /v1/media/editorial/promote`: exige o mesmo token administrativo e promove o estágio verificado para
  `artigos/editorial/{sha256}.webp` com visibilidade pública autorizada, sem sobrescrever conteúdo divergente.
- `GET /v1/media/artigos/{chave}`: entrega somente objetos gerados pelo Worker, com prefixo `artigos/` e metadado
  `visibility=public-authorized`. O bucket permanece privado.
- `OPTIONS`: CORS somente para origens listadas em `ALLOWED_ORIGINS`.

O Worker permanece desabilitado quando `MEDIA_API_ENABLED` não é exatamente `true`, quando o binding `MEDIA_BUCKET`
está ausente ou quando a configuração de projeto/origens não foi fornecida. Erros de autenticação, autorização,
Firestore e R2 negam a operação sem expor detalhes.

## Segurança e limites

- O token nunca é escrito em logs; o código não possui logging de requisições ou dados pessoais.
- O token exige `RS256`, `iss`, `aud`, `kid`, assinatura válida, `exp`, `iat`, `auth_time` e `nbf` válidos. As chaves são buscadas
  no JWKS oficial do Firebase, armazenadas em cache respeitando `Cache-Control: max-age` e atualizadas uma vez quando ocorre rotação de `kid`.
- O corpo de entrada é limitado a 10 MiB; o arquivo efetivamente armazenado é limitado a 1 MiB.
- O corpo é consumido por stream com limite antes do parse multipart. Somente assinaturas JPEG, PNG e WebP com
  dimensões positivas até 1600 px por lado são aceitas; SVG, HTML, executáveis, caminhos arbitrários e sobrescritas
  não são aceitos.
- Chaves são sempre geradas no servidor com UUID e ficam restritas a `artigos/`.
- Objetos recebem `Content-Type`, ETag quando fornecido pelo R2, cache imutável e metadados de visibilidade controlada.
- Há um rate limit best-effort por UID, configurável por `UPLOAD_RATE_LIMIT` e `UPLOAD_RATE_WINDOW_SECONDS`.
- `ADMIN_EMERGENCY_BLOCK_UIDS`, `disabled` e `mediaUploadDisabled` permitem bloquear novos uploads sem conceder
  autorização administrativa.

O uso do mesmo Firebase ID Token para a consulta REST do perfil garante que a decisão de autorização permaneça no
Firestore. A revogação do perfil `role: admin`, `disabled`, `mediaUploadDisabled` ou a inclusão do UID no bloqueio
emergencial bloqueia novos uploads na consulta seguinte. A revogação criptográfica de um ID Token não é consultável
pela API REST pública sem credencial administrativa; portanto, um token ainda válido pode permanecer aceito até sua
expiração, observado o limite temporal configurado. O logout do cliente não revoga retroativamente um token já emitido.

O rate limit em memória é uma camada adicional por isolamento do Worker, não uma garantia global. Para proteger
franquias em produção, usar também os mecanismos de rate limiting/WAF da Cloudflare e acompanhar métricas de R2.
As imagens possuem `Cache-Control: public, max-age=31536000, immutable` e ETag para reduzir leituras repetidas.

## Execução local

Os testes usam JWKS, Firestore REST e R2 falsos, com chaves e tokens gerados exclusivamente em memória. O arquivo
`wrangler.example.toml` é apenas um modelo: não usar o nome de bucket real nem habilitar a API sem autorização externa.

Não executar `wrangler deploy`, não vincular o bucket real e não adicionar segredos ao ambiente versionado.
