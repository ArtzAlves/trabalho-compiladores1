#!/usr/bin/env sh
# Validação de instalação limpa do AnalisaC (Linux, macOS, Git Bash ou WSL).
set -e
cd "$(dirname "$0")/.."

echo "[1/5] Removendo contêineres e imagens antigas do projeto"
docker compose down --rmi local --volumes --remove-orphans

echo "[2/5] Construindo as imagens sem cache"
docker compose build --no-cache

echo "[3/5] Subindo os serviços e aguardando ficarem saudáveis"
docker compose up -d --wait

echo "[4/5] Testando a interface e a API"
curl -fsS http://localhost:8090/ | grep -q "AnalisaC"
curl -fsS http://localhost:8090/api/ola | grep -q "Hello, World!"

echo "[5/5] Encerrando os contêineres"
docker compose down

echo "OK: instalação limpa validada."
