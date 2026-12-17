# S6-D-F1-D — Comunicação segura com a IA local

## Arquitetura

O Vite recebe um middleware exclusivo de desenvolvimento em `/api/editorial-ai`. O plugin tem `apply: 'serve'`, portanto não participa do build estático nem do Worker de produção. A camada não é um proxy genérico: oferece somente criação de sessão local, consulta de disponibilidade, diagnóstico sintético fixo e encerramento da sessão.

O frontend administrativo continua manualmente funcional quando a IA está indisponível. O indicador exibe apenas “Lodi Editorial — Agente Editorial Jurídico” e os estados em português, sem modelo, executor, porta ou caminho de arquivo.

## Autorização e limites

O navegador envia o ID token da sessão fictícia ao endpoint de sessão. O servidor consulta exclusivamente o Auth Emulator local e confirma o perfil `admin` no Firestore Emulator; o React não é fonte suficiente de autorização. Depois disso, o servidor cria uma sessão efêmera em memória, com cookie `HttpOnly`, `SameSite=Strict`, escopo restrito e expiração.

Todas as requisições exigem loopback IPv4, Host exato e, para mutações, Origin da mesma origem. O diagnóstico aceita somente corpo vazio (`{}`), usa prompt fixo, tem limite de tamanho, frequência, duração e uma inferência simultânea. A comunicação com o `llama-server` usa host e porta fixos; quando iniciado por `editorial:local`, utiliza uma chave efêmera fora de `VITE_*`.

## Inicialização e encerramento

Para homologação manual:

```bash
npm run editorial:local
```

O comando carrega a configuração local do supervisor, gera uma chave efêmera, inicia somente os serviços ausentes, restaura dados fictícios de forma idempotente e mantém o Vite, os emuladores e o supervisor em primeiro plano. Portas ocupadas são tratadas como processos preexistentes e não são encerradas. Ao receber SIGINT ou SIGTERM, apenas os filhos iniciados pelo comando são encerrados de forma graciosa.

O comando não é conectado ao `npm run dev`, build, testes ou inicialização do sistema. Para configurar os caminhos locais, copie `scripts/editorial-ai/config.example.env` para um arquivo ignorado e informe-o por `EDITORIAL_AI_CONFIG` ou `--config` no supervisor.

## Homologação e pendências

Os testes simulados validam autorização, sessão, Host, Origin, CSRF, indisponibilidade, timeout, concorrência, diagnóstico fixo e isolamento do build. A confirmação real deve ser feita com o Auth/Firestore Emulator em 9099/8085, Vite em 5174 e supervisor em 12401.

Não há geração de artigos, FAQs ou imagens nesta etapa. O encerramento abrupto do computador pode deixar processos filhos sem a oportunidade de receber SIGTERM; o supervisor não assume processos preexistentes e não usa encerramento por nome. Nesse caso, a porta ocupada deve ser investigada manualmente antes de nova inicialização.
