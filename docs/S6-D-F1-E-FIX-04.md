# S6-D-F1-E-FIX-04 — Geração e mensagens

## Correções

- `guidance` e `reference` passaram a ser opcionais no contrato da geração.
  Chaves ausentes, vazias ou compostas somente por espaços são aceitas e
  omitidas do contexto enviado ao executor.
- O tema continua obrigatório, com validação mínima preservada.
- A resposta continua exigindo um artigo estruturado com três blocos e quatro
  FAQs.
- Confirmações da assistência editorial foram substituídas por modal interno,
  com Cancelar, confirmação explícita, acessibilidade e suporte à tecla Escape.
- Falhas exibem título, descrição, ícone e linguagem em português, sem detalhes
  técnicos ou nomes de infraestrutura.

## Validação automatizada

- Node.js 22.24.0 via NVM.
- Typechecks frontend, testes e Worker: aprovados.
- Regressões de campos opcionais e mensagens contextuais: aprovadas.
- Suíte principal: 160 testes aprovados.
- Regras Firestore isoladas: 21 testes aprovados.
- Total validado: 181 testes.
- Build de produção e `git diff --check`: aprovados.

## Homologação real

O login no Auth Emulator e a sessão local foram aceitos. Foram realizadas duas
tentativas sintéticas com o tema “Assédio moral no ambiente de trabalho”:

1. somente tema;
2. tema com orientações e referência sintéticas.

Ambas receberam HTTP 502 por resposta incompleta do executor local, antes da
aplicação de qualquer conteúdo no editor. Após duas falhas pela mesma causa,
novas tentativas foram interrompidas. Não houve acesso a dados produtivos nem
alteração de rascunhos.

## Diagnóstico dos HTTP 502 e correção

A reprodução com as duas entradas da homologação parou na primeira etapa
(título e resumo). O prompt pedia um plano, mas o validador aceitava apenas
`title` e `summary`. O executor acrescentou `plan` nas duas respostas.
Ambas retornaram `finish_reason=stop` e JSON válido. A validação estrutural
rejeitou a chave extra.

Com apenas o tema, a etapa usou 221 tokens de entrada e 163 de saída.
Com complementos, usou 244 de entrada e 133 de saída. O limite de saída
era 400 e as chamadas duraram 5,53 s e 4,43 s, respectivamente.
O contexto de 4096 tokens e o prazo de 120 s da API para o artigo completo
(130 s no editor) tinham margem nas duas reproduções.

O prompt inicial agora pede exclusivamente o título e o resumo. A geração
mantém cinco chamadas sequenciais com esquemas JSON específicos: identificação,
um bloco por chamada e quatro FAQs na última. As etapas posteriores recebem
o tema, a área, o título, o resumo e o contexto editorial pertinente.
A API continua validando chaves, tipos, limites de texto e FAQs distintas
antes de entregar o artigo completo ao editor.

## Validação após a correção

O middleware autenticado foi exercitado em uma porta temporária de loopback
com o Auth Emulator e o executor local ativo. Todas as dez respostas de
inferência tiveram HTTP 200, `finish_reason=stop` e JSON válido. Cada artigo
foi entregue com três blocos e quatro FAQs.

| Entrada | Tempo total | Tokens gerados nas cinco chamadas | Maior orçamento por chamada (entrada + saída reservada) |
| --- | ---: | ---: | ---: |
| Somente tema | 33,06 s | 986 | 1.001 de 4.096 |
| Tema e complementos sintéticos | 32,27 s | 963 | 1.038 de 4.096 |

As quatro combinações de entrada continuam cobertas por testes automatizados.
A nova regressão verifica os esquemas enviados ao executor e a rejeição de
chave extra, JSON inválido, FAQ incompleta ou resposta interrompida no limite
de saída, sempre sem entregar um artigo parcial.

Validação com Node.js 22.24.0: 161 testes da suíte principal e 21 das regras
isoladas do Firestore. Typechecks, build e `git diff --check` aprovados.
