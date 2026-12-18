# S6-D-F2-D — Referências verificáveis e revisão jurídica

## Escopo

Esta etapa preserva as pesquisas F2-A/B, a integração F2-C e o modelo de contexto local de 4096 tokens. A coleção `articles`, os documentos do Firestore, o catálogo jurídico, as páginas públicas e a infraestrutura permanecem inalterados.

## Painel de fundamentação

A etapa 4 do editor exibe a situação da pesquisa, os trechos recuperados, o órgão, o título, a identificação, a data de publicação, o localizador, o excerto e o link oficial. Cada trecho pode ser expandido para conferência individual.

O painel diferencia:

- referências efetivamente recuperadas, identificadas por `F1`, `F2` e assim por diante
- referências vinculadas pelo assistente a cada etapa ou campo
- referências recomendadas pelo catálogo jurídico, que não são apresentadas como fontes consultadas

As limitações dos adaptadores aparecem separadamente. Os estados apresentados são pesquisa concluída, pesquisa parcial, evidências insuficientes e geração sem pesquisa. A fundamentação não atribui validade automática ao texto.

O administrador escolhe quais referências efetivamente vinculadas serão exibidas na pré-visualização. A escolha fica no recibo local da revisão e não é gravada no Firestore.

## Revisão e rastreabilidade

O recibo local em IndexedDB usa o banco `lodi-editorial-research`, store `receipts`, e a chave composta pelo administrador, ID do rascunho e revisão. Ele contém somente metadados públicos das evidências, seleção de divulgação, vínculos por etapa, hashes SHA-256 dos campos que ainda correspondem ao conteúdo gerado e o estado de revisão de cada campo.

Quando título, resumo, bloco ou FAQ é editado após a geração, as associações correspondentes recebem `needs-review`. Uma nova sugestão aplicada pelo assistente confirma apenas o campo correspondente. Ao reabrir um rascunho, o recibo da revisão salva é recuperado para a conferência. O tema usado para a pesquisa não é armazenado no recibo.

## Pré-visualização

Quando há referências selecionadas, o `LegalPageLayout` apresenta a seção discreta `Referências jurídicas` depois das fontes gerais recomendadas. Cada item contém documento oficial, metadados disponíveis, localizador, trecho expansível e link de origem. A seção não apresenta prompts, nomes de modelos, tokens, caminhos locais ou detalhes de infraestrutura.

A prévia continua administrativa, protegida, sem indexação e sem publicação. Na ausência de recibo ou de seleção, a seção não aparece.

## Validação

Foram adicionadas regressões para seleção de referências na prévia, distinção entre fontes consultadas e catálogo, preservação do estado de nova conferência e leitura dos vínculos por revisão. O resultado final foi de **198 testes aprovados**, sendo 177 na suíte automatizada e 21 nas regras Firestore isoladas. Typechecks frontend, testes, Worker, build, `git diff --check` e `git fsck --full` foram executados. O ambiente local permanece em `http://127.0.0.1:5174`.
