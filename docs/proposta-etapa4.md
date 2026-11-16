# Proposta da etapa 4: análise sintática e AST

Este documento registra o que foi decidido **antes** de implementar o parser: gramática, formato da AST, contrato da API, tratamento de erros e fluxo do sistema. Ele acompanha a seção *Materiais e Métodos* do artigo científico do projeto. Os casos de teste correspondentes estão em [`casos-de-teste.md`](casos-de-teste.md).

> **Atualização de 16/11/2026:** a etapa 4 foi implementada. A documentação do que existe de fato está em [`gramatica.md`](gramatica.md) e no README. Três pontos desta proposta mudaram na implementação: (1) `sucesso` no topo da resposta continua valendo só para a análise léxica; (2) os campos do erro são `encontrado` (texto) e `esperado` (lista), como no enunciado; (3) os dados de cada nó da AST ficam em `atributos`, e os nós têm também `linhaFim`, `colunaFim` e `regra`. O restante foi implementado como proposto.
>
> **Situação em 15/11/2026 (texto original):** entrada, validação, scanner e apresentação dos tokens estão implementados e testados (etapas 1 a 3). O parser e a AST estão **em implementação** (etapa 4). A análise semântica e a tabela de símbolos são da **etapa 5** e ainda não existem.

## 1. Fluxo do sistema

![Fluxograma do AnalisaC](fluxograma.png)

Versão vetorial: [`fluxograma.svg`](fluxograma.svg). Borda contínua: implementado e testado (a figura foi atualizada em 16/11/2026, com a etapa 4 concluída). Borda pontilhada: planejado para a etapa 5.

1. O usuário digita, cola ou escolhe um exemplo.
2. O frontend recusa código vazio ou só com espaços, sem enviar nada.
3. O backend repete a validação e confere o campo, o tipo e o limite de 20 000 caracteres. Entrada inválida volta como HTTP 400, 413 ou 415.
4. O scanner produz tokens, comentários e erros léxicos.
5. **Decisão de projeto:** se houver erro léxico, o parser **não** é executado. Os erros léxicos vão para o painel próprio.
6. Sem erros léxicos, o parser analisa a lista de tokens.
7. Se houver erro sintático, a AST não é exibida, e os erros vão para o painel "Erros sintáticos".
8. Sem erros, a AST é devolvida e exibida.
9. A análise semântica e a tabela de símbolos entram depois da AST, na etapa 5.

## 2. Gramática do MiniC (EBNF)

Terminais entre aspas são lexemas; os nomes em maiúsculas são categorias de token do scanner ([`lexico.md`](lexico.md)).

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

Observações:

- `main` chega do scanner como `IDENTIFICADOR`. O parser exige, nessa posição, o identificador de lexema `main`.
- O corpo de `if`, `else` e `while` é sempre um **bloco entre chaves**. Isso elimina a ambiguidade do "else pendente" e mantém a gramática LL(1) e SLR(1). `if (x > 0) x = 1;` é C válido, mas não é MiniC.
- Há no máximo um operador relacional por expressão (`a < b < c` não é aceito).
- Não há menos unário (`-x`), comando vazio (`;`) nem `else if` sem chaves.
- Para a análise LL(1), as repetições `{ ... }` viram produções recursivas à direita com ε (`E' → + T E' | ε`). Para a SLR(1), usa-se a forma recursiva à esquerda (`E → E + T | T`). As duas formas descrevem a mesma linguagem.

## 3. Formato da AST

A AST guarda só o que importa para as etapas seguintes: delimitadores (`;`, `(`, `)`, `{`, `}`) e não terminais auxiliares não viram nós. Cada nó é um objeto JSON:

```json
{ "tipo": "Atribuicao", "linha": 3, "coluna": 5, "filhos": [ ... ] }
```

| `tipo` | Campos próprios | Filhos |
| --- | --- | --- |
| `Programa` | — | 1: `Bloco` |
| `Bloco` | — | 0 ou mais: declarações e comandos, na ordem do código |
| `Declaracao` | `tipoDado` (`int`, `float`, `char`), `nome` | 0 ou 1: expressão de inicialização |
| `Atribuicao` | `nome` | 1: expressão |
| `Se` | — | 2 ou 3: condição, bloco e, se houver, bloco do `else` |
| `Enquanto` | — | 2: condição e bloco |
| `Retorno` | — | 1: expressão |
| `OperacaoBinaria` | `operador` | 2: operando esquerdo e direito |
| `Identificador` | `nome` | nenhum |
| `Literal` | `tipoDado`, `valor` (o lexema) | nenhum |

`linha` e `coluna` são as do primeiro token da construção (em `OperacaoBinaria`, as do operador), no mesmo sistema de posições do scanner. É isso que permite destacar no código o trecho de cada nó.

Exemplo: `r = a + b * 2;`

```
Atribuicao (r)
└── OperacaoBinaria (+)
    ├── Identificador (a)
    └── OperacaoBinaria (*)
        ├── Identificador (b)
        └── Literal (int, 2)
```

## 4. Contrato de `POST /api/analisar`

A requisição não muda: `{ "codigo": "..." }`. **Todos os campos da etapa 3 são mantidos, com o mesmo significado** (`recebido`, `sucesso`, `mensagem`, `tokens`, `erros`, `comentarios`, `resumo`, `proximaEtapa`). `erros` continua sendo a lista de erros **léxicos**. A etapa 4 acrescenta um único campo, `sintatico`:

```json
{
  "recebido": true,
  "sucesso": true,
  "mensagem": "Análises léxica e sintática concluídas: 9 tokens, nenhum erro.",
  "tokens": [ "... como na etapa 3 ..." ],
  "erros": [],
  "comentarios": [],
  "resumo": { "... como na etapa 3 ..." : 0 },
  "sintatico": {
    "executado": true,
    "sucesso": true,
    "motivo": null,
    "erros": [],
    "ast": {
      "tipo": "Programa", "linha": 1, "coluna": 1,
      "filhos": [
        { "tipo": "Bloco", "linha": 1, "coluna": 12,
          "filhos": [
            { "tipo": "Retorno", "linha": 1, "coluna": 14,
              "filhos": [ { "tipo": "Literal", "tipoDado": "int", "valor": "0", "linha": 1, "coluna": 21, "filhos": [] } ] }
          ] }
      ]
    }
  },
  "proximaEtapa": "A análise semântica ainda não foi implementada: ela chega na etapa 5."
}
```

| Campo de `sintatico` | Significado |
| --- | --- |
| `executado` | `false` quando o parser não rodou, o que acontece se houver erro léxico. |
| `motivo` | Texto para o usuário quando `executado` é `false`; `null` caso contrário. |
| `sucesso` | `true` se o parser rodou e não encontrou erros. |
| `erros` | Erros sintáticos, separados dos léxicos. |
| `ast` | A árvore, ou `null` se o parser não rodou ou encontrou erros. |

`sucesso` (no topo) passa a ser `true` só quando não há erro léxico **nem** sintático. O código HTTP continua 200 nos dois casos: erro no programa do aluno é resultado da análise, não falha do pedido.

Erro sintático:

```json
{
  "tipo": "ERRO_SINTATICO",
  "codigo": "TOKEN_INESPERADO",
  "encontrado": { "tipo": "DELIMITADOR", "lexema": ")" },
  "esperados": ["identificador", "constante", "("],
  "linha": 3,
  "coluna": 13,
  "mensagem": "Erro sintático na linha 3, coluna 13: esperava um identificador, uma constante ou '(', mas encontrou ')'.",
  "dica": "Falta um operando depois do operador '>'."
}
```

Quando o código termina antes da hora, `codigo` é `FIM_INESPERADO`, `encontrado` é `{ "tipo": "FIM", "lexema": "" }`, e a posição é a do fim do código.

Os dados do passo a passo das análises LL(1) e SLR(1) (tabelas, pilha e ações) serão acrescentados dentro de `sintatico`, sem alterar os campos acima. O formato será fixado no README quando a simulação for implementada.

## 5. Decisões técnicas

| Decisão | Escolha | Motivo |
| --- | --- | --- |
| Estratégia de análise | Analisadores **dirigidos por tabela**, LL(1) e SLR(1), escritos à mão em JavaScript; as tabelas são calculadas pelo backend a partir da gramática (FIRST, FOLLOW, itens LR(0)) | O objetivo do projeto é mostrar as tabelas e a pilha. Um gerador (ANTLR, Yacc) esconderia justamente isso, e um descendente recursivo não tem tabela para mostrar. |
| Origem da AST | Construída a partir da árvore de derivação, descartando delimitadores e não terminais auxiliares | Permite mostrar as duas árvores e a relação entre elas. As duas técnicas devem produzir a mesma AST (caso CT-V14). |
| Erro léxico | Bloqueia o parser | A lista de tokens fica incompleta; analisar assim produz erros sintáticos falsos, que confundem quem está aprendendo. |
| Erro sintático | Recuperação em modo pânico, sincronizando em `;` e `}`; no máximo 20 erros; sem AST | Relata vários erros por análise sem cascata longa. Uma AST parcial poderia ser lida como correta. |
| Mensagens | Sempre com tipo do erro, posição, o que era esperado e o que foi encontrado, mais uma dica | Mesmo padrão das mensagens léxicas da etapa 3. |
| Visualização | Árvore hierárquica em HTML, com subárvores recolhíveis; clicar num nó destaca o trecho no código | Sem biblioteca externa; funciona com teclado e toque; árvores grandes não exigem rolagem nos dois eixos. |
| Limites e segurança | 20 000 caracteres, 100 erros léxicos, 20 erros sintáticos; todo conteúdo vindo do servidor é inserido como texto | Mantém o que as etapas 2 e 3 já garantem. |

## 6. Limitações conhecidas

- A análise semântica não existe: variável não declarada e tipos incompatíveis não são verificados.
- A gramática não aceita `if`/`while` sem chaves, menos unário, comando vazio, `for`, funções, vetores, ponteiros nem operadores lógicos.
- A árvore de programas próximos do limite de 20 000 caracteres fica longa; a interface não pagina.
- A recuperação em modo pânico pode deixar de relatar um segundo erro que esteja no trecho descartado.
