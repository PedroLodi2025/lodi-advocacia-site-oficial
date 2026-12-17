# S6-D-B — Modelo de dados e segurança editorial

Status: implementação local concluída para validação técnica. Esta etapa não
publica regras, não altera documentos reais do Firestore, não altera o Worker ou
o R2 e não modifica o painel administrativo.

## 1. Escopo e baseline

O baseline confirmado antes da implementação foi:

- branch `recovery/site-modernization`;
- HEAD `5776a79bd315215f9f6123d876c5b1aefb23e0e1`;
- histórico com 67 commits;
- working tree limpa e sincronizada com `origin/recovery/site-modernization`;
- deploy S6-C4-NAV concluído anteriormente no commit `5776a79`.

O deploy anterior permanece fora do escopo desta etapa. Nenhuma operação foi
executada contra Firebase, Firestore, Cloudflare Pages, R2, Worker, DNS, GitHub
ou executores locais de IA.

## 2. Arquivos locais

| Arquivo | Responsabilidade |
| --- | --- |
| `client/src/lib/editorialTypes.ts` | Tipos e constantes do contrato editorial Firestore. |
| `client/src/lib/editorialModel.ts` | Validação runtime, transições de estado e resolução de fontes/banner. |
| `client/src/lib/legalCatalog.ts` | Catálogo centralizado das cinco áreas, banners e fontes oficiais. |
| `firestore.rules` | Regras locais das coleções novas; regras legadas preservadas. |
| `tests/editorial-model.test.ts` | Testes sintéticos do modelo, catálogo e máquina de estados. |
| `tests/firestore-rules.emulator.test.ts` | Testes isolados das regras novas junto da suíte legada. |
| `package.json` | Inclusão da suíte `test:editorial` no comando completo. |

Não foram alterados `AdminPanel.tsx`, `worker/`, `client/src/lib/articles.ts`,
`legalPages.ts`, `editorialRouting.ts`, os ativos, as páginas homologadas ou os
documentos reais.

## 3. Coleção `editorial_articles`

Esta é a coleção administrativa de trabalho. Cada documento é um artigo
estruturado que pode permanecer em rascunho, revisão, agendamento, publicação
ou arquivamento. A leitura e toda escrita exigem perfil administrativo
protegido na coleção `users`.

O contrato versionado usa estes campos Firestore:

```text
schema_version: 1
title: string
category_id: banking | labor | family | consumer | previdenciario
summary: string
slug: string
hero: { kind, src, alt, format, width, height, watermarked, mode }
blocks: [
  { subtitle, text, image: { kind, src, alt, format, width, height, watermarked } },
  { subtitle, text, image: { kind, src, alt, format, width, height, watermarked } },
  { subtitle, text, image: { kind, src, alt, format, width, height, watermarked } }
]
faq: [{ question, answer }]
seo: { title, description, canonical_path, og_image? }
status: draft | review | scheduled | published | archived
revision: integer positivo
created_at: timestamp
updated_at: timestamp
scheduled_at?: timestamp
reviewed_at?: timestamp
reviewed_by?: string
legacy_article_id?: string
```

Os três blocos são obrigatórios. O FAQ é uma lista configurável com limite de
20 itens. As validações locais exigem texto acessível, imagens WebP 1200 × 800,
marca d’água registrada e referências locais ou HTTPS do domínio público de
mídia. Não são aceitos dados URI, URLs inseguras ou conteúdo de imagem embutido
no documento.

As fontes oficiais não são copiadas para cada artigo. A área jurídica resolve
o conjunto padronizado no catálogo, evitando divergência de rótulos e URLs.

## 4. Coleção `editorial_publications`

Esta coleção é um snapshot público aprovado, independente do rascunho. Ela usa
o `slug` permanente como ID do documento:

```text
editorial_publications/{slug}

schema_version: 1
title, category_id, summary, slug, hero, blocks, faq, seo
status: published
source_article_id: string
publication_version: integer positivo
published_at: timestamp
reviewed_at: timestamp
reviewed_by: string
```

O ID igual ao slug é a primeira barreira contra colisão: duas publicações com
o mesmo slug não podem ocupar caminhos distintos. Atualizações do snapshot
exigem `publication_version` maior que a versão armazenada. Assim, uma versão
antiga não pode sobrescrever acidentalmente a atual.

O conteúdo é duplicado no snapshot aprovado de propósito. Um rascunho pode ser
editado sem modificar a leitura pública, e a publicação só muda quando um
administrador grava uma nova versão aprovada. O histórico de trabalho e as
revisões futuras permanecem responsabilidade de `editorial_articles`/revisões
administrativas; não há exclusão ou regravação dos quatro documentos legados.

## 5. Máquina de estados

As transições locais aprovadas são:

```text
draft     -> draft | review | archived
review    -> review | draft | scheduled | archived
scheduled -> scheduled | published | review | archived
published -> published | archived
archived  -> archived | draft
```

O modelo não executa agendamento automático. O estado `scheduled` apenas
registra uma intenção futura e uma data; o mecanismo de publicação será
definido em etapa posterior, com aprovação própria.

## 6. Catálogo jurídico

`legalCatalog.ts` centraliza cinco identificadores estáveis:

| ID | Área | Banner | Fontes |
| --- | --- | --- | --- |
| `banking` | Direito Bancário | `direito-bancario.webp` | Planalto, STJ, Banco Central e CNJ |
| `labor` | Direito do Trabalho | `direito-trabalhista.webp` | Planalto, TST e MTE |
| `family` | Direito de Família | `direito-familia.webp` | Planalto, ECA, CNJ e STJ |
| `consumer` | Direito do Consumidor | `direito-consumidor.webp` | Planalto, STJ, Banco Central e Senacon |
| `previdenciario` | Direito Previdenciário | `direito-previdenciario.webp` | Planalto, Estatuto da Pessoa com Deficiência, INSS e MDS |

Cada entrada também registra configuração de apresentação e SEO padrão. O
catálogo não substitui a revisão jurídica das URLs oficiais; ele concentra a
fonte para que uma futura revisão seja feita em um só lugar.

## 7. Regras locais e isolamento

As regras novas ficam no mesmo arquivo versionado `firestore.rules`, depois do
bloco da coleção legada. O comportamento existente de `articles` e `users` foi
preservado.

- `editorial_articles`: leitura e escrita somente por administradores;
  visitantes não conseguem consultar rascunhos, revisões ou agendamentos.
- `editorial_publications`: visitantes podem ler somente documentos cujo estado
  seja `published`; criação, atualização e exclusão exigem administrador.
- Publicações novas exigem ID igual ao slug, status `published`, versão positiva,
  conteúdo válido e revisão identificada.
- Atualizações públicas exigem incremento monotônico da versão.
- A regra global fail-closed continua bloqueando coleções não declaradas.

As regras não são publicadas remotamente. A validação de cada item de FAQ é
complementada pelo modelo TypeScript, porque o mecanismo de Rules não oferece
iteração geral sobre listas; as regras limitam o campo a uma lista de até 20
itens e validam o restante do envelope do documento.

## 8. Compatibilidade legada, migração e rollback

Os quatro artigos históricos continuam exclusivamente em `articles`, com IDs,
URLs, classificações, datas e imagens R2 intactos. Nenhum backfill foi
executado. O campo opcional `legacy_article_id` permite uma associação futura
sem regravar o documento histórico.

A correção editorial da classificação histórica do BPC/LOAS continua separada e
reservada à etapa autorizada correspondente. A navegação das nove páginas
jurídicas e o resolvedor dos quatro IDs homologados não foram modificados.

Plano de rollback futuro:

1. manter o leitor legado e as quatro URLs homologadas como caminho de reserva;
2. interromper a leitura de `editorial_publications` por feature flag ou voltar
   ao snapshot público anterior;
3. preservar rascunhos, versões, IDs e objetos R2 para investigação;
4. nunca apagar automaticamente documentos legados ou imagens públicas;
5. só aplicar regras remotas, índices ou migração após autorização específica e
   validação no emulador.

## 9. R2 e imagens

O modelo armazena referência, não binário. O ativo registra caminho/URL, texto
alternativo, formato, dimensões e marca d’água. A distinção operacional entre
imagem de rascunho e imagem pública ainda precisa ser implementada no R2:
idealmente, chaves privadas de trabalho ficam separadas das chaves referidas
por snapshots publicados, com promoção explícita e sem exposição direta do
bucket.

Esta etapa não alterou Worker, bucket, permissões, domínio de mídia ou objetos
existentes.

## 10. Validação preparada

Foram preparados testes para:

- modelo válido com três blocos e FAQ variável;
- rejeição de blocos insuficientes, slug inválido e fontes avulsas;
- publicação independente com slug como chave;
- transições editoriais permitidas e proibidas;
- cinco áreas, banners e quatro fontes catalogadas por área;
- isolamento de rascunhos para visitantes e usuários comuns;
- escrita somente por administrador;
- validação de blocos, estados, timestamps e versão crescente;
- leitura pública somente de publicação aprovada;
- preservação de leitura/escrita compatível da coleção `articles`.

Resultados desta execução:

- `npm run check`: aprovado;
- `npm run check:tests`: aprovado;
- `npm run check:worker`: aprovado;
- `npm run build`: aprovado;
- `npm test`: 116 casos aprovados;
- `npm run test:rules` no emulador fictício: 19 casos aprovados;
- `git diff --check`: aprovado;
- `git fsck --full`: concluído sem erro de integridade; objetos dangling
  informativos já existentes foram listados pelo Git.

Esta implementação não criou commit, não fez push, merge ou deploy e não
iniciou a S6-D-C.
