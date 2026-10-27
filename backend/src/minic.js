// Definição léxica do MiniC (detalhada em docs/lexico.md).
// O scanner (scanner.js) consulta estas tabelas, e os testes também, para que
// documentação, implementação e testes usem as mesmas listas.

const PALAVRAS_RESERVADAS = {
  int: "tipo inteiro",
  float: "tipo real",
  char: "tipo caractere",
  if: "início do comando condicional",
  else: "alternativa do comando condicional",
  while: "início do laço de repetição",
  return: "retorno de valor",
};

const OPERADORES = {
  "+": "operador aritmético: soma",
  "-": "operador aritmético: subtração",
  "*": "operador aritmético: multiplicação",
  "/": "operador aritmético: divisão",
  "=": "operador de atribuição",
  "==": "operador relacional: igual a",
  "!=": "operador relacional: diferente de",
  "<": "operador relacional: menor que",
  "<=": "operador relacional: menor ou igual a",
  ">": "operador relacional: maior que",
  ">=": "operador relacional: maior ou igual a",
};

const DELIMITADORES = {
  "(": "abre parênteses",
  ")": "fecha parênteses",
  "{": "abre bloco",
  "}": "fecha bloco",
  ";": "fim de comando",
};

// Palavras reservadas de C que não fazem parte do MiniC. Como todo programa MiniC
// precisa ser um programa C válido, elas não podem ser usadas como identificadores.
const DICA_TIPO = "O MiniC tem só os tipos int, float e char.";
const DICA_LACO = "Controle o laço pela condição do while.";
const DICA_QUALIFICADOR = "Qualificadores e classes de armazenamento não fazem parte do MiniC; apague a palavra.";
const DICA_COMPOSTO = "Tipos compostos não fazem parte do MiniC; use variáveis simples.";
const PALAVRAS_C_FORA_DO_MINIC = {
  for: "Use while: inicialize a variável antes do laço e atualize-a no fim do bloco.",
  do: "Use while, testando a condição no início do laço.",
  switch: "Use if / else.",
  case: "Use if / else.",
  default: "Use if / else.",
  break: DICA_LACO,
  continue: DICA_LACO,
  goto: "Use if / else e while.",
  void: "O MiniC tem só a função int main().",
  double: DICA_TIPO,
  long: DICA_TIPO,
  short: DICA_TIPO,
  signed: DICA_TIPO,
  unsigned: DICA_TIPO,
  _Bool: DICA_TIPO,
  _Complex: DICA_TIPO,
  _Imaginary: DICA_TIPO,
  struct: DICA_COMPOSTO,
  union: DICA_COMPOSTO,
  enum: DICA_COMPOSTO,
  typedef: DICA_COMPOSTO,
  const: DICA_QUALIFICADOR,
  static: DICA_QUALIFICADOR,
  extern: DICA_QUALIFICADOR,
  register: DICA_QUALIFICADOR,
  volatile: DICA_QUALIFICADOR,
  auto: DICA_QUALIFICADOR,
  inline: DICA_QUALIFICADOR,
  restrict: DICA_QUALIFICADOR,
  sizeof: "O operador sizeof não faz parte do MiniC.",
};

// Símbolos que existem em C mas não no MiniC. São reconhecidos inteiros (por
// exemplo, "++" e não "+" seguido de "+") para que a mensagem fale do que o aluno
// escreveu.
const DICA_LOGICO = "Operadores lógicos não fazem parte do MiniC; use comandos if aninhados.";
const DICA_BIT = "Operadores bit a bit não fazem parte do MiniC.";
const DICA_COMPOSTA = "Escreva a atribuição por extenso, por exemplo: x = x + 2;";
const DICA_STRUCT = "struct não faz parte do MiniC; use variáveis simples.";
const SIMBOLOS_C_FORA_DO_MINIC = {
  "++": "Escreva por extenso: x = x + 1;",
  "--": "Escreva por extenso: x = x - 1;",
  "+=": DICA_COMPOSTA,
  "-=": DICA_COMPOSTA,
  "*=": DICA_COMPOSTA,
  "/=": DICA_COMPOSTA,
  "%=": DICA_COMPOSTA,
  "%": "O operador resto (%) não faz parte do MiniC.",
  "&&": DICA_LOGICO,
  "||": DICA_LOGICO,
  "!": DICA_LOGICO,
  "&": DICA_BIT,
  "|": DICA_BIT,
  "^": DICA_BIT,
  "~": DICA_BIT,
  "<<": DICA_BIT,
  ">>": DICA_BIT,
  "&=": DICA_BIT,
  "|=": DICA_BIT,
  "^=": DICA_BIT,
  "<<=": DICA_BIT,
  ">>=": DICA_BIT,
  "->": DICA_STRUCT,
  ".": DICA_STRUCT,
  ",": "Declare uma variável por comando, por exemplo: int a; int b;",
  "[": "Vetores não fazem parte do MiniC; use variáveis simples.",
  "]": "Vetores não fazem parte do MiniC; use variáveis simples.",
  "?": "O operador condicional ?: não faz parte do MiniC; use if / else.",
  ":": "O operador condicional ?: e os rótulos não fazem parte do MiniC; use if / else.",
};

// Sequências de escape aceitas numa constante de caractere ('\n', '\t' ...)
const ESCAPES = {
  n: "quebra de linha",
  t: "tabulação",
  r: "retorno de carro",
  0: "caractere nulo",
  "\\": "barra invertida",
  "'": "aspa simples",
  '"': "aspa dupla",
};

// Categorias de token devolvidas no campo "tipo"
const CATEGORIAS = [
  "PALAVRA_RESERVADA",
  "IDENTIFICADOR",
  "LITERAL_INTEIRO",
  "LITERAL_REAL",
  "LITERAL_CARACTERE",
  "OPERADOR",
  "DELIMITADOR",
];

module.exports = {
  PALAVRAS_RESERVADAS,
  OPERADORES,
  DELIMITADORES,
  PALAVRAS_C_FORA_DO_MINIC,
  SIMBOLOS_C_FORA_DO_MINIC,
  ESCAPES,
  CATEGORIAS,
};
