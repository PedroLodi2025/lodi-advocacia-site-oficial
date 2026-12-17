# S6-D-F1-E-FIX-02 — Refinamento do editor assistido

## Escopo

Correção local do editor editorial assistido, preservando o fluxo manual,
as páginas públicas, o catálogo jurídico e os ativos reais. Nenhuma alteração
foi feita em Firebase produtivo, R2, Cloudflare ou dados reais.

## Causa identificada

O modelo inicial utilizava `emptyImage`, removendo o ALT dos três blocos,
enquanto a hidratação de rascunhos recuperava apenas o ALT da imagem de
destaque. Assim, artigos gerados ou reabertos podiam chegar à validação com
imagens de catálogo sem descrição. A correção centraliza a hidratação dos
ativos efetivamente selecionados e preserva descrições manuais válidas.

## Implementação

- ALT de catálogo preenchido na criação, reabertura, troca de categoria e
  seleção de ativo; imagens próprias continuam com descrição editável.
- Sugestão de área limitada aos cinco identificadores do catálogo, com
  confirmação humana antes da alteração e atualização coerente dos elementos
  dependentes da categoria.
- Campos de resumo, blocos, FAQs e orientações longas com expansão vertical
  automática, sem rolagem interna desnecessária.
- Controles repetidos substituídos por menus acessíveis “Assistente”, mantendo
  geração, melhoria, revisão, cancelamento, desfazer e confirmação de
  substituição.
- “Fontes oficiais recomendadas” identifica claramente referências do catálogo,
  sem tratar o conteúdo como pesquisa automatizada ou RAG.

## Validação

- Baseline preservado: 177 testes homologados (156 da suíte principal e 21 de
  regras).
- Regressões adicionadas: 2; total validado nesta etapa: 158 testes da suíte
  principal + 21 testes de regras = 179 testes.
- `npm run check`, `npm run check:tests` e `npm run check:worker`: aprovados.
- Testes direcionados do editor e da camada de IA local: aprovados.
- Suíte completa, build de produção, regras no emulador isolado e verificações
  finais devem ser executados no encerramento desta etapa.

## Homologação

O servidor local existente na porta 5174 foi preservado para conferência. A
geração de “BPC LOAS para crianças com autismo” deve ser revisada manualmente
com atenção à confirmação da área, aos ALT dos três ativos, à expansão dos
campos, ao menu “Assistente”, ao salvamento e à pré-visualização.
