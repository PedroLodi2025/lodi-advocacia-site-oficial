# S6-D-F1-E — Geração editorial assistida

No Node 22 selecionado pelo NVM, configure os caminhos locais do executor e do modelo conforme o exemplo em `scripts/editorial-ai/config.example.env` e execute `npm run editorial:local`. Acesse `http://127.0.0.1:5174/admin`, entre com a conta fictícia e abra a aba Editorial. O botão **Testar assistente** usa o diagnóstico fixo. O editor manual funciona independentemente da disponibilidade do assistente.

Na etapa 1, selecione a área jurídica e informe um tema em **Criar com assistente**. Orientações e material de referência são opcionais. O editor valida o tema antes de abrir o modal de substituição e ao confirmar. Após a validação do resultado completo, o editor preenche os campos com três blocos e quatro FAQs. **Editar com assistente** apresenta sugestões junto a cada campo e pede confirmação quando há texto a substituir. **Desfazer última geração** restaura os valores anteriores dos campos que continuam com o conteúdo gerado. Sugestões de imagens aparecem junto aos controles de imagem. As imagens selecionadas permanecem disponíveis para revisão, os textos alternativos podem ser editados e o salvamento é explícito.

O middleware roda no Vite local com a chave do supervisor. A sessão adicional exige um comprovante de sessão do Auth Emulator e perfil administrativo confirmado no Firestore Emulator. Cada geração verifica novamente o perfil. As chamadas usam operações predefinidas, destino fixo, uma inferência por vez, limite de frequência e cancelamento. A geração completa é sequencial e rejeita entradas que excedam o orçamento de contexto, inclusive materiais de referência longos ou com muitos caracteres multibyte. Cada resposta deve concluir normalmente e passar pela validação de formato e limites.

Prompts ficam no servidor e referências entram como dados. A validação estrutural não confirma o teor jurídico. Revise todas as afirmações antes da aprovação. O ensaio sintético bancário retornou três blocos e quatro FAQs em 53,16 s, com pico observado de 8.209 MiB de VRAM.

## Homologação do checkpoint S6-D-F1

O proprietário aprovou a homologação funcional e visual das etapas C, D e E e dos ajustes até S6-D-F1-E-FIX-06. O checkpoint reúne o gerenciador de inferência local, a integração autenticada, o preenchimento assistido e as correções de categoria, imagens, interface, geração sequencial e validação do tema obrigatório.

O ensaio autenticado de “Assédio moral no ambiente de trabalho” entregou três blocos e quatro FAQs em 33,06 s com apenas o tema e em 32,27 s com complementos sintéticos. Os testes de regressão verificam a rejeição de tema vazio no editor e na API, inclusive quando já há texto no artigo, com zero chamadas ao executor para entradas inválidas.

A suíte principal mantém 163 testes. Os 21 testes de regras usam o projeto isolado `demo-lodi-advocacia-tests` na porta 18085. A homologação manual usa Vite em 5174, Auth Emulator em 9099 e Firestore Emulator em 8085.

- [Gerenciador local](S6-D-F1-C-gerenciador-ia-local.md)
- [Comunicação e sessão administrativa](S6-D-F1-D-comunicacao-ia-local.md)
- [Refinamentos do editor](S6-D-F1-E-FIX-02.md)
- [Mensagens, diagnóstico dos HTTP 502 e medições](S6-D-F1-E-FIX-04.md)
