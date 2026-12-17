# S6-D-D — Pré-visualização integral e renderização dinâmica

## Arquitetura

A prévia administrativa está disponível em:

`/admin/editorial/preview/:id`

A rota é protegida pelo `ProtectedRoute`, exige o perfil administrativo
confirmado e só funciona quando `VITE_EDITORIAL_PANEL_ENABLED=true`. O conteúdo
é recuperado exclusivamente pelo adaptador configurado para memória ou
Firestore Emulator; não existe consulta pública à coleção `editorial_articles`.

O componente `editorialPreview.ts` converte um `EditorialArticleDraft` em
`LegalPageModel`. A renderização usa o mesmo `LegalPageLayout` das páginas
jurídicas homologadas, incluindo cabeçalho, banner da categoria, navegação,
três blocos alternados, FAQ, fontes catalogadas, leitura complementar,
atendimento e rodapé.

## Segurança e SEO

- A prévia usa `noindex,nofollow,noarchive`.
- O canonical, título e descrição são derivados do SEO salvo no rascunho.
- O banner é resolvido pelo catálogo jurídico e não é usado como imagem de
  destaque do artigo.
- A leitura complementar exclui o `legacy_article_id`, quando existente, e
  continua filtrando destinos inválidos pelo resolvedor editorial compartilhado.
- Rascunhos continuam separados de `editorial_publications` e das quatro rotas
  públicas históricas.

## Fluxo administrativo

O botão `Pré-visualizar artigo` aparece na etapa 4 e em cada rascunho salvo.
Alterações não salvas bloqueiam a navegação e orientam o administrador a salvar
primeiro. O retorno usa `tab=editorial`, o ID do rascunho e `step=4`, restaurando
o mesmo artigo na etapa de revisão.

As áreas jurídicas são exibidas com seus nomes em português. Não há publicação,
agendamento, upload real ou geração automatizada nesta etapa.

## Homologação local

O rascunho sintético usado na validação tem o título:

`Partilha de Imóvel Financiado Antes do Casamento`

O ambiente fica em `http://127.0.0.1:5174`, com Auth Emulator em `9099` e
Firestore Emulator em `8085`. Nenhum documento real foi criado ou alterado.

## Validações

- Suíte principal: 126 testes aprovados.
- Regras Firestore em emulador: 20/20 aprovadas.
- Total consolidado: 146 testes aprovados, preservando os 143 anteriores e
  adicionando 3 regressões de pré-visualização.
- Typecheck frontend e testes: aprovados.
- Build de produção: aprovado.
- `git diff --check`: aprovado.
- `git fsck --full`: concluído sem objetos corrompidos.

Não houve commit, push, merge, deploy ou alteração de Firebase produtivo,
Firestore real, Cloudflare, R2, Worker ou DNS.
