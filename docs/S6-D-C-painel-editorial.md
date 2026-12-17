# S6-D-C — Implementação do painel editorial manual

Status: implementação local concluída para homologação visual e funcional. A
etapa não publica artigos, não envia imagens ao R2, não altera o painel legado
quando a flag está desligada e não inicia a integração com IA.

## 1. Ativação local

O editor novo permanece oculto por padrão. Para abrir a aba `Editor editorial`
no painel administrativo local:

```bash
VITE_FIREBASE_EMULATOR=true \
VITE_EDITORIAL_PANEL_ENABLED=true \
VITE_EDITORIAL_DRAFTS_MODE=memory \
npm run dev -- --host 127.0.0.1
```

O modo `memory` é o padrão e permite homologação visual sem qualquer gravação
externa. Os rascunhos ficam disponíveis durante a sessão do navegador.

Para testar a persistência contra o Firestore Emulator, com o emulador local
já iniciado na porta 8085:

```bash
VITE_FIREBASE_EMULATOR=true \
VITE_EDITORIAL_PANEL_ENABLED=true \
VITE_EDITORIAL_DRAFTS_MODE=emulator \
npm run dev -- --host 127.0.0.1
```

Nesse modo Auth e Firestore usam exclusivamente `127.0.0.1` nas portas 9099 e
8085, com o projeto fictício `demo-lodi-advocacia`. A configuração do modo
`emulator` também força o uso dos emuladores mesmo quando a variável geral do
Firebase não estiver presente. A ausência da flag mantém a aba invisível,
inclusive em build de produção. Nenhum arquivo
`.env` foi criado ou alterado.

## 2. Arquitetura implementada

| Arquivo | Responsabilidade |
| --- | --- |
| `client/src/components/admin/EditorialEditor.tsx` | Interface responsiva em quatro etapas. |
| `client/src/lib/editorialEditorModel.ts` | Slug, estado inicial, troca de categoria e validação por etapa. |
| `client/src/lib/editorialDrafts.ts` | Repositório de rascunhos com adaptadores memória e emulador. |
| `client/src/lib/editorialFeatureFlag.ts` | Feature flag e seleção segura do modo local. |
| `client/src/lib/legalCatalog.ts` | Banners, três imagens editoriais e fontes automáticas por área. |
| `client/src/pages/AdminPanel.tsx` | Inclusão condicional da nova aba, preservando o painel legado. |
| `tests/editorial-editor.test.ts` | Testes do fluxo manual e do adaptador isolado. |

O cabeçalho, a autenticação, a guarda administrativa, as abas legadas e o CRUD
da coleção `articles` foram preservados. A nova interface só é montada quando a
feature flag é explicitamente `true`.

## 3. Etapas do editor

### Identificação

Inclui título, área jurídica, resumo, slug sugerido e prévia do banner. O slug
é normalizado para minúsculas, sem acentos e com hífens; ainda pode ser editado
manualmente e é validado pelo modelo S6-D-B antes do salvamento.

O banner é selecionado automaticamente pelo catálogo. Há três imagens editoriais
locais por área para escolha nos blocos e uma seleção de arquivo exclusivamente
para prévia temporária.

### Conteúdo editorial

O formulário mantém exatamente três blocos. Cada bloco possui subtítulo,
conteúdo, imagem do catálogo, prévia e texto alternativo editável. A seleção de
arquivo usa `URL.createObjectURL` somente na memória; o blob é revogado e nunca
é persistido como URL ou enviado ao R2.

### Perguntas frequentes

Quatro itens são criados inicialmente. O administrador pode editar, remover ou
adicionar perguntas. Não há botão funcional de geração automatizada. A mensagem
da interface deixa explícita a revisão humana obrigatória e a futura etapa de
assistência editorial, que não faz parte desta implementação.

### Revisão e salvamento

O resumo mostra categoria, slug, três blocos, FAQ e fontes oficiais resolvidas
automaticamente. Nesta etapa existe somente `Salvar rascunho`; prévia integral,
revisão editorial, publicação e agendamento permanecem desabilitados.

## 4. Persistência

`editorialDrafts.ts` expõe operações de criar, atualizar, recuperar e listar
rascunhos em `editorial_articles`. O payload passa por `validateEditorialDraft`
antes de qualquer gravação.

- modo `memory`: adaptador sintético isolado, sem rede;
- modo `emulator`: Firestore Emulator local, com timestamps do servidor;
- nenhum modo permite apontar o editor para o Firestore real por configuração
  padrão;
- a coleção legada `articles` não é lida nem escrita pelo novo editor;
- a publicação pública `editorial_publications` não é tocada.

## 5. Segurança e experiência

O painel continua protegido pelo `ProtectedRoute` e pela confirmação de
`role: admin` no `useAuth`. As regras locais da S6-D-B continuam sendo a
segunda camada de autorização quando o modo emulador é utilizado.

O fluxo inclui:

- validação antes de avançar de etapa;
- indicação visual de campos obrigatórios;
- mensagens de erro e sucesso;
- estado de carregamento e salvamento;
- recuperação de rascunhos;
- aviso `beforeunload` para alterações não salvas;
- confirmação antes de iniciar novo rascunho com alterações pendentes;
- navegação por botões e elementos nativos acessíveis por teclado;
- layout adaptável em duas colunas no desktop e uma coluna em telas menores.

## 6. Validação executada

Além dos 135 testes homologados da S6-D-B, foram adicionados seis testes
específicos da S6-D-C cobrindo:

- slug e estrutura de três blocos;
- FAQ configurável;
- categoria, banner e imagens automáticos;
- salvar, recuperar e atualizar pelo adaptador de memória;
- feature flag desligada por padrão;
- preservação do CRUD legado e isolamento de `editorial_articles`.

Os resultados finais de typecheck, build, suíte completa, emulador, `git diff
--check` e `git fsck --full` ficam registrados no relatório conclusivo desta
execução. Não houve commit, push, merge, deploy, alteração de Firestore real,
Worker, R2, Cloudflare, páginas públicas ou executores de IA.

## 7. Limites para a próxima etapa

Esta implementação não cria preview público, não promove rascunhos para
`editorial_publications`, não agenda tarefas, não envia imagens reais e não
integra provedores de assistência automatizada. Esses pontos permanecem fora
do escopo e dependem de autorização própria para a S6-D-D.
