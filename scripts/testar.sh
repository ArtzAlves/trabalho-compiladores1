#!/usr/bin/env sh
# Executa todos os testes automatizados do AnalisaC, na ordem:
#   1. backend  (unitários e endpoints)                 — node --test
#   2. frontend (unitários, interface jsdom, integração) — node --test
#   3. sobe o Docker Compose
#   4. ponta a ponta no navegador (Playwright)
#   5. falha de comunicação real, com o backend parado
#   6. derruba o Docker Compose
# Requer Node.js 20+ e Docker. Na primeira vez, instala as dependências de teste
# e o Chromium do Playwright.
set -e
cd "$(dirname "$0")/.."
RAIZ=$(pwd)

instalar() {
  if [ ! -d "$1/node_modules" ]; then (cd "$1" && npm ci --no-audit --no-fund); fi
}

echo "== [1/6] Testes do backend"
instalar backend
(cd backend && npm test)

echo "== [2/6] Testes do frontend"
instalar frontend
(cd frontend && npm test)

echo "== [3/6] Subindo o Docker Compose"
docker compose up -d --build --wait
trap 'cd "$RAIZ" && docker compose down >/dev/null 2>&1' EXIT

echo "== [4/6] Testes de ponta a ponta"
instalar e2e
(cd e2e && npx playwright install chromium && npm test)

echo "== [5/6] Falha de comunicação real (backend parado)"
docker compose stop backend
(cd e2e && npm run test:backend-parado)
docker compose start backend

echo "== [6/6] Encerrando os contêineres"
docker compose down
trap - EXIT

echo "OK: todos os testes passaram."
