// Testes unitários do processamento do código já validado.
const { test } = require("node:test");
const assert = require("node:assert");
const { processarCodigo } = require("../src/processamento");

test("confirma o recebimento e informa que as análises virão depois", () => {
  const r = processarCodigo("int x;");
  assert.strictEqual(r.mensagem, "Código recebido com sucesso.");
  assert.match(r.resultado.analises, /próximas etapas/);
});

test("conta linhas com finais LF, CRLF e CR", () => {
  assert.strictEqual(processarCodigo("int x;").resultado.linhas, 1);
  assert.strictEqual(processarCodigo("a\nb\nc").resultado.linhas, 3);
  assert.strictEqual(processarCodigo("a\r\nb\r\nc").resultado.linhas, 3);
  assert.strictEqual(processarCodigo("a\rb").resultado.linhas, 2);
  assert.strictEqual(processarCodigo("a\n").resultado.linhas, 2);
});

test("conta caracteres considerando acentos", () => {
  assert.strictEqual(processarCodigo("char c; c = 'ç';").resultado.caracteres, 16);
});
