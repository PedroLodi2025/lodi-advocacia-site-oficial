# S6-D-F2-B — Recuperação jurídica

Baseline `dffa8d6`, 69 commits e 184 testes aprovados. A avaliação anterior permanece em [S6-D-F2-A](S6-D-F2-A-homologacao-fontes-juridicas.md).

## Execução local

Depois de selecionar o Node.js 22 via NVM, execute:

```bash
node --import tsx scripts/legal-research/cli.ts "Alterações nas regras do BPC/LOAS para crianças com autismo aplicáveis em 2026"
```

O comando devolve JSON com termos públicos, tempo, documentos, limitações por fonte e trechos selecionados. A extração de PDF usa `pdftotext`, já disponível na estação. PDFs sem camada textual ou sem extração disponível geram uma limitação.

## Descoberta e cobertura

| Órgão | Canal e cobertura |
| --- | --- |
| Planalto | Quadro oficial das emendas. Seleção de links a partir do texto do índice. A conexão direta falhou com `ECONNRESET` no ensaio. [Índice da legislação constitucional](https://www4.planalto.gov.br/legislacao/legis-federal/constituicao) |
| Câmara | API de proposições. Busca com termo público, ano e até dez resultados por termo. Recupera ementa, identificação e ficha da proposição. [Documentação](https://dadosabertos.camara.leg.br/swagger/api.html?tab=api) |
| Senado | Índice de emendas por tipo e ano, com filtro lexical local. Até seis candidatas por execução. O identificador do índice conduz aos metadados e ao texto da publicação original. [Documentação](https://legis.senado.leg.br/dadosabertos/api-docs/swagger-ui/index.html) |
| MDS | Índice temático do BPC e catálogo de instruções normativas. Extrai HTML do ato ou segue o anexo PDF oficial. [Índice do BPC](https://www.gov.br/mds/pt-br/acoes-e-programas/beneficio-de-prestacao-continuada-bpc/normativos), [instruções](https://www.gov.br/mds/pt-br/acesso-a-informacao/legislacao/instrucoes) |
| INSS | Índices de portarias conjuntas do ano pesquisado e do anterior. Seleção por título e descrição. Extrai o ato da página ou do PDF identificado pela ficha. [Índice de 2026](https://www.gov.br/inss/pt-br/centrais-de-conteudo/legislacao/portarias-conjuntas/2026) |
| CJF/TNU | Formulário público por questão ou tese. Lê a primeira página por termo e recupera número, situação, publicação e texto. Teses de temas julgados ou revisados podem entrar no pacote de evidências. [Índice da TNU](https://www.cjf.jus.br/cjf/corregedoria-da-justica-federal/turma-nacional-de-uniformizacao/temas-representativos) |

STF, STJ, TST e CNJ ficam para homologação da busca temática automatizada. As interfaces e catálogos avaliados na etapa A ainda não demonstraram, neste fluxo, recuperação temática estável com texto e metadados suficientes.

Cada registro traz órgão, título, natureza jurídica, número, data de publicação, cláusula e início de vigência quando verificáveis, situação disponível, URL e data de consulta. Trechos carregam localizadores de artigo, parágrafo, tese ou seção conforme o documento. Quando a publicação observada é uma republicação e a cláusula remete à publicação, o início da vigência fica indeterminado.

## Seleção e segurança

A recuperação usa termos e sinônimos jurídicos, dá maior peso a correspondências específicas e deduplica por identificador. O pacote contém até cinco trechos, com limite de 1.700 bytes UTF-8 no JSON de contexto. Os IDs resolvem as referências fora do prompt. A montagem futura para os 4.096 tokens deve contar o template e o orçamento de saída com o tokenizador do modelo. Ementas de projetos ficam consultáveis nos resultados de descoberta.

O tema integral fica no processo local. As buscas externas recebem termos de um vocabulário fechado, ano e identificadores descobertos em fontes oficiais. O transporte usa HTTPS, allowlist de domínio e caminho e IPv4 público validado no DNS utilizado na conexão. Redirecionamentos são limitados e revalidados. O teto por resposta é de 2 MB. O prazo é de 6 s por solicitação lógica e 18 s para o conjunto das consultas. A extração de PDF tem limites próprios. HTML é analisado sem executar scripts ou carregar subrecursos. A aplicação de trechos jurídicos continua sujeita a revisão humana.

## Homologação com o tema do BPC em 2026

Em 17/12/2026, a consulta recuperou 35 documentos em 5,40 s. Foram 20 proposições da Câmara, uma emenda do Senado, três atos do MDS, um ato do INSS e dez temas da TNU. A seleção entregou cinco trechos em 1.387 bytes UTF-8.

- **EC 143/2026.** Descoberta no índice anual do Senado, com publicação e início de vigência em 13/12/2026. O pacote incluiu o art. 195, § 20. [Publicação original](https://legis.senado.leg.br/norma/44620375/publicacao/44620505)
- **Tema 376.** Descoberto no CJF com o termo público `autista`. O acórdão consta como publicado em 30/06/2026. O pacote incluiu a tese firmada. [Ficha do CJF](https://www.cjf.jus.br/cjf/corregedoria-da-justica-federal/turma-nacional-de-uniformizacao/temas-representativos/tema-representativo-376)
- **Portaria 34/2025.** O link direto do DOU ficou fora da rota autorizada após redirecionar. O PDF descoberto no índice do INSS permitiu recuperar o texto e a vigência em 10/10/2025. [PDF oficial do INSS](https://www.gov.br/inss/pt-br/centrais-de-conteudo/legislacao/portarias-conjuntas/2025/ptcj34mds-inss.pdf)
- **IN Conjunta SAGICAD/SNBA 2/2026.** Recuperada pelo catálogo de instruções do MDS e pelo anexo da ficha. A publicação de 06/11/2026 foi identificada como republicação. [Espelho oficial no MDS](https://www.gov.br/mds/pt-br/acesso-a-informacao/legislacao/instrucoes/INSTRUCAONORMATIVACONJUNTASAGICAD_SNBAN2DE3DENOVEMBRODE2026Republicacao.pdf)
- **Portaria 36/2026.** Os índices devolveram a identificação do ato. O link do DOU redirecionou para fora da rota autorizada de atos e o texto não foi recuperado. LOAS e Lei 12.764/2012 também ficaram fora do resultado. A conexão do Planalto falhou, e o índice desse adaptador cobre emendas. [Índice do MDS](https://www.gov.br/mds/pt-br/acoes-e-programas/beneficio-de-prestacao-continuada-bpc/normativos)

Os dois alvos principais entraram no pacote por descoberta automática. A triagem recuperou também documentos correlatos. A execução mede cobertura para esse tema e deixa a precisão geral e a completude jurídica em aberto.

Validação com Node.js 22.24.0. Foram aprovados 190 testes, sendo 169 na suíte principal e 21 no emulador isolado de regras. Typechecks e build aprovados.
