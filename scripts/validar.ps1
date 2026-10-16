# Validação de instalação limpa do AnalisaC (Windows PowerShell).
# Uso: powershell -ExecutionPolicy Bypass -File scripts\validar.ps1
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

function Executar($descricao, $comando) {
    Write-Host $descricao
    Invoke-Expression $comando
    if ($LASTEXITCODE -ne 0) { throw "Falhou: $comando" }
}

Executar "[1/5] Removendo contêineres e imagens antigas do projeto" "docker compose down --rmi local --volumes --remove-orphans"
Executar "[2/5] Construindo as imagens sem cache" "docker compose build --no-cache"
Executar "[3/5] Subindo os serviços e aguardando ficarem saudáveis" "docker compose up -d --wait"

Write-Host "[4/5] Testando a interface e a API"
$pagina = Invoke-WebRequest -UseBasicParsing http://localhost:8090/
if ($pagina.Content -notmatch "AnalisaC") { throw "A página inicial não respondeu como esperado." }
$api = Invoke-RestMethod http://localhost:8090/api/ola
if ($api.mensagem -ne "Hello, World!") { throw "A API não retornou Hello, World!" }

Executar "[5/5] Encerrando os contêineres" "docker compose down"
Write-Host "OK: instalação limpa validada."
