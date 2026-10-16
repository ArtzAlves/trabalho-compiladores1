// Teste de integração sem Docker: o módulo de comunicação do frontend (api.js)
// conversa com o backend real (Express) por HTTP de verdade.
// Requer as dependências do backend instaladas (cd backend && npm ci).
import { test, before, after } from "node:test";
import assert from "node:assert";
import { createRequire } from "node:module";
import { enviarCodigo, verificarServidor } from "../public/js/api.js";
import { EXEMPLOS } from "../public/js/exemplos.js";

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
  test(`exemplo "${exemplo.id}" é recebido pelo backend real`, { skip: pular }, async () => {
    const r = await enviarCodigo(exemplo.codigo, { url: `${base}/api/analisar` });
    assert.strictEqual(r.tipo, "sucesso");
    assert.strictEqual(r.resultado.linhas, exemplo.codigo.split("\n").length);
    assert.strictEqual(r.resultado.caracteres, [...exemplo.codigo].length);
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
  assert.strictEqual(r.resultado.caracteres, [...codigo].length);
  assert.strictEqual(r.resultado.linhas, 2);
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
