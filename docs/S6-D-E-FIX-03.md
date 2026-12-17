# S6-D-E-FIX-03 — Gestão de rascunhos e aprovação local

## Escopo

Esta etapa adiciona ao painel editorial local o gerenciamento dos artigos
estruturados sem alterar a coleção legada `articles`, o site oficial, o R2
produtivo ou qualquer serviço de publicação pública.

O fluxo permanece protegido pela autenticação administrativa e pela feature
flag do editor. A publicação criada nesta etapa existe somente no adaptador de
memória ou no Firestore Emulator.

## Fluxo editorial

Os cartões da lista `Artigos editoriais` exibem título, área jurídica, número
da revisão, estado em português e as ações compatíveis com o estado:

- `Pré-visualizar` abre a prévia administrativa;
- `Editar` recupera o rascunho na etapa de revisão;
- `Aprovar e publicar` solicita confirmação humana e cria uma publicação local;
- `Excluir` solicita confirmação e remove somente o rascunho autorizado.

Os filtros disponíveis são `Todos`, `Rascunhos`, `Aprovados` e `Publicados`.
Publicações locais são identificadas como `Publicado em homologação`. Ações
que poderiam afetar uma publicação existente não são exibidas como exclusão.

Trocar de artigo, criar um novo rascunho ou excluir o artigo aberto exige a
confirmação das alterações não salvas. O editor também mantém a ação de
edição pelo título do cartão.

## Exclusão segura

`deleteEditorialDraft` foi adicionado ao contrato compartilhado
`EditorialDraftStore`, com implementações equivalentes nos adaptadores de
memória e Firestore Emulator. A operação:

1. verifica a existência do rascunho;
2. exige autorização administrativa nas regras do Firestore;
3. recusa a remoção se houver publicação local para o mesmo slug;
4. remove somente o documento de `editorial_articles`;
5. não remove imagens, inclusive quando elas possam ser reutilizadas.

Após confirmação, a lista é atualizada e o editor é limpo quando o item aberto
foi excluído. Publicações existentes não são removidas por esse fluxo.

## Aprovação e publicação local

`publishEditorialDraft` valida novamente o documento completo antes da
aprovação: identificação, slug, categoria, banner/imagens, três blocos, ALT,
FAQ, metadados SEO, fontes do catálogo e disponibilidade dos ativos locais.
Também recusa slugs reservados pelas rotas históricas homologadas.

No adaptador Firestore, a leitura do rascunho, a verificação da publicação
anterior, a atualização da revisão e a gravação de
`editorial_publications/{slug}` são realizadas em uma transação. O snapshot
público local recebe `status: published`, `publication_version` e o
identificador do artigo de origem. O rascunho permanece separado e em estado
`review`, preservando a máquina de estados aprovada e impedindo publicação
direta de um rascunho por uma escrita arbitrária.

Uma publicação repetida da mesma revisão é recusada. Uma nova revisão do mesmo
artigo pode substituir o snapshot somente com versão maior e mesma origem.
As regras do Firestore exigem que o ID do documento público seja exatamente o
slug e que a versão avance monotonicamente.

O modal informa expressamente que a publicação é apenas no ambiente local de
homologação e que nenhuma alteração será feita no site oficial.

## Segurança e isolamento

- `editorial_articles` permanece inacessível a visitantes e usuários comuns.
- `editorial_publications` expõe somente snapshots com `status: published`.
- A coleção pública legada `articles` não é consultada nem modificada pelo
  editor.
- O emulador manual usa `demo-lodi-advocacia:8085`.
- A suíte de regras usa exclusivamente
  `demo-lodi-advocacia-tests:18085`, com guarda que interrompe a execução caso
  projeto, host ou porta sejam alterados.
- Nenhuma operação de exclusão de rascunho remove ativos do IndexedDB ou do
  armazenamento produtivo.

## Validação

Foram incluídas regressões para exclusão autorizada, preservação de outros
rascunhos, publicação local, controle de revisão, duplicidade, ações e filtros
do painel. A suíte do Firestore cobre isolamento de leitura, escrita e
exclusão, ciclo de três blocos/quatro FAQs, estados editoriais, snapshots
públicos e preservação da coleção legada.

Resultados desta etapa:

- suíte principal: **137 testes aprovados**;
- regras Firestore no projeto isolado: **21 testes aprovados**;
- total executado: **158 testes aprovados**;
- Node.js: **22.24.0**;
- build de produção, typechecks e `git diff --check`: executados após a
  implementação;
- servidor local de homologação: porta **5174**, sem publicação externa.

Não foi criado commit, nem executado push, merge, deploy ou acesso ao Firebase
real/R2 produtivo.
