# AnalisaC

**Simulador web das análises léxica, sintática (LL(1) e SLR(1)) e semântica para o MiniC, um subconjunto da linguagem C.**

Projeto da disciplina de Compiladores — Ciência da Computação, Universidade Federal de Jataí (UFJ).
Autor: **Arthur Alves Silva**.

| Etapa | Situação |
| --- | --- |
| 1. Linguagem, estrutura inicial e ambiente Docker | ✅ concluída |
| 2. Interface web e entrada de código-fonte | ✅ concluída |
| 3. Análise léxica (scanner) | ✅ concluída |
| 4. Análise sintática LL(1) e SLR(1) e árvore sintática abstrata (AST) | ✅ concluída |
| 4 (opcional). Explicações didáticas com IA (Ollama e Llama 3.2) | ✅ concluída |
| 5. Análise semântica e tabela de símbolos | ✅ concluída |
| 5 (opcional). Logs visíveis e IA explicando erros semânticos e símbolos | ✅ concluída |
| Próxima: representação semântica (árvore anotada) e experiência didática ampliada (etapa 6) | a fazer |

![Análise léxica do exemplo "Laço de repetição": passo a passo no operador <=, destacado no código e na tabela de tokens](docs/interface.png)

> **O que a versão atual faz:** recebe um programa (digitado, colado ou escolhido entre os exemplos), valida a entrada e executa no backend a **análise léxica** e a **análise sintática**. A tela mostra os tokens numa tabela, um passo a passo do scanner, a **árvore sintática abstrata (AST)** navegável e ligada ao código, o passo a passo das técnicas **LL(1)** e **SLR(1)** os erros léxicos e sintáticos em painéis separados, cada um com mensagem, localização e dica, e — na etapa 5 — a **análise semântica**: a **tabela de símbolos** organizada por escopo e ligada ao código e à AST, os **erros e alertas semânticos** com a regra violada e uma sugestão de correção, e o passo a passo do percurso da AST com a pilha de escopos. Cada tipo de erro tem um selo escrito: **Aa Erro léxico**, **{ } Erro sintático**, **x:T Erro semântico**.

![Análise sintática: AST com o nó da multiplicação selecionado e o trecho 5 * 2 destacado no código](docs/sintatico-ast.png)

![Análise semântica: diagnósticos com regra violada e sugestão de correção, código com os trechos sublinhados](docs/semantico-erros.png)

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
10. [Análise sintática: gramática, parser e AST](#10-análise-sintática-gramática-parser-e-ast)
    - [10A. Análise semântica: escopo, tabela de símbolos e estratégia (etapa 5)](#10a-análise-semântica-escopo-tabela-de-símbolos-e-estratégia-etapa-5)
11. [Comunicação entre frontend e backend](#11-comunicação-entre-frontend-e-backend)
12. [Validações e mensagens de erro](#12-validações-e-mensagens-de-erro)
13. [Testes automatizados](#13-testes-automatizados)
14. [Validação de instalação limpa](#14-validação-de-instalação-limpa)
15. [Limitações conhecidas e próxima etapa](#15-limitações-conhecidas-e-próxima-etapa)
16. [Problemas comuns](#16-problemas-comuns)
17. [Assistente de IA (opcional): Ollama e Llama 3.2](#17-assistente-de-ia-opcional-ollama-e-llama-32)

Para estudantes: o [**tutorial**](docs/tutorial.md) mostra, com exercícios, como usar as análises léxica, sintática e semântica.

---

## 1. Objetivo

O AnalisaC é um software educacional para a disciplina de Compiladores. O estudante informa um programa em MiniC e acompanha, passo a passo, como ele é analisado: primeiro pela análise léxica e depois pelas análises sintáticas **LL(1)** (descendente) e **SLR(1)** (ascendente), com as tabelas e a pilha de cada técnica visíveis na tela.

O projeto é construído em etapas. A etapa 2 entregou a tela, a área de código, os exemplos e o envio ao servidor. A etapa 3 trouxe o scanner, que reconhece os tokens. Na etapa 4, o **analisador sintático** recebeu esses tokens, passou a verificar se a ordem deles segue a gramática do MiniC e a construir a AST. Nesta etapa 5, o **analisador semântico** percorre a AST, monta a tabela de símbolos e verifica se o programa faz sentido: nomes declarados antes do uso, sem redeclaração no mesmo escopo, e tipos compatíveis seguindo as regras do C.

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

**Ficam de fora:** ponteiros, vetores, `struct`, outras funções além de `main`, `#include`, `for`, `switch`, operadores lógicos e entrada e saída. O detalhamento léxico está em [`docs/lexico.md`](docs/lexico.md), e a gramática formal, em [`docs/gramatica.md`](docs/gramatica.md).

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
| Analisador sintático | Dois analisadores dirigidos por tabela, **LL(1)** e **SLR(1)**, escritos à mão em JavaScript (`backend/src/parser.js`). As tabelas são calculadas a partir da gramática (`tabelas.js`). **Sem gerador de parser e sem dependências novas.** Justificativa na [seção 10](#102-estratégia-e-justificativa). |
| Analisador semântico | Percurso da AST (*tree walk*) em passada única com pilha de escopos, escrito à mão em JavaScript (`backend/src/semantico.js`), **sem dependências novas**. Justificativa na [seção 10A](#10a-análise-semântica-escopo-tabela-de-símbolos-e-estratégia-etapa-5). |
| Visualização da AST | Árvore em HTML (listas aninhadas recolhíveis), sem biblioteca gráfica: funciona com teclado, toque e leitores de tela. |
| Assistente de IA (opcional) | **Ollama** executando o modelo **Llama 3.2** (3B) num terceiro contêiner. Só explica os resultados: quem analisa o código continua sendo o scanner e o parser. Detalhes na [seção 17](#17-assistente-de-ia-opcional-ollama-e-llama-32). |
| Ambiente | **Docker** e **Docker Compose**: um comando sobe tudo. |
| Testes | `node:test` (executor nativo do Node), **jsdom 26.1.0** para os testes de interface e **Playwright 1.63.0** (Chromium) para os testes de ponta a ponta. |

## 4. Arquitetura e estrutura de pastas

```
Navegador ──► frontend: nginx (porta 8090) ──► /api/* ──► backend: Node.js + Express (porta 3000, rede interna)
                                                              ├─► scanner.js (análise léxica) ─► tokens
                                                              ├─► parser.js (LL(1) e SLR(1)) ─► ast.js (AST)
                                                              ├─► semantico.js (tabela de símbolos e diagnósticos semânticos)
                                                              └─► ia.js ──► ollama (porta 11434, rede interna) ─► Llama 3.2
```

O caminho de um programa pelo sistema, da entrada à apresentação dos resultados, está no fluxograma [`docs/fluxograma.svg`](docs/fluxograma.svg): todas as etapas, inclusive a semântica, estão implementadas e testadas.

O usuário acessa só o frontend. O navegador chama sempre caminhos relativos (`/api/analisar`), e o nginx encaminha esses pedidos ao serviço `backend` dentro da rede do Docker Compose. O nome `backend` só existe dentro dessa rede: o navegador nunca precisa conhecê-lo, e a aplicação não depende de endereços da máquina de desenvolvimento. O backend não fica exposto fora do Docker.

```
trabalho-compiladores1/
├── backend/
│   ├── src/
│   │   ├── app.js            # rotas da API e tratamento central de erros
│   │   ├── validacao.js      # validação do corpo de POST /api/analisar
│   │   ├── processamento.js  # chama o scanner e o parser e monta a resposta
│   │   ├── scanner.js        # analisador léxico do MiniC
│   │   ├── minic.js          # tabelas léxicas: palavras reservadas, operadores, delimitadores...
│   │   ├── gramatica.js      # gramática do MiniC: EBNF e as BNF para LL(1) e SLR(1)
│   │   ├── tabelas.js        # FIRST, FOLLOW, tabela LL(1), itens LR(0) e tabela SLR(1)
│   │   ├── parser.js         # analisadores LL(1) e SLR(1), erros sintáticos e recuperação
│   │   ├── ast.js            # árvore de derivação → árvore sintática abstrata
│   │   ├── semantico.js      # análise semântica: escopos, tabela de símbolos, tipos e diagnósticos
│   │   ├── ia.js             # (opcional) monta o contexto e consulta o Ollama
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
│   │       ├── sintatico.js  # seção da análise sintática: erros, AST, passos e tabelas
│   │       ├── semantico.js  # seção da análise semântica: diagnósticos, tabela de símbolos, modo guiado
│   │       ├── fases.js      # selos que distinguem erro léxico, sintático e semântico
│   │       ├── ia.js         # (opcional) quadro "explicar com IA"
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
│   ├── gramatica.md          # gramática (EBNF), parser, AST e erros sintáticos
│   ├── semantica.md          # análise semântica: regras, tabela de símbolos, contrato, decisões
│   ├── casos-de-teste.md     # casos de teste definidos antes da implementação do parser
│   ├── proposta-etapa4.md    # decisões da etapa 4 registradas antes da implementação
│   ├── fluxograma.svg/.png   # fluxograma do sistema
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

Para **usar** a aplicação não é preciso instalar Node.js nem nginx, porque tudo roda dentro dos contêineres. A porta **8090** precisa estar livre. Não há variáveis de ambiente obrigatórias nem credenciais. As etapas 3 e 4 não acrescentaram portas nem dependências ao frontend e ao backend. O assistente de IA opcional acrescentou um terceiro serviço ao `compose.yaml`, `ollama`, cuja imagem tem cerca de **3,4 GB** de download (e o modelo, mais 2 GB): na primeira vez, `docker compose up` demora mais por causa disso. Reserve uns 10 GB de disco e 4 GB de memória livre para usar a IA.

## 6. Subindo, acessando e derrubando o projeto

```bash
git clone https://github.com/ArtzAlves/trabalho-compiladores1.git
cd trabalho-compiladores1
docker compose up -d --build --wait
```

O repositório é privado: é preciso ter acesso concedido pelo autor. O `--wait` só termina quando os serviços estiverem `healthy` (confira com `docker compose ps`).

**Acesse http://localhost:8090.** O rodapé deve mostrar *Servidor: conectado*. Pelo terminal:

```bash
curl -X POST http://localhost:8090/api/analisar \
     -H "Content-Type: application/json" \
     -d '{"codigo": "int main() { int resultado = 10 + 5 * 2; return 0; }"}'
```

Para acompanhar os logs: `docker compose logs -f`.

Para usar o assistente de IA (opcional), baixe o modelo uma única vez; ele fica guardado no volume `ollama_data`:

```bash
docker compose exec ollama ollama pull llama3.2
```

Para derrubar:

```bash
docker compose down
```

Para remover também as imagens construídas pelo projeto (acrescente `--volumes` só se quiser apagar também o modelo de IA baixado):

```bash
docker compose down --rmi local --remove-orphans
```

## 7. Usando a interface

| Parte | O que faz |
| --- | --- |
| **Identificação** (topo) | Nome do sistema e linguagem analisada: *MiniC, subconjunto de C*. |
| **Código-fonte** (esquerda) | Área de texto para escrever, colar ou editar o programa, com contagem de linhas e de caracteres. |
| **Exemplo** (seletor acima do código) | Carrega um programa pronto. O texto abaixo do seletor explica o que o exemplo demonstra. |
| **Resultado** (direita) | Mensagem da análise, medidas (linhas, caracteres, tokens, comentários, erros) e a **lista de erros léxicos**, cada um com localização, dica e o botão *Ver no código*. |
| **O que o analisador léxico faz?** | Explicação curta de token, lexema e padrão, com um exemplo e os atalhos do passo a passo. |
| **O que o analisador sintático faz?** | Explicação curta de gramática, tokens × árvore de derivação × AST, precedência e as duas técnicas. |
| **Análise léxica do código enviado** (largura total, aparece depois da análise) | Passo a passo do scanner, tabela de tokens, contagem por categoria e sequência de tokens. |
| **Análise sintática do código enviado** (largura total, logo abaixo) | Situação da análise, erros sintáticos, AST, passo a passo das técnicas LL(1) e SLR(1) e, sob demanda, a gramática com as tabelas. |
| **O que o analisador semântico faz?** | Explicação curta de análise semântica, tabela de símbolos, escopo, sombreamento e dos três tipos de erro. |
| **Análise semântica do código enviado** (largura total, por último) | Situação, diagnósticos semânticos, passo a passo com a pilha de escopos, tabela de símbolos por escopo e o código com destaques. |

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

### Análise sintática e AST

O painel **Resultado** passa a ter duas caixas: a da análise léxica e a da sintática, que diz *Análise sintática concluída*, *Erros sintáticos encontrados* ou *Análise sintática não executada* (quando há erro léxico).

| Parte | O que faz |
| --- | --- |
| **Árvore sintática abstrata (AST)** | Árvore navegável. Cada nó mostra o tipo, o valor ou nome e a categoria entre colchetes (`[estrutura]`, `[declaração]`, `[comando]`, `[expressão]`); a cor da borda só reforça a categoria. Os filhos de `if`, `while` e das operações trazem o papel (*condição*, *então*, *senão*, *esquerda*, *direita*). Abre até o segundo nível. |
| **▸ / ▾**, **Expandir tudo**, **Recolher tudo** | Abrem e fecham subárvores. |
| Clique num nó (ou <kbd>Enter</kbd> / <kbd>Espaço</kbd> com o foco nele) | Destaca em **Código analisado** exatamente o trecho do nó e mostra o quadro de detalhes: tipo, posição, atributos, filhos e a **regra da gramática** que o nó representa. |
| **Destacar nós do tipo** | Marca todos os nós de um tipo (por exemplo, todos os literais) e abre o caminho até eles. |
| **Exportar AST (JSON)** | Mostra o JSON da árvore, igual ao devolvido pela API, já selecionado para copiar. |
| **Ver a árvore como texto** | A mesma árvore em texto indentado, útil para copiar e para leitores de tela. |
| **Erros sintáticos** | Lista numerada. Cada erro traz a mensagem, o que foi **encontrado**, o que era **esperado**, a **regra da gramática** que estava sendo analisada, uma **dica** e o botão **Ver no código**. Com erro, a AST não é exibida. |
| **Passo a passo do analisador sintático** | O seletor **Técnica** alterna entre LL(1) (expande e casa) e SLR(1) (empilha e reduz). Os botões **⏮ Início**, **◀ Anterior**, **Próximo ▶**, **Fim ⏭** e **▶ Reproduzir** (com velocidade) percorrem a análise; com o foco no quadro, valem também <kbd>←</kbd> <kbd>→</kbd> <kbd>Home</kbd> <kbd>End</kbd>. A cada passo aparecem a ação, a pilha e a entrada restante. Clicar numa linha da tabela **Todos os passos** leva àquele passo; o passo de um erro fica marcado. |
| **Árvore de derivação em construção** | Dentro do passo a passo: a árvore **concreta**, com todos os não terminais e todos os tokens, desenhada até o passo atual. Na LL(1) ela cresce da raiz para as folhas (os nós ainda não resolvidos aparecem como *a expandir* ou *aguardando o token*); na SLR(1), das folhas para a raiz (os pedaços ainda não reduzidos ficam soltos, lado a lado). O que surgiu no passo atual vem marcado com *← neste passo*. É diferente da AST, mostrada mais acima. Só aparece para programas sem erro sintático. |
| **Gramática do MiniC, FIRST, FOLLOW e tabelas de análise** | Ao abrir, carrega do backend a EBNF, os conjuntos, a tabela LL(1) e a tabela SLR(1). |

![Erros sintáticos: dois erros com encontrado, esperado, regra da gramática e dica](docs/sintatico-erros.png)

![Passo a passo LL(1) no passo 24: a árvore de derivação cresce da raiz para as folhas](docs/sintatico-passos-ll1.png)

![Passo a passo SLR(1) no passo 22: os pedaços já reconhecidos ficam soltos até serem reduzidos](docs/sintatico-passos-slr1.png)

### Análise semântica e tabela de símbolos

O painel **Resultado** passa a ter três caixas, uma por fase: léxica, sintática e semântica. A semântica diz *Análise semântica concluída*, *concluída, com alertas*, *Erros semânticos encontrados* ou *não executada* (com erro léxico ou sintático, com o motivo).

| Parte | O que faz |
| --- | --- |
| **Diagnósticos semânticos** | Um cartão por **erro** (o C recusaria o programa) ou **alerta** (o C aceita, mas há perda de valor ou provável engano). Cada um traz o selo da fase, o título, a mensagem com linha e coluna, a **regra violada** explicada, **como corrigir** (sugestão calculada para o caso, como *"Você quis dizer 'soma'?"*) e o **nó da AST** de origem. |
| **Ver no código** / **Ver nó na AST** | Destaca o trecho (e as outras ocorrências e o trecho relacionado), ou seleciona e abre na árvore sintática o nó que originou o diagnóstico. |
| **Código analisado** | Fica fixo ao lado. Trechos com erro vêm sublinhados em onda e com ✖ na margem; com alerta, pontilhados e com ⚠. |
| **Passo a passo da análise semântica** | Botões Início, Anterior, Próximo, Fim e Reproduzir. Cada passo diz o que o analisador fez (abriu um escopo, declarou, procurou um nome, conferiu tipos...), destaca o trecho e mostra a **pilha de escopos**, com o topo em cima. |
| **Tabela de símbolos** | Uma tabela por escopo, em árvore (global → main → blocos): nome, categoria, tipo, linha, coluna, inicializado, usos e observação (sombreamento, nunca lida). Clicar num símbolo destaca a declaração, as leituras e as atribuições no código e mostra o detalhe, com o nó da AST que o criou. **Ver em texto** mostra o formato do enunciado; **Exportar tabela (JSON)**, os dados da API. |
| **Detalhe de um nó da AST** | Passa a mostrar o **tipo calculado** pela semântica, o **símbolo criado** (em declarações) e os diagnósticos daquele nó. |
| **Entender erro/alerta com IA**, **Explicar símbolo com IA** | Com o assistente de IA ligado (opcional), explica o diagnóstico ou o símbolo a partir dos fatos calculados pelo analisador. |

![Tabela de símbolos por escopo, com o x interno selecionado: declaração, leitura e sombreamento](docs/semantico-tabela.png)

![Modo guiado: passo 11, a declaração do x interno, com a pilha de escopos](docs/semantico-passos.png)

### Outros comportamentos (mantidos da etapa 2)

- A página abre com o primeiro exemplo carregado.
- **Escolher um exemplo substitui todo o conteúdo da área de código**, inclusive o que tiver sido editado.
- Depois que um exemplo é editado, o seletor volta para *Escolha um exemplo…*, e o texto de apoio indica de qual exemplo o código veio.
- **Analisar código** (ou <kbd>Ctrl</kbd> + <kbd>Enter</kbd>) envia o texto exatamente como está. O botão fica desabilitado enquanto espera a resposta.
- A análise mostra o código **como foi enviado**. Se você editar depois, analise de novo.
- **Limpar** esvazia a área de código.

### Celular e acessibilidade

Abaixo de 860 px de largura, tudo fica em coluna única. O código analisado e a tabela rolam dentro dos próprios quadros, sem rolagem horizontal da página, e os botões do passo a passo têm pelo menos 40 px de altura. Na análise sintática, a árvore e o código ficam um abaixo do outro, e as tabelas rolam dentro dos próprios quadros. Há testes de ponta a ponta em 375 px **com toque**, para o scanner e para a árvore. Os controles têm rótulos para leitores de tela, a explicação de cada passo é anunciada (`aria-live`), e tudo pode ser feito pelo teclado. As categorias não dependem só da cor: o nome aparece na tabela e na explicação.

![Passo a passo no celular (390 px)](docs/interface-celular.png)
![AST no celular (390 px)](docs/sintatico-celular.png)

## 8. Exemplos disponíveis

Definidos em [`frontend/public/js/exemplos.js`](frontend/public/js/exemplos.js).

| Exemplo | Construções demonstradas | Resultado léxico | Resultado sintático |
| --- | --- | --- | --- |
| **Declaração e atribuição** | `int`, `float` e `char`; constantes inteira (`20`), real (`1.75`) e de caractere (`'A'`). | sem erros | AST com 3 declarações e 3 atribuições |
| **Expressões aritméticas** | Operadores `+ - * /`, precedência e parênteses. | sem erros | AST: `a + b * 2` vira `+(a, *(b, 2))` |
| **Estrutura condicional** | `if` / `else` com `>` e blocos entre chaves. | sem erros | AST com um nó `Se` de 3 filhos |
| **Laço de repetição** | `while` com `<=`, acumulador e `if` / `else` após o laço. | sem erros (69 tokens) | AST com `Enquanto` e `Se` |
| **Comentários e constantes** | Todas as categorias de token, `>=` e comentários `//` e `/* */`. | sem erros; 2 comentários ignorados | AST igual à do programa sem comentários |
| **Programa com erros intencionais** | `@` (erro léxico), `if (x > )` e ponto e vírgula ausente (erros sintáticos). | 1 erro léxico | **não executada**; trocando `10 @ 2` por `10`, aparecem os 2 erros sintáticos |
| **Erros léxicos: C fora do MiniC** | `#include`, `preço`, `007`, `++`, `&&`, `1.` e `"fim"`. | 7 erros léxicos, cada um com dica | não executada |
| **Escopos e sombreamento** (etapa 5) | Blocos aninhados, `x` interno sombreando o de `main`, variável declarada dentro do `while`. | sem erros | sem erros; semântica sem diagnósticos, 6 símbolos em 5 escopos |
| **Erros semânticos intencionais** (etapa 5) | Variável não declarada, variável usada fora do bloco, redeclaração, `float` guardado em `int`, `if (x)` e `return` de `float`. | sem erros | sem erros; **3 erros e 3 alertas semânticos** |

Resultado semântico dos exemplos válidos: nenhum erro; *Declaração e atribuição*, *Expressões aritméticas* e *Comentários e constantes* geram alertas de **variável nunca lida** (`idade`, `resultado`, `conceito`...), porque os valores são atribuídos e nunca usados.

Os cinco primeiros e *Escopos e sombreamento* usam só construções do MiniC. Um teste automatizado garante que eles não contenham `#include`, `for`, `printf`, vetores etc.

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

## 10. Análise sintática: gramática, parser e AST

A documentação completa (gramática, correspondência com os tokens, precedência, formato da AST, erros e recuperação, exemplos de entrada e saída) está em [**`docs/gramatica.md`**](docs/gramatica.md). Resumo:

### 10.1 Gramática (EBNF)

```ebnf
programa      = "int" "main" "(" ")" bloco ;
bloco         = "{" { item } "}" ;
item          = declaracao | comando ;
declaracao    = tipo IDENTIFICADOR [ "=" expressao ] ";" ;
tipo          = "int" | "float" | "char" ;
comando       = atribuicao | condicional | repeticao | retorno | bloco ;
atribuicao    = IDENTIFICADOR "=" expressao ";" ;
condicional   = "if" "(" expressao ")" bloco [ "else" bloco ] ;
repeticao     = "while" "(" expressao ")" bloco ;
retorno       = "return" expressao ";" ;
expressao     = aritmetica [ op_relacional aritmetica ] ;
aritmetica    = termo { ( "+" | "-" ) termo } ;
termo         = fator { ( "*" | "/" ) fator } ;
fator         = IDENTIFICADOR | literal | "(" expressao ")" ;
literal       = LITERAL_INTEIRO | LITERAL_REAL | LITERAL_CARACTERE ;
op_relacional = "==" | "!=" | "<" | "<=" | ">" | ">=" ;
```

O símbolo inicial é `programa`. Os terminais são os tokens da etapa 3, **sem nenhuma alteração no scanner**. `* /` têm precedência sobre `+ -`, que têm precedência sobre os relacionais; os aritméticos associam à esquerda. O corpo de `if`, `else` e `while` é sempre um bloco entre chaves.

| Código | AST |
| --- | --- |
| `int resultado = 10 + 5 * 2;` | `Declaracao(int resultado) → +(10, *(5, 2))` |
| `int resultado = 20 - 5 - 3;` | `Declaracao(int resultado) → -(-(20, 5), 3)` |
| `int resultado = (10 + 5) * 2;` | `Declaracao(int resultado) → *(+(10, 5), 2)` |

### 10.2 Estratégia e justificativa

São **dois analisadores dirigidos por tabela, escritos à mão**:

- **LL(1)** (descendente preditivo) é o analisador principal: valida o programa, relata os erros, recupera-se em modo pânico e produz a árvore que vira a AST.
- **SLR(1)** (ascendente) analisa os mesmos tokens. Mostra a segunda técnica e confere a primeira: as duas precisam aceitar ou rejeitar juntas e chegar à mesma AST (campo `sintatico.slr1.mesmaAst`).

As tabelas não são digitadas: `tabelas.js` calcula FIRST, FOLLOW, a tabela LL(1), os itens LR(0) e a tabela SLR(1) (72 estados) a partir da gramática. Testes garantem que não há conflitos.

Por que não um gerador (ANTLR, Bison) nem um descendente recursivo: o objetivo do AnalisaC é **mostrar o algoritmo**. Um gerador esconderia as tabelas e a pilha, e um descendente recursivo não tem tabela para exibir. Escrever à mão também dá controle total das mensagens de erro e não acrescenta dependências. O custo é manter a gramática em duas formas (sem e com recursão à esquerda), o que um teste vigia.

### 10.3 Erros léxicos e o parser

**Com erro léxico, o parser não é executado.** O scanner pula o trecho inválido, a lista de tokens fica incompleta, e o parser apontaria erros que não existem no código. Os erros léxicos continuam aparecendo; a interface mostra *Análise sintática não executada* e o motivo, e a resposta traz `sintatico.executado: false`.

### 10.4 AST

Todo nó tem os campos `tipo`, `linha`, `coluna`, `linhaFim`, `colunaFim`, `regra`, `atributos` e `filhos`. Os tipos são `Programa`, `Bloco`, `Declaracao`, `Atribuicao`, `Se`, `Enquanto`, `Retorno`, `OperacaoBinaria`, `Identificador` e `Literal`. A árvore principal é a **AST**: delimitadores e não terminais auxiliares não viram nós. A **árvore de derivação** (concreta) é mostrada à parte, no passo a passo, identificada como tal e construída passo a passo.

### 10.5 Erros sintáticos

Cada erro informa o token **encontrado**, a lista do que era **esperado**, linha e coluna, a **regra da gramática** em análise e uma **dica**. O parser se recupera em modo pânico e relata até 20 erros por análise, sem cascata. Havendo erro, a AST não é devolvida.

## 10A. Análise semântica: escopo, tabela de símbolos e estratégia (etapa 5)

A documentação completa (regras implementadas e não implementadas com justificativa, atributos da tabela, contrato, exemplos, limitações e relação com a etapa 6) está em [**`docs/semantica.md`**](docs/semantica.md). Resumo:

**Decisão central — seguir o C.** O MiniC é um subconjunto estrito de C, então o AnalisaC só dá **erro** para o que um compilador C também recusaria (ou que não tem significado); o que o C aceita, mas é suspeito, vira **alerta**. Essa decisão já estava registrada no caso CT-M04 (`int x; x = 1.5;` → aviso, não erro).

| Regra | Gravidade | Exemplo |
| --- | --- | --- |
| `IDENTIFICADOR_NAO_DECLARADO` | erro | `total = x + 5;` sem declarar `total` |
| `REDECLARACAO` (mesmo escopo) | erro | `int x; float x;` |
| `USO_INVALIDO_DE_FUNCAO` | erro | `main = 2;` |
| `DIVISAO_POR_ZERO` (constante, divisão inteira) | erro | `a / 0` |
| `CONVERSAO_COM_PERDA` | alerta | `int x = 1.5;`, `char c = 300;` |
| `COMPARACAO_COMO_NUMERO` | alerta | `int b = a < 2;` |
| `COMPARACAO_SUSPEITA` | alerta | `(1 < x) < 5` |
| `CONDICAO_NAO_LOGICA` | alerta | `if (x)` |
| `RETORNO_COM_CONVERSAO` | alerta | `return 1.5;` |
| `VARIAVEL_NAO_INICIALIZADA` | alerta | `int a; int b = a;` |
| `VARIAVEL_NAO_USADA` | alerta | variável nunca lida |
| `CODIGO_INALCANCAVEL` | alerta | comando depois de `return` |

**Fora do escopo:** chamadas de função e tipos de parâmetros (o MiniC não tem funções além de `main`), análise de fluxo (variável *possivelmente* não inicializada em algum caminho), casts, sobrecarga, tipos genéricos, overflow de constantes e divisão por zero calculada.

**Estratégia:** percurso da AST em **passada única**, em pré-ordem, com uma **pilha de escopos** (cada escopo é um `Map` nome → símbolo). Entrar em `main` ou num bloco `{ }` empilha um escopo; sair desempilha; a busca vai do topo à base, o que implementa o sombreamento. Uma passada basta porque o MiniC exige declarar antes de usar e não tem funções. Escrito à mão, sem dependências, no backend, recebendo a AST direto do parser.

**Tabela de símbolos:** cada símbolo tem nome, categoria, tipo, escopo, nível, linha e coluna do identificador, se foi inicializado, se foi usado (com a posição de cada leitura), onde recebe valor, qual símbolo sombreia e o nó da AST que o criou. Os escopos formam uma árvore (`global` → `main` → blocos de `if`, `else`, `while` e blocos soltos).

**Erros léxicos e sintáticos:** a análise semântica **não é executada** quando há erro léxico ou sintático, porque precisa da AST completa; com uma AST parcial, apontaria erros que não existem. O campo `semantico` vem com `executado: false` e o motivo, que a interface mostra.

**Sem cascata:** um nome não declarado é apontado uma vez (as outras ocorrências ficam no mesmo diagnóstico), e as expressões que dependem dele não geram diagnósticos de tipo.

## 11. Comunicação entre frontend e backend

### `POST /api/analisar`

Requisição (`Content-Type: application/json`), igual à da etapa 2:

```json
{ "codigo": "int numero = 10;" }
```

Resposta, **HTTP 200**, com ou sem erros léxicos ou sintáticos. O exemplo abaixo mostra os campos da etapa 3; o campo `sintatico`, acrescentado na etapa 4, é detalhado em seguida.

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
  "sintatico": { "...": "ver abaixo" },
  "proximaEtapa": "A análise semântica ainda não foi implementada: ela chega na etapa 5."
}
```

| Campo | Significado |
| --- | --- |
| `recebido` | `true`: o pedido era válido e foi processado (como na etapa 2). |
| `sucesso` | `true` se **não houve erro léxico**; `false` se houve. Continua se referindo só à análise léxica: o resultado sintático está em `sintatico.sucesso`. |
| `mensagem` | Resumo para o usuário. |
| `tokens` | Tokens na ordem do código: `tipo` (categoria), `lexema`, `linha`, `coluna` e `descricao`. |
| `erros` | Erros léxicos: `tipo` (`"ERRO_LEXICO"`), `codigo`, `lexema`, `linha`, `coluna`, `mensagem` e `dica`. No máximo 100. |
| `comentarios` | Comentários reconhecidos e descartados (`tipo`, `lexema`, `linha`, `coluna`). Não são tokens: servem para o passo a passo. |
| `resumo` | Linhas, caracteres, totais e contagem por categoria. `erros` inclui os omitidos além do limite de 100. |
| `sintatico` | **Novo na etapa 4.** Resultado da análise sintática (abaixo). |
| `proximaEtapa` | Aviso de que a análise semântica ainda não existe. |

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

#### Campo `sintatico` (etapa 4)

Para `int main() { int resultado = 10 + 5 * 2; return 0; }` (trechos omitidos com `...`):

```json
"sintatico": {
  "executado": true,
  "motivo": null,
  "sucesso": true,
  "tecnica": "LL(1)",
  "erros": [],
  "errosOmitidos": 0,
  "ast": {
    "tipo": "Programa", "linha": 1, "coluna": 1, "linhaFim": 1, "colunaFim": 52,
    "regra": "programa = \"int\" \"main\" \"(\" \")\" bloco ;",
    "atributos": {},
    "filhos": [ {
      "tipo": "Bloco", "...": "...",
      "filhos": [ {
        "tipo": "Declaracao", "linha": 1, "coluna": 14, "linhaFim": 1, "colunaFim": 40,
        "regra": "declaracao = tipo IDENTIFICADOR [ \"=\" expressao ] \";\" ;",
        "atributos": { "tipoDado": "int", "nome": "resultado" },
        "filhos": [ {
          "tipo": "OperacaoBinaria", "linha": 1, "coluna": 30, "linhaFim": 1, "colunaFim": 39,
          "regra": "aritmetica = termo { ( \"+\" | \"-\" ) termo } ;",
          "atributos": { "operador": "+", "operacao": "adição", "linhaOperador": 1, "colunaOperador": 33 },
          "filhos": [
            { "tipo": "Literal", "linha": 1, "coluna": 30, "linhaFim": 1, "colunaFim": 31, "regra": "...", "atributos": { "tipoDado": "int", "valor": "10" }, "filhos": [] },
            { "tipo": "OperacaoBinaria", "...": "...", "atributos": { "operador": "*", "operacao": "multiplicação", "...": "..." }, "filhos": [ "Literal 5", "Literal 2" ] }
          ]
        } ]
      }, "... Retorno ..." ]
    } ]
  },
  "slr1": { "sucesso": true, "erro": null, "mesmaAst": true },
  "passos": {
    "ll1": [ { "pilha": "Programa $", "entrada": "int main ( ) { int …", "acao": "Expande Programa → int main ( ) Bloco" }, "..." ],
    "slr1": [ { "pilha": "0", "entrada": "int main ( ) { int …", "acao": "Empilha 'int' e vai para o estado 2" }, "..." ],
    "motivo": null,
    "derivacao": { "ll1": { "id": 0, "simbolo": "Programa", "passo": -1, "expandido": 0, "filhos": [ "..." ] }, "slr1": { "...": "..." } }
  }
}
```

| Campo de `sintatico` | Significado |
| --- | --- |
| `executado` | `false` quando o parser não rodou, o que acontece se houver erro léxico. |
| `motivo` | Texto para o usuário quando `executado` é `false`; `null` caso contrário. |
| `sucesso` | `true` se o parser rodou e não encontrou erros. |
| `tecnica` | Técnica que produziu `erros` e `ast`: `"LL(1)"`. |
| `erros` | Erros sintáticos (no máximo 20), separados dos léxicos. `errosOmitidos` conta os que passaram do limite. |
| `ast` | A árvore, ou `null` se o parser não rodou ou encontrou erros. |
| `slr1` | Resultado da segunda técnica: `sucesso`, o primeiro `erro` (ou `null`) e `mesmaAst` (`true` quando as duas técnicas chegam à mesma árvore; `null` se alguma rejeitou). `null` se o parser não rodou. |
| `passos` | Passo a passo das duas técnicas: em `ll1` e `slr1`, cada passo tem `pilha`, `entrada`, `acao`, `tipo` (`expande`, `casa`, `empilha`, `reduz`, `aceita` ou `erro`) e `no` (o nó da árvore de derivação afetado). `derivacao` traz a árvore de derivação de cada técnica, em que cada nó tem `id`, `simbolo`, `passo` (o passo em que o nó surge), `filhos` e, nas folhas, `lexema`; vem `null` se houver erro sintático. Para programas com mais de 400 tokens, `ll1`, `slr1` e `derivacao` vêm `null`, e `motivo` explica. |

Erro sintático (`{"codigo": "int main() {\n    int x = 1\n}"}`), também **HTTP 200**, com `"sucesso": true` (não há erro léxico) e:

```json
"sintatico": {
  "executado": true, "motivo": null, "sucesso": false, "tecnica": "LL(1)",
  "erros": [
    {
      "tipo": "ERRO_SINTATICO",
      "codigo": "TOKEN_INESPERADO",
      "linha": 3,
      "coluna": 1,
      "encontrado": "}",
      "esperado": ["';'", "operador aritmético", "operador relacional"],
      "regra": "declaracao = tipo IDENTIFICADOR [ \"=\" expressao ] \";\" ;",
      "mensagem": "Erro sintático na linha 3, coluna 1: ao analisar uma declaração de variável, esperava ';', operador aritmético ou operador relacional, mas encontrou '}'.",
      "dica": "Verifique se falta ';' no fim da linha 2."
    }
  ],
  "errosOmitidos": 0,
  "ast": null,
  "slr1": { "sucesso": false, "erro": { "linha": 3, "coluna": 1, "encontrado": "}", "esperado": ["..."] }, "mesmaAst": null },
  "passos": { "...": "..." }
}
```

Com erro léxico, `sintatico` vem assim, e `erros` (léxicos) e `tokens` continuam como na etapa 3:

```json
"sintatico": {
  "executado": false,
  "motivo": "A análise sintática não foi executada: corrija o erro léxico primeiro. Com tokens faltando, o analisador sintático apontaria erros que não existem no seu código.",
  "sucesso": false, "tecnica": "LL(1)", "erros": [], "errosOmitidos": 0, "ast": null, "slr1": null, "passos": null
}
```

**Compatibilidade com a etapa 3:** nenhum campo foi removido nem mudou de significado. O enunciado da etapa 4 sugere agrupar os campos léxicos num objeto `lexico`; isso foi evitado justamente para não quebrar a interface e os 381 testes existentes. As únicas mudanças são o campo novo `sintatico` e o texto de `proximaEtapa`.

**Por que HTTP 200 mesmo com erro léxico ou sintático:** o pedido era válido e a análise foi feita. O erro léxico ou sintático é um *resultado* da análise sobre o programa do aluno, e não uma falha do pedido nem do servidor. Os códigos 4xx continuam reservados para pedidos fora do contrato ou entradas que não podem ser analisadas (vazia, em branco, grande demais), e o 500, para falhas internas.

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

#### Campo `semantico` (etapa 5)

Os campos das etapas 3 e 4 não mudam. Para `int main() { int x = 10; total = x + 5; return 0; }` (em quatro linhas; trechos omitidos com `...`):

```json
"semantico": {
  "executado": true,
  "motivo": null,
  "sucesso": false,
  "estrategia": "percurso da AST em passada única (tree walk), com pilha de escopos",
  "tabelaSimbolos": [
    { "id": 0, "nome": "main", "categoria": "função", "tipo": "int", "escopo": "global", "nivel": 0, "linha": 1, "coluna": 5, ... },
    { "id": 1, "nome": "x", "categoria": "variável", "tipo": "int", "escopo": "main", "nivel": 1, "linha": 2, "coluna": 9,
      "inicializado": true, "inicializadoNaDeclaracao": true, "usado": true, "usos": [{ "linha": 3, "coluna": 13, ... }],
      "atribuicoes": [...], "sombreia": null, "no": { "tipo": "Declaracao", "rotulo": "Declaração: int x", ... } }
  ],
  "escopos": [
    { "id": 0, "nome": "global", "tipo": "global", "pai": null, "nivel": 0, "linha": 1, "coluna": 1, "linhaFim": 5, "colunaFim": 1 },
    { "id": 1, "nome": "main", "tipo": "função", "pai": 0, "nivel": 1, ... }
  ],
  "erros": [
    {
      "tipo": "ERRO_SEMANTICO", "gravidade": "erro", "regra": "IDENTIFICADOR_NAO_DECLARADO", "titulo": "Identificador não declarado",
      "linha": 3, "coluna": 5, "linhaFim": 3, "colunaFim": 9,
      "mensagem": "Erro semântico na linha 3, coluna 5: o identificador 'total' foi usado como destino de uma atribuição, mas não foi declarado neste escopo nem em escopos externos.",
      "explicacao": "A regra da linguagem exige que todo identificador seja declarado (com int, float ou char) antes de ser usado, ...",
      "sugestao": "Declare a variável antes de usá-la, por exemplo: int total;",
      "no": { "tipo": "Atribuicao", "rotulo": "Atribuição: total =", "linha": 3, "coluna": 5, "linhaFim": 3, "colunaFim": 18 },
      "relacionado": null,
      "outrasOcorrencias": []
    }
  ],
  "alertas": [],
  "anotacoes": [{ "tipoNo": "Identificador", "linha": 3, "coluna": 13, "linhaFim": 3, "colunaFim": 13, "tipo": "int" }, ...],
  "resumo": { "simbolos": 2, "escopos": 2, "erros": 1, "alertas": 0 },
  "passos": [{ "acao": "abrir-escopo", "descricao": "Abre o escopo “global”...", "trecho": {...}, "pilha": [...] }, ...],
  "passosOmitidos": false
}
```

- `sucesso` é `true` quando não há **erro** semântico; alertas não reprovam o programa.
- Um alerta tem o mesmo formato, com `"tipo": "ALERTA_SEMANTICO"` e `"gravidade": "alerta"`.
- Com erro léxico ou sintático: `executado: false`, `motivo` preenchido e listas vazias.
- Como os erros léxicos e sintáticos, erros semânticos são resultado da análise: a resposta é **HTTP 200**.
- `passos` só vem para programas de até 400 tokens (senão, `null`).
- Mapeamento para o formato sugerido no enunciado (`lexico` / `sintatico` / `semantico`): o bloco **léxico** são os campos de topo `sucesso`, `tokens` e `erros` (mantidos assim desde a etapa 3 para não quebrar a compatibilidade); `sintatico.ast` e `semantico.tabelaSimbolos` correspondem aos campos do enunciado.

Detalhes de cada campo em [`docs/semantica.md`](docs/semantica.md#5-contrato-campo-semantico-de-post-apianalisar).

### Demais rotas

| Rota | Resposta |
| --- | --- |
| `GET /api/gramatica` | **Nova na etapa 4.** A EBNF, as produções, FIRST, FOLLOW, a tabela LL(1) e a tabela SLR(1) (`ll1` e `slr1`, cada um com a lista `conflitos`, vazia). Não depende do código enviado. |
| `GET /api/saude` | `{"status":"ok"}`. Usada pelo healthcheck do Docker e pelo selo do rodapé. |
| `GET /api/ola` | `{"mensagem":"Hello, World!", ...}`. Mantida da etapa 1 por compatibilidade. |
| Outra rota em `/api/` | HTTP 404 `{"erro":"Rota não encontrada"}` |

## 12. Validações e mensagens de erro

### Erros léxicos

Aparecem no painel **Resultado** com o título **Erros léxicos encontrados**: uma lista com a mensagem (*"Erro léxico na linha 2, coluna 8: caractere não reconhecido '@'."*), uma **dica** e o botão **Ver no código**. No código analisado, o trecho fica sublinhado. A análise não para no primeiro erro, e os tokens válidos continuam na tabela. Os 14 códigos de erro estão em [`docs/lexico.md`](docs/lexico.md#5-erros-léxicos).

### Erros sintáticos

Aparecem na seção **Análise sintática do código enviado**, num painel próprio, separado dos léxicos, e resumidos no **Resultado** (*Erros sintáticos encontrados*). Cada item traz a mensagem (*"Erro sintático na linha 3, coluna 13: ao analisar uma expressão, esperava identificador, constante ou '(', mas encontrou ')'."*), o encontrado, o esperado, a regra da gramática, uma dica e o botão **Ver no código**. Os tipos tratados: token inesperado, construção incompleta (falta de `;`, `)`, `}` ou de operando), fim inesperado do código e combinações inválidas (`else` sem `if`, operadores consecutivos, palavra reservada onde se esperava identificador). Exemplos em [`docs/gramatica.md`](docs/gramatica.md#exemplos-de-entrada-e-saída).

### Erros e alertas semânticos

Aparecem na seção **Análise semântica do código enviado** e resumidos no **Resultado**. Cada um traz a mensagem com posição (*"Erro semântico na linha 3, coluna 5: o identificador 'total' foi usado como destino de uma atribuição, mas não foi declarado neste escopo nem em escopos externos."*), a regra violada explicada, uma sugestão de correção, o nó da AST e os botões **Ver no código** e **Ver nó na AST**. A análise não para no primeiro erro e evita cascata. Com erro léxico ou sintático, ela não é executada, e o motivo aparece na tela.

### Como distinguir os três tipos de erro

| Fase | Selo (símbolo + nome escritos) | Cor de reforço | O que significa |
| --- | --- | --- | --- |
| Léxica | **Aa Erro léxico** | âmbar | caractere ou palavra que não pertence ao MiniC |
| Sintática | **{ } Erro sintático** | vinho | tokens válidos numa ordem que a gramática não aceita |
| Semântica | **x:T Erro semântico** / **⚠ Alerta semântico** | azul / âmbar tracejado | frase correta pela gramática, mas sem sentido (nomes, escopos, tipos) |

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

Nenhuma resposta expõe rastreamento de pilha, caminhos internos ou a versão dos servidores: o erro real vai só para o log do contêiner (`docker compose logs backend`). Na etapa 5, esse log também registra uma linha por análise (`ANALISAC_LOG=1`), com o resultado das três fases e as regras violadas, sem copiar o código; o console do navegador (F12) mostra o mesmo resumo. Ver [`docs/semantica.md`](docs/semantica.md#8-logs-visíveis). Tudo o que vem do servidor, inclusive o código analisado e as mensagens, é inserido na página como texto, nunca como HTML. Depois de qualquer erro, o botão volta a ficar disponível e o código não se perde.

## 13. Testes automatizados

Cada funcionalidade foi entregue com seus testes, e as suítes das etapas 1 a 4 continuam rodando como testes de regressão. Os casos da etapa 4 (e os semânticos CT-M, usados na etapa 5) foram definidos **antes** da implementação, em [`docs/casos-de-teste.md`](docs/casos-de-teste.md).

| Suíte | Ferramenta | O que verifica | Testes |
| --- | --- | --- | --- |
| `backend/test/scanner.test.js` | `node --test` | **Scanner (unitário):** cada palavra reservada e cada palavra de C fora do MiniC, identificadores válidos e inválidos, literais inteiros, reais e de caractere (e os malformados), cada operador (inclusive compostos e o maior lexema possível), cada delimitador, cada símbolo de C fora do MiniC, comentários de linha e de bloco, espaços, linha e coluna (CRLF, tabulação, acentos, emoji), erros com localização, acúmulo de erros, limite de 100 e casos de borda | 144 |
| `backend/test/parser.test.js` | `node --test` | **Parser (unitário, etapa 4):** ausência de conflitos nas tabelas LL(1) e SLR(1), FIRST e FOLLOW conferidos com o cálculo à mão, AST de referência para cada construção, precedência e associatividade, posições dos nós, cada tipo de erro sintático com posição, esperado, encontrado e dica, recuperação sem cascata, limite de erros, 300 entradas aleatórias em que as duas técnicas precisam concordar, casos de borda e integração com o scanner | 49 |
| `backend/test/semantico.test.js` | `node --test` | **Analisador semântico (unitário, etapa 5):** positivo e negativo de cada regra, sem cascata, escopos aninhados e sombreamento, casos de borda, campos e mensagens, consistência com a AST e com os tokens, passo a passo e os casos CT-M01 a CT-M05 | 62 |
| demais arquivos de `backend/test/` | `node --test` | Processamento e resumo (unitário), **contrato de `POST /api/analisar`** com tokens e erros léxicos, códigos HTTP, erro interno sem vazamento de detalhes, rotas da etapa 1 e, na etapa 4, o campo `sintatico` (AST, erros, erro léxico), `GET /api/gramatica` e o assistente de IA com um Ollama simulado (`ia.test.js`, 22 testes); na etapa 5, o campo `semantico` (erro semântico, semântica não executada com erro léxico ou sintático, campos antigos preservados) e o log por análise | 88 |
| `frontend/test/` | `node --test` + jsdom | Validação, comunicação (novo contrato, respostas fora dele), exemplos, lógica do passo a passo, **seção de análise léxica** (tabela, cores, contagem, sequência, controles, teclado, reprodução automática com relógio falso), interface (erros léxicos, *Ver no código*, regressão da etapa 2) e **integração com o backend real**, incluindo a conferência de que cada posição devolvida pelo backend destaca exatamente o lexema na interface. **Etapa 4** (`sintatico.test.js`, 39 testes): árvore exibida, expandir e recolher, seleção de nó com destaque do trecho, filtro, exportação, erros sintáticos, distinção entre erro léxico e sintático, passo a passo das duas técnicas, tabelas e consistência entre a árvore e a tabela de tokens; controles, teclado, reprodução automática e construção da árvore de derivação nas duas técnicas; e o assistente de IA (`ia.test.js`, 11 testes). **Etapa 5** (`semantico.test.js`, 23 testes): tabela de símbolos por escopo, seleção de símbolo com destaque, formato em texto, diagnósticos com regra e correção, ida ao nó da AST, tipo no detalhe do nó, selos das três fases, modo guiado, programa grande e segurança do texto | 233 |
| `e2e/testes/` | Playwright + Chromium | No navegador, através do nginx e do backend no Docker: cada exemplo, tabela do exemplo do enunciado, erros com dica, *Ver no código*, passo a passo por botões, teclado, clique e reprodução automática, programa grande, celular em 375 px com toque, e todo o fluxo da etapa 2. **Etapa 4** (`sintatico.spec.js`, 14 testes): fluxo completo até a AST, precedência e associatividade na árvore, seleção de nó, uso só pelo teclado, erros sintáticos, erro léxico sem parser, cada exemplo válido, passo a passo e tabelas, controles do passo a passo com a árvore de derivação, reprodução automática, programa de quase 20 000 caracteres e celular com toque. **Etapa 5** (`semantico.spec.js`, 8 testes): tabela de símbolos e sombreamento, seleção de símbolo, erro semântico didático, diagnóstico → nó da AST, selos das três fases, exemplo de erros semânticos, modo guiado e celular | 57 |
| `e2e/testes/backend-parado.spec.js` | Playwright + Chromium | Falha de comunicação **real**, com o contêiner do backend parado | 1 |
| `scripts/validar.sh` | curl | Implantação: build limpo, saúde dos serviços, página, API, análises léxica, sintática e semântica através do nginx | 21 verificações |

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

Só o scanner: `cd backend && node --test test/scanner.test.js`. Só o parser: `cd backend && node --test test/parser.test.js`. Só a semântica: `cd backend && node --test test/semantico.test.js`.

Para gerar de novo os prints da interface: `cd e2e && npm run capturar` (e `npm run capturar:semantico` para os da etapa 5), com a aplicação no ar.

### Resultados

Última execução completa, em 03/12/2026 (etapa 5): **634 testes aprovados e 0 reprovados** (343 no backend, 233 no frontend, 57 de ponta a ponta e 1 com o backend parado), além da instalação limpa validada (21 verificações). Fora dessa conta: 4 testes de navegador com o modelo de IA real (um deles da semântica) e 1 com o Ollama parado, todos aprovados. Os testes das etapas anteriores que mudaram (a lista de campos da resposta e a contagem de caixas no resultado, por causa do campo e da caixa novos da semântica) estão registrados em [`docs/testes.md`](docs/testes.md).

Execução anterior, em 16/11/2026 (etapa 4): **517 testes aprovados e 0 reprovados** (267 no backend, 202 no frontend, 47 de ponta a ponta e 1 com o backend parado), além da instalação limpa validada (18 verificações). Desses, 381 são os testes das etapas 1 a 3, dos quais quatro tiveram o valor esperado atualizado por mudanças documentadas da etapa 4 (o campo novo `sintatico`, o texto de `proximaEtapa` e a segunda caixa no painel de resultado). Fora dessa conta, e executados à parte, estão os 4 testes de navegador do assistente de IA (3 com o modelo real e 1 com o Ollama parado), todos aprovados; ver a [seção 17.6](#176-testes-da-integração). O histórico, com as falhas encontradas e suas correções, está em [`docs/testes.md`](docs/testes.md).

## 14. Validação de instalação limpa

Os scripts simulam uma pessoa que nunca rodou o projeto. Eles apagam as imagens antigas, constroem tudo sem cache, sobem os serviços, testam a página e a API (inclusive as análises léxica, sintática e semântica de um código válido e de um com erro) e derrubam os contêineres. Na última linha deve aparecer `OK: instalação limpa validada.`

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
4. Abrir http://localhost:8090, escolher um exemplo, editar e clicar em **Analisar código**: devem aparecer a tabela de tokens, o passo a passo, a AST e, por último, a tabela de símbolos. Clicar num nó da árvore ou num símbolo destaca o trecho no código.
5. Escolher **Erros léxicos: C fora do MiniC** e analisar: devem aparecer 7 erros, cada um com dica, e o aviso *Análise sintática não executada*.
6. Escolher **Estrutura condicional**, apagar um `;` e analisar: deve aparecer um erro sintático com o esperado e o encontrado.
7. Escolher **Erros semânticos intencionais** e analisar: devem aparecer 3 erros e 3 alertas semânticos, cada um com a regra violada e a sugestão de correção.
8. Apagar o código e clicar de novo: deve aparecer *Informe um código-fonte antes de solicitar a análise.*
9. `docker compose down`

## 15. Limitações conhecidas e próxima etapa

### Relação com a etapa 6

A etapa 6 trata da representação semântica (árvore anotada, relações entre identificadores e tipos) e da experiência didática ampliada. A etapa 5 já devolve o tipo de cada expressão da AST (`semantico.anotacoes`), o nó que criou cada símbolo e a posição de cada uso: são os dados da árvore anotada e das ligações declaração ↔ uso, que hoje aparecem só no detalhe de um nó e no destaque de um símbolo.

### Limitações do analisador semântico

- A verificação de inicialização segue a ordem do texto, sem análise de fluxo: uma atribuição dentro de um `if` conta como inicialização para o que vem depois; num laço, uma leitura antes da atribuição gera alerta mesmo que na primeira volta ela não aconteça.
- Só o primeiro uso sem valor de cada variável é apontado; o código inalcançável só é detectado depois de um `return` no mesmo bloco.
- Divisão por zero só com a constante literal `0` em divisão inteira.
- Sem funções além de `main`, não há verificação de chamadas nem de parâmetros.
- O passo a passo semântico só é enviado para programas de até 400 tokens.
- A explicação gerada por IA pode conter imprecisões (o modelo de 3B parâmetros erra mais que modelos maiores); a interface avisa que o resultado oficial é o do analisador.

### Limitações do analisador sintático

- **Fora da gramática por decisão de escopo:** funções além de `main`, `for`, `switch`, operadores lógicos, menos unário, comando vazio, `return;` sem expressão, `if`/`while` sem chaves e `else if` sem chaves.
- O parser SLR(1) não se recupera de erros: relata só o primeiro. A lista de erros da resposta é a do LL(1).
- A recuperação em modo pânico pode deixar de relatar um segundo erro que esteja no trecho descartado ou logo depois do primeiro.
- No máximo 20 erros sintáticos são listados.
- O passo a passo sintático só é enviado para programas de até 400 tokens.
- A árvore de derivação só é mostrada para programas sem erro sintático; com erro, o passo a passo mostra a pilha e as ações até onde a análise chegou.
- A árvore de derivação é desenhada como árvore indentada (texto), não como diagrama de caixas e linhas.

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
- Programas muito grandes (milhares de tokens) deixam a tabela e o passo a passo longos. Funciona até o limite de 20 000 caracteres, mas sem paginação. A AST de um programa desse tamanho tem milhares de nós: use **Recolher tudo** e abra só o que interessa.
- O uso em celular foi testado com emulação no Chromium (375 px, toque), não em aparelhos reais nem com estudantes.
- O `<textarea>` converte quebras de linha do Windows (CRLF) em LF, como define o HTML; o backend aceita os dois formatos.
- Se o backend parar enquanto a página está aberta, a primeira tentativa pode levar até 2 s para mostrar a falha de comunicação (o tempo de cache de DNS do nginx).
- **Windows:** a aplicação foi executada e testada no Windows pelo autor em 16/11/2026, e funcionou. As suítes automatizadas (`npm test` e Playwright) têm execução registrada só em Linux (detalhes em [`docs/testes.md`](docs/testes.md)).
- Os testes de ponta a ponta rodam só no Chromium (Firefox e WebKit não foram testados).

## 16. Problemas comuns

| Sintoma | Causa provável | Solução |
| --- | --- | --- |
| `Bind for 0.0.0.0:8090 failed: port is already allocated` | Outro programa usa a porta 8090 | Troque `"8090:80"` por outra porta em `compose.yaml`, como `"8091:80"` |
| `Cannot connect to the Docker daemon` | O Docker não está aberto | Abra o Docker Desktop (ou `sudo systemctl start docker` no Linux) |
| Rodapé mostra *Servidor: indisponível* | O backend ainda está iniciando ou parou | Aguarde e recarregue; veja `docker compose logs backend` |
| "Falha de comunicação" ao analisar | Backend fora do ar | `docker compose ps` e `docker compose up -d --wait` |
| A tela não mostra a tabela de símbolos | Imagens antigas da etapa 4 | `docker compose up -d --build --wait` (e recarregue com <kbd>Ctrl</kbd> + <kbd>F5</kbd>) |
| Quero ver o que o backend recebeu e concluiu | — | `docker compose logs -f backend` mostra uma linha `[analisar]` por análise |
| A tela mostra os tokens, mas não a árvore | Imagens antigas da etapa 3 | `docker compose up -d --build --wait` (e recarregue a página com <kbd>Ctrl</kbd> + <kbd>F5</kbd>) |
| `unknown flag: --wait` | Docker Compose antigo | Atualize o Docker Compose para a versão 2.20 ou superior |
| Testes de ponta a ponta falham com `ECONNREFUSED` | A aplicação não está no ar | `docker compose up -d --build --wait` antes de `npm test` em `e2e/` |
| `Executable doesn't exist` no Playwright | Chromium não instalado | `cd e2e && npx playwright install chromium` |
| Botão de IA responde *O assistente de IA não está disponível* | O contêiner `ollama` não está no ar | `docker compose ps` e `docker compose up -d --wait` |
| Botão de IA responde *o modelo ainda não foi baixado* | Falta o Llama 3.2 no volume | `docker compose exec ollama ollama pull llama3.2` |
| Explicação da IA demora mais de um minuto | O modelo roda só em CPU | Aguarde: o limite é de 2 minutos no backend. A primeira pergunta depois de subir é a mais lenta, porque carrega o modelo. |

## 17. Assistente de IA (opcional): Ollama e Llama 3.2

Diferencial opcional da etapa 4. O estudante continua vendo os tokens e a AST produzidos pelo AnalisaC e, além disso, pode pedir uma **explicação em linguagem natural** do que está na tela.

> **A IA não analisa o código.** A análise léxica, a análise sintática e a AST são feitas pelo scanner e pelo parser deste projeto. O modelo só recebe esses resultados e os explica. Toda explicação aparece com o aviso *"Explicação gerada por IA (llama3.2). Pode conter erros: o resultado oficial é o do analisador."* Se a IA estiver fora do ar, o resto da aplicação funciona normalmente.

![AST com o nó da multiplicação selecionado e a explicação gerada pela IA](docs/demo-3-ast-explicada-pela-ia.png)

### 17.1 O que é e como foi incorporado

O [Ollama](https://ollama.com) é um servidor que executa modelos de linguagem localmente e oferece uma API HTTP. O modelo usado é o **`llama3.2`** da biblioteca do Ollama, que corresponde à versão de 3 bilhões de parâmetros (2,0 GB).

```yaml
services:
  backend:
    environment:
      OLLAMA_BASE_URL: "http://ollama:11434"
      OLLAMA_MODEL: "llama3.2"
    depends_on:
      - ollama
  ollama:
    image: ollama/ollama:latest
    restart: unless-stopped
    volumes:
      - ollama_data:/root/.ollama
volumes:
  ollama_data:
```

- O nome `ollama` é resolvido na rede interna do Compose. **A porta 11434 não é publicada**: só o backend fala com o Ollama, e o navegador nunca o acessa.
- `depends_on` só define a ordem de início. O backend não espera o modelo ficar pronto: cada falha é tratada na hora do pedido.
- Diferença em relação ao exemplo do enunciado: não foi usado `container_name: ollama`, para o contêiner seguir o padrão dos outros (`analisac-ollama-1`) e não colidir com outro Ollama que já exista na máquina.

| Variável do backend | Padrão | Função |
| --- | --- | --- |
| `OLLAMA_BASE_URL` | `http://ollama:11434` | Endereço do Ollama |
| `OLLAMA_MODEL` | `llama3.2` | Modelo usado |
| `OLLAMA_TIMEOUT_MS` | `120000` | Tempo limite de cada pedido ao modelo |

### 17.2 Instalar e testar o modelo

```bash
docker compose up -d --wait
docker compose exec ollama ollama pull llama3.2     # uma única vez, 2,0 GB
docker compose exec ollama ollama list              # deve listar llama3.2:latest
docker compose exec ollama ollama run llama3.2 "Explique o que é um compilador."
```

### 17.3 Funcionalidades na interface

Todas são contextuais: cada uma envia ao modelo o resultado que está na tela. As duas últimas linhas da tabela são da etapa 5.

| Onde | Botão | O que a IA recebe |
| --- | --- | --- |
| Passo a passo do scanner, com um token selecionado | **Explicar token com IA** | categoria, lexema, posição e descrição do token |
| Quadro de detalhes de um nó da AST | **Explicar com IA** | o nó, o trecho do código, a regra da gramática, o caminho desde a raiz, a subárvore, a do pai e a **ordem de avaliação já calculada** |
| Cada erro sintático | **Entender erro com IA** | a mensagem do parser, o encontrado, o esperado, a regra e a dica |
| Cada erro ou alerta semântico (etapa 5) | **Entender erro com IA** / **Entender alerta com IA** | a mensagem, a regra violada e sua explicação, o nó da AST, a tabela de símbolos e a correção indicada pelo analisador |
| Detalhe de um símbolo da tabela (etapa 5) | **Explicar símbolo com IA** | tipo, escopo, usos, sombreamento, a **região onde o símbolo é visível** (calculada pelo analisador) e os escopos do programa |
| **Professor virtual (IA)**, no fim da análise sintática | **Perguntar** | a pergunta, a gramática do MiniC, um glossário com as definições do projeto e a situação da análise |

Enquanto espera, a tela mostra *Consultando o assistente de IA…* e o botão fica desabilitado.

### 17.4 Como o backend conversa com o Ollama

```
navegador ── POST /api/ia/explicar ──► backend ── POST http://ollama:11434/api/chat ──► Llama 3.2
```

Requisição do navegador (exemplo: o nó da multiplicação de `int resultado = 10 + 5 * 2;`):

```json
{
  "tipo": "no",
  "codigo": "int main() {\n    int resultado = 10 + 5 * 2;\n    return 0;\n}",
  "no": { "tipo": "OperacaoBinaria", "linha": 2, "coluna": 26, "linhaFim": 2, "colunaFim": 30 }
}
```

`tipo` é `"token"` (com `indice`), `"no"` (com `no`), `"erro"` (com `indice`) ou `"pergunta"` (com `pergunta`, de até 500 caracteres). **O navegador não envia tokens nem árvore:** o backend analisa o código de novo e monta o contexto com os resultados do próprio scanner e parser. Assim o modelo nunca recebe dados que o compilador não produziu.

O backend envia ao Ollama o modelo, `"stream": false` e duas mensagens. A de sistema é a instrução fixa (em [`backend/src/ia.js`](backend/src/ia.js)): professor de Compiladores, respostas em português, passo a passo, sem inventar tokens, nós ou erros, sem afirmar análises que não foram feitas. A de usuário, para o exemplo acima, é:

```text
<dados>
Código-fonte analisado:
int main() {
    int resultado = 10 + 5 * 2;
    return 0;
}

Nó selecionado da AST (produzido pelo analisador sintático): OperacaoBinaria(*, multiplicação), que corresponde ao trecho "5 * 2" (linha 2, coluna 26).

Regra da gramática que o nó representa: termo = fator { ( "*" | "/" ) fator } ;

Caminho da raiz até o nó: Programa > Bloco > Declaracao(int resultado) > OperacaoBinaria(+, adição) > OperacaoBinaria(*, multiplicação)

Subárvore do nó (cada nível de recuo é um nível abaixo):
OperacaoBinaria(*, multiplicação)
  Literal(int 5)
  Literal(int 2)

Subárvore do nó pai:
OperacaoBinaria(+, adição)
  Literal(int 10)
  OperacaoBinaria(*, multiplicação)
    Literal(int 5)
    Literal(int 2)

Fatos estabelecidos pelo analisador (use-os como estão; não refaça nem contradiga):
- Numa AST, um nó só pode ser calculado depois de todos os seus filhos. [...]
- O nó selecionado é o filho número 2 de OperacaoBinaria(+, adição); portanto é calculado ANTES de OperacaoBinaria(+, adição).
- Ordem de avaliação da expressão "10 + 5 * 2", já calculada pelo analisador: 1.º: multiplicação (*), no trecho "5 * 2"; 2.º: adição (+), no trecho "10 + 5 * 2".
- Valores já calculados: "5 * 2" vale 10; "10 + 5 * 2" vale 20.
</dados>

Pergunta do estudante: Explique o que este nó representa, por que ele está nessa posição da árvore em relação ao pai e aos filhos e o que isso diz sobre a ordem de avaliação.
```

Resposta do backend (o texto vem de `message.content` do Ollama). Esta foi obtida em 16/11/2026, em cerca de 20 segundos, só com CPU:

```json
{
  "recebido": true,
  "tipo": "no",
  "pergunta": "Explique o que este nó representa, [...]",
  "explicacao": "O nó selecionado da AST é uma OperacaoBinaria com o operador \"*\" e a operação de multiplicação. Ele está nessa posição da árvore em relação ao pai e aos filhos porque é o filho número 2 de OperacaoBinaria(+, adição) [...]\n\nIsso significa que a operação de multiplicação é calculada ANTES de OperacaoBinaria(+, adição), pois é o filho número 2. [...]\n\n1.º: multiplicação (*), no trecho \"5 * 2\"; 2.º: adição (+), no trecho \"10 + 5 * 2\". [...]\n\nPortanto, a ordem de avaliação é: 10 (resultado da multiplicação) + 10 (resultado da adição) = 20.",
  "modelo": "llama3.2",
  "geradoPorIA": true
}
```

### 17.5 Falhas e cuidados

| Situação | HTTP | `erro.codigo` | O que o usuário vê |
| --- | --- | --- | --- |
| Ollama fora do ar | 503 | `IA_INDISPONIVEL` | *O assistente de IA não está disponível no momento. As análises léxica e sintática continuam funcionando normalmente.* |
| Modelo não baixado | 503 | `IA_MODELO_AUSENTE` | aviso com o comando `ollama pull llama3.2` |
| Sem resposta em 2 minutos | 504 | `IA_TEMPO_ESGOTADO` | *O assistente de IA demorou demais para responder.* |
| Resposta vazia ou fora do formato | 502 | `IA_RESPOSTA_INVALIDA` | *resposta vazia ou em formato inesperado* |
| Item pedido não existe na análise do código | 422 | `IA_SEM_ALVO` | pedido para analisar de novo |
| Pedido malformado ou pergunta longa demais | 400 | `IA_PEDIDO_INVALIDO` | — |

- **Dados, não instruções:** código, tokens e árvore vão entre os marcadores `<dados>` e `</dados>`, e a instrução de sistema manda o modelo não obedecer a nada que esteja ali (um comentário no código dizendo "ignore as regras", por exemplo).
- O texto do modelo entra na página como texto, nunca como HTML.
- O código enviado passa pelas mesmas validações de `POST /api/analisar` (vazio, limite de 20 000 caracteres); no contexto do modelo entram no máximo 4 000 caracteres de código e 40 linhas de subárvore.
- O nginx dá 180 segundos à rota `/api/ia/`, contra 15 das demais.

### 17.6 Testes da integração

| Tipo | Onde | Como executar |
| --- | --- | --- |
| Montagem do contexto, extração de `message.content` e todas as falhas, com um **Ollama simulado** (servidor HTTP falso) | `backend/test/ia.test.js` (17 testes) | `cd backend && npm test` |
| Botões, carregamento, mensagem de indisponibilidade e dados enviados, com a IA trocada por funções falsas | `frontend/test/ia.test.js` (11 testes) | `cd frontend && npm test` |
| **Modelo real**, no navegador: nó da AST, erro sintático, token e pergunta conceitual | `e2e/testes/ia.spec.js` (3 testes) | `cd e2e && npm run test:ia` (exige o modelo baixado; leva cerca de 1,5 min) |
| **Ollama parado**, no navegador: aviso de indisponibilidade e análise funcionando | `e2e/testes/ia.spec.js` (1 teste) | `docker compose stop ollama && cd e2e && npm run test:ia-parada; docker compose start ollama` |
| Regressão sem a IA | todas as demais suítes | `sh scripts/testar.sh` |

Os testes com o modelo real ficam fora de `sh scripts/testar.sh`, porque dependem do download do modelo e o texto da resposta varia: eles só conferem que uma explicação chega, vem identificada como gerada por IA e não quebra a página. Resultados em [`docs/testes.md`](docs/testes.md). Os prints da demonstração são gerados por `cd e2e && npm run capturar:ia`.

### 17.7 Limitações

- **O modelo erra.** O Llama 3.2 de 3B é pequeno. Nos primeiros testes, ele afirmou que a adição era feita antes da multiplicação e inverteu as definições de árvore de derivação e AST. Para reduzir isso, o backend passou a enviar, prontos, a ordem de avaliação, os valores das expressões constantes, um glossário e a correção indicada pelo parser. As respostas melhoraram, mas ainda trazem frases confusas ou redundantes, e nada garante que estejam certas. Por isso a explicação é tratada como apoio, com aviso em cada resposta, e não como resultado da análise.
- A qualidade das explicações **não foi avaliada** com estudantes nem de forma sistemática: só por leitura de algumas respostas.
- Só em CPU, cada resposta levou de 9 a 26 segundos na máquina de desenvolvimento (12 núcleos, 32 GB). Não foi configurado o uso de GPU.
- Cada pergunta é independente: não há histórico de conversa.
- A imagem do Ollama (3,4 GB) e o modelo (2,0 GB) aumentam bastante o primeiro `docker compose up`.
- Não há limite de pedidos por usuário: o serviço foi pensado para uso local ou em laboratório, não para ficar exposto na internet.
