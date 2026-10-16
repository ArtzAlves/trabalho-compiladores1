// Testes do endpoint POST /api/analisar: contrato, códigos HTTP e tratamento de erros.
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert");
const { criarApp } = require("../src/app");
const { LIMITE_CARACTERES } = require("../src/validacao");

async function iniciar(app) {
  const servidor = app.listen(0);
  await new Promise((ok) => servidor.once("listening", ok));
  return { servidor, base: `http://127.0.0.1:${servidor.address().port}` };
}

function postar(base, corpo, cabecalhos = { "Content-Type": "application/json" }) {
  return fetch(`${base}/api/analisar`, {
    method: "POST",
    headers: cabecalhos,
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
}

// Confere o formato comum a todas as respostas de erro
async function esperarErro(resposta, status, tipo, codigo) {
  assert.strictEqual(resposta.status, status);
  assert.match(resposta.headers.get("content-type"), /application\/json/);
  const corpo = await resposta.json();
  assert.strictEqual(corpo.recebido, false);
  assert.strictEqual(corpo.erro.tipo, tipo);
  assert.strictEqual(corpo.erro.codigo, codigo);
  assert.strictEqual(typeof corpo.erro.mensagem, "string");
  assert.ok(corpo.erro.mensagem.length > 0);
  return corpo;
}

describe("POST /api/analisar", () => {
  let servidor;
  let base;

  before(async () => ({ servidor, base } = await iniciar(criarApp())));
  after(() => servidor.close());

  describe("requisições válidas", () => {
    test("responde 200 com o contrato documentado", async () => {
      const r = await postar(base, { codigo: "int main() {\n    return 0;\n}" });
      assert.strictEqual(r.status, 200);
      assert.match(r.headers.get("content-type"), /application\/json/);
      assert.deepStrictEqual(await r.json(), {
        recebido: true,
        mensagem: "Código recebido com sucesso.",
        resultado: {
          linhas: 3,
          caracteres: 28,
          analises: "As análises léxica e sintática serão implementadas nas próximas etapas.",
        },
      });
    });

    test("aceita o exemplo em C do enunciado, mesmo fora do subconjunto MiniC", async () => {
      const codigo = '#include <stdio.h> int main() { int numero = 10; printf("%d\\n", numero); return 0; }';
      const r = await postar(base, { codigo });
      assert.strictEqual(r.status, 200);
      assert.strictEqual((await r.json()).recebido, true);
    });

    test("aceita código com erros intencionais", async () => {
      const r = await postar(base, { codigo: "int main( { x = = 3 @ }" });
      assert.strictEqual(r.status, 200);
    });

    test("aceita caracteres especiais e conta acentos corretamente", async () => {
      const r = await postar(base, { codigo: "char c; c = 'ç'; /* → ✓ 🚀 */" });
      assert.strictEqual(r.status, 200);
      assert.strictEqual((await r.json()).resultado.caracteres, 28);
    });

    test("aceita Content-Type com charset", async () => {
      const r = await postar(base, { codigo: "int x;" }, { "Content-Type": "application/json; charset=utf-8" });
      assert.strictEqual(r.status, 200);
    });
  });

  describe("entradas inválidas do usuário", () => {
    test("código vazio responde 400 CODIGO_VAZIO com a mensagem orientadora", async () => {
      const corpo = await esperarErro(await postar(base, { codigo: "" }), 400, "entrada", "CODIGO_VAZIO");
      assert.strictEqual(corpo.erro.mensagem, "Informe um código-fonte antes de solicitar a análise.");
    });

    test("código só com espaços responde 400 CODIGO_EM_BRANCO", async () => {
      await esperarErro(await postar(base, { codigo: "  \n\t  " }), 400, "entrada", "CODIGO_EM_BRANCO");
    });

    test("código acima do limite responde 413", async () => {
      const r = await postar(base, { codigo: "x".repeat(LIMITE_CARACTERES + 1) });
      await esperarErro(r, 413, "entrada", "CODIGO_MUITO_GRANDE");
    });

    test("corpo HTTP acima do limite do servidor responde 413 em JSON", async () => {
      const r = await postar(base, { codigo: "x".repeat(300 * 1024) });
      await esperarErro(r, 413, "entrada", "CODIGO_MUITO_GRANDE");
    });
  });

  describe("requisições fora do contrato", () => {
    test("campo codigo ausente responde 400 CAMPO_AUSENTE", async () => {
      await esperarErro(await postar(base, {}), 400, "requisicao", "CAMPO_AUSENTE");
      await esperarErro(await postar(base, { code: "int x;" }), 400, "requisicao", "CAMPO_AUSENTE");
    });

    test("campo codigo com tipo errado responde 400 CAMPO_TIPO_INVALIDO", async () => {
      for (const codigo of [null, 42, ["int x;"], { a: 1 }]) {
        await esperarErro(await postar(base, { codigo }), 400, "requisicao", "CAMPO_TIPO_INVALIDO");
      }
    });

    test("corpo JSON que não é objeto responde 400 CORPO_INVALIDO", async () => {
      await esperarErro(await postar(base, '["int x;"]'), 400, "requisicao", "CORPO_INVALIDO");
    });

    test("JSON malformado responde 400 JSON_INVALIDO sem expor detalhes internos", async () => {
      const r = await postar(base, '{"codigo": "int x;"');
      const corpo = await esperarErro(r, 400, "requisicao", "JSON_INVALIDO");
      assert.doesNotMatch(JSON.stringify(corpo), /SyntaxError|at |node_modules|\/app\//);
    });

    test("valores primitivos em JSON são rejeitados", async () => {
      // express.json, no modo estrito, só aceita objeto ou vetor
      await esperarErro(await postar(base, '"int x;"'), 400, "requisicao", "JSON_INVALIDO");
    });

    test("corpo sem Content-Type JSON responde 415", async () => {
      const r = await postar(base, "int x;", { "Content-Type": "text/plain" });
      await esperarErro(r, 415, "requisicao", "TIPO_CONTEUDO_INVALIDO");
    });

    test("requisição sem corpo responde 415", async () => {
      const r = await fetch(`${base}/api/analisar`, { method: "POST" });
      await esperarErro(r, 415, "requisicao", "TIPO_CONTEUDO_INVALIDO");
    });

    test("métodos diferentes de POST respondem 405 com cabeçalho Allow", async () => {
      for (const method of ["GET", "PUT", "DELETE"]) {
        const r = await fetch(`${base}/api/analisar`, { method });
        assert.strictEqual(r.headers.get("allow"), "POST");
        await esperarErro(r, 405, "requisicao", "METODO_NAO_PERMITIDO");
      }
    });
  });

  describe("compatibilidade com a etapa 1", () => {
    test("rotas anteriores continuam respondendo", async () => {
      assert.deepStrictEqual(await (await fetch(`${base}/api/saude`)).json(), { status: "ok" });
      assert.strictEqual((await (await fetch(`${base}/api/ola`)).json()).mensagem, "Hello, World!");
      assert.strictEqual((await fetch(`${base}/api/nao-existe`)).status, 404);
    });

    test("não anuncia a tecnologia do servidor", async () => {
      const r = await fetch(`${base}/api/saude`);
      assert.strictEqual(r.headers.get("x-powered-by"), null);
    });
  });
});

describe("POST /api/analisar com erro inesperado no processamento", () => {
  let servidor;
  let base;
  const registrados = [];

  before(async () => {
    const app = criarApp({
      processar: () => {
        throw new Error("falha simulada em /app/src/segredo.js");
      },
      registrarErro: (erro) => registrados.push(erro),
    });
    ({ servidor, base } = await iniciar(app));
  });
  after(() => servidor.close());

  test("responde 500 com mensagem genérica, sem pilha nem caminhos internos", async () => {
    const r = await postar(base, { codigo: "int x;" });
    const corpo = await esperarErro(r, 500, "interno", "ERRO_INTERNO");
    const texto = JSON.stringify(corpo);
    assert.doesNotMatch(texto, /segredo|falha simulada|\/app\/|Error|at /);
  });

  test("registra o erro real no log do servidor", () => {
    assert.ok(registrados.length >= 1);
    assert.match(registrados[0].message, /falha simulada/);
  });
});
