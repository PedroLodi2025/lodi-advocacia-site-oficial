#!/usr/bin/env bash
#
# Executa os testes reais das regras do Firestore no Firebase Emulator Suite.
#
# Requisitos:
#   - Node.js 22 LTS (npm e npx disponíveis)
#   - OpenJDK 21+ (Firebase CLI 15 exige Java 21 ou superior)
#   - firebase-tools e @firebase/rules-unit-testing instalados localmente (devDependencies)
#
# O JDK é procurado em $JAVA_HOME ou, por padrão, em ~/.local/share/jvm/openjdk-21.
# Nenhuma variável global do sistema é alterada: o ambiente é definido apenas
# para o processo deste script.
#
# Projeto e porta exclusivos da suíte: demo-lodi-advocacia-tests:18085.
# O ambiente manual usa demo-lodi-advocacia:8085 e nunca é limpo por este
# script. A suíte roda em processos sequenciais com regras gerais e regras
# isoladas do preview para validar o host de mídia de homologação.

set -euo pipefail

JAVA_DIR="${JAVA_HOME:-$HOME/.local/share/jvm/openjdk-21}"

if [ ! -x "$JAVA_DIR/bin/java" ]; then
  echo "ERRO: Java não encontrado em '$JAVA_DIR'." >&2
  echo "Instale o OpenJDK 21 (ver docs/S2-B-FIX-seguranca.md) ou defina JAVA_HOME." >&2
  exit 1
fi

export JAVA_HOME="$JAVA_DIR"
export PATH="$JAVA_HOME/bin:$PATH"

JAVA_MAJOR="$("$JAVA_HOME/bin/java" -version 2>&1 | sed -n 's/.*version "\([0-9][0-9]*\).*/\1/p' | head -n 1)"
if [ -z "${JAVA_MAJOR:-}" ] || [ "$JAVA_MAJOR" -lt 21 ]; then
  echo "ERRO: Java 21 ou superior é obrigatório (detectado: ${JAVA_MAJOR:-desconhecido})." >&2
  exit 1
fi

echo "Usando Java $JAVA_MAJOR em $JAVA_HOME"

TEST_PROJECT_ID="demo-lodi-advocacia-tests"
TEST_FIRESTORE_PORT="18085"
MANUAL_PROJECT_ID="demo-lodi-advocacia"
MANUAL_FIRESTORE_PORT="8085"

if [ "$TEST_PROJECT_ID" = "$MANUAL_PROJECT_ID" ] || [ "$TEST_FIRESTORE_PORT" = "$MANUAL_FIRESTORE_PORT" ]; then
  echo "ERRO: isolamento inválido entre o projeto/porta de testes e a homologação manual." >&2
  exit 1
fi

export FIRESTORE_RULES_TEST_PROJECT_ID="$TEST_PROJECT_ID"
export FIRESTORE_RULES_TEST_PORT="$TEST_FIRESTORE_PORT"

exec npx firebase emulators:exec \
  --config firebase.test.json \
  --project "$TEST_PROJECT_ID" \
  --only firestore \
  "node --import tsx --test-reporter spec --test tests/firestore-rules.emulator.test.ts && FIRESTORE_RULES_PROFILE=preview node --import tsx --test-reporter spec --test tests/firestore-rules.emulator.test.ts"
