# S6-D-F2-D-FIX-01 — Refinamento das referências jurídicas

## Correções

- A pré-visualização agora agrupa trechos selecionados pela identidade estável do documento (`documentId`) ou, quando ela não existe, pela URL oficial normalizada. Títulos não participam da chave de agrupamento.
- Cada documento aparece uma única vez, mantendo todos os trechos selecionados, seus localizadores e a seleção parcial para divulgação. O painel administrativo e o recibo local continuam armazenando as evidências individualmente, os vínculos e os estados de revisão.
- Limitações técnicas retornadas pelas fontes não são exibidas literalmente no painel. Indisponibilidades são apresentadas em português e separadas de limitações conhecidas da pesquisa. A pré-visualização pública continua exibindo somente referências selecionadas, sem diagnósticos internos.

## Validação

Foram adicionadas regressões para documentos com múltiplos trechos, documentos distintos com títulos iguais, seleção parcial, preservação do recibo de revisão e mensagens de indisponibilidade. Foram executados testes pertinentes, typechecks, build e `git diff --check`; os resultados finais constam no relatório da etapa.

Nenhum dado produtivo, infraestrutura, imagem ou texto alternativo foi alterado.
