// Testes unitários do processamento do código já validado (análise léxica + resumo).
const { test } = require("node:test");
const assert = require("node:assert");
const { processarCodigo } = require("../src/processamento");

test("código sem erros léxicos: sucesso, tokens e mensagem de conclusão", () => {
  const r = processarCodigo("int x;");
  assert.strictEqual(r.sucesso, true);
  assert.strictEqual(r.mensagem, "Análise léxica concluída: 3 tokens reconhecidos, nenhum erro léxico.");
  assert.deepStrictEqual(r.tokens.map((t) => t.lexema), ["int", "x", ";"]);
  assert.deepStrictEqual(r.erros, []);
});

test("código com erro léxico: sucesso false, mas os tokens válidos continuam na resposta", () => {
  const r = processarCodigo("x = 10 @ 2;");
  assert.strictEqual(r.sucesso, false);
  assert.strictEqual(r.mensagem, "Análise léxica concluída com 1 erro léxico; 5 tokens reconhecidos.");
  assert.strictEqual(r.erros.length, 1);
  assert.strictEqual(r.tokens.length, 5);
});

test("plural e singular nas mensagens", () => {
  assert.match(processarCodigo("x").mensagem, /1 token reconhecido,/);
  assert.match(processarCodigo("@ $").mensagem, /2 erros léxicos; 0 tokens reconhecidos/);
});

// Etapa 4: a análise sintática passou a existir; o aviso agora é sobre a etapa 5
test("informa que a análise semântica ainda não foi implementada", () => {
  assert.match(processarCodigo("int x;").proximaEtapa, /semântica.*etapa 5/);
  assert.match(processarCodigo("int x;").proximaEtapa, /etapa 6/); // etapa 5: o aviso passou a falar da etapa 6
});

test("o resumo conta tokens por categoria, com todas as categorias presentes", () => {
  const { resumo } = processarCodigo("int x; x = 1; // fim");
  assert.deepStrictEqual(resumo.porCategoria, {
    PALAVRA_RESERVADA: 1,
    IDENTIFICADOR: 2,
    LITERAL_INTEIRO: 1,
    LITERAL_REAL: 0,
    LITERAL_CARACTERE: 0,
    OPERADOR: 1,
    DELIMITADOR: 2,
  });
  assert.strictEqual(resumo.tokens, 7);
  assert.strictEqual(resumo.comentarios, 1);
  assert.strictEqual(resumo.erros, 0);
});

test("erros além do limite entram no total do resumo e na mensagem", () => {
  const r = processarCodigo("@".repeat(130));
  assert.strictEqual(r.erros.length, 100);
  assert.strictEqual(r.resumo.erros, 130);
  assert.strictEqual(r.resumo.errosOmitidos, 30);
  assert.match(r.mensagem, /130 erros léxicos/);
});

test("conta linhas com finais LF, CRLF e CR", () => {
  assert.strictEqual(processarCodigo("int x;").resumo.linhas, 1);
  assert.strictEqual(processarCodigo("a\nb\nc").resumo.linhas, 3);
  assert.strictEqual(processarCodigo("a\r\nb\r\nc").resumo.linhas, 3);
  assert.strictEqual(processarCodigo("a\rb").resumo.linhas, 2);
  assert.strictEqual(processarCodigo("a\n").resumo.linhas, 2);
});

test("conta caracteres considerando acentos", () => {
  assert.strictEqual(processarCodigo("char c; c = 'ç';").resumo.caracteres, 16);
});
