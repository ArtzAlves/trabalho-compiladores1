// Teste de integração sem Docker: o módulo de comunicação do frontend (api.js)
// conversa com o backend real (Express) por HTTP de verdade.
// Requer as dependências do backend instaladas (cd backend && npm ci).
import { test, before, after } from "node:test";
import assert from "node:assert";
import { createRequire } from "node:module";
import { enviarCodigo, verificarServidor } from "../public/js/api.js";
import { EXEMPLOS } from "../public/js/exemplos.js";
import { indexarCodigo, intervalo, montarPassos } from "../public/js/passos.js";

const require = createRequire(import.meta.url);

let criarApp;
try {
  ({ criarApp } = require("../../backend/src/app.js"));
} catch {
  criarApp = null;
}
const pular = criarApp ? false : "dependências do backend não instaladas (rode npm ci em backend/)";

let servidor;
let base;

before(async () => {
  if (pular) return;
  servidor = criarApp({ registrarErro: () => {} }).listen(0);
  await new Promise((ok) => servidor.once("listening", ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => servidor?.close());

test("healthcheck do backend real responde ok", { skip: pular }, async () => {
  assert.strictEqual(await verificarServidor({ url: `${base}/api/saude` }), true);
});

for (const exemplo of EXEMPLOS) {
  test(`exemplo "${exemplo.id}" é analisado pelo backend real`, { skip: pular }, async () => {
    const r = await enviarCodigo(exemplo.codigo, { url: `${base}/api/analisar` });
    assert.strictEqual(r.tipo, "sucesso");
    assert.strictEqual(r.resultado.resumo.linhas, exemplo.codigo.split("\n").length);
    assert.strictEqual(r.resultado.resumo.caracteres, [...exemplo.codigo].length);
    assert.strictEqual(r.resultado.sucesso, !exemplo.comErros);
    assert.ok(r.resultado.tokens.length > 0);
  });
}

// Frontend e backend precisam contar linhas e colunas do mesmo jeito: o trecho
// que a interface destaca em cada posição tem de ser exatamente o lexema.
for (const [nome, codigo] of [
  ...EXEMPLOS.map((e) => [`exemplo ${e.id}`, e.codigo]),
  ["CRLF, acentos e emoji", "int x; /* ç 🚀 */\r\nx = 'a' @ 2;\r\n\t// fim ç\r\n\"Olá\" x"],
]) {
  test(`posições do backend batem com o texto na interface: ${nome}`, { skip: pular }, async () => {
    const r = await enviarCodigo(codigo, { url: `${base}/api/analisar` });
    const indice = indexarCodigo(codigo);
    for (const passo of montarPassos(r.resultado)) {
      const { inicio, fim } = intervalo(passo, indice);
      assert.strictEqual(indice.caracteres.slice(inicio, fim).join(""), passo.lexema, `${passo.linha}:${passo.coluna}`);
    }
  });
}

test("código só com espaços é recusado pelo backend mesmo sem passar pela interface", { skip: pular }, async () => {
  const r = await enviarCodigo("   \n  ", { url: `${base}/api/analisar` });
  assert.strictEqual(r.tipo, "entrada");
  assert.strictEqual(r.codigo, "CODIGO_EM_BRANCO");
});

test("código vazio é recusado pelo backend com a mesma mensagem da interface", { skip: pular }, async () => {
  const r = await enviarCodigo("", { url: `${base}/api/analisar` });
  assert.strictEqual(r.codigo, "CODIGO_VAZIO");
  assert.strictEqual(r.mensagem, "Informe um código-fonte antes de solicitar a análise.");
});

test("caracteres especiais chegam intactos (contagem confere dos dois lados)", { skip: pular }, async () => {
  const codigo = "char c; c = 'ç'; /* → ✓ 🚀 \"\\ */\r\nint x;";
  const r = await enviarCodigo(codigo, { url: `${base}/api/analisar` });
  assert.strictEqual(r.tipo, "sucesso");
  assert.strictEqual(r.resultado.resumo.caracteres, [...codigo].length);
  assert.strictEqual(r.resultado.resumo.linhas, 2);
});

test("servidor desligado resulta em falha de comunicação", { skip: pular }, async () => {
  const desligado = criarApp().listen(0);
  await new Promise((ok) => desligado.once("listening", ok));
  const porta = desligado.address().port;
  await new Promise((ok) => desligado.close(ok));

  const r = await enviarCodigo("int x;", { url: `http://127.0.0.1:${porta}/api/analisar` });
  assert.strictEqual(r.tipo, "comunicacao");
  assert.strictEqual(await verificarServidor({ url: `http://127.0.0.1:${porta}/api/saude` }), false);
});
