# Gramática do MiniC, analisador sintático e AST

Este documento descreve a etapa 4 do AnalisaC: a gramática do MiniC, como o analisador sintático (*parser*) foi construído, o formato da árvore sintática abstrata (AST) e o tratamento de erros sintáticos. A especificação léxica está em [`lexico.md`](lexico.md).

A mesma gramática pode ser vista na interface, no quadro **Gramática do MiniC, FIRST, FOLLOW e tabelas de análise**, e pela rota `GET /api/gramatica`.

## 1. Gramática formal (EBNF)

Notação: `=` define, `|` alternativa, `[ ]` opcional, `{ }` repetição (zero ou mais), `"..."` terminal escrito como no código. Nomes em MAIÚSCULAS são categorias de token do scanner.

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

- **Símbolo inicial:** `programa`.
- **Não terminais (16):** os nomes à esquerda de cada regra.
- **Terminais (28):** as 7 palavras reservadas, `main`, os 11 operadores, os 5 delimitadores e as 4 categorias `IDENTIFICADOR`, `LITERAL_INTEIRO`, `LITERAL_REAL` e `LITERAL_CARACTERE`.

### Correspondência entre terminais e tokens da etapa 3

| Terminal da gramática | Token do scanner (`tipo`) |
| --- | --- |
| `"int"`, `"float"`, `"char"`, `"if"`, `"else"`, `"while"`, `"return"` | `PALAVRA_RESERVADA`, pelo lexema |
| `IDENTIFICADOR` | `IDENTIFICADOR` |
| `"main"` | `IDENTIFICADOR` de lexema `main`, **só na posição do nome da função** (2.º token). Em qualquer outro lugar, `main` é um identificador comum. |
| `LITERAL_INTEIRO`, `LITERAL_REAL`, `LITERAL_CARACTERE` | tokens de mesmo nome |
| `"+" "-" "*" "/" "=" "==" "!=" "<" "<=" ">" ">="` | `OPERADOR`, pelo lexema |
| `"(" ")" "{" "}" ";"` | `DELIMITADOR`, pelo lexema |

**O scanner não precisou ser alterado**: todos os terminais já eram produzidos na etapa 3, e os testes léxicos continuam os mesmos. Comentários e espaços não chegam ao parser.

### Precedência e associatividade

A precedência vem da própria estrutura da gramática: quanto mais "fundo" a regra, maior a precedência.

| Nível | Operadores | Regra | Associatividade |
| --- | --- | --- | --- |
| 1 (menor) | `== != < <= > >=` | `expressao` | não associativos: no máximo um por expressão (`a < b < c` é erro) |
| 2 | `+ -` | `aritmetica` | à esquerda |
| 3 | `* /` | `termo` | à esquerda |
| 4 (maior) | parênteses, identificadores e literais | `fator` | — |

| Código | AST | O que demonstra |
| --- | --- | --- |
| `10 + 5 * 2` | `+(10, *(5, 2))` | `*` antes de `+` |
| `20 - 5 - 3` | `-(-(20, 5), 3)` | associatividade à esquerda |
| `(10 + 5) * 2` | `*(+(10, 5), 2)` | parênteses mudam a árvore e não viram nó |
| `a + 1 <= b * 2` | `<=(+(a, 1), *(b, 2))` | relacional acima das aritméticas |

### Construções suportadas e fora do escopo

**Suportadas:** função `int main()` única; declaração de `int`, `float` e `char`, com ou sem inicialização, em qualquer ponto de um bloco; atribuição; expressões aritméticas e relacionais; `if` e `if`/`else`; `while`; blocos aninhados (inclusive blocos soltos e vazios); `return expressao;`.

**Fora do escopo:** outras funções, parâmetros e chamadas; `for`, `do`/`while`, `switch`; operadores lógicos (`&&`, `||`, `!`), `%`, `++`, `--`, atribuições compostas; menos unário (`-x`); vetores, ponteiros, `struct`; strings; entrada e saída; pré-processador.

**C válido que o MiniC recusa, por decisão:**

| Código | Por quê |
| --- | --- |
| `if (x > 0) x = 1;` | O corpo de `if`, `else` e `while` precisa ser um bloco entre chaves. Isso elimina a ambiguidade do "else pendente" e mantém a gramática sem conflitos em LL(1) e em SLR(1). |
| `else if (...) { }` | Mesma regra: escreva `else { if (...) { } }`. |
| `;` (comando vazio), `return;` | Não há regra para eles. |
| `int x = 10;` fora de `main` | O programa é uma única função. |

Todo programa aceito pelo MiniC continua sendo um programa C válido.

## 2. Estratégia de análise sintática

O AnalisaC tem **dois analisadores dirigidos por tabela, escritos à mão em JavaScript**, sem gerador de parser e sem bibliotecas:

| Analisador | Arquivo | Papel |
| --- | --- | --- |
| **LL(1)**, descendente preditivo | `backend/src/parser.js` (`analisarLL`) | Analisador principal: decide se o programa é válido, relata os erros, recupera-se e produz a árvore que vira a AST. |
| **SLR(1)**, ascendente | `backend/src/parser.js` (`analisarSLR`) | Segunda técnica sobre os mesmos tokens. Mostra a análise ascendente e confere o resultado da primeira: as duas têm de concordar e chegar à mesma AST. Para no primeiro erro. |

As tabelas **não são escritas à mão**: `backend/src/tabelas.js` calcula FIRST, FOLLOW, a tabela LL(1), os itens LR(0) e a tabela SLR(1) a partir da gramática em BNF de `backend/src/gramatica.js`. A gramática aparece em duas formas equivalentes:

- **para LL(1)**, sem recursão à esquerda e fatorada: `Aritmetica → Termo Aritmetica'`, `Aritmetica' → + Termo Aritmetica' | - Termo Aritmetica' | ε` (45 produções, 21 não terminais);
- **para SLR(1)**, com recursão à esquerda: `Aritmetica → Aritmetica + Termo | Aritmetica - Termo | Termo` (40 produções mais a aumentada; o autômato tem 72 estados).

Testes automatizados garantem que nenhuma das duas tabelas tem conflito.

### Por que essa escolha

- **O objetivo do projeto é mostrar o algoritmo.** Um gerador (ANTLR, Bison) entregaria a árvore pronta e esconderia as tabelas e a pilha. Um descendente recursivo é fácil de ler, mas não tem tabela para exibir.
- **Duas técnicas sobre o mesmo programa** permitem comparar análise descendente e ascendente, que é conteúdo da disciplina.
- **Mensagens sob controle:** o parser sabe exatamente qual token encontrou e quais a tabela aceitaria.
- **Nenhuma dependência nova:** os Dockerfiles e o `compose.yaml` não mudaram.

**Limitações da escolha:** a gramática precisa existir em duas formas, mantidas em sincronia (um teste compara as ASTs); a tabela SLR(1) é grande demais para ser lida inteira na tela; SLR(1) é a mais fraca das técnicas LR, o que restringe extensões futuras da gramática.

**Feito à mão × gerado:** tudo foi escrito à mão. O que é *calculado* em tempo de execução, e não digitado, são os conjuntos e as tabelas.

### Fluxo

```
código → validação → scanner (etapa 3) → tokens
                                           │
                        há erro léxico? ── sim ──► parser NÃO é executado; a resposta traz
                                           │        os tokens, os erros léxicos e o motivo
                                          não
                                           ▼
                     parser LL(1) ──► árvore de derivação ──► AST   (ou erros sintáticos)
                     parser SLR(1) ─► árvore de derivação ──► AST   (conferência)
```

O fluxograma completo está em [`fluxograma.svg`](fluxograma.svg).

### Decisão sobre erros léxicos

**Se o scanner encontra algum erro, o parser não é executado.** Um erro léxico faz o scanner pular um trecho; a lista de tokens fica com um buraco, e o parser apontaria erros que não existem no código do aluno. Por exemplo, em `x = 10 @ 2;` os tokens seriam `x = 10 2 ;`, e o parser reclamaria de "`2` inesperado". Os erros léxicos continuam sendo apresentados normalmente, e a interface mostra *Análise sintática não executada*, com o motivo. Testes: CT-B08 e CT-L01 a CT-L08.

## 3. Árvore sintática abstrata (AST)

### Tokens, árvore de derivação e AST

São três representações do mesmo programa:

- **Sequência de tokens:** lista plana produzida pelo scanner.
- **Árvore de derivação (concreta):** registra cada regra da gramática aplicada e contém todos os tokens, inclusive `;`, `(` e `{`, além de não terminais auxiliares como `Aritmetica'`. É o que os analisadores LL(1) e SLR(1) constroem. A interface a exibe no **passo a passo**, com o título *Árvore de derivação em construção*, desenhada até o passo atual: de cima para baixo na LL(1) e de baixo para cima na SLR(1).
- **AST:** versão enxuta, construída a partir da árvore de derivação por `backend/src/ast.js`. Fica só a estrutura. É a árvore principal da interface, identificada como AST. As duas aparecem na mesma tela, e o texto da interface explica a diferença.

Para `int x = 5 + 3;`: os tokens são `int`, `x`, `=`, `5`, `+`, `3`, `;`; a AST é `Declaracao(int x) → OperacaoBinaria(+) → Literal(5), Literal(3)`.

As árvores de derivação das duas técnicas têm formas diferentes (a LL(1) tem as cadeias `Aritmetica'`; a SLR(1) é recursiva à esquerda), mas o conversor chega à **mesma AST**. O campo `sintatico.slr1.mesmaAst` da resposta registra essa conferência.

### Formato

Todo nó tem exatamente os mesmos campos:

```json
{
  "tipo": "Declaracao",
  "linha": 2, "coluna": 5, "linhaFim": 2, "colunaFim": 31,
  "regra": "declaracao = tipo IDENTIFICADOR [ \"=\" expressao ] \";\" ;",
  "atributos": { "tipoDado": "int", "nome": "resultado" },
  "filhos": [ ... ]
}
```

`linha`/`coluna` são as do primeiro caractere do primeiro token da construção, e `linhaFim`/`colunaFim`, as do último caractere do último token, no mesmo sistema de posições do scanner (a partir de 1). `regra` é a regra da EBNF que o nó representa.

| `tipo` | `atributos` | `filhos` |
| --- | --- | --- |
| `Programa` | — | 1: o `Bloco` de `main` |
| `Bloco` | — | 0 ou mais declarações e comandos, na ordem do código |
| `Declaracao` | `tipoDado` (`int`, `float`, `char`), `nome` | 0 ou 1: a expressão de inicialização |
| `Atribuicao` | `nome` | 1: a expressão |
| `Se` | `temSenao` | 2 ou 3: condição, bloco e, se houver, bloco do `else` |
| `Enquanto` | — | 2: condição e bloco |
| `Retorno` | — | 1: a expressão |
| `OperacaoBinaria` | `operador`, `operacao` (nome em português), `linhaOperador`, `colunaOperador` | 2: operando esquerdo e direito |
| `Identificador` | `nome` | nenhum |
| `Literal` | `tipoDado`, `valor` (o lexema) | nenhum |

Operações aritméticas e relacionais usam o mesmo tipo de nó, `OperacaoBinaria`, distinguidas por `operador`. Parênteses, chaves e ponto e vírgula não viram nós.

### Exemplo

`int resultado = 10 + 5 * 2;` dentro de `main`:

```
Programa
└── Bloco
    ├── Declaração: int resultado
    │   └── Operação: + (adição)
    │       ├── Literal int: 10
    │       └── Operação: * (multiplicação)
    │           ├── Literal int: 5
    │           └── Literal int: 2
    └── Retorno (return)
        └── Literal int: 0
```

A multiplicação aparece abaixo da adição: é calculada primeiro.

## 4. Erros sintáticos

### Formato

```json
{
  "tipo": "ERRO_SINTATICO",
  "codigo": "TOKEN_INESPERADO",
  "linha": 3, "coluna": 13,
  "encontrado": ")",
  "esperado": ["identificador", "constante", "'('"],
  "regra": "aritmetica = termo { ( \"+\" | \"-\" ) termo } ;",
  "mensagem": "Erro sintático na linha 3, coluna 13: ao analisar uma expressão, esperava identificador, constante ou '(', mas encontrou ')'.",
  "dica": "Falta um operando depois do operador '>'."
}
```

| `codigo` | Quando |
| --- | --- |
| `TOKEN_INESPERADO` | o token encontrado não é nenhum dos que a tabela aceita naquele ponto |
| `FIM_INESPERADO` | o código terminou no meio de uma construção; `encontrado` é `"fim do código"` |
| `CODIGO_APOS_O_FIM` | há tokens depois do `}` que fecha `main` |

A posição é a do **token encontrado**. Quando falta um `;`, esse token costuma estar na linha seguinte; a dica aponta a linha onde o `;` deveria estar. `esperado` vem direto da tabela LL(1), com os operadores agrupados ("operador aritmético") e os inícios de declaração e de comando resumidos. Nenhuma mensagem expõe nomes de arquivos, pilha de chamadas ou estados internos.

### Recuperação (modo pânico)

O parser LL(1) **não para no primeiro erro**. Depois de relatar um erro:

1. se o topo da pilha é um terminal que faltou (por exemplo `;` ou `)`), supõe que ele estava lá e segue; se o token seguinte for o esperado, descarta o token estranho;
2. se o topo é um não terminal, descarta tokens até um que possa começá-lo (FIRST) ou vir depois dele (FOLLOW);
3. só volta a relatar erros depois de aceitar dois tokens seguidos, para evitar erros em cascata;
4. no máximo 20 erros são listados; os demais são contados em `errosOmitidos`.

A análise para quando o erro é no fim do código. **Quando há erro, a AST não é devolvida** (`ast: null`): uma árvore parcial poderia ser lida como correta.

### Exemplos de entrada e saída

| Entrada (dentro de `main`, salvo indicação) | Resultado |
| --- | --- |
| `int resultado = 10 + 5 * 2;` | válido; AST acima |
| `if (x > 0) { x = 1; } else { x = 0; }` | válido; nó `Se` com 3 filhos |
| `x = 1` seguido de `return 0;` | *esperava ';', operador aritmético ou operador relacional, mas encontrou 'return'.* Dica: *Verifique se falta ';' no fim da linha 3.* |
| `if (x > 0 { x = 1; }` | *ao analisar um comando if, esperava ')' ou operador aritmético, mas encontrou '{'.* |
| `if (x > ) { x = 1; }` | *esperava identificador, constante ou '(', mas encontrou ')'.* Dica: *Falta um operando depois do operador '>'.* |
| `else { x = 1; }` | *esperava um comando, uma declaração ou '}', mas encontrou 'else'.* Dica: *'else' só pode aparecer logo depois do bloco '{ ... }' de um if.* |
| `x = 1 + * 2;` | *esperava identificador, constante ou '(', mas encontrou '\*'.* |
| `int while;` | *esperava identificador, mas encontrou 'while'.* Dica: *'while' é uma palavra reservada…* |
| `if (x > 0) x = 1;` | *esperava '{', mas encontrou 'x'.* Dica: *No MiniC, o corpo de if, else e while precisa estar entre chaves.* |
| programa `int main() { return 0;` | *esperava um comando, uma declaração ou '}', mas encontrou o fim do código.* |
| programa `int main() { return 0; } int x;` | *esperava fim do código, mas encontrou 'int'.* |
| programa `int x = 10;` | *esperava 'main', mas encontrou 'x'.* Dica: *Todo programa MiniC é uma única função: int main() { ... }.* |

## 5. Limitações conhecidas

- O parser verifica só a estrutura: `x = 1;` sem declarar `x`, redeclarações e tipos incompatíveis passam pela análise sintática e são verificados depois, pela análise semântica (etapa 5, [`semantica.md`](semantica.md)).
- O parser SLR(1) não se recupera de erros: relata só o primeiro, e a lista de erros da resposta é a do LL(1).
- A recuperação em modo pânico pode deixar de relatar um segundo erro que esteja no trecho descartado ou logo depois do primeiro.
- O passo a passo só é enviado para programas de até 400 tokens; acima disso, a interface mostra a AST e avisa.
- A árvore de derivação só é mostrada para programas sem erro sintático, e é desenhada como árvore indentada, não como diagrama.
