# S6-D-G-C — preparação local de mídia e referências

## Arquitetura preparada

`editorialPublicationPackage.ts` compõe um pacote aprovado a partir de uma revisão administrativa, das imagens locais processadas em IndexedDB e de um recibo de pesquisa da mesma revisão, artigo e administrador. O pacote contém o snapshot completo com URLs estáveis para imagens próprias e `legal_references` com apenas evidências citadas e explicitamente selecionadas para divulgação. Essas referências permanecem distintas das fontes gerais do catálogo jurídico.

O adaptador de mídia reutiliza `R2BucketLike` e o caminho público `/v1/media/artigos/...` do Worker. Ele valida a chave de origem, WebP, 1200×800 e o limite de 1 MiB já imposto pelo Worker. O estágio usa `editorial/staging/{draftId}/{sha256}.webp`, metadados `visibility=private-editorial` e cache privado. O Worker atual recusa a leitura dessa chave. A chave final `artigos/editorial/{sha256}.webp` é determinística, aceita apenas o mesmo conteúdo e usa o contrato público do Worker. O código não exclui ativos, preservando imagens compartilhadas.

O preparador primeiro confirma que todos os ativos próprios estão disponíveis e em estágio. Depois promove cada um e só então chama o adaptador de gravação do snapshot. Uma falha de mídia ou de gravação deixa o artigo sem novo snapshot; a nova tentativa reutiliza chaves já verificadas. Uma falha na gravação final pode deixar um ativo público órfão, sem artigo vinculado; não há exclusão automática para evitar perda de objetos compartilhados. A aprovação, revisão e Firestore permanecem sob seus controles existentes.

## Limites desta etapa

Esta etapa preparou a publicação **simulada por adaptadores locais**. A integração posterior do botão do painel com o adaptador IndexedDB está documentada em `S6-D-G-C-integracao-local.md`. O Worker produtivo atual só oferece upload público imediato; não há endpoint autenticado de estágio privado nem bucket R2 emulado ligado ao editor. Nenhum ativo foi enviado ao R2 real.

O contrato de `editorial_publications` nas Firestore Rules passou a admitir `legal_references` na integração local, mas ainda exige igualdade dos ativos com o rascunho, cujas URLs continuam locais. Antes da publicação real, é necessário implementar a transação de promoção/atualização de URLs, a validação confiável de referências e as regras de snapshot correspondentes. A validação individual de FAQs nas Rules permanece pendente conforme S6-D-G-B-FIX-02. A inferência local e a pesquisa externa não participam da preparação de mídia.

## Homologação executada

Os testes usam somente dados sintéticos e um bucket R2 simulado. Cobrem imagem própria repetida em dois blocos, imagem do catálogo, referência selecionada, origem externa recusada, recibo de outro artigo recusado, estágio privado inacessível no Worker, mídia ausente ou inválida, falha de promoção, falha de gravação, retomada sem novas cópias, preservação do rascunho e dos ativos. Cinco testes novos aprovados. A suíte principal, typechecks, build, regras Firestore isoladas e `git diff --check` foram executados separadamente; os totais finais constam do relatório de entrega.

Nenhum serviço produtivo ou dado real foi acessado ou alterado. Não houve instalação de dependências, commit, push, merge ou deploy.
