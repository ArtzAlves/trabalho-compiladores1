// Programas de exemplo exibidos no seletor da interface.
// Todos usam construções do subconjunto MiniC (ver docs/minic.md), exceto os
// marcados com comErros, que contêm erros de propósito para demonstrar a
// detecção de erros léxicos (etapa 3) e sintáticos (etapa 4). Com erro léxico,
// o parser não é executado: o exemplo "com-erros" mostra isso. Os marcados com
// comErrosSemanticos (etapa 5) seguem a gramática, mas violam regras semânticas.
export const EXEMPLOS = [
  {
    id: "declaracao",
    titulo: "Declaração e atribuição",
    demonstra: "Declaração de variáveis int, float e char; atribuição de constantes inteiras, reais e de caractere.",
    codigo: `int main() {
    int idade;
    float altura;
    char inicial;
    idade = 20;
    altura = 1.75;
    inicial = 'A';
    return 0;
}`,
  },
  {
    id: "expressoes",
    titulo: "Expressões aritméticas",
    demonstra: "Operadores + - * /, precedência (multiplicação antes da soma) e uso de parênteses.",
    codigo: `int main() {
    int a;
    int b;
    int resultado;
    a = 10;
    b = 5;
    resultado = a + b * 2;
    resultado = (a + b) * 2 - a / b;
    return 0;
}`,
  },
  {
    id: "condicional",
    titulo: "Estrutura condicional",
    demonstra: "if / else com expressão relacional (>) e blocos entre chaves.",
    codigo: `int main() {
    int numero;
    numero = 7;
    if (numero > 0) {
        numero = numero + 1;
    } else {
        numero = 0;
    }
    return 0;
}`,
  },
  {
    id: "laco",
    titulo: "Laço de repetição",
    demonstra: "while com condição relacional (<=), acumulador e if / else aninhado após o laço.",
    codigo: `int main() {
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
}`,
  },
  {
    id: "comentarios",
    titulo: "Comentários e constantes",
    demonstra:
      "Todas as categorias de token: constantes inteiras, reais e de caractere, operador >= e comentários de linha (//) e de bloco (/* */), que o scanner descarta.",
    codigo: `int main() {
    // Média de duas notas
    float nota1;
    float nota2;
    float media;
    char conceito;
    nota1 = 7.5;
    nota2 = 9.0; /* nota da prova final */
    media = (nota1 + nota2) / 2;
    if (media >= 7.0) {
        conceito = 'A';
    } else {
        conceito = 'R';
    }
    return 0;
}`,
  },
  {
    id: "escopos",
    titulo: "Escopos e sombreamento",
    demonstra:
      "Análise semântica: blocos aninhados criam escopos; o x declarado no bloco interno sombreia (esconde) o x de main. Veja a tabela de símbolos por escopo e o passo a passo com a pilha de escopos.",
    codigo: `int main() {
    int x = 10;
    float media = 0.0;
    {
        float y = 2.5;
        int x = 20;
        media = y * x;
    }
    while (x > 0) {
        int dobro = x * 2;
        x = x - dobro;
    }
    if (media >= 7.0) {
        x = 1;
    }
    return 0;
}`,
  },
  {
    id: "erros-semanticos",
    titulo: "Erros semânticos intencionais",
    comErrosSemanticos: true,
    demonstra:
      "Programa correto pela gramática, mas sem sentido: variável não declarada, variável usada fora do bloco onde foi declarada, redeclaração, float guardado em int, condição que não é comparação e return de float. Cada erro vem com a regra violada e uma sugestão de correção.",
    codigo: `int main() {
    int x = 10;
    total = x + 5;
    {
        int y = 1;
        y = y + x;
    }
    y = 2;
    int x = 3;
    float media = 7.5;
    x = media / 2;
    if (x) {
        return media;
    }
    return 0;
}`,
  },
  {
    id: "com-erros",
    titulo: "Programa com erros intencionais",
    comErros: true,
    demonstra:
      "Entrada inválida de propósito: caractere desconhecido (@), que já é um erro léxico, e dois erros sintáticos (expressão incompleta e ponto e vírgula ausente), que a análise sintática aponta depois que o erro léxico é corrigido (troque 10 @ 2 por 10).",
    codigo: `int main() {
    int x;
    x = 10 @ 2;
    if (x > ) {
        x = x + 1
    }
    return 0;
}`,
  },
  {
    id: "erros-lexicos",
    titulo: "Erros léxicos: C fora do MiniC",
    comErros: true,
    demonstra:
      "Erros léxicos comuns de quem vem de C: #include, acento num nome, 007 (octal), ++, &&, número terminado em ponto e texto entre aspas duplas. Cada erro vem com uma dica de correção.",
    codigo: `#include <stdio.h>
int main() {
    int contador;
    float preço;
    contador = 007;
    contador++;
    if (contador > 0 && contador != 10) {
        contador = contador + 1.;
    }
    printf("fim");
    return 0;
}`,
  },
];

export function buscarExemplo(id) {
  return EXEMPLOS.find((exemplo) => exemplo.id === id);
}
