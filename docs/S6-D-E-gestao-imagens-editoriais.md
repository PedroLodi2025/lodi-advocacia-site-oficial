# S6-D-E — Gestão e processamento de imagens editoriais

## Escopo

Esta etapa adiciona imagens próprias ao editor editorial manual sem alterar as
páginas públicas, os artigos históricos, o catálogo jurídico ou o R2 produtivo.
O banner institucional continua sendo resolvido exclusivamente pelo catálogo da
área jurídica.

## Pipeline local

O módulo `client/src/lib/editorialMedia.ts` usa recursos nativos do navegador:

1. valida assinatura real JPEG, PNG ou WebP;
2. rejeita arquivos vazios, acima de 10 MiB ou com dimensões inseguras;
3. decodifica a imagem com orientação EXIF quando `createImageBitmap` está
   disponível;
4. calcula um recorte 3:2 com foco horizontal e vertical ajustável;
5. desenha o resultado em Canvas com 1200 × 800 pixels;
6. aplica, uma única vez no fluxo de processamento, o arquivo oficial
   `client/public/lodi-logo-transparent.png` centralizado e com opacidade de
   16%;
7. converte para WebP e limita o resultado processado a 2 MiB.

A renderização em Canvas elimina metadados do arquivo original. O editor exibe
o resultado processado antes do salvamento e permite substituir, remover,
reaproveitar e reposicionar o enquadramento.

## Armazenamento isolado

As imagens próprias são armazenadas como `Blob` no IndexedDB local
`lodi-editorial-media`, no object store `processed-images`. O Firestore recebe
somente uma referência estável no formato `/__editorial_media__/{id}.webp`, além
dos metadados editoriais já exigidos pelo modelo. Nenhum Blob, Base64 ou URL
`blob:` é persistido no Firestore.

O adaptador possui fallback em memória para testes isolados. A lista local
permite reutilizar um ativo processado em diferentes blocos; a remoção do
vínculo não exclui automaticamente o Blob para evitar quebrar outro bloco que
use a mesma referência.

Na pré-visualização administrativa, referências locais são resolvidas para URLs
temporárias somente em memória e revogadas ao sair da página. Se o Blob local
não estiver disponível, a prévia falha de forma explícita e solicita nova
seleção.

## Segurança e Worker

O Worker existente foi auditado e permanece responsável pelo fluxo legado de
mídia autorizado, com validação de token, perfil administrativo, origem CORS,
limites de corpo, assinatura, dimensões, prefixo seguro e metadado de
visibilidade. O pipeline desta etapa não chama o Worker nem o R2: o adaptador
IndexedDB é local e não expõe credenciais, tokens ou endpoints produtivos.

O Worker e os arquivos `wrangler` não foram alterados. Uma futura integração de
rascunhos privados deverá usar prefixo e política próprios, separados dos
ativos públicos autorizados do fluxo legado.

## Compatibilidade editorial

- O banner da categoria não pode ser substituído pelo advogado.
- Cada bloco e a imagem de destaque mantêm seleção independente.
- Imagens do catálogo continuam válidas sem novo processamento.
- A mesma imagem pode ser reutilizada nos três blocos.
- Imagens próprias exigem texto alternativo antes do salvamento.
- A referência local é recuperada após atualização da página quando o IndexedDB
  do mesmo ambiente permanece disponível.
- Publicação, agendamento, IA e upload para R2 continuam desabilitados.

## Validação

Sob Node.js 22.24.0 e npm 10.9.9, via NVM:

- Suíte principal: 130 testes aprovados.
- Regras Firestore no Emulator: 20/20 aprovadas.
- Total: 150 testes aprovados, preservando os 147 anteriores e adicionando
  regressões de enquadramento, referências estáveis, armazenamento local e
  rejeição de arquivos inválidos.
- Typechecks frontend, testes e Worker: aprovados.
- Build de produção: aprovado.
- `git diff --check`: aprovado.
- `git fsck --full`: sem corrupção.

O ambiente de homologação permanece local, com Auth/Firestore Emulator e o
servidor Vite na porta 5174. Nenhum dado real, bucket produtivo, Firebase,
Cloudflare, DNS ou dependência foi alterado.
