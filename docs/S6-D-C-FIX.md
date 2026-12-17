# S6-D-C-FIX — Correções e homologação do editor editorial

## Escopo

Correção local do salvamento de rascunhos do editor S6-D-C, preservando o
modelo S6-D-B, o CRUD legado, as páginas públicas e a feature flag desligada
por padrão.

## Causa-raiz

A falha observada na quarta etapa foi reproduzida contra uma instância do
Firestore Emulator com a validação editorial anterior. A regra expandia
simultaneamente campos de envelope, três blocos, ativos e metadados até
ultrapassar o limite de 1.000 expressões.

A auditoria também distinguiu os mecanismos de persistência: o adaptador
`memory` não acessa Firestore; a instância local usada na reprodução estava
efetivamente em `VITE_EDITORIAL_DRAFTS_MODE=emulator`. O projeto do emulador
foi tornado explícito (`demo-lodi-advocacia`) e não há fallback silencioso para
o Firestore real.

## Correções

- Regras editoriais reorganizadas para manter autorização administrativa,
  whitelist de campos, integridade de conteúdo, estados e proteção de
  publicações dentro do limite do Firestore.
- Auth e Firestore são direcionados ao emulador quando o modo editorial é
  `emulator`; o modo `memory` permanece sem rede.
- Erros técnicos ficam no diagnóstico do console e a interface apresenta
  mensagens claras em português.
- Banners preservam proporção sem corte lateral na prévia.
- O banner da categoria não é usado como destaque; o editor permite escolher
  uma das três imagens editoriais e mantém a prévia de arquivo somente local.
- Novos artigos iniciam sem textos, com três blocos e quatro FAQs em branco.
- A identidade visível permanece `Lodi Editorial — Agente Editorial Jurídico`.

## Regressões cobertas

No Emulator Suite foram validados criação, leitura administrativa, atualização,
reabertura, listagem ordenada e novo salvamento de um rascunho completo com
três blocos e quatro FAQs. Também foram validados limite de 20 FAQs, rejeição de
imagem estruturalmente inválida, isolamento para visitantes/usuários comuns,
transições de estado e unicidade de slug das publicações.

O cadastro administrativo usado na homologação é sintético e existe somente
no Auth Emulator. Nenhum usuário, senha ou documento do Firebase real foi
alterado.

## Ambiente local

Com Auth Emulator e Firestore Emulator ativos, o painel fica disponível em
`http://127.0.0.1:5174`, usando as portas locais 9099 e 8085. A persistência
editorial é habilitada explicitamente com:

```bash
VITE_FIREBASE_EMULATOR=true \
VITE_EDITORIAL_PANEL_ENABLED=true \
VITE_EDITORIAL_DRAFTS_MODE=emulator
```

## Validação desta etapa

- Suíte determinística, autenticação, arquitetura, conteúdo, páginas jurídicas,
  navegação, modelo editorial, editor, mídia e Worker: aprovadas.
- Regras Firestore no Emulator Suite: 20/20 aprovadas.
- Typecheck frontend: aprovado.
- Typecheck Worker: aprovado.
- Build de produção: aprovado.
- `git diff --check`: aprovado.
- `git fsck --full`: concluído sem objetos corrompidos; o Git reportou apenas
  objetos dangling não referenciados já existentes no repositório.

Não houve commit, push, merge, deploy, alteração de infraestrutura, dados
reais, R2, Worker, Cloudflare ou integração de assistência automatizada.
