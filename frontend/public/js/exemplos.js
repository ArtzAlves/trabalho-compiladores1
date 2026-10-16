// Programas de exemplo exibidos no seletor da interface.
// Todos usam construções do subconjunto MiniC (ver docs/minic.md), exceto o último,
// que contém erros de propósito para as etapas de análise léxica e sintática.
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
    id: "com-erros",
    titulo: "Programa com erros intencionais",
    demonstra:
      "Entrada inválida de propósito: caractere desconhecido (@), expressão incompleta e ponto e vírgula ausente. Será usada para demonstrar a detecção de erros nas próximas etapas.",
    codigo: `int main() {
    int x;
    x = 10 @ 2;
    if (x > ) {
        x = x + 1
    }
    return 0;
}`,
  },
];

export function buscarExemplo(id) {
  return EXEMPLOS.find((exemplo) => exemplo.id === id);
}
