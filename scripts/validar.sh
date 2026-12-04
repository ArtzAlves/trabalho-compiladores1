#!/usr/bin/env sh
# Validação de instalação limpa do AnalisaC (Linux, macOS, Git Bash ou WSL).
set -e
cd "$(dirname "$0")/.."

URL="http://localhost:8090"

# Envia um POST /api/analisar pelo nginx e confere o status HTTP e um trecho da resposta
conferir_post() {
  descricao="$1"; corpo="$2"; status_esperado="$3"; trecho="$4"
  resposta=$(curl -sS -o - -w '\n%{http_code}' -X POST "$URL/api/analisar" \
    -H "Content-Type: application/json" --data "$corpo")
  status=$(printf '%s' "$resposta" | tail -n 1)
  if [ "$status" != "$status_esperado" ] || ! printf '%s' "$resposta" | grep -q "$trecho"; then
    echo "FALHOU: $descricao (esperado HTTP $status_esperado com \"$trecho\")"
    echo "$resposta"
    exit 1
  fi
  echo "  ok: $descricao (HTTP $status)"
}

echo "[1/6] Removendo contêineres e imagens antigas do projeto"
docker compose down --rmi local --remove-orphans

echo "[2/6] Construindo as imagens sem cache"
docker compose build --no-cache

echo "[3/6] Subindo os serviços e aguardando ficarem saudáveis"
docker compose up -d --wait

echo "[4/6] Testando a interface"
curl -fsS "$URL/" | grep -q "AnalisaC"
curl -fsS "$URL/" | grep -q "MiniC"
curl -fsS "$URL/js/main.js" | grep -q "iniciar"
curl -fsSI "$URL/js/main.js" | grep -qi "content-type: application/javascript"
echo "  ok: página, script e tipo do módulo JavaScript"

echo "[5/6] Testando a API através do nginx"
curl -fsS "$URL/api/saude" | grep -q '"status":"ok"'
curl -fsS "$URL/api/ola" | grep -q "Hello, World!"
echo "  ok: rotas da etapa 1"
conferir_post "código válido" '{"codigo":"int main() {\n    return 0;\n}"}' 200 '"recebido":true'
conferir_post "análise léxica: token com linha e coluna" '{"codigo":"int numero = 10;"}' 200 '{"tipo":"IDENTIFICADOR","lexema":"numero","linha":1,"coluna":5'
conferir_post "análise léxica: sucesso sem erros" '{"codigo":"int x;"}' 200 '"sucesso":true'
conferir_post "erro léxico localizado" '{"codigo":"x = 10 @ 2;"}' 200 '"codigo":"CARACTERE_INVALIDO","lexema":"@","linha":1,"coluna":8'
conferir_post "análise sintática: AST do programa válido" '{"codigo":"int main() {\n    return 0;\n}"}' 200 '"sintatico":{"executado":true,"motivo":null,"sucesso":true'
conferir_post "erro sintático localizado" '{"codigo":"int main() {\n    int x = 1\n}"}' 200 '"tipo":"ERRO_SINTATICO","codigo":"TOKEN_INESPERADO","linha":3,"coluna":1,"encontrado":"}"'
conferir_post "erro léxico não executa o parser" '{"codigo":"int main() { x = 1 @ 2; }"}' 200 '"sintatico":{"executado":false'
conferir_post "análise semântica: tabela de símbolos" '{"codigo":"int main() {\n    int x = 1;\n    return x;\n}"}' 200 '"nome":"x","categoria":"variável","tipo":"int","escopo":"main"'
conferir_post "erro semântico localizado" '{"codigo":"int main() {\n    total = 1;\n    return 0;\n}"}' 200 '"tipo":"ERRO_SEMANTICO","gravidade":"erro","regra":"IDENTIFICADOR_NAO_DECLARADO","titulo":"Identificador não declarado","linha":2,"coluna":5'
conferir_post "erro sintático não executa a semântica" '{"codigo":"int main() {\n    int x = 1\n}"}' 200 '"semantico":{"executado":false'
curl -fsS "$URL/api/gramatica" | grep -q '"conflitos":\[\]'
echo "  ok: gramática e tabelas sem conflitos"
conferir_post "código vazio" '{"codigo":""}' 400 'CODIGO_VAZIO'
conferir_post "código só com espaços" '{"codigo":"   "}' 400 'CODIGO_EM_BRANCO'
conferir_post "campo ausente" '{}' 400 'CAMPO_AUSENTE'
conferir_post "JSON malformado" '{"codigo":' 400 'JSON_INVALIDO'

echo "[6/6] Encerrando os contêineres"
docker compose down

echo "OK: instalação limpa validada."
