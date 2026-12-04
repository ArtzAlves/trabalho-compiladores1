# Validação de instalação limpa do AnalisaC (Windows PowerShell).
# Uso: powershell -ExecutionPolicy Bypass -File scripts\validar.ps1
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

$Url = "http://localhost:8090"

function Executar($descricao, $comando) {
    Write-Host $descricao
    Invoke-Expression $comando
    if ($LASTEXITCODE -ne 0) { throw "Falhou: $comando" }
}

# Envia um POST /api/analisar pelo nginx e confere o status HTTP e um trecho da resposta
function ConferirPost($descricao, $corpo, $statusEsperado, $trecho) {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($corpo)
    try {
        $r = Invoke-WebRequest -UseBasicParsing -Method Post -Uri "$Url/api/analisar" `
            -ContentType "application/json" -Body $bytes
        $status = [int]$r.StatusCode; $conteudo = $r.Content
    } catch {
        # Respostas 4xx/5xx viram exceção (WebException no PowerShell 5.1,
        # HttpResponseException no 7); nos dois, o corpo fica em ErrorDetails
        $resp = $_.Exception.Response
        if ($null -eq $resp) { throw "Falhou: $descricao (sem resposta do servidor)" }
        $status = [int]$resp.StatusCode
        $conteudo = $_.ErrorDetails.Message
    }
    if ($status -ne $statusEsperado -or $conteudo -notmatch [regex]::Escape($trecho)) {
        throw "Falhou: $descricao (esperado HTTP $statusEsperado com '$trecho', recebido $status $conteudo)"
    }
    Write-Host "  ok: $descricao (HTTP $status)"
}

Executar "[1/6] Removendo contêineres e imagens antigas do projeto" "docker compose down --rmi local --remove-orphans"
Executar "[2/6] Construindo as imagens sem cache" "docker compose build --no-cache"
Executar "[3/6] Subindo os serviços e aguardando ficarem saudáveis" "docker compose up -d --wait"

Write-Host "[4/6] Testando a interface"
$pagina = Invoke-WebRequest -UseBasicParsing "$Url/"
if ($pagina.Content -notmatch "AnalisaC" -or $pagina.Content -notmatch "MiniC") { throw "A página inicial não respondeu como esperado." }
$script = Invoke-WebRequest -UseBasicParsing "$Url/js/main.js"
if ($script.Content -notmatch "iniciar") { throw "O script da interface não foi encontrado." }
Write-Host "  ok: página e script"

Write-Host "[5/6] Testando a API através do nginx"
$saude = Invoke-RestMethod "$Url/api/saude"
if ($saude.status -ne "ok") { throw "O healthcheck não respondeu ok." }
$api = Invoke-RestMethod "$Url/api/ola"
if ($api.mensagem -ne "Hello, World!") { throw "A API não retornou Hello, World!" }
Write-Host "  ok: rotas da etapa 1"
ConferirPost "código válido" '{"codigo":"int main() {\n    return 0;\n}"}' 200 '"recebido":true'
ConferirPost "análise léxica: token com linha e coluna" '{"codigo":"int numero = 10;"}' 200 '{"tipo":"IDENTIFICADOR","lexema":"numero","linha":1,"coluna":5'
ConferirPost "análise léxica: sucesso sem erros" '{"codigo":"int x;"}' 200 '"sucesso":true'
ConferirPost "erro léxico localizado" '{"codigo":"x = 10 @ 2;"}' 200 '"codigo":"CARACTERE_INVALIDO","lexema":"@","linha":1,"coluna":8'
ConferirPost "análise sintática: AST do programa válido" '{"codigo":"int main() {\n    return 0;\n}"}' 200 '"sintatico":{"executado":true,"motivo":null,"sucesso":true'
ConferirPost "erro sintático localizado" '{"codigo":"int main() {\n    int x = 1\n}"}' 200 '"tipo":"ERRO_SINTATICO","codigo":"TOKEN_INESPERADO","linha":3,"coluna":1,"encontrado":"}"'
ConferirPost "erro léxico não executa o parser" '{"codigo":"int main() { x = 1 @ 2; }"}' 200 '"sintatico":{"executado":false'
ConferirPost "análise semântica: tabela de símbolos" '{"codigo":"int main() {\n    int x = 1;\n    return x;\n}"}' 200 '"nome":"x","categoria":"variável","tipo":"int","escopo":"main"'
ConferirPost "erro semântico localizado" '{"codigo":"int main() {\n    total = 1;\n    return 0;\n}"}' 200 '"tipo":"ERRO_SEMANTICO","gravidade":"erro","regra":"IDENTIFICADOR_NAO_DECLARADO","titulo":"Identificador não declarado","linha":2,"coluna":5'
ConferirPost "erro sintático não executa a semântica" '{"codigo":"int main() {\n    int x = 1\n}"}' 200 '"semantico":{"executado":false'
ConferirPost "código vazio" '{"codigo":""}' 400 "CODIGO_VAZIO"
ConferirPost "código só com espaços" '{"codigo":"   "}' 400 "CODIGO_EM_BRANCO"
ConferirPost "campo ausente" '{}' 400 "CAMPO_AUSENTE"
ConferirPost "JSON malformado" '{"codigo":' 400 "JSON_INVALIDO"

Executar "[6/6] Encerrando os contêineres" "docker compose down"
Write-Host "OK: instalação limpa validada."
