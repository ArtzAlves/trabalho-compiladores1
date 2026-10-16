// Testes da API usando o executor nativo do Node (node --test).
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { criarApp } = require("../src/app");

const app = criarApp();

let servidor;
let base;

before(async () => {
  servidor = app.listen(0);
  await new Promise((ok) => servidor.once("listening", ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => servidor.close());

test("GET /api/saude responde ok", async () => {
  const r = await fetch(`${base}/api/saude`);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(await r.json(), { status: "ok" });
});

test("GET /api/ola responde Hello, World!", async () => {
  const r = await fetch(`${base}/api/ola`);
  assert.strictEqual(r.status, 200);
  const corpo = await r.json();
  assert.strictEqual(corpo.mensagem, "Hello, World!");
});

test("rota inexistente responde 404", async () => {
  const r = await fetch(`${base}/api/nao-existe`);
  assert.strictEqual(r.status, 404);
});
