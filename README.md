# AnalisaC

**Simulador web das análises sintáticas LL(1) e SLR(1) para o MiniC, um subconjunto da linguagem C.**

Projeto da disciplina de Compiladores — Ciência da Computação, Universidade Federal de Jataí (UFJ).
Autor: **Arthur Alves Silva**.

| Etapa | Situação |
| --- | --- |
| 1. Linguagem, estrutura inicial e ambiente Docker | ✅ concluída |
| 2. Interface web e entrada de código-fonte | ✅ concluída |
| Próximas: analisador léxico, analisador sintático LL(1), analisador sintático SLR(1) | a fazer |

![Interface do AnalisaC com o exemplo "Laço de repetição" enviado e recebido pelo backend](docs/interface.png)

> **O que a versão atual faz:** recebe um programa (digitado, colado ou escolhido entre os exemplos), valida a entrada, envia ao backend e mostra a resposta. **Ainda não há análise léxica, sintática ou semântica**: o backend só confirma o recebimento e informa o número de linhas e de caracteres.

---

## Sumário

1. [Objetivo](#1-objetivo)
2. [Linguagem escolhida](#2-linguagem-escolhida)
3. [Tecnologias](#3-tecnologias)
4. [Arquitetura e estrutura de pastas](#4-arquitetura-e-estrutura-de-pastas)
5. [Pré-requisitos](#5-pré-requisitos)
6. [Subindo, acessando e derrubando o projeto](#6-subindo-acessando-e-derrubando-o-projeto)
7. [Usando a interface](#7-usando-a-interface)
8. [Exemplos disponíveis](#8-exemplos-disponíveis)
9. [Comunicação entre frontend e backend](#9-comunicação-entre-frontend-e-backend)
10. [Validações e mensagens de erro](#10-validações-e-mensagens-de-erro)
11. [Testes automatizados](#11-testes-automatizados)
12. [Validação de instalação limpa](#12-validação-de-instalação-limpa)
13. [Limitações conhecidas](#13-limitações-conhecidas)
14. [Problemas comuns](#14-problemas-comuns)

---

## 1. Objetivo

O AnalisaC é um software educacional para a disciplina de Compiladores. O estudante informa um programa em MiniC e acompanha, passo a passo, como ele é analisado: primeiro pela análise léxica e depois pelas análises sintáticas **LL(1)** (descendente) e **SLR(1)** (ascendente), com as tabelas e a pilha de cada técnica visíveis na tela.

O projeto é construído em etapas. Nesta segunda etapa ficam prontas a "porta de entrada" (a tela, a área de código, os exemplos e o envio ao servidor) e as validações e testes que servirão de base para os analisadores.

## 2. Linguagem escolhida

O AnalisaC analisa programas escritos em **MiniC**, um subconjunto de **C**. Todo programa MiniC válido também é um programa C válido.

### Subconjunto previsto

- programa principal único: `int main() { ... }`;
- declaração de variáveis `int`, `float` e `char`;
- atribuição e expressões aritméticas (`+ - * /`) com precedência e parênteses;
- expressões relacionais (`== != < <= > >=`);
- `if` / `else` e `while`, com blocos entre chaves;
- `return`.

**Ficam de fora:** ponteiros, vetores, `struct`, outras funções além de `main`, `#include`, `for`, `switch` e entrada e saída. O detalhamento, com tokens e o esboço da gramática, está em [`docs/minic.md`](docs/minic.md).

### Por que C e por que esse recorte

- **Boa para análise tabular.** Palavras-chave explícitas, chaves e ponto e vírgula geram gramáticas pequenas, que podem ser ajustadas tanto para LL(1) quanto para SLR(1). Assim, as duas técnicas são mostradas sobre a mesma linguagem.
- **Ligada ao conteúdo da disciplina.** Os exemplos dos livros-texto clássicos de compiladores e ferramentas tradicionais como Lex e Yacc nasceram em torno de C.
- **Conflitos reais para estudar.** Precedência de operadores e o "else pendente" aparecem naturalmente, e o aluno vê o conflito surgir na tabela de análise.
- **Escopo viável.** Sem ponteiros, vetores e funções, a gramática cabe em tabelas que podem ser exibidas e percorridas passo a passo na tela.

## 3. Tecnologias

| Parte | Tecnologias |
| --- | --- |
| Frontend | HTML, CSS e JavaScript puro (módulos ES), sem framework e sem etapa de build. Servido pelo **nginx 1.27**, que também repassa `/api/*` ao backend. |
| Backend | **Node.js 22** e **Express 4.21.2**. Sem banco de dados: nada precisa ser guardado. |
| Ambiente | **Docker** e **Docker Compose**: um comando sobe tudo. |
| Testes | `node:test` (executor nativo do Node), **jsdom 26.1.0** para os testes de interface e **Playwright 1.63.0** (Chromium) para os testes de ponta a ponta. |

## 4. Arquitetura e estrutura de pastas

```
Navegador ──► frontend: nginx (porta 8090) ──► /api/* ──► backend: Node.js + Express (porta 3000, rede interna)
```

O usuário acessa só o frontend. O navegador chama sempre caminhos relativos (`/api/analisar`), e o nginx encaminha esses pedidos ao serviço `backend` dentro da rede do Docker Compose. O nome `backend` só existe dentro dessa rede: o navegador nunca precisa conhecê-lo, e a aplicação não depende de endereços da máquina de desenvolvimento. O backend não fica exposto fora do Docker.

```
trabalho-compiladores1/
├── backend/
│   ├── src/
│   │   ├── app.js            # rotas da API e tratamento central de erros
│   │   ├── validacao.js      # validação do corpo de POST /api/analisar
│   │   ├── processamento.js  # onde os analisadores serão ligados nas próximas etapas
│   │   └── server.js         # inicia o servidor na porta 3000
│   ├── test/                 # testes unitários e de endpoints (node --test)
│   ├── package.json
│   └── Dockerfile
├── frontend/
│   ├── public/
│   │   ├── index.html        # tela principal
│   │   ├── estilo.css
│   │   └── js/
│   │       ├── main.js       # ponto de entrada
│   │       ├── interface.js  # liga seletor, área de código, botões e resultado
│   │       ├── exemplos.js   # programas de exemplo
│   │       ├── validacao.js  # validação antes do envio
│   │       └── api.js        # comunicação com o backend
│   ├── test/                 # unitários, interface (jsdom) e integração com o backend
│   ├── default.conf          # nginx: arquivos estáticos + proxy da API
│   ├── package.json          # só para os testes; a imagem Docker não usa Node
│   └── Dockerfile
├── e2e/                      # testes de ponta a ponta (Playwright) e captura dos prints
├── docs/
│   ├── minic.md              # especificação do subconjunto MiniC
│   ├── testes.md             # registro das execuções de teste
│   └── interface*.png        # prints da interface
├── scripts/
│   ├── validar.sh / .ps1     # validação de instalação limpa
│   └── testar.sh             # executa todas as suítes de teste
├── compose.yaml
└── README.md
```

## 5. Pré-requisitos

| Requisito | Versão mínima | Verificação |
| --- | --- | --- |
| Git | 2.30 | `git --version` |
| Docker Engine ou Docker Desktop | 24 | `docker --version` |
| Docker Compose (v2, comando `docker compose`) | 2.20 | `docker compose version` |
| Node.js (**só para rodar os testes**) | 20 | `node --version` |

Para **usar** a aplicação não é preciso instalar Node.js nem nginx, porque tudo roda dentro dos contêineres. A porta **8090** precisa estar livre. Não há variáveis de ambiente obrigatórias nem credenciais.

## 6. Subindo, acessando e derrubando o projeto

```bash
git clone https://github.com/ArtzAlves/trabalho-compiladores1.git
cd trabalho-compiladores1
docker compose up -d --build --wait
```

O repositório é privado: é preciso ter acesso concedido pelo autor. O `--wait` só termina quando os dois serviços estiverem `healthy` (confira com `docker compose ps`).

**Acesse http://localhost:8090.** O rodapé deve mostrar *Servidor: conectado*. Pelo terminal:

```bash
curl -X POST http://localhost:8090/api/analisar \
     -H "Content-Type: application/json" \
     -d '{"codigo": "int main() { return 0; }"}'
```

Para acompanhar os logs: `docker compose logs -f`.

Para derrubar:

```bash
docker compose down
```

Para remover também as imagens construídas pelo projeto:

```bash
docker compose down --rmi local --volumes --remove-orphans
```

## 7. Usando a interface

A tela tem quatro partes:

| Parte | O que faz |
| --- | --- |
| **Identificação** (topo) | Nome do sistema e linguagem analisada: *MiniC, subconjunto de C*. |
| **Código-fonte** (esquerda) | Área de texto com fonte monoespaçada para escrever, colar ou editar o programa. Abaixo dela aparece a contagem de linhas e de caracteres. |
| **Exemplo** (seletor acima do código) | Carrega um programa pronto na área de código. O texto abaixo do seletor explica o que o exemplo demonstra. |
| **Resultado** (direita) | Mostra a resposta do servidor ou a mensagem de erro. Cada tipo de mensagem tem sua cor e seu título. |

Funcionamento:

- A página abre com o primeiro exemplo carregado.
- **Escolher um exemplo substitui todo o conteúdo da área de código**, inclusive o que tiver sido editado.
- Depois que um exemplo é editado, o seletor volta para *Escolha um exemplo…* e o texto de apoio indica de qual exemplo o código veio. Escolher o mesmo exemplo de novo restaura o original.
- **Analisar código** (ou <kbd>Ctrl</kbd> + <kbd>Enter</kbd> dentro da área de código) envia o texto exatamente como está. O botão fica desabilitado enquanto espera a resposta, para não enviar o mesmo código duas vezes.
- **Limpar** esvazia a área de código.
- O código continua na tela depois do envio, inclusive em caso de erro, e pode ser corrigido e reenviado.
- O selo no rodapé indica se o servidor respondeu ao abrir a página (*conectado* ou *indisponível*).

Programas com erros são aceitos e enviados normalmente: identificar erros é papel dos analisadores das próximas etapas, não da validação de entrada.

## 8. Exemplos disponíveis

Definidos em [`frontend/public/js/exemplos.js`](frontend/public/js/exemplos.js).

| Exemplo | Construções demonstradas |
| --- | --- |
| **Declaração e atribuição** | Declaração de variáveis `int`, `float` e `char`; atribuição de constantes inteira (`20`), real (`1.75`) e de caractere (`'A'`). |
| **Expressões aritméticas** | Operadores `+ - * /`, precedência (`a + b * 2`) e parênteses (`(a + b) * 2 - a / b`). |
| **Estrutura condicional** | `if` / `else` com expressão relacional (`numero > 0`) e blocos entre chaves. |
| **Laço de repetição** | `while` com condição `<=`, acumulador (`soma = soma + i`) e `if` / `else` após o laço. É o programa de [`docs/minic.md`](docs/minic.md). |
| **Programa com erros intencionais** | Caractere desconhecido (`@`), expressão incompleta (`if (x > )`) e ponto e vírgula ausente. Servirá para demonstrar a detecção de erros léxicos e sintáticos. |

Os quatro primeiros usam só construções do MiniC; um teste automatizado garante que nenhum deles contenha `#include`, `for`, `printf`, vetores etc.

## 9. Comunicação entre frontend e backend

### `POST /api/analisar`

Requisição (`Content-Type: application/json`):

```json
{ "codigo": "int main() {\n    return 0;\n}" }
```

Resposta de sucesso, **HTTP 200**:

```json
{
  "recebido": true,
  "mensagem": "Código recebido com sucesso.",
  "resultado": {
    "linhas": 3,
    "caracteres": 28,
    "analises": "As análises léxica e sintática serão implementadas nas próximas etapas."
  }
}
```

Resposta de erro (sempre o mesmo formato):

```json
{
  "recebido": false,
  "erro": {
    "tipo": "entrada",
    "codigo": "CODIGO_VAZIO",
    "mensagem": "Informe um código-fonte antes de solicitar a análise."
  }
}
```

O campo `tipo` separa o problema na entrada do usuário (`entrada`), o pedido fora do contrato (`requisicao`) e a falha do servidor (`interno`). Nas próximas etapas, o objeto `resultado` receberá os tokens e os passos das análises.

`caracteres` conta caracteres como o usuário os vê: `ç` ou um emoji contam como um.

### Demais rotas

| Rota | Resposta |
| --- | --- |
| `GET /api/saude` | `{"status":"ok"}`. Usada pelo healthcheck do Docker e pelo selo do rodapé. |
| `GET /api/ola` | `{"mensagem":"Hello, World!", ...}`. Mantida da etapa 1 por compatibilidade. |
| Outra rota em `/api/` | HTTP 404 `{"erro":"Rota não encontrada"}` |

## 10. Validações e mensagens de erro

A interface valida antes de enviar (para responder na hora), e **o backend repete as validações**, pois não pode depender da interface.

| Situação | Onde é tratada | HTTP | `erro.codigo` | O que o usuário vê |
| --- | --- | --- | --- | --- |
| Código vazio | interface e backend | 400 | `CODIGO_VAZIO` | **Problema na entrada:** Informe um código-fonte antes de solicitar a análise. |
| Só espaços, tabulações ou quebras de linha | interface e backend | 400 | `CODIGO_EM_BRANCO` | **Problema na entrada:** O código informado contém apenas espaços em branco… |
| Código com mais de 20 000 caracteres | backend | 413 | `CODIGO_MUITO_GRANDE` | **Problema na entrada:** O código-fonte excede o limite… |
| Campo `codigo` ausente | backend | 400 | `CAMPO_AUSENTE` | **Requisição inválida** |
| `codigo` não é texto | backend | 400 | `CAMPO_TIPO_INVALIDO` | **Requisição inválida** |
| Corpo não é objeto JSON / JSON malformado | backend | 400 | `CORPO_INVALIDO` / `JSON_INVALIDO` | **Requisição inválida** |
| Corpo sem `Content-Type: application/json` | backend | 415 | `TIPO_CONTEUDO_INVALIDO` | **Requisição inválida** |
| Método diferente de POST | backend | 405 | `METODO_NAO_PERMITIDO` | **Requisição inválida** |
| Servidor fora do ar, sem rede ou sem resposta em 10 s | interface | — (ou 502/504 do nginx) | — | **Falha de comunicação:** Não foi possível comunicar com o servidor. Verifique a conexão e tente novamente. |
| Erro interno ou resposta fora do contrato | backend e interface | 500 | `ERRO_INTERNO` | **Erro inesperado:** Ocorreu um erro inesperado. Tente novamente em instantes. |

Nenhuma resposta expõe rastreamento de pilha, caminhos internos ou a versão dos servidores: o erro real vai só para o log do contêiner (`docker compose logs backend`). As mensagens são inseridas na página como texto, nunca como HTML. Depois de qualquer erro, o botão volta a ficar disponível e o código não se perde.

## 11. Testes automatizados

Cada funcionalidade desta etapa foi entregue com seus testes. A suíte da etapa 1 continua rodando como teste de regressão.

| Suíte | Ferramenta | O que verifica | Testes |
| --- | --- | --- | --- |
| `backend/test/` | `node --test` | Validação (unitário), processamento (unitário), contrato de `POST /api/analisar` com todos os códigos HTTP, erro interno sem vazamento de detalhes, rotas da etapa 1 | 42 |
| `frontend/test/` | `node --test` + jsdom | Validação, módulo de comunicação (rede fora, 502/504, tempo limite, 500), exemplos, interface (elementos, seleção de exemplos, edição, envio, mensagens, botão travado durante o envio) e integração com o backend real | 75 |
| `e2e/testes/` | Playwright + Chromium | Fluxo completo no navegador, através do nginx e do backend no Docker: cada exemplo, edição, caracteres especiais, validações, falhas de comunicação simuladas, tela de celular | 18 |
| `e2e/testes/backend-parado.spec.js` | Playwright + Chromium | Falha de comunicação **real**, com o contêiner do backend parado | 1 |
| `scripts/validar.sh` | curl | Implantação: build limpo, saúde dos serviços, página e API através do nginx | 11 verificações |

### Como executar

Todas as suítes de uma vez (sobe e derruba o Docker sozinho; na primeira vez, baixa o Chromium do Playwright):

```bash
sh scripts/testar.sh
```

Ou separadamente:

```bash
cd backend  && npm ci && npm test        # backend
cd frontend && npm ci && npm test        # frontend (a integração usa o backend: rode npm ci em backend/ antes)

docker compose up -d --build --wait      # ponta a ponta: precisa da aplicação no ar
cd e2e && npm ci && npx playwright install chromium && npm test
```

Para gerar de novo os prints da interface: `cd e2e && npm run capturar`, com a aplicação no ar.

### Resultados

Última execução completa, em 16/10/2026: **136 testes aprovados e 0 reprovados**, e a instalação limpa foi validada. O histórico, com as falhas encontradas durante o desenvolvimento e suas correções, está em [`docs/testes.md`](docs/testes.md). Uma das falhas revelou um defeito real de configuração do nginx: com o backend fora do ar, a interface esperava 5 s antes de mostrar o erro.

## 12. Validação de instalação limpa

Os scripts simulam uma pessoa que nunca rodou o projeto. Eles apagam as imagens antigas, constroem tudo sem cache, sobem os serviços, testam a página e a API (inclusive o envio de código válido e inválido) e derrubam os contêineres. Na última linha deve aparecer `OK: instalação limpa validada.`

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
4. Abrir http://localhost:8090, escolher um exemplo, editar e clicar em **Analisar código**.
5. Apagar o código e clicar de novo: deve aparecer *Informe um código-fonte antes de solicitar a análise.*
6. `docker compose down`

## 13. Limitações conhecidas

- **Não há análise léxica, sintática nem semântica.** O backend só valida a entrada e confirma o recebimento.
- O editor é um `<textarea>` simples: sem realce de sintaxe e sem numeração de linhas.
- Escolher um exemplo apaga o código digitado, sem pedir confirmação.
- O `<textarea>` converte quebras de linha do Windows (CRLF) em LF, como define o HTML; o backend aceita os dois formatos.
- Se o backend parar enquanto a página está aberta, a primeira tentativa pode levar até 2 s para mostrar a falha de comunicação (o tempo de cache de DNS do nginx).
- **Não testado no Windows:** `scripts/validar.ps1` e os demais testes não foram executados em Windows nesta etapa, porque o desenvolvimento foi feito em Linux, sem Windows nem PowerShell disponíveis. A conferência no Windows está pendente e será registrada em [`docs/testes.md`](docs/testes.md).
- Os testes de ponta a ponta rodam só no Chromium (Firefox e WebKit não foram testados).
- Não foi comprovado que o nginx reencontra o backend quando ele é recriado com **outro IP**: no teste, o Docker devolveu o mesmo IP. Detalhes em [`docs/testes.md`](docs/testes.md).

## 14. Problemas comuns

| Sintoma | Causa provável | Solução |
| --- | --- | --- |
| `Bind for 0.0.0.0:8090 failed: port is already allocated` | Outro programa usa a porta 8090 | Troque `"8090:80"` por outra porta em `compose.yaml`, como `"8091:80"` |
| `Cannot connect to the Docker daemon` | O Docker não está aberto | Abra o Docker Desktop (ou `sudo systemctl start docker` no Linux) |
| Rodapé mostra *Servidor: indisponível* | O backend ainda está iniciando ou parou | Aguarde e recarregue; veja `docker compose logs backend` |
| "Falha de comunicação" ao analisar | Backend fora do ar | `docker compose ps` e `docker compose up -d --wait` |
| `unknown flag: --wait` | Docker Compose antigo | Atualize o Docker Compose para a versão 2.20 ou superior |
| Testes de ponta a ponta falham com `ECONNREFUSED` | A aplicação não está no ar | `docker compose up -d --build --wait` antes de `npm test` em `e2e/` |
| `Executable doesn't exist` no Playwright | Chromium não instalado | `cd e2e && npx playwright install chromium` |
