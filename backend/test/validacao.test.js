// Testes unitários da validação do corpo de POST /api/analisar.
const { test } = require("node:test");
const assert = require("node:assert");
const { validarRequisicao, contarCaracteres, LIMITE_CARACTERES, MENSAGENS } = require("../src/validacao");

test("aceita um programa MiniC válido e devolve o código sem alteração", () => {
  const codigo = "int main() {\n    int numero;\n    numero = 10;\n    return 0;\n}";
  assert.deepStrictEqual(validarRequisicao({ codigo }), { valido: true, codigo });
});

test("aceita código com erros intencionais: a validação não é análise sintática", () => {
  const codigo = "int main( { x = = 3 @ }";
  assert.strictEqual(validarRequisicao({ codigo }).valido, true);
});

test("aceita caracteres especiais, acentos e emoji", () => {
  const codigo = 'char c; c = \'ç\'; /* ação → ✓ 🚀 */ printf("%d\\n", 1); \t\\';
  assert.deepStrictEqual(validarRequisicao({ codigo }), { valido: true, codigo });
});

test("preserva espaços nas bordas do código válido", () => {
  const codigo = "\n\n   int main() { return 0; }   \n";
  assert.strictEqual(validarRequisicao({ codigo }).codigo, codigo);
});

test("ignora campos extras no corpo", () => {
  assert.strictEqual(validarRequisicao({ codigo: "int x;", outro: 1 }).valido, true);
});

test("rejeita código vazio como erro de entrada", () => {
  assert.deepStrictEqual(validarRequisicao({ codigo: "" }), {
    valido: false,
    status: 400,
    erro: { tipo: "entrada", codigo: "CODIGO_VAZIO", mensagem: MENSAGENS.CODIGO_VAZIO },
  });
});

for (const [descricao, codigo] of [
  ["espaços", "     "],
  ["tabulações e quebras de linha", "\t\n\r\n  \t"],
  ["espaços Unicode (não separável)", "  "],
]) {
  test(`rejeita código só com ${descricao}`, () => {
    const r = validarRequisicao({ codigo });
    assert.strictEqual(r.valido, false);
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.erro.tipo, "entrada");
    assert.strictEqual(r.erro.codigo, "CODIGO_EM_BRANCO");
  });
}

test("rejeita corpo que não é objeto", () => {
  for (const corpo of [undefined, null, "int x;", 42, ["int x;"]]) {
    const r = validarRequisicao(corpo);
    assert.strictEqual(r.status, 400, `corpo ${JSON.stringify(corpo)}`);
    assert.strictEqual(r.erro.codigo, "CORPO_INVALIDO");
    assert.strictEqual(r.erro.tipo, "requisicao");
  }
});

test("rejeita objeto sem o campo codigo", () => {
  for (const corpo of [{}, { code: "int x;" }, { codigo: undefined }]) {
    const r = validarRequisicao(corpo);
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.erro.codigo, "CAMPO_AUSENTE");
  }
});

test("rejeita codigo que não é texto", () => {
  for (const codigo of [null, 10, true, ["int x;"], { texto: "int x;" }]) {
    const r = validarRequisicao({ codigo });
    assert.strictEqual(r.status, 400, `codigo ${JSON.stringify(codigo)}`);
    assert.strictEqual(r.erro.codigo, "CAMPO_TIPO_INVALIDO");
  }
});

test("aceita código exatamente no limite de tamanho e rejeita acima dele", () => {
  assert.strictEqual(validarRequisicao({ codigo: "a".repeat(LIMITE_CARACTERES) }).valido, true);
  const r = validarRequisicao({ codigo: "a".repeat(LIMITE_CARACTERES + 1) });
  assert.strictEqual(r.status, 413);
  assert.strictEqual(r.erro.codigo, "CODIGO_MUITO_GRANDE");
});

test("o limite conta caracteres, não unidades UTF-16", () => {
  // Cada emoji ocupa 2 unidades UTF-16 mas é 1 caractere
  assert.strictEqual(validarRequisicao({ codigo: "🚀".repeat(LIMITE_CARACTERES) }).valido, true);
});

test("contarCaracteres conta acentos e emoji como um caractere", () => {
  assert.strictEqual(contarCaracteres("ação"), 4);
  assert.strictEqual(contarCaracteres("a🚀b"), 3);
  assert.strictEqual(contarCaracteres(""), 0);
});
