# S6-D-E-FIX-04 — Formatação adaptativa dos títulos dos banners

## Correção

Foi criado o formatador reutilizável `formatEditorialHeroTitle`, usado pelo
adaptador da pré-visualização e pelo editor administrativo. Ele:

- mede aproximadamente a largura visual dos caracteres, diferenciando formas
  largas e estreitas;
- prioriza quebras entre palavras e distribui o texto em até três linhas;
- divide sequências contínuas somente quando necessário;
- preserva todo o conteúdo original e nunca grava quebras no título editorial;
- sinaliza títulos que excedem a referência segura de legibilidade.

A composição visual usa a largura do próprio `legal-page__hero-stage`, que é o
container da imagem efetivamente renderizada. Para títulos editoriais dinâmicos,
a faixa segura inicial ocupa aproximadamente 34% da imagem no desktop, com
tipografia adaptativa baseada no tamanho do container (`cqw`) e limite mínimo
legível. As páginas institucionais e os artigos históricos não recebem essa
regra.

Quando a estimativa indica que três linhas não são suficientes em tamanho
legível, o editor orienta o advogado a utilizar um título curto específico para
o banner. O título editorial completo, slug, SEO e metadados permanecem
inalterados.

O `h1` mantém o título completo em `aria-label`, enquanto as linhas visuais são
apresentadas apenas como representação do banner.

## Regressões

Foram adicionados testes para:

- Golpes do Pix;
- Bloqueio de Conta Bancária;
- Revisão de Financiamentos Bancários;
- Partilha de Imóvel Financiado Antes do Casamento;
- Assédio Moral no Ambiente de Trabalho;
- sequências contínuas de 15, 30 e 42 caracteres;
- combinação de caracteres largos e estreitos;
- limite de três linhas, preservação integral e ausência de truncamento.

A validação visual automatizada por navegador não está configurada no projeto.
O servidor local permanece disponível na porta 5174 para homologação manual em
desktop, tablet e mobile.

Nenhum commit, push, merge, deploy, alteração de infraestrutura ou dado
produtivo foi realizado.
