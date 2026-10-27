// Testes unitários do analisador léxico (scanner.js).
const { test, describe } = require("node:test");
const assert = require("node:assert");
const { analisarLexico, MAX_ERROS } = require("../src/scanner");
const {
  PALAVRAS_RESERVADAS,
  OPERADORES,
  DELIMITADORES,
  PALAVRAS_C_FORA_DO_MINIC,
  SIMBOLOS_C_FORA_DO_MINIC,
  ESCAPES,
} = require("../src/minic");

// Resumo compacto dos tokens: [tipo, lexema]
const pares = (codigo) => analisarLexico(codigo).tokens.map((t) => [t.tipo, t.lexema]);
// Posições: [lexema, linha, coluna]
const posicoes = (codigo) => analisarLexico(codigo).tokens.map((t) => [t.lexema, t.linha, t.coluna]);
const codigosDeErro = (codigo) => analisarLexico(codigo).erros.map((e) => e.codigo);

function umErro(codigo) {
  const r = analisarLexico(codigo);
  assert.strictEqual(r.erros.length, 1, `esperava 1 erro em ${JSON.stringify(codigo)}: ${JSON.stringify(r.erros)}`);
  return r.erros[0];
}

describe("palavras reservadas", () => {
  for (const palavra of Object.keys(PALAVRAS_RESERVADAS)) {
    test(`"${palavra}" é palavra reservada`, () => {
      const [t] = analisarLexico(palavra).tokens;
      assert.strictEqual(t.tipo, "PALAVRA_RESERVADA");
      assert.strictEqual(t.lexema, palavra);
      assert.match(t.descricao, /palavra reservada/);
    });
  }

  test("o MiniC tem exatamente as sete palavras documentadas", () => {
    assert.deepStrictEqual(Object.keys(PALAVRAS_RESERVADAS).sort(), [
      "char", "else", "float", "if", "int", "return", "while",
    ]);
  });

  test("diferencia maiúsculas: Int e WHILE são identificadores", () => {
    assert.deepStrictEqual(pares("Int WHILE"), [["IDENTIFICADOR", "Int"], ["IDENTIFICADOR", "WHILE"]]);
  });

  test("palavra reservada como prefixo forma um identificador (maior lexema possível)", () => {
    assert.deepStrictEqual(pares("int2 iff whiles returnValor"), [
      ["IDENTIFICADOR", "int2"], ["IDENTIFICADOR", "iff"], ["IDENTIFICADOR", "whiles"], ["IDENTIFICADOR", "returnValor"],
    ]);
  });

  test("main é identificador, como em C", () => {
    assert.deepStrictEqual(pares("main"), [["IDENTIFICADOR", "main"]]);
  });

  for (const palavra of Object.keys(PALAVRAS_C_FORA_DO_MINIC)) {
    test(`"${palavra}" é palavra de C fora do MiniC e gera erro com dica`, () => {
      const e = umErro(palavra);
      assert.strictEqual(e.codigo, "PALAVRA_RESERVADA_FORA_DO_MINIC");
      assert.strictEqual(e.lexema, palavra);
      assert.ok(e.dica.length > 0);
    });
  }
});

describe("identificadores", () => {
  test("formações válidas: letras, dígitos e _ (sem começar por dígito)", () => {
    for (const nome of ["x", "numero", "resultado", "_x1", "_", "a1b2", "SOMA_TOTAL", "camelCase"]) {
      assert.deepStrictEqual(pares(nome), [["IDENTIFICADOR", nome]], nome);
    }
  });

  test("começar por dígito não forma identificador: é um número malformado", () => {
    const e = umErro("1abc");
    assert.strictEqual(e.codigo, "NUMERO_MALFORMADO");
    assert.strictEqual(e.lexema, "1abc");
  });

  test("letras acentuadas geram um único erro para o nome inteiro", () => {
    const e = umErro("ação");
    assert.strictEqual(e.codigo, "IDENTIFICADOR_INVALIDO");
    assert.strictEqual(e.lexema, "ação");
    assert.match(e.mensagem, /ç/);
  });

  test("identificador é separado de operadores e delimitadores sem espaços", () => {
    assert.deepStrictEqual(pares("soma=a+b;"), [
      ["IDENTIFICADOR", "soma"], ["OPERADOR", "="], ["IDENTIFICADOR", "a"],
      ["OPERADOR", "+"], ["IDENTIFICADOR", "b"], ["DELIMITADOR", ";"],
    ]);
  });
});

describe("literais", () => {
  test("inteiros", () => {
    for (const n of ["0", "7", "10", "42", "2026", "999999"]) {
      assert.deepStrictEqual(pares(n), [["LITERAL_INTEIRO", n]], n);
    }
  });

  test("reais", () => {
    for (const n of ["3.14", "0.5", "1.75", "10.0", "007.5"]) {
      assert.deepStrictEqual(pares(n), [["LITERAL_REAL", n]], n);
    }
  });

  test("caracteres simples e sequências de escape", () => {
    assert.deepStrictEqual(pares("'a' 'Z' '0' ' ' ';'"), [
      ["LITERAL_CARACTERE", "'a'"], ["LITERAL_CARACTERE", "'Z'"], ["LITERAL_CARACTERE", "'0'"],
      ["LITERAL_CARACTERE", "' '"], ["LITERAL_CARACTERE", "';'"],
    ]);
    for (const escape of Object.keys(ESCAPES)) {
      const lexema = `'\\${escape}'`;
      assert.deepStrictEqual(pares(lexema), [["LITERAL_CARACTERE", lexema]], lexema);
    }
  });

  test("número negativo é o operador - seguido do literal", () => {
    assert.deepStrictEqual(pares("-5"), [["OPERADOR", "-"], ["LITERAL_INTEIRO", "5"]]);
  });

  const malformados = [
    ["1.", "NUMERO_MALFORMADO", /termina em ponto/],
    [".5", "NUMERO_MALFORMADO", /parte inteira/],
    ["1.2.3", "NUMERO_MALFORMADO", /mais de um ponto/],
    ["12abc", "NUMERO_MALFORMADO", /colado a letras/],
    ["1e5", "NUMERO_MALFORMADO", /notação científica/],
    ["2.5E-3", "NUMERO_MALFORMADO", /notação científica/],
    ["007", "NUMERO_COM_ZERO_A_ESQUERDA", /octal/],
    ["''", "CARACTERE_VAZIO", /vazia/],
    ["'ab'", "CARACTERE_LONGO", /mais de um caractere/],
    ["'\\q'", "ESCAPE_INVALIDO", /\\q/],
    ["'ç'", "CARACTERE_FORA_DO_ASCII", /mais de um byte/],
    ["'a", "CARACTERE_NAO_FECHADO", /fechamento/],
    ['"Olá"', "STRING_FORA_DO_MINIC", /string/],
    ['"sem fim', "STRING_FORA_DO_MINIC", /falta a aspa/],
  ];
  for (const [lexema, codigo, mensagem] of malformados) {
    test(`literal malformado ${lexema} → ${codigo}`, () => {
      const e = umErro(lexema);
      assert.strictEqual(e.codigo, codigo);
      assert.strictEqual(e.lexema, lexema);
      assert.match(e.mensagem, mensagem);
      assert.ok(e.dica.length > 0);
    });
  }

  test("o zero sozinho e reais com zero à esquerda são válidos", () => {
    assert.deepStrictEqual(pares("0 0.25"), [["LITERAL_INTEIRO", "0"], ["LITERAL_REAL", "0.25"]]);
  });

  test("a aspa escapada não fecha a constante", () => {
    assert.deepStrictEqual(pares("'\\''"), [["LITERAL_CARACTERE", "'\\''"]]);
  });

  test("constante de caractere não fechada não engole a linha seguinte", () => {
    const r = analisarLexico("c = 'a;\nx = 1;");
    assert.deepStrictEqual(r.erros.map((e) => e.lexema), ["'a;"]);
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["c", "=", "x", "=", "1", ";"]);
  });
});

describe("operadores", () => {
  for (const [operador, descricao] of Object.entries(OPERADORES)) {
    test(`"${operador}" é operador (${descricao})`, () => {
      assert.deepStrictEqual(analisarLexico(operador).tokens, [
        { tipo: "OPERADOR", lexema: operador, linha: 1, coluna: 1, descricao },
      ]);
    });
  }

  test("compostos são reconhecidos inteiros, mesmo sem espaços", () => {
    assert.deepStrictEqual(
      pares("a<=b!=c==d>=e").filter(([tipo]) => tipo === "OPERADOR").map(([, l]) => l),
      ["<=", "!=", "==", ">="],
    );
  });

  test("= = separado por espaço são duas atribuições, e não ==", () => {
    assert.deepStrictEqual(pares("= ="), [["OPERADOR", "="], ["OPERADOR", "="]]);
  });

  test("=== é == seguido de =", () => {
    assert.deepStrictEqual(pares("==="), [["OPERADOR", "=="], ["OPERADOR", "="]]);
  });

  for (const simbolo of Object.keys(SIMBOLOS_C_FORA_DO_MINIC)) {
    test(`"${simbolo}" existe em C mas não no MiniC: erro com dica`, () => {
      const e = umErro(`a ${simbolo} b`);
      assert.strictEqual(e.codigo, "SIMBOLO_FORA_DO_MINIC");
      assert.strictEqual(e.lexema, simbolo);
      assert.strictEqual(e.dica, SIMBOLOS_C_FORA_DO_MINIC[simbolo]);
    });
  }

  test("++ é reconhecido como um símbolo só, não como dois +", () => {
    const r = analisarLexico("x++;");
    assert.deepStrictEqual(r.erros.map((e) => e.lexema), ["++"]);
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["x", ";"]);
  });
});

describe("delimitadores", () => {
  for (const [delimitador, descricao] of Object.entries(DELIMITADORES)) {
    test(`"${delimitador}" é delimitador (${descricao})`, () => {
      const [t] = analisarLexico(delimitador).tokens;
      assert.strictEqual(t.tipo, "DELIMITADOR");
      assert.strictEqual(t.lexema, delimitador);
    });
  }
});

describe("comentários", () => {
  test("comentário de linha é ignorado até o fim da linha", () => {
    const r = analisarLexico("x = 1; // comentário com int e @\ny = 2;");
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["x", "=", "1", ";", "y", "=", "2", ";"]);
    assert.strictEqual(r.erros.length, 0);
    assert.deepStrictEqual(r.comentarios, [
      { tipo: "COMENTARIO", lexema: "// comentário com int e @", linha: 1, coluna: 8 },
    ]);
  });

  test("comentário de bloco pode ocupar várias linhas", () => {
    const r = analisarLexico("a /* linha 1\nlinha 2 */ b");
    assert.deepStrictEqual(posicoes("a /* linha 1\nlinha 2 */ b"), [["a", 1, 1], ["b", 2, 12]]);
    assert.strictEqual(r.comentarios[0].lexema, "/* linha 1\nlinha 2 */");
  });

  test("/* dentro de comentário de linha não abre bloco", () => {
    assert.deepStrictEqual(pares("// /* nada\nx"), [["IDENTIFICADOR", "x"]]);
  });

  test("comentários de bloco não se aninham: o primeiro */ fecha", () => {
    const r = analisarLexico("/* a /* b */ x */");
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["x", "*", "/"]);
  });

  test("comentário de bloco não fechado gera erro na posição do /*", () => {
    const r = analisarLexico("x = 1;\n/* sem fim\nint y;");
    assert.strictEqual(r.erros.length, 1);
    assert.strictEqual(r.erros[0].codigo, "COMENTARIO_NAO_FECHADO");
    assert.strictEqual(r.erros[0].linha, 2);
    assert.strictEqual(r.erros[0].coluna, 1);
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["x", "=", "1", ";"]);
  });

  test("divisão continua sendo operador quando não há comentário", () => {
    assert.deepStrictEqual(pares("a / b"), [["IDENTIFICADOR", "a"], ["OPERADOR", "/"], ["IDENTIFICADOR", "b"]]);
  });
});

describe("espaços em branco", () => {
  test("espaços, tabulações e quebras de linha não geram tokens", () => {
    const r = analisarLexico(" \t\n\r\n\f\v x \t ");
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["x"]);
    assert.strictEqual(r.erros.length, 0);
  });

  test("espaços extras não mudam os tokens", () => {
    assert.deepStrictEqual(pares("int   x ;"), pares("int x;"));
  });
});

describe("posição (linha e coluna)", () => {
  test("tokens de um programa em várias linhas", () => {
    assert.deepStrictEqual(posicoes("int main() {\n    int numero;\n}"), [
      ["int", 1, 1], ["main", 1, 5], ["(", 1, 9], [")", 1, 10], ["{", 1, 12],
      ["int", 2, 5], ["numero", 2, 9], [";", 2, 15],
      ["}", 3, 1],
    ]);
  });

  test("CRLF e CR contam como uma só quebra de linha", () => {
    assert.deepStrictEqual(posicoes("a\r\nb\rc\n\nd"), [["a", 1, 1], ["b", 2, 1], ["c", 3, 1], ["d", 5, 1]]);
  });

  test("tabulação conta uma coluna", () => {
    assert.deepStrictEqual(posicoes("\tx"), [["x", 1, 2]]);
  });

  test("acentos e emoji em comentários contam um caractere cada", () => {
    assert.deepStrictEqual(posicoes("/* ç🚀 */ x"), [["x", 1, 10]]);
  });

  test("o exemplo do enunciado tem as posições documentadas", () => {
    assert.deepStrictEqual(posicoes("int numero = 10;"), [
      ["int", 1, 1], ["numero", 1, 5], ["=", 1, 12], ["10", 1, 14], [";", 1, 16],
    ]);
  });
});

describe("erros léxicos", () => {
  test("caractere não reconhecido: mensagem com caractere, linha e coluna", () => {
    const r = analisarLexico("int x;\nx = 10 @ 2;");
    assert.deepStrictEqual(r.erros, [
      {
        tipo: "ERRO_LEXICO",
        codigo: "CARACTERE_INVALIDO",
        lexema: "@",
        linha: 2,
        coluna: 8,
        mensagem: "Erro léxico na linha 2, coluna 8: caractere não reconhecido '@'.",
        dica: "Verifique se ele faz parte do subconjunto suportado (veja a tabela de categorias do MiniC).",
      },
    ]);
  });

  test("outros caracteres fora do escopo", () => {
    for (const ch of ["$", "`", "\\", "¨", "€"]) {
      const e = umErro(ch);
      assert.strictEqual(e.codigo, "CARACTERE_INVALIDO", ch);
      assert.strictEqual(e.lexema, ch);
    }
  });

  test("espaço não separável (copiado da web) tem mensagem própria", () => {
    const e = umErro("a = 1;");
    assert.strictEqual(e.codigo, "CARACTERE_INVALIDO");
    assert.match(e.mensagem, /U\+00A0/);
    assert.match(e.dica, /copiar texto/);
  });

  test("diretiva #include é um erro só, para a linha inteira", () => {
    const r = analisarLexico("#include <stdio.h>\nint main");
    assert.deepStrictEqual(r.erros.map((e) => [e.codigo, e.lexema]), [["DIRETIVA_FORA_DO_MINIC", "#include <stdio.h>"]]);
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["int", "main"]);
  });

  test("o scanner continua depois de um erro e acumula todos", () => {
    const r = analisarLexico("a @ b $ c\nd # e");
    assert.deepStrictEqual(r.erros.map((e) => [e.lexema, e.linha, e.coluna]), [["@", 1, 3], ["$", 1, 7], ["# e", 2, 3]]);
    assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["a", "b", "c", "d"]);
  });

  test("programa sintaticamente errado, mas com tokens válidos, é tokenizado sem erros", () => {
    const r = analisarLexico("int main( { x = = 3 } ) if else");
    assert.strictEqual(r.erros.length, 0);
    assert.strictEqual(r.tokens.length, 12);
  });

  test("lexemas que já têm aspas não ganham aspas extras na mensagem", () => {
    assert.strictEqual(
      umErro('"fim"').mensagem,
      'Erro léxico na linha 1, coluna 1: o texto "fim" entre aspas duplas (string) não faz parte do MiniC.',
    );
    assert.strictEqual(umErro("'ab'").mensagem, "Erro léxico na linha 1, coluna 1: a constante 'ab' tem mais de um caractere.");
    assert.match(umErro("x++").mensagem, /o símbolo “\+\+” existe em C/);
  });

  test("mensagens não citam trechos longos por inteiro", () => {
    const e = umErro(`"${"a".repeat(80)}"`);
    assert.match(e.mensagem, /…/);
    assert.ok(e.mensagem.length < 200);
  });

  test(`no máximo ${MAX_ERROS} erros são devolvidos; os demais são contados`, () => {
    const r = analisarLexico("@".repeat(MAX_ERROS + 25));
    assert.strictEqual(r.erros.length, MAX_ERROS);
    assert.strictEqual(r.errosOmitidos, 25);
  });
});

describe("casos de borda", () => {
  test("código vazio não gera tokens nem erros", () => {
    assert.deepStrictEqual(analisarLexico(""), { tokens: [], erros: [], comentarios: [], errosOmitidos: 0 });
  });

  test("apenas espaços", () => {
    const r = analisarLexico("   \n\t  ");
    assert.strictEqual(r.tokens.length, 0);
    assert.strictEqual(r.erros.length, 0);
  });

  test("apenas comentários", () => {
    const r = analisarLexico("// um\n/* dois */");
    assert.strictEqual(r.tokens.length, 0);
    assert.strictEqual(r.erros.length, 0);
    assert.strictEqual(r.comentarios.length, 2);
  });

  test("token no fim do arquivo, sem quebra de linha", () => {
    assert.deepStrictEqual(posicoes("return 0;\n}"), [["return", 1, 1], ["0", 1, 8], [";", 1, 9], ["}", 2, 1]]);
    assert.deepStrictEqual(pares("x"), [["IDENTIFICADOR", "x"]]);
    assert.deepStrictEqual(pares("x <="), [["IDENTIFICADOR", "x"], ["OPERADOR", "<="]]);
    assert.deepStrictEqual(pares("1.5"), [["LITERAL_REAL", "1.5"]]);
  });

  test("erro no fim do arquivo", () => {
    assert.deepStrictEqual(codigosDeErro("x = 1 @"), ["CARACTERE_INVALIDO"]);
    assert.deepStrictEqual(codigosDeErro("x = '"), ["CARACTERE_NAO_FECHADO"]);
    assert.deepStrictEqual(codigosDeErro("x /*"), ["COMENTARIO_NAO_FECHADO"]);
  });

  test("código no limite de tamanho é analisado rapidamente", () => {
    const linha = "    soma = soma + i * 2; // acumula\n";
    const codigo = linha.repeat(Math.floor(20000 / linha.length));
    const inicio = process.hrtime.bigint();
    const r = analisarLexico(codigo);
    const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
    assert.strictEqual(r.erros.length, 0);
    assert.ok(ms < 500, `levou ${ms} ms`);
  });
});

describe("programa completo", () => {
  test("o exemplo do laço é tokenizado sem erros, com as categorias esperadas", () => {
    const codigo = `int main() {
    int n;
    float media;
    char c;
    n = 10;
    media = 7.5;
    c = 'a';
    while (n >= 0) {
        n = n - 1;
    }
    return 0;
}`;
    const r = analisarLexico(codigo);
    assert.strictEqual(r.erros.length, 0);
    const contagem = {};
    for (const t of r.tokens) contagem[t.tipo] = (contagem[t.tipo] ?? 0) + 1;
    assert.deepStrictEqual(contagem, {
      PALAVRA_RESERVADA: 6,
      IDENTIFICADOR: 10,
      DELIMITADOR: 16,
      OPERADOR: 6,
      LITERAL_INTEIRO: 4,
      LITERAL_REAL: 1,
      LITERAL_CARACTERE: 1,
    });
  });
});
