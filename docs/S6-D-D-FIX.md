# S6-D-D-FIX — Homologação definitiva da pré-visualização editorial

## Correções realizadas

### Texto alternativo e reabertura

O erro `hero.alt` ocorria porque a inicialização da etapa editorial usava um
valor vazio para a imagem de destaque. O modelo agora utiliza o texto
alternativo do ativo correspondente no catálogo jurídico e normaliza rascunhos
legados ao serem reabertos.

Quando a categoria muda, o conteúdo textual, FAQs e imagens selecionadas são
preservados. Imagens locais incompatíveis com a nova área não são substituídas:
o editor informa a situação e solicita nova seleção antes de permitir o
salvamento.

As mensagens exibidas ao advogado não expõem caminhos técnicos como
`hero.alt`; os detalhes internos permanecem restritos ao diagnóstico.

### Títulos dinâmicos

As prévias editoriais receberam uma classe visual específica com área central
limitada, quebra equilibrada, `overflow-wrap` e tamanhos responsivos. As regras
das páginas institucionais e dos quatro artigos históricos não foram alteradas.

### Barra administrativa

A barra foi refinada para exibir “Pré-visualização administrativa — conteúdo não
publicado” e manter o botão “Voltar ao editor” separado do cabeçalho
institucional. O retorno conserva o ID do rascunho e a etapa 4.

## Imagens e categoria

O reaproveitamento de uma mesma imagem nos três blocos continua permitido. A
seleção permanece independente por bloco, com validação de proporção, marca
d’água e texto alternativo. A categoria salva é a fonte única para banner,
navegação, fontes, imagens compatíveis e metadados dependentes da área.

## Validação

- Node.js `22.24.0` e NPM `10.9.9`, selecionados via `.nvmrc`/NVM.
- Suíte principal: 127 testes aprovados.
- Regras Firestore em emulador: 20/20 aprovadas.
- Total: 147 testes aprovados.
- Typechecks frontend, testes e Worker: aprovados.
- Build de produção: aprovado.
- `git diff --check`: aprovado.
- `git fsck --full`: sem objetos corrompidos.

O rascunho sintético “Partilha de Imóvel Financiado Antes do Casamento” está
disponível no Emulator, sem qualquer alteração ao Firebase ou Firestore reais.

Não houve commit, push, merge, deploy ou alteração de infraestrutura, R2,
Worker, Cloudflare, DNS ou dados reais.
