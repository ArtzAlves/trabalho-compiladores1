# MiniC — subconjunto de C tratado pelo AnalisaC

Este documento resume o recorte da linguagem. Todo programa MiniC válido também é um programa C válido.

## Construções da primeira versão

| Construção | Exemplo |
| --- | --- |
| Programa principal único | `int main() { ... }` |
| Declaração de variável (`int`, `float`, `char`) | `int soma;` |
| Atribuição | `soma = soma + i;` |
| Expressões aritméticas com precedência e parênteses | `(a + b) * 2 - c / 4` |
| Expressões relacionais | `i <= n`, `x != 0` |
| Condicional | `if (x > 0) { ... } else { ... }` |
| Laço | `while (i <= n) { ... }` |
| Retorno do programa | `return 0;` |

Fora do escopo inicial: ponteiros, vetores, `struct`, funções além de `main`, diretivas de pré-processador (`#include`), `for`, `switch` e entrada e saída.

## Exemplo de programa

```c
int main() {
    int n;
    int i;
    int soma;
    n = 10;
    i = 1;
    soma = 0;
    while (i <= n) {
        soma = soma + i;
        i = i + 1;
    }
    if (soma > 50) {
        soma = 50;
    } else {
        soma = 0;
    }
    return 0;
}
```

## Tokens

Implementados na etapa 3. A especificação completa (padrões, erros, posições e exemplos) está em [`lexico.md`](lexico.md).

| Categoria | Lexemas |
| --- | --- |
| Palavras reservadas | `int`, `float`, `char`, `if`, `else`, `while`, `return` |
| Identificadores | letra (sem acento) ou `_`, seguida de letras, dígitos ou `_` |
| Literais | inteiros (`42`), reais (`3.14`) e de caractere (`'a'`, `'\n'`) |
| Operadores | `+ - * / = == != < <= > >=` |
| Delimitadores | `( ) { } ;` |
| Comentários (ignorados) | `// linha` e `/* bloco */` |

## Gramática

Implementada na etapa 4. A gramática formal (EBNF), a precedência dos operadores, o analisador sintático e o formato da AST estão em [`gramatica.md`](gramatica.md).

## Regras semânticas

Implementadas na etapa 5: declaração antes do uso, sem redeclaração no mesmo escopo, escopos de bloco com sombreamento e tipos seguindo as regras do C (o que o C aceita gera, no máximo, um alerta). Detalhes em [`semantica.md`](semantica.md).
