# S6-D-G-B — Segurança de snapshots editoriais

## Contrato validado

Snapshots em `editorial_publications` carregam o conteúdo editorial completo, o slug como ID do documento, a revisão publicada e os identificadores do rascunho e do artigo de origem. A validação TypeScript cobre título, resumo, categoria, banner/ativo, os três blocos, FAQs, slug e SEO. O adaptador valida o snapshot antes da gravação.

As regras Firestore restringem as chaves e formatos dos campos, os três blocos, os ativos WebP 1200×800 com marca d'água, a categoria, o SEO e os estados. A criação exige ID igual ao slug e correspondência com um rascunho existente em revisão, na mesma revisão e com `reviewed_by` igual ao administrador autenticado. O conteúdo do snapshot deve ser idêntico ao conteúdo aprovado; só os campos de publicação podem diferir. Isso rejeita revisão obsoleta, autoria manipulada e colisão de slug.

O adaptador registra primeiro a aprovação humana como uma atualização privada apenas de metadados, sem alterar conteúdo ou revisão. Em seguida, uma transação lê novamente o rascunho e o snapshot de slug e grava a publicação. Concorrência ou slug já ocupado interrompem a gravação pública. Se a segunda transação falhar, o rascunho permanece em revisão, privado, e pode ser retomado após resolver a causa.

Leitura anônima de snapshots é permitida somente quando `status == published`. Estados intermediários e arquivados não são públicos. Exclusão direta de snapshots é negada, inclusive a administradores; a regra prevê despublicação controlada por transição lógica para `archived`, com identidade do administrador e timestamp. A interface de despublicação não faz parte desta etapa.

As regras legadas da coleção `articles` e o fluxo manual permanecem sem alteração funcional. Nenhuma regra foi publicada no Firebase real.

## Limitações do contrato e da validação

A FIX-02 reproduziu a gravação e publicação diretas de FAQs inválidas. A proteção individual de servidor permanece pendente; os testes de caracterização não representam homologação de segurança. Ver `S6-D-G-B-FIX-02.md`.

O modelo TypeScript valida cada pergunta e resposta de FAQ, limita o total a 20 e é aplicado pelo adaptador antes da publicação. As Firestore Rules verificam que `faq` é uma lista com até 20 itens, mas não validam individualmente as chaves e os textos de cada item: desenrolar as verificações para os 20 elementos ultrapassou o limite de 1.000 expressões do avaliador, inclusive em gravação transacional. Assim, a integridade do item de FAQ depende do caminho de escrita administrativo validado. Antes de permitir outros escritores confiáveis ou ativar publicação oficial, reavaliar o esquema ou adotar um escritor de servidor confiável, sem abrir escrita pública.

A falha de ciclo de vida registrada inicialmente (19/24) foi corrigida na FIX-01. Havia contaminação entre fixtures de teste e custo excessivo ao revalidar o conteúdo durante aprovação. As regras agora escolhem um único caminho: conteúdo novo com revisão incrementada e validação integral, ou conteúdo idêntico com a mesma revisão e validação dos metadados. Ver detalhes e resultados em `S6-D-G-B-FIX-01.md`.

## Validação

Os testes usam exclusivamente `demo-lodi-advocacia-tests` e o Firestore Emulator isolado na porta 18085. A cobertura inclui anônimo e usuário sem privilégio, payload ausente/inválido/excedente, autoria e estado manipulados, revisão obsoleta, colisão de slug, leitura de estados privados, exclusão direta, arquivamento lógico e ciclo de publicação. O teste determinístico do modelo cobre o contrato completo, incluindo conteúdo inválido de FAQ. A execução final da FIX-01 cobre o ciclo completo e os tamanhos máximos aceitos pelo formulário.

O ambiente manual de homologação e os dados produtivos não são alvos deste procedimento. As regras não foram implantadas.
