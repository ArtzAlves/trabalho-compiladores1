# AnalisaC

**Simulador web das análises sintáticas LL(1) e SLR(1) para o MiniC, um subconjunto da linguagem C.**

Projeto da disciplina de Compiladores — Ciência da Computação, Universidade Federal de Jataí (UFJ).
Autor: **Arthur Alves Silva**.

| Etapa | Situação |
| --- | --- |
| 1. Linguagem, estrutura inicial e ambiente Docker | ✅ concluída |
| 2. Interface web e entrada de código-fonte | ✅ concluída |
| 3. Análise léxica (scanner) | ✅ concluída |
| Próximas: analisador sintático LL(1) e SLR(1) (etapa 4), análise semântica (etapa 5) | a fazer |

![Análise léxica do exemplo "Laço de repetição": passo a passo no operador <=, destacado no código e na tabela de tokens](docs/interface.png)

> **O que a versão atual faz:** recebe um programa (digitado, colado ou escolhido entre os exemplos), valida a entrada e executa a **análise léxica** no backend. A tela mostra os tokens (categoria, lexema, linha e coluna) numa tabela, o código colorido por categoria, um **passo a passo** do scanner com explicação de cada lexema, a contagem por categoria e os erros léxicos, com mensagem, localização e dica. **Ainda não há análise sintática nem semântica**: um programa com tokens válidos, mas estrutura errada, é tokenizado normalmente.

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
9. [Análise léxica: escopo e scanner](#9-análise-léxica-escopo-e-scanner)
10. [Comunicação entre frontend e backend](#10-comunicação-entre-frontend-e-backend)
11. [Validações e mensagens de erro](#11-validações-e-mensagens-de-erro)
12. [Testes automatizados](#12-testes-automatizados)
13. [Validação de instalação limpa](#13-validação-de-instalação-limpa)
14. [Limitações conhecidas e próxima etapa](#14-limitações-conhecidas-e-próxima-etapa)
15. [Problemas comuns](#15-problemas-comuns)

Para estudantes: o [**tutorial**](docs/tutorial.md) mostra em 15 minutos como usar a análise léxica, com exercícios.

---

## 1. Objetivo

O AnalisaC é um software educacional para a disciplina de Compiladores. O estudante informa um programa em MiniC e acompanha, passo a passo, como ele é analisado: primeiro pela análise léxica e depois pelas análises sintáticas **LL(1)** (descendente) e **SLR(1)** (ascendente), com as tabelas e a pilha de cada técnica visíveis na tela.

O projeto é construído em etapas. A etapa 2 entregou a "porta de entrada": a tela, a área de código, os exemplos e o envio ao servidor. Nesta etapa 3, o sistema passa a **analisar** o código: o scanner reconhece os tokens, e a interface mostra, de forma didática, como ele percorre o texto.

## 2. Linguagem escolhida

O AnalisaC analisa programas escritos em **MiniC**, um subconjunto **estrito** de **C**: todo programa MiniC válido também é um programa C válido.

### Subconjunto

- programa principal único: `int main() { ... }`;
- declaração de variáveis `int`, `float` e `char`;
- atribuição e expressões aritméticas (`+ - * /`) com precedência e parênteses;
- expressões relacionais (`== != < <= > >=`);
- `if` / `else` e `while`, com blocos entre chaves;
- `return`;
- comentários `//` e `/* */`.

**Ficam de fora:** ponteiros, vetores, `struct`, outras funções além de `main`, `#include`, `for`, `switch`, operadores lógicos e entrada e saída. O detalhamento léxico está em [`docs/lexico.md`](docs/lexico.md), e o sintático (esboço da gramática), em [`docs/minic.md`](docs/minic.md).

### Por que C e por que esse recorte

- **Boa para análise tabular.** Palavras-chave explícitas, chaves e ponto e vírgula geram gramáticas pequenas, que podem ser ajustadas tanto para LL(1) quanto para SLR(1). Assim, as duas técnicas são mostradas sobre a mesma linguagem.
- **Ligada ao conteúdo da disciplina.** Os exemplos dos livros-texto clássicos de compiladores e ferramentas tradicionais como Lex e Yacc nasceram em torno de C.
- **Conflitos reais para estudar.** Precedência de operadores e o "else pendente" aparecem naturalmente, e o aluno vê o conflito surgir na tabela de análise.
- **Escopo viável.** Sem ponteiros, vetores e funções, a gramática cabe em tabelas que podem ser exibidas e percorridas passo a passo na tela.
- **Diferente das ferramentas estudadas.** Na pesquisa do artigo científico, as ferramentas usam gramáticas abstratas, Portugol, Jova ou linguagens apenas *inspiradas* em C. Nenhuma trabalha com um subconjunto estrito de C. Isso permite ao scanner reconhecer o que é C, mas não MiniC (como `for`, `++` e `#include`), e explicar o que usar no lugar.

## 3. Tecnologias

| Parte | Tecnologias |
| --- | --- |
| Frontend | HTML, CSS e JavaScript puro (módulos ES), sem framework e sem etapa de build. Servido pelo **nginx 1.27**, que também repassa `/api/*` ao backend. |
| Backend | **Node.js 22** e **Express 4.21.2**. Sem banco de dados: nada precisa ser guardado. |
| Analisador léxico | Escrito à mão em JavaScript, dentro do backend (`backend/src/scanner.js`), **sem dependências novas**. Justificativa na [seção 9](#92-como-o-scanner-foi-implementado). |
| Ambiente | **Docker** e **Docker Compose**: um comando sobe tudo. |
| Testes | `node:test` (executor nativo do Node), **jsdom 26.1.0** para os testes de interface e **Playwright 1.63.0** (Chromium) para os testes de ponta a ponta. |

## 4. Arquitetura e estrutura de pastas

```
Navegador ──► frontend: nginx (porta 8090) ──► /api/* ──► backend: Node.js + Express (porta 3000, rede interna)
                                                              └─► scanner.js (análise léxica)
```

O usuário acessa só o frontend. O navegador chama sempre caminhos relativos (`/api/analisar`), e o nginx encaminha esses pedidos ao serviço `backend` dentro da rede do Docker Compose. O nome `backend` só existe dentro dessa rede: o navegador nunca precisa conhecê-lo, e a aplicação não depende de endereços da máquina de desenvolvimento. O backend não fica exposto fora do Docker.

```
trabalho-compiladores1/
├── backend/
│   ├── src/
│   │   ├── app.js            # rotas da API e tratamento central de erros
│   │   ├── validacao.js      # validação do corpo de POST /api/analisar
│   │   ├── processamento.js  # chama o scanner e monta a resposta (tokens, erros, resumo)
│   │   ├── scanner.js        # analisador léxico do MiniC
│   │   ├── minic.js          # tabelas léxicas: palavras reservadas, operadores, delimitadores...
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
│   │       ├── lexico.js     # seção da análise léxica: passo a passo, tabela, contagem
│   │       ├── passos.js     # lógica do passo a passo (ordem, posições, explicações)
│   │       ├── exemplos.js   # programas de exemplo
│   │       ├── validacao.js  # validação antes do envio
│   │       └── api.js        # comunicação com o backend
│   ├── test/                 # unitários, interface (jsdom) e integração com o backend
│   ├── default.conf          # nginx: arquivos estáticos + proxy da API
│   ├── package.json          # só para os testes; a imagem Docker não usa Node
│   └── Dockerfile
├── e2e/                      # testes de ponta a ponta (Playwright) e captura dos prints
├── docs/
│   ├── lexico.md             # especificação léxica do MiniC e do scanner
│   ├── tutorial.md           # tutorial para estudantes
│   ├── minic.md              # subconjunto MiniC e esboço da gramática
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

Para **usar** a aplicação não é preciso instalar Node.js nem nginx, porque tudo roda dentro dos contêineres. A porta **8090** precisa estar livre. Não há variáveis de ambiente obrigatórias nem credenciais. A etapa 3 não acrescentou portas, variáveis de ambiente nem dependências.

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
     -d '{"codigo": "int numero = 10;"}'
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

| Parte | O que faz |
| --- | --- |
| **Identificação** (topo) | Nome do sistema e linguagem analisada: *MiniC, subconjunto de C*. |
| **Código-fonte** (esquerda) | Área de texto para escrever, colar ou editar o programa, com contagem de linhas e de caracteres. |
| **Exemplo** (seletor acima do código) | Carrega um programa pronto. O texto abaixo do seletor explica o que o exemplo demonstra. |
| **Resultado** (direita) | Mensagem da análise, medidas (linhas, caracteres, tokens, comentários, erros) e a **lista de erros léxicos**, cada um com localização, dica e o botão *Ver no código*. |
| **O que o analisador léxico faz?** | Explicação curta de token, lexema e padrão, com um exemplo e os atalhos do passo a passo. |
| **Análise léxica do código enviado** (largura total, aparece depois da análise) | Passo a passo do scanner, tabela de tokens, contagem por categoria e sequência de tokens. |

### Passo a passo do scanner

O código enviado aparece com números de linha e **cada lexema colorido pela sua categoria** (a legenda é a contagem *Tokens por categoria*). Erros ficam sublinhados em vermelho ondulado, e comentários, em itálico.

| Controle | Efeito |
| --- | --- |
| **⏮ Início** / tecla <kbd>Home</kbd> | Volta para antes do primeiro caractere: todo o código fica apagado. |
| **◀ Anterior** / **Próximo ▶** / setas <kbd>←</kbd> <kbd>→</kbd> | Recua ou avança um lexema. O atual fica destacado no código **e** na tabela. |
| **Fim ⏭** / tecla <kbd>End</kbd> | Mostra o código todo lido, com um resumo. É o estado inicial depois da análise. |
| **▶ Reproduzir** / **⏸ Pausar** e **Velocidade** | Avança sozinho (lenta, normal ou rápida) e para no fim. Qualquer ação manual pausa. |
| Clique num token do código ou numa linha da tabela (ou <kbd>Enter</kbd> na linha) | Vai direto até aquele lexema. |

A cada passo, a **explicação** mostra a categoria, a linha e a coluna, os caracteres lidos e **por que o scanner parou ali**. Por exemplo: *"Leu '<' e olhou o caractere seguinte: '=' forma com ele o operador composto <=. O scanner sempre forma o maior lexema possível."* Nos erros, aparecem a mensagem e a dica.

As teclas funcionam com o foco no código analisado (clique nele ou use <kbd>Tab</kbd>) ou nos botões.

### Tabela, contagem e sequência

- **Tabela de tokens:** número, lexema, categoria, linha, coluna e descrição (por exemplo, *operador relacional: menor ou igual a*). Comentários e erros não são tokens e não entram nela.
- **Tokens por categoria:** quantidade de cada categoria, além de comentários ignorados e erros.
- **Sequência de tokens:** o código reescrito como tokens, na notação dos livros-texto (`⟨int⟩ ⟨id, main⟩ ⟨(⟩ …`). É o que o analisador sintático vai receber na etapa 4.

### Outros comportamentos (mantidos da etapa 2)

- A página abre com o primeiro exemplo carregado.
- **Escolher um exemplo substitui todo o conteúdo da área de código**, inclusive o que tiver sido editado.
- Depois que um exemplo é editado, o seletor volta para *Escolha um exemplo…*, e o texto de apoio indica de qual exemplo o código veio.
- **Analisar código** (ou <kbd>Ctrl</kbd> + <kbd>Enter</kbd>) envia o texto exatamente como está. O botão fica desabilitado enquanto espera a resposta.
- A análise mostra o código **como foi enviado**. Se você editar depois, analise de novo.
- **Limpar** esvazia a área de código.

### Celular e acessibilidade

Abaixo de 860 px de largura, tudo fica em coluna única. O código analisado e a tabela rolam dentro dos próprios quadros, sem rolagem horizontal da página, e os botões do passo a passo têm pelo menos 40 px de altura. Há testes de ponta a ponta em 375 px **com toque**. Os controles têm rótulos para leitores de tela, a explicação de cada passo é anunciada (`aria-live`), e tudo pode ser feito pelo teclado. As categorias não dependem só da cor: o nome aparece na tabela e na explicação.

![Passo a passo no celular (390 px)](docs/interface-celular.png)

## 8. Exemplos disponíveis

Definidos em [`frontend/public/js/exemplos.js`](frontend/public/js/exemplos.js).

| Exemplo | Construções demonstradas | Resultado léxico |
| --- | --- | --- |
| **Declaração e atribuição** | `int`, `float` e `char`; constantes inteira (`20`), real (`1.75`) e de caractere (`'A'`). | sem erros |
| **Expressões aritméticas** | Operadores `+ - * /`, precedência e parênteses. | sem erros |
| **Estrutura condicional** | `if` / `else` com `>` e blocos entre chaves. | sem erros |
| **Laço de repetição** | `while` com `<=`, acumulador e `if` / `else` após o laço. | sem erros (69 tokens) |
| **Comentários e constantes** | Todas as categorias de token, `>=` e comentários `//` e `/* */`. | sem erros; 2 comentários ignorados |
| **Programa com erros intencionais** | `@` (erro léxico), `if (x > )` e ponto e vírgula ausente (erros sintáticos, para a etapa 4). | 1 erro léxico |
| **Erros léxicos: C fora do MiniC** | `#include`, `preço`, `007`, `++`, `&&`, `1.` e `"fim"`. | 7 erros léxicos, cada um com dica |

Os cinco primeiros usam só construções do MiniC. Um teste automatizado garante que eles não contenham `#include`, `for`, `printf`, vetores etc.

![Exemplo de erros léxicos: lista de erros com dicas e destaque no código](docs/interface-erros.png)

## 9. Análise léxica: escopo e scanner

### 9.1 Escopo léxico

A especificação completa (padrões, erros, posições, algoritmo e exemplos) está em [**`docs/lexico.md`**](docs/lexico.md). Resumo:

| Categoria (`tipo`) | Exemplos |
| --- | --- |
| Palavras reservadas (`PALAVRA_RESERVADA`) | `int`, `float`, `char`, `if`, `else`, `while`, `return` |
| Identificadores (`IDENTIFICADOR`) | `numero`, `resultado`, `_x1`, `main`: letra (sem acento) ou `_`, seguida de letras, dígitos ou `_` |
| Literais inteiros (`LITERAL_INTEIRO`) | `0`, `10`, `42` (sem zero à esquerda) |
| Literais reais (`LITERAL_REAL`) | `3.14`, `0.5` |
| Literais de caractere (`LITERAL_CARACTERE`) | `'a'`, `' '`, `'\n'`, `'\0'` |
| Operadores (`OPERADOR`) | `+ - * /`, `=`, `== != < <= > >=` |
| Delimitadores (`DELIMITADOR`) | `( ) { } ;` |
| Comentários | `// linha` e `/* bloco */`: ignorados, não viram tokens |
| Espaços em branco | ignorados; só separam lexemas |
| Caracteres não reconhecidos | erro léxico com caractere, linha, coluna e dica; a análise continua |

Construções de C fora do MiniC (`for`, `++`, `&&`, `,`, `[ ]`, `#include`, strings, `007`, `1e5`...) geram erros com **dica de reescrita**. A lista completa está nas seções 2 a 5 de `docs/lexico.md`.

### 9.2 Como o scanner foi implementado

O scanner ([`backend/src/scanner.js`](backend/src/scanner.js)) foi **escrito à mão em JavaScript**, no backend. Ele lê o código caractere a caractere, agrupa os caracteres em lexemas formando sempre o **maior lexema possível**, classifica cada um e registra a linha e a coluna do primeiro caractere. Espaços e comentários são descartados. Ao encontrar um trecho inválido, registra o erro, pula o trecho e continua, acumulando todos os erros (até 100).

Por que à mão, e não com um gerador como Flex ou com expressões regulares soltas:

1. **Didática:** cada regra do código corresponde a uma linha da tabela de categorias, e o aluno pode lê-lo.
2. **Mensagens sob medida:** o scanner sabe que `++` e `for` existem em C e diz o que usar no lugar.
3. **Posições exatas e recuperação de erros** sob controle do projeto.
4. **Nenhuma dependência nova:** os Dockerfiles não mudaram.

As tabelas (palavras reservadas, operadores etc.) ficam separadas em [`backend/src/minic.js`](backend/src/minic.js), e os testes percorrem essas mesmas tabelas.

## 10. Comunicação entre frontend e backend

### `POST /api/analisar`

Requisição (`Content-Type: application/json`), igual à da etapa 2:

```json
{ "codigo": "int numero = 10;" }
```

Resposta, **HTTP 200**, com ou sem erros léxicos:

```json
{
  "recebido": true,
  "sucesso": true,
  "mensagem": "Análise léxica concluída: 5 tokens reconhecidos, nenhum erro léxico.",
  "tokens": [
    { "tipo": "PALAVRA_RESERVADA", "lexema": "int", "linha": 1, "coluna": 1, "descricao": "palavra reservada: tipo inteiro" },
    { "tipo": "IDENTIFICADOR", "lexema": "numero", "linha": 1, "coluna": 5, "descricao": "identificador (nome escolhido pelo programador)" },
    { "tipo": "OPERADOR", "lexema": "=", "linha": 1, "coluna": 12, "descricao": "operador de atribuição" },
    { "tipo": "LITERAL_INTEIRO", "lexema": "10", "linha": 1, "coluna": 14, "descricao": "constante inteira" },
    { "tipo": "DELIMITADOR", "lexema": ";", "linha": 1, "coluna": 16, "descricao": "delimitador: fim de comando" }
  ],
  "erros": [],
  "comentarios": [],
  "resumo": {
    "linhas": 1,
    "caracteres": 16,
    "tokens": 5,
    "erros": 0,
    "errosOmitidos": 0,
    "comentarios": 0,
    "porCategoria": {
      "PALAVRA_RESERVADA": 1, "IDENTIFICADOR": 1, "LITERAL_INTEIRO": 1, "LITERAL_REAL": 0,
      "LITERAL_CARACTERE": 0, "OPERADOR": 1, "DELIMITADOR": 1
    }
  },
  "proximaEtapa": "A análise sintática (LL(1) e SLR(1)) ainda não foi implementada: ela chega na etapa 4."
}
```

| Campo | Significado |
| --- | --- |
| `recebido` | `true`: o pedido era válido e foi processado (como na etapa 2). |
| `sucesso` | `true` se **não houve erro léxico**; `false` se houve. |
| `mensagem` | Resumo para o usuário. |
| `tokens` | Tokens na ordem do código: `tipo` (categoria), `lexema`, `linha`, `coluna` e `descricao`. |
| `erros` | Erros léxicos: `tipo` (`"ERRO_LEXICO"`), `codigo`, `lexema`, `linha`, `coluna`, `mensagem` e `dica`. No máximo 100. |
| `comentarios` | Comentários reconhecidos e descartados (`tipo`, `lexema`, `linha`, `coluna`). Não são tokens: servem para o passo a passo. |
| `resumo` | Linhas, caracteres, totais e contagem por categoria. `erros` inclui os omitidos além do limite de 100. |
| `proximaEtapa` | Aviso de que a análise sintática ainda não existe. |

Exemplo de erro léxico (`{"codigo": "int x;\nx = 10 @ 2;"}`), também **HTTP 200**, com `"sucesso": false`:

```json
"erros": [
  {
    "tipo": "ERRO_LEXICO",
    "codigo": "CARACTERE_INVALIDO",
    "lexema": "@",
    "linha": 2,
    "coluna": 8,
    "mensagem": "Erro léxico na linha 2, coluna 8: caractere não reconhecido '@'.",
    "dica": "Verifique se ele faz parte do subconjunto suportado (veja a tabela de categorias do MiniC)."
  }
]
```

**Por que HTTP 200 mesmo com erro léxico:** o pedido era válido e a análise foi feita. O erro léxico é um *resultado* da análise sobre o programa do aluno, e não uma falha do pedido nem do servidor. Os códigos 4xx continuam reservados para pedidos fora do contrato ou entradas que não podem ser analisadas (vazia, em branco, grande demais), e o 500, para falhas internas.

**Mudança em relação à etapa 2:** o objeto `resultado` (com `linhas`, `caracteres` e o aviso `analises`) deu lugar aos campos acima. Linhas e caracteres estão agora em `resumo`. As respostas de erro não mudaram.

Resposta de erro (sempre o mesmo formato, como na etapa 2):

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

### Demais rotas

| Rota | Resposta |
| --- | --- |
| `GET /api/saude` | `{"status":"ok"}`. Usada pelo healthcheck do Docker e pelo selo do rodapé. |
| `GET /api/ola` | `{"mensagem":"Hello, World!", ...}`. Mantida da etapa 1 por compatibilidade. |
| Outra rota em `/api/` | HTTP 404 `{"erro":"Rota não encontrada"}` |

## 11. Validações e mensagens de erro

### Erros léxicos

Aparecem no painel **Resultado** com o título **Erros léxicos encontrados**: uma lista com a mensagem (*"Erro léxico na linha 2, coluna 8: caractere não reconhecido '@'."*), uma **dica** e o botão **Ver no código**. No código analisado, o trecho fica sublinhado. A análise não para no primeiro erro, e os tokens válidos continuam na tabela. Os 14 códigos de erro estão em [`docs/lexico.md`](docs/lexico.md#5-erros-léxicos).

### Entrada e comunicação (mantidas da etapa 2)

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

Nenhuma resposta expõe rastreamento de pilha, caminhos internos ou a versão dos servidores: o erro real vai só para o log do contêiner (`docker compose logs backend`). Tudo o que vem do servidor, inclusive o código analisado e as mensagens, é inserido na página como texto, nunca como HTML. Depois de qualquer erro, o botão volta a ficar disponível e o código não se perde.

## 12. Testes automatizados

Cada funcionalidade foi entregue com seus testes, e as suítes das etapas 1 e 2 continuam rodando como testes de regressão.

| Suíte | Ferramenta | O que verifica | Testes |
| --- | --- | --- | --- |
| `backend/test/scanner.test.js` | `node --test` | **Scanner (unitário):** cada palavra reservada e cada palavra de C fora do MiniC, identificadores válidos e inválidos, literais inteiros, reais e de caractere (e os malformados), cada operador (inclusive compostos e o maior lexema possível), cada delimitador, cada símbolo de C fora do MiniC, comentários de linha e de bloco, espaços, linha e coluna (CRLF, tabulação, acentos, emoji), erros com localização, acúmulo de erros, limite de 100 e casos de borda | 144 |
| demais arquivos de `backend/test/` | `node --test` | Processamento e resumo (unitário), **contrato de `POST /api/analisar`** com tokens e erros léxicos, códigos HTTP, erro interno sem vazamento de detalhes, rotas da etapa 1 | 51 |
| `frontend/test/` | `node --test` + jsdom | Validação, comunicação (novo contrato, respostas fora dele), exemplos, lógica do passo a passo, **seção de análise léxica** (tabela, cores, contagem, sequência, controles, teclado, reprodução automática com relógio falso), interface (erros léxicos, *Ver no código*, regressão da etapa 2) e **integração com o backend real**, incluindo a conferência de que cada posição devolvida pelo backend destaca exatamente o lexema na interface | 152 |
| `e2e/testes/` | Playwright + Chromium | No navegador, através do nginx e do backend no Docker: cada exemplo, tabela do exemplo do enunciado, erros com dica, *Ver no código*, passo a passo por botões, teclado, clique e reprodução automática, programa grande, celular em 375 px com toque, e todo o fluxo da etapa 2 | 33 |
| `e2e/testes/backend-parado.spec.js` | Playwright + Chromium | Falha de comunicação **real**, com o contêiner do backend parado | 1 |
| `scripts/validar.sh` | curl | Implantação: build limpo, saúde dos serviços, página, API e análise léxica através do nginx | 14 verificações |

### Como executar

Todas as suítes de uma vez (sobe e derruba o Docker sozinho; na primeira vez, baixa o Chromium do Playwright):

```bash
sh scripts/testar.sh
```

Ou separadamente:

```bash
cd backend  && npm ci && npm test        # backend (scanner, processamento, endpoints)
cd frontend && npm ci && npm test        # frontend; usa arquivos de backend/src e, na integração, as dependências do backend

docker compose up -d --build --wait      # ponta a ponta: precisa da aplicação no ar
cd e2e && npm ci && npx playwright install chromium && npm test
```

Só o scanner: `cd backend && node --test test/scanner.test.js`.

Para gerar de novo os prints da interface: `cd e2e && npm run capturar`, com a aplicação no ar.

### Resultados

Última execução completa, em 27/10/2026: **381 testes aprovados e 0 reprovados** (195 + 152 + 33 + 1), além da instalação limpa validada (14 verificações). A mesma bateria passou numa cópia do projeto sem `node_modules`, simulando um clone novo. O histórico, com as falhas encontradas e suas correções, está em [`docs/testes.md`](docs/testes.md).

## 13. Validação de instalação limpa

Os scripts simulam uma pessoa que nunca rodou o projeto. Eles apagam as imagens antigas, constroem tudo sem cache, sobem os serviços, testam a página e a API (inclusive a análise léxica de um código válido e de um com erro) e derrubam os contêineres. Na última linha deve aparecer `OK: instalação limpa validada.`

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
4. Abrir http://localhost:8090, escolher um exemplo, editar e clicar em **Analisar código**: devem aparecer a tabela de tokens e o passo a passo.
5. Escolher **Erros léxicos: C fora do MiniC** e analisar: devem aparecer 7 erros, cada um com dica.
6. Apagar o código e clicar de novo: deve aparecer *Informe um código-fonte antes de solicitar a análise.*
7. `docker compose down`

## 14. Limitações conhecidas e próxima etapa

### Relação com a etapa 4

**A análise sintática ainda não foi implementada.** O scanner só reconhece tokens: `int main( { x = = 3 }` é tokenizado com sucesso, sem nenhum aviso sobre o parêntese que não fecha. Na etapa 4, a lista `tokens` desta resposta será a entrada dos analisadores LL(1) e SLR(1). A *Sequência de tokens* mostrada na tela é exatamente essa entrada. Também não há análise semântica: variáveis não declaradas ou tipos incompatíveis não são verificados.

### Limitações do scanner

- **Fora do MiniC por decisão de escopo**, e por isso tratados como erro com dica: strings, operadores lógicos e bit a bit, `++`/`--`, atribuições compostas, `%`, vírgula, vetores, `struct`, `for`, `switch`, diretivas `#`, notação científica, inteiros octais (`007`) e reais sem parte inteira ou fracionária (`.5`, `1.`).
- Literais em hexadecimal (`0x1F`) e sufixos (`10L`, `1.5f`) também não são aceitos: geram `NUMERO_MALFORMADO`.
- Constantes de caractere aceitam só ASCII e os escapes `\n \t \r \0 \\ \' \"`.
- A linha de um erro de string ou de caractere não fechado é consumida até o fim. Os tokens que viriam depois na mesma linha não aparecem.
- No máximo 100 erros são listados; os demais só são contados.
- A coluna conta a tabulação como **uma** coluna. Editores que mostram a tabulação como 4 espaços exibem outra coluna.

### Limitações da interface e do ambiente

- O editor é um `<textarea>` simples: sem realce de sintaxe durante a digitação (o realce aparece no código analisado).
- Escolher um exemplo apaga o código digitado, sem pedir confirmação.
- Programas muito grandes (milhares de tokens) deixam a tabela e o passo a passo longos. Funciona até o limite de 20 000 caracteres, mas sem paginação.
- O uso em celular foi testado com emulação no Chromium (375 px, toque), não em aparelhos reais nem com estudantes.
- O `<textarea>` converte quebras de linha do Windows (CRLF) em LF, como define o HTML; o backend aceita os dois formatos.
- Se o backend parar enquanto a página está aberta, a primeira tentativa pode levar até 2 s para mostrar a falha de comunicação (o tempo de cache de DNS do nginx).
- **Não testado no Windows:** `scripts/validar.ps1` foi atualizado com as mesmas verificações do `validar.sh`, mas não foi executado, porque o desenvolvimento foi feito em Linux, sem Windows nem PowerShell disponíveis (detalhes em [`docs/testes.md`](docs/testes.md)).
- Os testes de ponta a ponta rodam só no Chromium (Firefox e WebKit não foram testados).

## 15. Problemas comuns

| Sintoma | Causa provável | Solução |
| --- | --- | --- |
| `Bind for 0.0.0.0:8090 failed: port is already allocated` | Outro programa usa a porta 8090 | Troque `"8090:80"` por outra porta em `compose.yaml`, como `"8091:80"` |
| `Cannot connect to the Docker daemon` | O Docker não está aberto | Abra o Docker Desktop (ou `sudo systemctl start docker` no Linux) |
| Rodapé mostra *Servidor: indisponível* | O backend ainda está iniciando ou parou | Aguarde e recarregue; veja `docker compose logs backend` |
| "Falha de comunicação" ao analisar | Backend fora do ar | `docker compose ps` e `docker compose up -d --wait` |
| A tela ainda mostra "Código recebido" em vez dos tokens | Imagens antigas da etapa 2 | `docker compose up -d --build --wait` (e recarregue a página com <kbd>Ctrl</kbd> + <kbd>F5</kbd>) |
| `unknown flag: --wait` | Docker Compose antigo | Atualize o Docker Compose para a versão 2.20 ou superior |
| Testes de ponta a ponta falham com `ECONNREFUSED` | A aplicação não está no ar | `docker compose up -d --build --wait` antes de `npm test` em `e2e/` |
| `Executable doesn't exist` no Playwright | Chromium não instalado | `cd e2e && npx playwright install chromium` |
