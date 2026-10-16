# MiniC — subconjunto de C tratado pelo AnalisaC

Este documento registra o recorte da linguagem para as próximas etapas. Todo programa MiniC válido também é um programa C válido.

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

## Tokens previstos

| Categoria | Lexemas |
| --- | --- |
| Palavras reservadas | `int`, `float`, `char`, `if`, `else`, `while`, `return` |
| Identificadores | letra ou `_`, seguida de letras, dígitos ou `_` |
| Constantes | inteiras (`42`), reais (`3.14`) e de caractere (`'a'`) |
| Operadores | `+ - * / = == != < <= > >=` |
| Delimitadores | `( ) { } ;` |

## Gramática de expressões (esboço para a etapa sintática)

A gramática abaixo já está sem recursão à esquerda, o que a torna adequada à análise LL(1). Para a análise SLR(1), será usada a versão equivalente com recursão à esquerda (`E → E + T | T`).

```
E  → T E'
E' → + T E' | - T E' | ε
T  → F T'
T' → * F T' | / F T' | ε
F  → ( E ) | id | num
```
