# S6-D-F1-C — Gerenciador local de IA editorial

## Escopo

Foi criado um supervisor local independente para o `llama-server` Vulkan AVX2 e o Gemma 4 12B Q4_0. O módulo não é importado pelo frontend, pelo Worker, pelo painel editorial ou pelos emuladores.

## Configuração

O comando é `npm run editorial:ai`. Os caminhos do executável e do modelo são fornecidos por ambiente ou por um arquivo local indicado com `--config`; o repositório contém apenas `scripts/editorial-ai/config.example.env`, sem credenciais ou caminhos pessoais.

Parâmetros fixados pela homologação F1-B-02:

- `127.0.0.1:12401`;
- contexto 4096, um slot e 999 camadas GPU;
- Jinja habilitado, WebUI desativada e `--reasoning off`;
- nenhum projetor multimodal.

## Ciclo de vida e segurança

O supervisor expõe os comandos `start`, `status`, `check` e `stop`. A inicialização valida os arquivos, restringe o host ao loopback IPv4, verifica a porta, cria lock contra duplicidade e só informa `ready` depois de consultar `/health` e `/v1/models`. O processo filho é iniciado com `spawn`, argumentos separados e `shell: false`.

Somente o filho criado pela instância atual recebe `SIGTERM` e, após o timeout configurado, eventual `SIGKILL`. Processos preexistentes não são identificados por nome nem encerrados. Prompts, respostas e saída do servidor não são registrados. Encerramentos abruptos podem deixar um arquivo de estado stale; o lock usa token próprio e não assume posse de processos externos.

## Testes e homologação real

Os testes unitários usam processos simulados e cobrem inicialização, disponibilidade real, encerramento, caminhos inválidos, porta ocupada, duplicidade, timeout, falha do filho, interrupção durante carga, limpeza e preservação de processo externo.

Na homologação real F1-B-02, o Gemma carregou com `--reasoning off`, respondeu aos testes sintéticos A, B e C, produziu JSON válido para quatro FAQs e para três blocos editoriais, com aproximadamente 34,1 tokens/s. O ciclo experimental foi encerrado e a porta 12401 liberada; Vite 5174 e emuladores 8085/9099 permaneceram preservados.

Os testes Firestore continuam isolados no projeto `demo-lodi-advocacia-tests`, porta 18085. Esta etapa não publica regras, não acessa produção, não inicia ComfyUI e não cria serviço permanente ou inicialização automática.
