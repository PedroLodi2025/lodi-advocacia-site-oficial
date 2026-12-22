# S6-D-G-D — leitura pública em homologação local

## Fluxo

`/artigos/:slug` consulta exclusivamente `editorial_publications` pelo slug. A lista da home e a leitura complementar consultam snapshots com filtro `status == published` e unem esses itens à coleção histórica `articles`. A leitura valida o modelo completo, omite documentos arquivados, rascunhos e snapshots incompletos, e recusa colisões com IDs, slugs ou destinos dos artigos históricos. A leitura complementar exclui a rota atual e não cria cards sem destino.

O adaptador reaproveita `LegalPageLayout`: banner e fontes do catálogo, três blocos, FAQ, referências divulgadas, atendimento e rodapé. Imagens próprias em IndexedDB são resolvidas apenas no navegador que as contém. Se faltarem, o snapshot não aparece nesse navegador. O estágio não tem rota pública; nenhum dado de `editorial_articles` é consultado pelo fluxo público.

A funcionalidade exige `VITE_EDITORIAL_PUBLICATIONS_ENABLED=true`, `VITE_EDITORIAL_DRAFTS_MODE=emulator` e `VITE_FIREBASE_EMULATOR=true` em modo de desenvolvimento. Sem essa configuração, a rota retorna página não encontrada e a listagem permanece legada. O build de produção mantém a funcionalidade desligada por `import.meta.env.DEV`.

## SEO e limites

O layout define título, descrição, canonical, Open Graph e Twitter Card após a renderização no navegador. A homologação local usa `noindex,nofollow` e prefere o banner institucional para metadados sociais quando a imagem própria só existe no navegador. O HTML inicial do Vite é genérico: robôs e plataformas de compartilhamento que não executam JavaScript não recebem metadados individuais. O fallback de SPA pode responder HTTP 200 mesmo quando a interface mostra página não encontrada. Antes da publicação oficial são necessários geração de páginas estáticas ou renderização no servidor, respostas HTTP adequadas e URLs públicas duráveis das imagens próprias. URLs `blob:` e referências do IndexedDB não servem como mídia para compartilhamento.

As Rules ainda não validam cada FAQ ou referência individualmente; essa limitação anterior permanece aberta. A seleção das referências é feita na preparação administrativa. Nenhum R2 ou Firebase produtivo foi homologado nesta etapa.

## Testes

Os testes de adaptadores usam snapshots sintéticos para estados, colisões, listagem, navegação, mídia e renderização do modelo. Os testes das Rules usam somente `demo-lodi-advocacia-tests:18085` e verificam a consulta pública filtrada por status, seguida de leitura por slug e adaptação ao layout. O emulador manual `demo-lodi-advocacia:8085` não é limpo pelos testes.
