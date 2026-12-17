#!/usr/bin/env bash

set -euo pipefail

PROJECT_ID="demo-lodi-advocacia"
MANUAL_FIRESTORE_PORT="8085"
MANUAL_AUTH_PORT="9099"
JAVA_DIR="${JAVA_HOME:-$HOME/.local/share/jvm/openjdk-21}"

if [ "$PROJECT_ID" != "demo-lodi-advocacia" ] || [ "$PROJECT_ID" = "lodiadvocacia-79fd5" ]; then
  echo "ERRO: projeto de inicialização não pertence à allowlist fictícia." >&2
  exit 1
fi

if [ "$MANUAL_FIRESTORE_PORT" = "18085" ] || [ "$MANUAL_AUTH_PORT" = "19099" ]; then
  echo "ERRO: portas do ambiente manual colidiram com as portas da suíte de testes." >&2
  exit 1
fi

if [ ! -x "$JAVA_DIR/bin/java" ]; then
  echo "ERRO: Java não encontrado em '$JAVA_DIR'." >&2
  exit 1
fi

export JAVA_HOME="$JAVA_DIR"
export PATH="$JAVA_HOME/bin:$PATH"

exec npx firebase emulators:start \
  --project "$PROJECT_ID" \
  --only auth,firestore
