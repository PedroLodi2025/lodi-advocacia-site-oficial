# S6-D-G-B-FIX-01 — Custo das regras editoriais

Baseline preservado: `recovery/site-modernization`, HEAD `50c0677a4abea325ae3f002d9666995b24b85dbb`, 70 commits. Execução local com Node 22.24.0/NVM e npm 10.9.9.

## Diagnóstico confirmado

As cinco falhas reproduzidas foram: publicação da revisão aprovada; snapshots inválidos/ausentes/excedentes; autoria/revisão/slug; privacidade/arquivamento; atualização da publicação com nova revisão. Todas falhavam inicialmente em `editorial_articles` na criação do rascunho, antes da aprovação/publicação: o teste anterior alterava `blocks[0].image.alt` da fixture compartilhada. O erro era uma negação legítima de conteúdo inválido, não cinco estouros de expressões. O resultado histórico 19/24 misturava causas diferentes.

Separadamente, havia estouro de 1.000 expressões na atualização de estado rejeitada e no caminho de aprovação com payload completo, reproduzido com imagem Open Graph. A regra tentava o atalho de aprovação e depois a validação integral, repetindo trabalho. A fixture passou a copiar profundamente apenas o conteúdo simples; timestamps Firestore continuam sendo criados como timestamps reais.

## Correção e contrato

- Criação: autorização administrativa, metadados e validação integral do conteúdo.
- Atualização: conferir transição, origem imutável e metadados; escolher por expressão condicional um único caminho. Conteúdo novo exige exatamente a revisão anterior + 1 e validação integral. A mesma revisão só admite conteúdo idêntico, com metadados válidos. Não existe atalho que dispense a whitelist ou a autorização.
- Cache local dos campos aninhados e do tamanho de strings; comparação conjunta dos atributos fixos dos ativos. As transições usam uma correspondência única equivalente à matriz anterior, testada nas 25 combinações.
- Snapshot: preservados `source_draft_id`, UID do revisor, correspondência integral ao conteúdo/revisão aprovada, slug e controle de versões. `getAfter` verifica o estado final do rascunho em lotes atômicos para impedir publicação obsoleta junto de uma alteração concorrente no mesmo lote.
- Arquivamento: contrato `archived` e identidade de despublicação preservados; exclusão física continua negada. Nenhuma mudança de esquema, dependência ou publicação remota nesta correção.

## Validações efetivamente executadas

- Suíte principal: **186/186 aprovados**.
- Regras: **29/29 aprovados**, exclusivamente `demo-lodi-advocacia-tests`, loopback, porta **18085**. Nenhum relato de limite de 1.000 expressões no log final.
- Regressões: independência de fixtures, revisão e conteúdo adulterados, campos excedentes na aprovação, matriz completa de estados, snapshot obsoleto em lote, ciclo criação/edição/aprovação/publicação e arquivamento no payload máximo (título 180, resumo 500, slug 120, três subtítulos 160/textos 12.000/ALTs 300, 20 FAQs com perguntas 300/respostas 5.000, SEO e Open Graph).
- Typechecks frontend, testes e Worker; build de produção; `git diff --check`: aprovados. Permanecem os avisos existentes de Browserslist e tamanho do chunk.

## Limites e ambiente

Permanece a limitação anterior: Rules limita a lista de FAQs a 20; validação individual de pergunta/resposta permanece no modelo TypeScript e adaptador. Esta correção não ampliou essa permissão nem transformou a verificação em garantia jurídica. Ativos reais, referências persistidas e publicação oficial dependem das etapas seguintes.

Nenhuma operação de limpeza atingiu o projeto manual. As portas 5174, 8085 e 9099 estavam sem listener na consulta local desta etapa; esses serviços não foram iniciados ou encerrados por esta correção. Dados manuais preservados. Nenhum acesso produtivo, commit, push, merge ou deploy.
