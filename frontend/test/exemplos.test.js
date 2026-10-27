// Testes dos programas de exemplo.
import { test } from "node:test";
import assert from "node:assert";
import { EXEMPLOS, buscarExemplo } from "../public/js/exemplos.js";
import { validarCodigo } from "../public/js/validacao.js";

// Construções que ficaram fora do subconjunto MiniC (docs/minic.md)
const FORA_DO_ESCOPO = [/#include/, /\bfor\b/, /\bswitch\b/, /\bstruct\b/, /\bprintf\b/, /\bscanf\b/, /\[/, /->/];

test("há pelo menos três exemplos", () => {
  assert.ok(EXEMPLOS.length >= 3);
});

test("cada exemplo tem id único, título, descrição e código", () => {
  const ids = new Set();
  for (const exemplo of EXEMPLOS) {
    assert.match(exemplo.id, /^[a-z-]+$/);
    assert.ok(!ids.has(exemplo.id), `id repetido: ${exemplo.id}`);
    ids.add(exemplo.id);
    assert.ok(exemplo.titulo.trim(), `${exemplo.id} sem título`);
    assert.ok(exemplo.demonstra.trim(), `${exemplo.id} sem descrição`);
    assert.strictEqual(validarCodigo(exemplo.codigo).valido, true, `${exemplo.id} com código vazio`);
  }
});

for (const exemplo of EXEMPLOS.filter((e) => !e.comErros)) {
  test(`exemplo "${exemplo.id}" usa só construções do MiniC`, () => {
    assert.match(exemplo.codigo, /^int main\(\) \{\n/);
    assert.match(exemplo.codigo, /return 0;\n\}$/);
    for (const proibido of FORA_DO_ESCOPO) {
      assert.doesNotMatch(exemplo.codigo, proibido);
    }
  });
}

test("o exemplo com erros contém os erros que a descrição promete", () => {
  const { codigo } = buscarExemplo("com-erros");
  assert.match(codigo, /@/);
  assert.match(codigo, /x > \)/);
  assert.match(codigo, /x = x \+ 1\n/); // sem ponto e vírgula
});

test("há um exemplo de erros léxicos com os trechos de C que a descrição promete", () => {
  const { codigo, comErros } = buscarExemplo("erros-lexicos");
  assert.strictEqual(comErros, true);
  for (const trecho of ["#include", "preço", "007", "++", "&&", "1.;", '"fim"']) {
    assert.ok(codigo.includes(trecho), `falta ${trecho}`);
  }
});

test("o exemplo de comentários usa comentários de linha e de bloco e constantes de todos os tipos", () => {
  const { codigo } = buscarExemplo("comentarios");
  assert.match(codigo, /\/\/ /);
  assert.match(codigo, /\/\*.*\*\//);
  assert.match(codigo, /\d+\.\d+/);
  assert.match(codigo, /'[A-Z]'/);
  assert.match(codigo, /= \(nota1/);
});

test("só os exemplos marcados com comErros têm erros de propósito", () => {
  assert.deepStrictEqual(EXEMPLOS.filter((e) => e.comErros).map((e) => e.id), ["com-erros", "erros-lexicos"]);
});

test("buscarExemplo devolve undefined para id desconhecido", () => {
  assert.strictEqual(buscarExemplo("nao-existe"), undefined);
});
