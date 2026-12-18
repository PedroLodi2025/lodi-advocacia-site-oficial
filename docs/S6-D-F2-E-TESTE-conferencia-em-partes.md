# S6-D-F2-E-TESTE — Conferência automática em partes

## Diagnóstico e ajuste

O aviso vinha do envio do artigo integral e das evidências em uma única chamada. O limite conservador existente é de 4096 bytes estimados: prompt de sistema, instrução, JSON de entrada, reserva de saída e margem de 192 bytes. A rotina anterior reservava 500 para a saída e, se o artigo completo deixasse menos espaço que o primeiro trecho, não conferia nenhuma parte. Em português, os bytes UTF-8 são uma aproximação conservadora, não uma contagem exata de tokens do modelo.

A conferência agora separa título/resumo, três blocos e FAQs (cinco partes). Usa apenas IDs de evidência vinculados à parte e reparte os trechos em lotes quando necessário. Registra cobertura, tempo e maior orçamento estimado. Se uma parte ou trecho exceder o limite, faltar ou falhar, o painel identifica a pendência e a conferência fica parcial ou indisponível. Alertas não certificam correção jurídica nem bloqueiam a revisão manual.

## Homologação controlada

Os testes automatizados cobriram: regra específica sobre desligamento voluntário do Bolsa Família durante análise do BPC com alerta; artigo trabalhista extenso em cinco partes; falha simulada no bloco 2 com preservação das outras quatro partes; ausência de evidência; geração sem pesquisa. A API simulada confirmou cinco partes conferidas após geração estruturada de três blocos e quatro FAQs. A conferência local real dos temas BPC e assédio moral não foi executada nesta rodada porque não havia sessão administrativa de navegador disponível para esses ensaios; os tempos reais de pesquisa, geração e conferência permanecem pendentes de homologação manual. As métricas `reviewCoverage` serão mostradas no painel para cada ensaio.
