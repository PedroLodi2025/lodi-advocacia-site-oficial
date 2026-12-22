# S6-D-G-B-FIX-02 — Integridade das FAQs

**Proteção de servidor não concluída.** A validação individual continua dependendo do cliente; chamadas diretas administrativas ainda podem gravar e publicar FAQs inválidas. Os resultados verdes dos testes de caracterização abaixo comprovam a brecha, não sua correção. Não ativar publicação oficial com esse contrato.

## Reprodução isolada

Projeto exclusivo `demo-lodi-advocacia-tests`, Firestore em loopback:18085, Node 22.24.0/NVM. Antes de experimentar mudanças, foi confirmada a criação de rascunho com `faq: [42]`, aprovação e leitura anônima desse mesmo valor no snapshot publicado. A suíte de reprodução inicial passou 30/30 (29 anteriores + essa demonstração).

Os testes finais caracterizam criação, edição com incremento de revisão, aprovação e publicação com número/null/string como item, mapa sem campos, pergunta ou resposta ausente, campo excedente, tipos incorretos, pergunta abaixo de 5/acima de 300, resposta abaixo de 10/acima de 5.000 e texto vazio após trim. O último item de uma lista de 20 também escapa. Uma lista dentro da lista de FAQs é rejeitada pelo próprio SDK/Firestore (arrays aninhados), antes das regras; essa rejeição não prova validação individual de FAQs pelas regras.

## Avaliação da solução

Foram experimentadas verificações das 20 posições com tipo, chaves e limites, inclusive trim; avaliação condicional apenas das posições existentes; redução de verificações redundantes; cache de campos e agrupamento em blocos. As regras compilaram após adaptar o regex ao limite de repetição do RE2, mas excederam 1.000 expressões nos caminhos combinados de gravação do documento completo, inclusive nos cenários usuais. As tentativas incluíram validação na publicação e reaprovação de rascunhos antigos, para evitar confiar em dados previamente gravados. Não foi obtida uma implementação integral dentro do orçamento.

Essas regras experimentais foram retiradas. A FIX-01 permanece funcional, com autorização, revisão, origem, slug, arquivamento e privacidade preservados. O comentário das regras explicita a lacuna. Não há mudança de schema nem redução dos limites aceitos (0–20 FAQs, pergunta 5–300, resposta 10–5.000).

A solução recomendada é um escritor confiável, independente da IA: autenticar o administrador no servidor, validar o documento completo, negar escrita direta pelo SDK cliente e realizar as transações de revisão/aprovação/publicação somente após validação. Deve tratar também documentos antigos inválidos. Não existe hoje esse caminho confiável de escrita editorial: a API local existente atende assistência de IA, não persistência administrativa. Introduzi-lo exige adaptar persistência, recuperação de falhas, autorização e testes; ele não foi implementado nesta correção. Outra alternativa é normalizar FAQs em documentos menores, com revisão e vinculação transacional, o que muda o modelo e exige migração. A simples validação do navegador ou de um hash fornecido pelo navegador não resolve o problema.

## Alterações mantidas

- Modelo TypeScript passa a rejeitar campos excedentes nos itens de FAQ, mantendo os limites e a validação existentes. Isso melhora a consistência do cliente, mas não fecha a brecha de servidor.
- Regressão do modelo verifica tipos, campos, limites e 20 itens no máximo.
- Dois testes de caracterização do emulador registram explicitamente a lacuna para impedir que o relatório a trate como proteção implementada.

## Resultados finais

Suíte principal: **187/187**. Regras: **31/31** (29 anteriores e dois testes de caracterização da brecha). Payload máximo válido e ciclo editorial permanecem cobertos pela FIX-01. Não há estouro de expressões na execução final com as regras funcionais preservadas; a versão experimental de validação integral não foi homologada. Typechecks frontend/testes/Worker, build e `git diff --check` aprovados. Avisos existentes de Browserslist/chunk mantidos.

Nenhum acesso produtivo, instalação, commit, push ou deploy. O emulador manual e seus dados não foram alvos de limpeza. A proteção integral solicitada permanece pendente.
