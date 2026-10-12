# AnalisaC

**Simulador web das análises sintáticas LL(1) e SLR(1) para o MiniC, um subconjunto da linguagem C.**

Projeto da disciplina de Compiladores — Ciência da Computação, Universidade Federal de Jataí (UFJ).
Autor: **Arthur Alves Silva**.

| Etapa | Situação |
| --- | --- |
| 1. Linguagem, estrutura inicial e ambiente Docker | ✅ concluída |
| 2. Analisador léxico | a fazer |
| 3. Analisador sintático LL(1) | a fazer |
| 4. Analisador sintático SLR(1) | a fazer |

![Página inicial exibindo Hello, World!](docs/hello-world.png)

---

## Sumário

1. [Linguagem escolhida](#1-linguagem-escolhida)
2. [Arquitetura e estrutura de pastas](#2-arquitetura-e-estrutura-de-pastas)
3. [Pré-requisitos](#3-pré-requisitos)
4. [Subindo o projeto](#4-subindo-o-projeto)
5. [Derrubando o projeto](#5-derrubando-o-projeto)
6. [Validação de instalação limpa](#6-validação-de-instalação-limpa)
7. [Problemas comuns](#7-problemas-comuns)

---

## 1. Linguagem escolhida

O AnalisaC analisa programas escritos em **MiniC**, um subconjunto de **C**.

### Subconjunto inicial

- programa principal único: `int main() { ... }`;
- declaração de variáveis `int`, `float` e `char`;
- atribuição e expressões aritméticas (`+ - * /`) com precedência e parênteses;
- expressões relacionais (`== != < <= > >=`);
- `if` / `else` e `while`, com blocos entre chaves;
- `return`.

**Ficam de fora nesta fase:** ponteiros, vetores, `struct`, outras funções além de `main`, `#include`, `for`, `switch` e entrada e saída. O detalhamento, com exemplo de programa, tokens e o esboço da gramática, está em [`docs/minic.md`](docs/minic.md).

### Por que C e por que esse recorte

- **Boa para análise tabular.** Palavras-chave explícitas, chaves e ponto e vírgula geram gramáticas pequenas, que podem ser ajustadas tanto para LL(1) quanto para SLR(1). Assim, as duas técnicas são mostradas sobre a mesma linguagem.
- **Ligada ao conteúdo da disciplina.** Os exemplos dos livros-texto clássicos de compiladores e ferramentas tradicionais como Lex e Yacc nasceram em torno de C.
- **Conflitos reais para estudar.** Precedência de operadores e o "else pendente" aparecem naturalmente, e o aluno vê o conflito surgir na tabela de análise.
- **Escopo viável.** Sem ponteiros, vetores e funções, a gramática cabe em tabelas que podem ser exibidas e percorridas passo a passo na tela.

---

## 2. Arquitetura e estrutura de pastas

```
Navegador ──► frontend: nginx (porta 8090) ──► /api/* ──► backend: Node.js + Express (porta 3000, rede interna)
```

O usuário acessa só o frontend. O nginx entrega as páginas e encaminha as chamadas `/api/*` para o backend, que não fica exposto fora do Docker. **Não há banco de dados**: nesta etapa, nada precisa ser guardado.

```
analisac/
├── backend/
│   ├── src/
│   │   ├── app.js          # rotas da API (/api/saude e /api/ola)
│   │   └── server.js       # inicia o servidor na porta 3000
│   ├── test/
│   │   └── api.test.js     # testes automáticos da API
│   ├── package.json
│   ├── package-lock.json
│   └── Dockerfile
├── frontend/
│   ├── public/             # index.html, estilo.css, app.js
│   ├── default.conf        # configuração do nginx (estáticos + proxy da API)
│   └── Dockerfile
├── docs/
│   ├── minic.md            # especificação do subconjunto MiniC
│   └── hello-world.png
├── scripts/
│   ├── validar.sh          # validação de instalação limpa (Linux/macOS/Git Bash/WSL)
│   └── validar.ps1         # validação de instalação limpa (Windows PowerShell)
├── compose.yaml            # Docker Compose: frontend + backend
└── README.md
```

### Rotas da API

| Rota | Resposta |
| --- | --- |
| `GET /api/saude` | `{"status":"ok"}`, usada pelo healthcheck do Docker |
| `GET /api/ola` | `{"mensagem":"Hello, World!","servico":"backend","versao":"0.1.0"}` |

---

## 3. Pré-requisitos

| Requisito | Versão mínima | Verificação |
| --- | --- | --- |
| Git | 2.30 | `git --version` |
| Docker Engine ou Docker Desktop | 24 | `docker --version` |
| Docker Compose (v2, comando `docker compose`) | 2.20 | `docker compose version` |

Não é necessário instalar Node.js nem nginx: tudo roda dentro dos contêineres. A porta **8090** precisa estar livre.

---

## 4. Subindo o projeto

```bash
git clone <URL deste repositório>
cd analisac
docker compose up -d --build
```

A URL do repositório aparece no botão verde **Code** da página do projeto no GitHub.

Aguarde alguns segundos e confira se os dois serviços estão `healthy`:

```bash
docker compose ps
```

Abra **http://localhost:8090**. A página deve exibir **Hello, World!** e os dois serviços com o selo verde. Pelo terminal:

```bash
curl http://localhost:8090/api/ola
```

Para acompanhar os logs: `docker compose logs -f`.

---

## 5. Derrubando o projeto

```bash
docker compose down
```

Para remover também as imagens construídas pelo projeto:

```bash
docker compose down --rmi local --volumes --remove-orphans
```

---

## 6. Validação de instalação limpa

Os scripts simulam uma pessoa que nunca rodou o projeto. Eles apagam as imagens antigas, constroem tudo sem cache, sobem os serviços, testam a página e a API e derrubam os contêineres. Na última linha deve aparecer `OK: instalação limpa validada.`

**Linux, macOS, Git Bash ou WSL:**

```bash
sh scripts/validar.sh
```

**Windows (PowerShell):**

```powershell
powershell -ExecutionPolicy Bypass -File scripts\validar.ps1
```

Passo a passo equivalente, feito à mão:

1. Clonar o repositório numa pasta nova.
2. `docker compose build --no-cache`
3. `docker compose up -d --wait`
4. Abrir http://localhost:8090 e conferir a mensagem.
5. `docker compose down`

---

## 7. Problemas comuns

| Sintoma | Causa provável | Solução |
| --- | --- | --- |
| `Bind for 0.0.0.0:8090 failed: port is already allocated` | Outro programa usa a porta 8090 | Troque `"8090:80"` por outra porta em `compose.yaml`, como `"8091:80"` |
| `Cannot connect to the Docker daemon` | O Docker não está aberto | Abra o Docker Desktop (ou `sudo systemctl start docker` no Linux) |
| Página mostra "backend indisponível" | O backend ainda está iniciando | Aguarde alguns segundos e recarregue; veja `docker compose logs backend` |
| `unknown flag: --wait` | Docker Compose antigo | Atualize o Docker Compose para a versão 2.20 ou superior |

---

## Testes do backend (opcional, fora do Docker)

Com Node.js 20 ou superior instalado:

```bash
cd backend
npm ci
npm test
```
