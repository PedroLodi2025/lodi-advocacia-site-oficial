# S6-D-F2-E-FIX-02 — Siglas e alertas da conferência

A geração e a conferência agora preservam siglas tal como aparecem na evidência e só as expandem quando a própria fonte define seu significado. A conferência recebe, em cada parte, o trecho vinculado e o resumo integral do artigo. O resumo é tratado como conteúdo publicável, então uma condição já expressa nele não é repetida como omissão do bloco. Alertas de alcance, datas e suporte continuam ativos.

O diagnóstico detectou que o prompt de conferência enxuto era usado no cálculo de contexto, mas a chamada local ainda enviava o prompt editorial completo. A API agora permite um prompt de sistema específico para a conferência, mantendo o cálculo alinhado ao conteúdo enviado e ao limite de 4096 tokens.

Na geração real de “Desligamento voluntário do PBF durante análise do BPC para crianças com autismo”, a pesquisa foi parcial e a conferência concluiu 5/5 partes em 8,9 s. O artigo teve três blocos e quatro FAQs. PBF foi expandida como “Programa Bolsa Família”, definição presente na evidência recuperada. Não houve alerta duplicado sobre condição já presente no resumo. Permaneceu um alerta de divergência de data de vigência da EC 143/2026, indicando 11/12/2026 no artigo contra 13/12/2026 na evidência. Esse alerta requer correção editorial humana.

Testes cobrem sigla com definição e sem definição, condição presente no resumo, condição omitida, preservação de alertas pertinentes e conferência parcial. A conferência permanece auxiliar e não certifica correção jurídica.
