# S6-D-G-E — armazenamento durável das imagens editoriais

## Escopo entregue

O fluxo editorial passou a usar o contrato HTTP do Worker e o armazenamento R2 existentes quando `VITE_MEDIA_API_URL` está configurado. Sem essa configuração, o ambiente manual continua usando o adaptador privado em IndexedDB da etapa anterior, preservado como modo de homologação local.

Foram adicionadas duas rotas autenticadas no Worker:

- `POST /v1/media/editorial/staging`: recebe `draftId` e um WebP 1200 × 800 de até 1 MiB, calcula o SHA-256 no servidor e grava em `editorial/staging/{draftId}/{sha256}.webp` com metadados `visibility=private-editorial` e cache privado. A operação é idempotente para o mesmo conteúdo.
- `POST /v1/media/editorial/promote`: valida a chave de estágio e a chave pública determinística `artigos/editorial/{sha256}.webp`, relendo os bytes do estágio, confere o hash/dimensões e grava o objeto com `visibility=public-authorized` e cache público imutável. Repetições para o mesmo ativo não duplicam escritas.

Ambas reutilizam a autenticação Firebase RS256, a autorização administrativa por `users/{uid}`, o limite de corpo em streaming, o limite de 1 MiB e o rate limit de upload já existentes. A leitura pública continua restrita a chaves `artigos/` com `visibility=public-authorized`; o estágio `editorial/staging/` permanece inacessível pela rota de leitura.

## Integração ao fluxo editorial

`client/src/lib/editorialWorkerMedia.ts` implementa o adaptador HTTP do Worker com validação de resposta e escolhe automaticamente o caminho durável quando `mediaConfig.enabled` está ativo. Em falha de sessão, autorização, validação, conflito ou indisponibilidade do serviço, o rascunho permanece em revisão e nenhum snapshot novo é publicado.

A promoção acontece antes da gravação do snapshot. Na transação de publicação, depois de obter as URLs definitivas, o rascunho é atualizado na mesma revisão apenas nos ativos locais promovidos (`kind: local` com `/__editorial_media__/...` para `kind: r2` com a URL `https://media.lodiadvocacia.com.br/v1/media/artigos/editorial/{sha256}.webp`) e o snapshot é gravado no mesmo commit. A regra `isPromotedEditorialAsset` exige que forma, dimensões, marca d'água, ALT, modo e demais campos permaneçam idênticos; texto, revisão, autoria e slug não podem mudar. Assim, o snapshot só fica público após a conclusão da promoção, e a revisão aprovada é preservada. Se a transação falhar, o rascunho continua com os ativos locais e a nova tentativa reutiliza o estágio e os objetos públicos já verificados.

Imagens do catálogo, textos alternativos, referências jurídicas selecionadas e artigos históricos permanecem inalterados. Objetos não são excluídos, preservando imagens compartilhadas entre rascunhos; uma falha após a promoção pode deixar um objeto público sem snapshot vinculado, sem exclusão automática.

## Validações efetivamente executadas

- Suíte principal: **206/206 aprovados**.
- Regras Firestore no emulador isolado `demo-lodi-advocacia-tests:18085`: **35/35 aprovados**, incluindo promoção local → durável, rejeição de URL/atributos inválidos e payload máximo com promoção sem estouro do limite de 1.000 expressões.
- Novos testes do Worker: estágio privado, promoção idempotente, negação sem administração, conflito, ausência de estágio, rejeição de formato e reutilização de chave pública compartilhada.
- Novos testes de integração: publicação com Worker real (handler local) e R2 simulado, leitura posterior após remoção do IndexedDB original, preservação de catálogo/ALT/referências/legado, falha de promoção com retomada sem novas escritas, falha de estágio, revisão alterada durante a operação e bloqueio de repetição da mesma versão.
- Typechecks de frontend, testes e Worker; build de produção; `git diff --check`: aprovados. Permanecem apenas os avisos já existentes de Browserslist e tamanho do chunk.

Os testes de mídia usam exclusivamente o handler real do Worker com JWKS, perfil administrativo e bucket R2 simulados. Não houve homologação de R2, Firebase ou Worker produtivos nesta etapa.

## Limitações e pendências para produção

- Homologar o Worker e o bucket R2 reais, incluindo o endpoint de estágio privado e a disponibilidade pública das URLs definidas.
- A limitação conhecida das FAQs e das referências individuais nas Firestore Rules permanece; os testes de caracterização da FIX-02 continuam registrando a lacuna.
- SEO e metadados no HTML inicial, status HTTP de 404 e ativação controlada da publicação oficial seguem as pendências registradas em `S6-D-G-D-leitura-publica-local.md`.
- As regras atualizadas ainda não foram publicadas no Firebase real; o ambiente manual utiliza o emulador local sem limpeza por esta etapa.
- O caminho durável registra a URL pública canônica `https://media.lodiadvocacia.com.br/...`; um Worker local em outro host só entrega essa URL quando estiver atrás do hostname correspondente.

## Estado do ambiente

Vite (`5174`), Auth Emulator (`9099`) e Firestore Emulator manual (`8085`) permaneceram ativos e não foram limpos. O emulador isolado de testes (`18085`) foi iniciado e encerrado pelo script de regras. O `llama-server` (`12401`) não estava ativo. Nenhuma operação de commit, push, merge, deploy, instalação de dependências ou acesso produtivo foi executada.
