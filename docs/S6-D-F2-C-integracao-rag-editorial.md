# S6-D-F2-C — Integração do RAG editorial

Baseline: `recovery/site-modernization`, HEAD `dffa8d6874ddbe208ffe044c4127cf813aad5bfc`, 69 commits, 190 testes. As etapas F2-A/B foram preservadas.

## Fluxo e segurança

- O editor local inicia a geração com **Pesquisar em fontes oficiais** marcada. A API valida novamente o tema e a autorização administrativa antes de pesquisar. O recuperador recebe apenas o tema e transmite exclusivamente o vocabulário público aprovado na F2-B. Orientações e material complementar permanecem no processo local.
- O mecanismo HTTP mantém a lista de destinos oficiais, DNS público validado, limites de redirecionamento, resposta e duração. Foi acrescentada recuperação temática da Cartilha Amarela e notícia institucional do MTE, ambas classificadas como orientação. A cartilha possui limite específico de 3 MB, mantendo 2 MB para os demais documentos. Sua extração identifica a página física do PDF.
- A recuperação distingue pesquisa completa, parcial e insuficiente. Um trecho normativo/jurisprudencial pertinente ou pelo menos dois trechos de orientação pertinentes são necessários. Se insuficiente, o servidor encerra a operação antes da inferência. O advogado pode gerar expressamente sem pesquisa. Falhas parciais não impedem a redação quando há evidências utilizáveis.
- O progresso é emitido pelo servidor em NDJSON nas quatro fases efetivas, com resultado final contendo o código da operação. A desconexão cancela consultas e inferência. Clientes JSON continuam compatíveis. A geração, inclusive sem pesquisa, permanece local e sujeita à confirmação inicial de substituição e revisão humana.
- A API conserva até quatro pesquisas por sessão administrativa, com validade máxima de 15 minutos. O identificador opaco, a área e o tema devem corresponder para a reutilização nas ações individuais. Identificadores inválidos ou vencidos são rejeitados.

## Evidências e contexto

A recuperação seleciona trechos substantivos, exclui projetos e teses não firmadas, evita sumários e preâmbulos. Quando identifica uma alteração expressa mais recente, omite conservadoramente o ato anterior do pacote, pois ainda não existe consolidação normativa automatizada. A seleção distribui evidências por identificação, três blocos e FAQs. A redação de etapas posteriores recebe os trechos oficiais e os subtítulos anteriores, evitando usar o resumo gerado como prova.

Cada chamada utiliza até três ou quatro trechos com identificadores internos. O orçamento conservador considera bytes UTF-8 do prompt e dados, reserva de 192 tokens para template e o limite de saída (400 na identificação e 650 nos blocos e FAQ), mantendo o contexto de 4096. Material maior que o orçamento gera erro explícito. O esquema exige identificadores válidos por etapa, rejeita referências desconhecidas, URLs produzidas pelo modelo, datas completas ausentes das evidências e identificações numéricas de atos incompatíveis com os trechos disponibilizados. As evidências externas são tratadas como dados, inclusive quando contêm instruções.

O resultado tipado `EditorialGrounding` contém origem, órgão, natureza, número, publicação, vigência quando identificada, situação, URL, consulta, trecho, localizador, limitações e vínculos por etapa. O editor conserva o resultado em memória, inclusive no desfazer. Ao salvar explicitamente o rascunho, registra um recibo local por administrador, ID e revisão no IndexedDB `lodi-editorial-research`, store `receipts`. O recibo contém evidências públicas e hashes SHA-256 dos campos ainda idênticos aos gerados, sem tema bruto, material complementar ou texto do artigo. Recibos de revisões anteriores permanecem disponíveis para a F2-D. Falha no armazenamento é informada após o salvamento do rascunho.

A F2-D poderá ler esses recibos, confrontar os hashes com a revisão em análise e apresentar a revisão das fontes efetivamente empregadas. A disponibilidade de evidências para novas inferências continua limitada à sessão autorizada do servidor. A validade sintática de identificadores não comprova a correção semântica de cada frase. O catálogo institucional permanece independente.

## Homologação real

Ensaios com Auth Emulator e supervisor local, Gemma 4 12B, Vulkan, raciocínio desativado, uma inferência simultânea. As gerações abaixo utilizaram a API intermediária com instrumentação de métricas. Todas as cinco chamadas de cada artigo retornaram `finish_reason=stop` e estrutura válida.

| Tema | Pesquisa | Geração (aprox.) | Entrada por chamada | Saída por chamada |
|---|---:|---:|---:|---:|
| BPC/LOAS e autismo em 2026 | 5,18 s | 44,8 s | 728–872 tokens | 168–375 tokens |
| Assédio moral no trabalho | 2,45 s | 43,6 s | 680–758 tokens | 162–352 tokens |
| Assédio moral, pesquisa desativada | — | 30,2 s | 216–341 tokens | 91–258 tokens |

O BPC recuperou o [Tema 376 da TNU](https://www.cjf.jus.br/cjf/corregedoria-da-justica-federal/turma-nacional-de-uniformizacao/temas-representativos/tema-representativo-376) e a [EC 143/2026 no Senado](https://legis.senado.leg.br/norma/44620375/publicacao/44620505). A redação tratou da insuficiência do diagnóstico isolado, dedução na forma da lei e marco do requerimento administrativo. Também recuperou a IN Conjunta SAGICAD/SNBA nº 2/2026, cujo prazo corresponde ao grupo específico identificado no dispositivo. Os primeiros ensaios mostraram risco de o modelo ampliar indevidamente esse grupo e de repetir conceitos. A instrução foi reforçada para preservar precisamente destinatários, condições e datas. A nova execução diretamente em 5174 levou 48,12 s (4,42 s de pesquisa), retornou as quatro fases e restringiu expressamente o prazo de 31/12/2027 ao grupo inscrito no formulário de impossibilidade antes da publicação da alteração. Também identificou a vigência da EC em 13/12/2026. A conferência jurídica humana continua necessária, especialmente quanto a requisitos anteriores, alcance temporal e regulamentação.

No assédio moral, os trechos recuperados da [Cartilha Amarela do MTE](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/manuais-e-publicacoes/2025/cartilha-amarela-n.pdf) (páginas PDF 7, 11 e 23) sustentaram a definição, distinção de problemas estruturais e meios de documentação. A [notícia institucional do MTE](https://www.gov.br/trabalho-e-emprego/pt-br/noticias-e-conteudo/2024/Maio/ministerio-do-trabalho-e-emprego-intensifica-combate-ao-assedio-no-trabalho) sustentou a abordagem de riscos psicossociais e PGR. São orientações administrativas, sem concluir automaticamente pela ocorrência de assédio no caso concreto.

As duas pesquisas tiveram cobertura parcial. Na pesquisa BPC, Planalto, alguns documentos MDS e INSS permaneceram indisponíveis. O servidor 5174 também foi exercitado diretamente com tema fora do vocabulário público, retornando insuficiência explícita sem iniciar inferência. O modo sem pesquisa retornou artigo completo sem metadados de fundamentação. Casos de cancelamento, referência inválida, ato inventado, falha parcial, geração sem pesquisa, associação à sessão e recibo são cobertos pelas regressões.

## Ambiente de homologação

`npm run editorial:local`, com os caminhos locais do executor e do modelo já configurados, mantém Vite em 5174, Auth Emulator em 9099, Firestore manual em 8085 e inferência em 12401. A suíte de regras utiliza somente `demo-lodi-advocacia-tests` em 18085. O build produtivo exclui a API de pesquisa e geração. Nenhum artigo foi publicado e nenhuma infraestrutura externa foi alterada.

Validação final: **196 testes aprovados** (175 na suíte automatizada e 21 nas regras Firestore isoladas). Typechecks frontend, testes e Worker, build de produção e `git diff --check` aprovados. Node 22.24.0 e npm 10.9.9 via NVM. O ambiente manual permanece disponível.
