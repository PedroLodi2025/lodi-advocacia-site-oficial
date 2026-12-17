# S6-D-E-FIX-05 — Refinamento da área segura dos títulos

## Ajuste realizado

A formatação dos títulos dinâmicos foi refinada exclusivamente na prévia
editorial administrativa. A faixa central do banner passou de aproximadamente
34% para 30% da largura do estágio real da imagem, com margem de segurança
simétrica para os elementos laterais dos cinco banners jurídicos.

O algoritmo de composição agora aplica uma penalização adicional à diferença
entre a maior e a menor linha. Isso reduz a probabilidade de uma terceira linha
desproporcional, mantendo quebras naturais entre palavras e quebra interna
somente para sequências contínuas.

A tipografia dinâmica foi reduzida discretamente e continua limitada por um
tamanho mínimo legível. A classe de títulos que exigem versão curta mantém uma
redução adicional sem truncar ou ocultar o conteúdo.

O título original, slug, SEO, metadados, imagens, cabeçalho, blocos editoriais,
páginas públicas e artigos históricos não foram alterados.

## Validação

- Testes específicos da prévia: aprovados.
- Suíte principal preservada: 139 testes.
- Regras isoladas preservadas: 21 testes.
- Total homologado preservado: 160 testes.
- Typechecks frontend, testes e Worker: executados.
- Build de produção: executado.
- `git diff --check`: executado.
- Servidor local 5174: mantido para homologação visual.

Não foi criado commit, nem executado push, merge, deploy ou alteração de
infraestrutura/dados produtivos.
