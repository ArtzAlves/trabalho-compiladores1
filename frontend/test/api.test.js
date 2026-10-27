// Testes unitários do módulo de comunicação, com um fetch falso no lugar da rede.
import { test } from "node:test";
import assert from "node:assert";
import {
  enviarCodigo,
  verificarServidor,
  MENSAGEM_COMUNICACAO,
  MENSAGEM_INESPERADA,
} from "../public/js/api.js";

// Cria um fetch falso que registra as chamadas e devolve a resposta indicada
function fetchFalso(resposta) {
  const chamadas = [];
  const buscar = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    if (resposta instanceof Error) throw resposta;
    return typeof resposta === "function" ? resposta(url, opcoes) : resposta;
  };
  return { buscar, chamadas };
}

// Resposta de sucesso no contrato da etapa 3 (análise léxica)
const ANALISE = {
  sucesso: true,
  tokens: [{ tipo: "IDENTIFICADOR", lexema: "x", linha: 1, coluna: 1, descricao: "identificador" }],
  erros: [],
  comentarios: [],
  resumo: { linhas: 1, caracteres: 1, tokens: 1, erros: 0, errosOmitidos: 0, comentarios: 0, porCategoria: {} },
  proximaEtapa: "A análise sintática chega na etapa 4.",
};

const json = (status, corpo) => new Response(JSON.stringify(corpo), {
  status,
  headers: { "Content-Type": "application/json" },
});

test("envia POST /api/analisar com JSON {codigo} e cabeçalho correto", async () => {
  const codigo = 'int main() {\n  printf("%d\\n", 1); // ç 🚀 "aspas" \\ \t\n}';
  const { buscar, chamadas } = fetchFalso(json(200, { recebido: true, mensagem: "ok", ...ANALISE }));
  await enviarCodigo(codigo, { fetch: buscar });

  assert.strictEqual(chamadas.length, 1);
  assert.strictEqual(chamadas[0].url, "/api/analisar");
  assert.strictEqual(chamadas[0].opcoes.method, "POST");
  assert.strictEqual(chamadas[0].opcoes.headers["Content-Type"], "application/json");
  // O texto chega ao servidor exatamente como foi digitado
  assert.deepStrictEqual(JSON.parse(chamadas[0].opcoes.body), { codigo });
});

test("resposta 200 vira tipo sucesso com a análise léxica em resultado", async () => {
  const mensagem = "Análise léxica concluída: 1 token reconhecido, nenhum erro léxico.";
  const { buscar } = fetchFalso(json(200, { recebido: true, mensagem, ...ANALISE }));
  assert.deepStrictEqual(await enviarCodigo("x", { fetch: buscar }), { tipo: "sucesso", mensagem, resultado: ANALISE });
});

test("erros léxicos chegam como sucesso da comunicação, com resultado.sucesso false", async () => {
  const erro = { tipo: "ERRO_LEXICO", codigo: "CARACTERE_INVALIDO", lexema: "@", linha: 1, coluna: 1, mensagem: "m", dica: "d" };
  const { buscar } = fetchFalso(json(200, { recebido: true, mensagem: "com erros", ...ANALISE, sucesso: false, erros: [erro] }));
  const r = await enviarCodigo("@", { fetch: buscar });
  assert.strictEqual(r.tipo, "sucesso");
  assert.strictEqual(r.resultado.sucesso, false);
  assert.deepStrictEqual(r.resultado.erros, [erro]);
});

test("resposta 200 sem as listas de tokens e erros vira tipo inesperado", async () => {
  for (const corpo of [
    { recebido: true, mensagem: "Código recebido com sucesso.", resultado: { linhas: 1 } }, // contrato da etapa 2
    { recebido: true, mensagem: "x", tokens: [] },
    { recebido: true, mensagem: "x", tokens: "não é lista", erros: [] },
  ]) {
    const { buscar } = fetchFalso(json(200, corpo));
    assert.strictEqual((await enviarCodigo("x", { fetch: buscar })).tipo, "inesperado");
  }
});

test("erro de entrada do backend mantém tipo, código e mensagem", async () => {
  const erro = { tipo: "entrada", codigo: "CODIGO_MUITO_GRANDE", mensagem: "grande demais" };
  const { buscar } = fetchFalso(json(413, { recebido: false, erro }));
  assert.deepStrictEqual(await enviarCodigo("x", { fetch: buscar }), erro);
});

test("erro de contrato do backend vira tipo requisicao", async () => {
  const erro = { tipo: "requisicao", codigo: "CAMPO_AUSENTE", mensagem: "faltou" };
  const { buscar } = fetchFalso(json(400, { recebido: false, erro }));
  assert.deepStrictEqual(await enviarCodigo("x", { fetch: buscar }), erro);
});

test("erro interno (500) vira mensagem genérica, sem repassar detalhes", async () => {
  const { buscar } = fetchFalso(json(500, {
    recebido: false,
    erro: { tipo: "interno", codigo: "ERRO_INTERNO", mensagem: "detalhe do servidor" },
  }));
  assert.deepStrictEqual(await enviarCodigo("x", { fetch: buscar }), {
    tipo: "inesperado",
    mensagem: MENSAGEM_INESPERADA,
  });
});

test("falha de rede vira tipo comunicacao", async () => {
  const { buscar } = fetchFalso(new TypeError("Failed to fetch"));
  assert.deepStrictEqual(await enviarCodigo("x", { fetch: buscar }), {
    tipo: "comunicacao",
    mensagem: MENSAGEM_COMUNICACAO,
  });
});

for (const status of [502, 503, 504]) {
  test(`página HTML de erro ${status} do nginx (backend fora do ar) vira tipo comunicacao`, async () => {
    const { buscar } = fetchFalso(new Response("<html>Bad Gateway</html>", { status }));
    assert.strictEqual((await enviarCodigo("x", { fetch: buscar })).tipo, "comunicacao");
  });
}

test("servidor que não responde dentro do tempo limite vira tipo comunicacao", async () => {
  // fetch que só termina quando a requisição é abortada
  const buscar = (url, { signal }) =>
    new Promise((_, rejeitar) => signal.addEventListener("abort", () => rejeitar(new DOMException("", "AbortError"))));
  const inicio = Date.now();
  const r = await enviarCodigo("x", { fetch: buscar, tempoLimiteMs: 30 });
  assert.strictEqual(r.tipo, "comunicacao");
  assert.ok(Date.now() - inicio < 2000);
});

test("resposta 200 sem JSON ou fora do contrato vira tipo inesperado", async () => {
  for (const resposta of [
    new Response("ok", { status: 200 }),
    json(200, { outra: "coisa" }),
    json(418, { erro: "texto solto" }),
  ]) {
    const { buscar } = fetchFalso(resposta);
    assert.strictEqual((await enviarCodigo("x", { fetch: buscar })).tipo, "inesperado");
  }
});

test("verificarServidor indica se o healthcheck respondeu ok", async () => {
  assert.strictEqual(await verificarServidor({ fetch: fetchFalso(json(200, { status: "ok" })).buscar }), true);
  assert.strictEqual(await verificarServidor({ fetch: fetchFalso(json(502, {})).buscar }), false);
  assert.strictEqual(await verificarServidor({ fetch: fetchFalso(new TypeError("rede")).buscar }), false);
});
