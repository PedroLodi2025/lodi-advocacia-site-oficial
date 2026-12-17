# S6-D-E-FIX-06 — Posicionamento do banner e cartões editoriais

## Ajustes

- O container do título editorial dinâmico foi deslocado horizontalmente em
  `7cqw`, equivalente a aproximadamente 113px na largura efetiva de 1600px do
  banner desktop de referência. O deslocamento acompanha tablet e mobile pela
  largura do próprio estágio da imagem.
- Fonte, largura, quebras, espaçamento vertical e formatador editorial foram
  preservados.
- As ações dos cartões usam uma coluna flexível para ações longas e uma coluna
  de conteúdo para `Editar`/`Excluir`, com 12px de separação horizontal.
- Em cartões estreitos, as ações passam para uma coluna vertical.
- Títulos e status dos cartões têm largura limitada ao cartão e permitem quebra
  interna somente quando necessário, preservando o texto completo.

## Preservação e validação

O fluxo de aprovação, exclusão, persistência, imagens, Firestore Emulator,
conteúdo editorial, páginas públicas, cabeçalho e artigos históricos não foram
alterados.

- Typechecks frontend, testes e Worker: aprovados.
- Suíte principal: 139 testes aprovados.
- Regras isoladas preservadas: 21 testes aprovados.
- Total: 160 testes aprovados.
- Build de produção: aprovado.
- `git diff --check`: aprovado.
- Servidor local 5174: mantido para homologação.

Nenhum commit, push, merge, deploy ou alteração de infraestrutura foi
realizado.
