# S6-D-E-FIX-01 — Texto alternativo das imagens editoriais

## Escopo

Correção local das inconsistências encontradas na homologação manual da
gestão de imagens editoriais. A alteração preserva as páginas públicas, os
artigos históricos, o banner institucional automático, o processamento via
Canvas, o recorte 3:2, o WebP 1200 × 800, a marca-d’água oficial com opacidade
de 16%, o armazenamento local em IndexedDB e as referências estáveis dos
rascunhos.

Nenhum dado real, Firebase produtivo, R2 produtivo, Worker, Cloudflare ou DNS
foi alterado. Não houve commit, push, merge ou deploy.

## Causa-raiz

O fluxo de importação própria já processava a imagem e gravava uma referência
local estável, mas `processLocalImage` criava essa referência com `alt` vazio
quando o ativo não era do catálogo. A validação centralizada exige entre 5 e
300 caracteres para todo ativo editorial. Como o formulário só renderizava o
campo de texto alternativo dos três blocos, a etapa 1 não oferecia uma forma
de corrigir `hero.alt` e bloqueava o avanço com a mensagem de validação.

## Correções implementadas

- Campo `Texto alternativo da imagem` para o destaque, abaixo dos controles de
  enquadramento, com edição manual, `minLength=5`, `maxLength=300` e indicação
  obrigatória.
- Sugestão factual para imagens próprias baseada exclusivamente no nome do
  arquivo, sem inferir conteúdo visual; a sugestão é editável e a revisão
  humana permanece necessária.
- Uso automático do ALT cadastrado no catálogo jurídico.
- Persistência do nome do arquivo no registro local do IndexedDB para permitir
  recuperar a sugestão ao reabrir rascunhos locais antigos sem ALT.
- Preservação do ALT durante o recorte e o reprocessamento da mesma imagem.
- Mesmo padrão de campo e validação para os três blocos editoriais.
- Mensagens em português que identificam `Imagem de destaque` ou o bloco
  correspondente.
- Mensagens de compatibilidade atualizadas para permitir imagem do catálogo ou
  imagem própria processada.
- Pré-visualização continua recebendo os `alt` dos três ativos editoriais no
  adaptador do `LegalPageLayout`; não houve criação de template alternativo.

## Arquivos alterados nesta correção

- `client/src/components/admin/EditorialEditor.tsx`
- `client/src/lib/editorialMedia.ts`
- `client/src/lib/editorialEditorModel.ts`
- `tests/editorial-editor.test.ts`
- `tests/editorial-media.test.ts`
- `tests/editorial-preview.test.ts`
- `docs/S6-D-E-FIX-01.md`

## Testes específicos

Foram acrescentadas verificações para:

- sugestão factual de ALT a partir do nome do arquivo;
- metadado de nome do arquivo no armazenamento local;
- imagem própria de destaque sem rejeição por categoria;
- preservação do ALT ao trocar a categoria;
- validação do destaque e dos três blocos;
- transmissão do ALT dos blocos para a pré-visualização;
- presença do campo de destaque e dos controles de imagem no editor.

## Validação

- `npm run check`: aprovado com Node.js `v22.24.0` e npm `10.9.9`.
- `npm run check:tests`: aprovado.
- `npm run check:worker`: aprovado.
- `npm test`: 133 testes aprovados, incluindo os 3 novos testes desta
  correção.
- Firestore Emulator: 20/20 testes aprovados no projeto fictício
  `demo-lodi-advocacia`.
- Total da execução desta etapa: 153 testes aprovados; os 150 testes
  homologados anteriormente foram preservados e houve 3 regressões novas.
- `npm run build`: aprovado. Permanecem somente os avisos conhecidos de dados
  do Browserslist e tamanho de bundle.
- `git diff --check`: aprovado.
- `git fsck --full`: concluído sem objetos inválidos; o repositório mantém
  objetos históricos `dangling` já existentes.
- Disponibilidade local confirmada: Vite `5174`, Auth Emulator `9099` e
  Firestore Emulator `8085` responderam HTTP 200.

O wrapper `npm run test:rules` não iniciou uma segunda instância porque a
instância de Firestore já disponibilizada para a homologação ocupava a porta
`8085`; a suíte foi executada diretamente contra essa instância local,
exclusivamente fictícia, e passou integralmente.

Pendência conhecida: a homologação visual deve confirmar em desktop e mobile a
digitação do ALT do destaque, o avanço da etapa 1 e a reabertura do rascunho
com o mesmo texto. Esta etapa não implementa upload remoto, IA, publicação ou
agendamento.
