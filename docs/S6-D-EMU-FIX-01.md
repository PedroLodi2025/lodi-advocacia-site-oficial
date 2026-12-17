# S6-D-EMU-FIX-01 — Isolamento e restauração dos emuladores editoriais

## Objetivo

Restaurar o ambiente fictício de homologação editorial e impedir que a suíte
automatizada de regras apague o usuário, o perfil administrativo ou os
rascunhos utilizados na conferência manual.

Nenhum Firebase real, Firestore real, Cloudflare, R2, Worker ou DNS foi
acessado ou alterado.

## Ambientes separados

| Uso | Projeto | Serviço | Porta |
| --- | --- | --- | --- |
| Homologação manual | `demo-lodi-advocacia` | Auth Emulator | `9099` |
| Homologação manual | `demo-lodi-advocacia` | Firestore Emulator | `8085` |
| Testes automatizados | `demo-lodi-advocacia-tests` | Firestore Emulator | `18085` |

O ambiente manual permanece no projeto demo original para manter a
configuração do frontend local. A suíte de regras usa `firebase.test.json`, um
projeto demo distinto e uma porta própria.

## Inicialização manual

Em um terminal, com Node.js 22 selecionado:

```bash
npm run emulator:start
```

Em outro terminal, restaurar os dados fictícios:

```bash
npm run emulator:restore
```

O editor local pode ser iniciado com:

```bash
VITE_EDITORIAL_PANEL_ENABLED=true \
VITE_EDITORIAL_DRAFTS_MODE=emulator \
VITE_FIREBASE_EMULATOR=true \
npm run dev -- --host 127.0.0.1 --port 5174
```

Credenciais fictícias preservadas:

- usuário: `admin.editorial@demo.test`
- senha: `S6-D-C-Admin!2026`

O script `scripts/restore-local-editorial.mjs`:

- autentica o usuário existente sem substituir sua senha;
- cria o usuário somente quando ele não existe no Auth Emulator;
- garante o perfil `users/{uid}` com `role: admin` usando o endpoint interno
  do emulador;
- cria o rascunho `editorial_articles/demo-partilha-imovel-financiado` somente
  quando ausente;
- preserva rascunhos existentes e nunca executa `clearFirestore` ou exclusão;
- rejeita qualquer alvo fora de `demo-lodi-advocacia` em `127.0.0.1`.

O token `Bearer owner` utilizado pelo script é aceito exclusivamente pelo
Firestore Emulator e não é uma credencial de produção.

## Isolamento da suíte automatizada

`scripts/test-rules.sh` inicia o Firestore Emulator com:

```text
firebase.test.json
demo-lodi-advocacia-tests
127.0.0.1:18085
```

Os testes validam o projeto, host e porta antes de chamar
`clearFirestore()`. A execução é interrompida se qualquer configuração
corresponder ao projeto manual ou ao projeto produtivo. Assim, a limpeza de
cada caso de teste só pode atingir a instância descartável da suíte.

Executar:

```bash
npm run test:rules
```

Essa execução não ocupa `8085`, não autentica no Auth Emulator manual e não
remove documentos do ambiente de homologação.

## Validação desta correção

- Node.js `22.24.0` e npm `10.9.9` confirmados.
- Typecheck frontend, testes e Worker: aprovados.
- `npm test`: 134 testes aprovados; os 133 anteriores foram preservados e foi
  acrescentada uma guarda arquitetural de isolamento.
- `npm run test:rules`: 20/20 aprovados no projeto separado.
- Total desta validação: 154 testes aprovados; os 153 anteriores foram
  preservados e foi acrescentada uma validação de isolamento.
- `npm run emulator:restore`: executado duas vezes; criação seguida de
  preservação idempotente confirmada.
- Guarda negativa confirmada: uma tentativa de executar os testes com
  `demo-lodi-advocacia:8085` foi interrompida antes de `clearFirestore()`.
- Login do administrador fictício: aprovado.
- Perfil administrativo e rascunho sintético: HTTP 200 confirmados.
- Painel `/admin` e prévia do rascunho em `5174`: HTTP 200 confirmados.
- `npm run build`: aprovado; permanecem somente os avisos conhecidos de
  Browserslist e tamanho do bundle.
- `git diff --check`: aprovado.
- `git fsck --full`: concluído sem objetos inválidos; objetos históricos
  `dangling` já existentes permanecem registrados pelo Git.
- Nenhuma operação de limpeza foi executada no ambiente manual durante a
  restauração.

Nenhum commit, push, merge ou deploy foi executado.
