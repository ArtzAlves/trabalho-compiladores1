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
    test("responde 200 com o contrato documentado (tokens, erros e resumo)", async () => {
      const r = await postar(base, { codigo: "int main() {\n    return 0;\n}" });
      assert.strictEqual(r.status, 200);
      assert.match(r.headers.get("content-type"), /application\/json/);
      const corpo = await r.json();
      assert.deepStrictEqual(Object.keys(corpo).sort(), [
        "comentarios", "erros", "mensagem", "proximaEtapa", "recebido", "resumo", "semantico", "sintatico", "sucesso", "tokens",
      ]); // etapa 5: entrou o campo "semantico"; os demais continuam iguais
      assert.strictEqual(corpo.recebido, true);
      assert.strictEqual(corpo.sucesso, true);
      assert.strictEqual(corpo.mensagem, "Análise léxica concluída: 9 tokens reconhecidos, nenhum erro léxico.");
      assert.deepStrictEqual(corpo.erros, []);
      assert.deepStrictEqual(corpo.tokens.slice(0, 2), [
        { tipo: "PALAVRA_RESERVADA", lexema: "int", linha: 1, coluna: 1, descricao: "palavra reservada: tipo inteiro" },
        { tipo: "IDENTIFICADOR", lexema: "main", linha: 1, coluna: 5, descricao: "identificador (nome escolhido pelo programador)" },
      ]);
      assert.deepStrictEqual(
        corpo.tokens.map((t) => [t.lexema, t.linha, t.coluna]),
        [["int", 1, 1], ["main", 1, 5], ["(", 1, 9], [")", 1, 10], ["{", 1, 12], ["return", 2, 5], ["0", 2, 12], [";", 2, 13], ["}", 3, 1]],
      );
      assert.strictEqual(corpo.resumo.linhas, 3);
      assert.strictEqual(corpo.resumo.caracteres, 28);
      assert.strictEqual(corpo.resumo.tokens, 9);
      assert.match(corpo.proximaEtapa, /semântica.*etapa 5/); // etapa 4: o aviso passou a falar da próxima etapa
    });

    test("o exemplo de resposta do enunciado é reproduzido", async () => {
      const corpo = await (await postar(base, { codigo: "int numero = 10;" })).json();
      assert.deepStrictEqual(
        corpo.tokens.map(({ tipo, lexema, linha, coluna }) => ({ tipo, lexema, linha, coluna })),
        [
          { tipo: "PALAVRA_RESERVADA", lexema: "int", linha: 1, coluna: 1 },
          { tipo: "IDENTIFICADOR", lexema: "numero", linha: 1, coluna: 5 },
          { tipo: "OPERADOR", lexema: "=", linha: 1, coluna: 12 },
          { tipo: "LITERAL_INTEIRO", lexema: "10", linha: 1, coluna: 14 },
          { tipo: "DELIMITADOR", lexema: ";", linha: 1, coluna: 16 },
        ],
      );
    });

    test("erro léxico responde 200 com sucesso false, erros localizados e tokens válidos", async () => {
      const r = await postar(base, { codigo: "int x;\nx = 10 @ 2;" });
      assert.strictEqual(r.status, 200);
      const corpo = await r.json();
      assert.strictEqual(corpo.recebido, true);
      assert.strictEqual(corpo.sucesso, false);
      assert.deepStrictEqual(corpo.erros, [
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
      assert.strictEqual(corpo.tokens.length, 8);
      assert.strictEqual(corpo.resumo.erros, 1);
    });

    test("código C fora do MiniC é analisado e os trechos fora do escopo viram erros didáticos", async () => {
      const codigo = '#include <stdio.h> int main() { int numero = 10; printf("%d\\n", numero); return 0; }';
      const r = await postar(base, { codigo });
      assert.strictEqual(r.status, 200);
      const corpo = await r.json();
      assert.strictEqual(corpo.recebido, true);
      assert.deepStrictEqual(corpo.erros.map((e) => e.codigo), ["DIRETIVA_FORA_DO_MINIC"]);
    });

    test("código com erros sintáticos, mas tokens válidos, é tokenizado com sucesso", async () => {
      const corpo = await (await postar(base, { codigo: "int main( { x = = 3 }" })).json();
      assert.strictEqual(corpo.sucesso, true);
      assert.strictEqual(corpo.tokens.length, 9);
    });

    test("código com vários erros léxicos devolve todos", async () => {
      const corpo = await (await postar(base, { codigo: "int main( { x = = 3 @ }\n x++; y = 1e5;" })).json();
      assert.deepStrictEqual(corpo.erros.map((e) => e.codigo), ["CARACTERE_INVALIDO", "SIMBOLO_FORA_DO_MINIC", "NUMERO_MALFORMADO"]);
    });

    test("aceita caracteres especiais e conta acentos corretamente", async () => {
      const r = await postar(base, { codigo: "char c; c = 'ç'; /* → ✓ 🚀 */" });
      assert.strictEqual(r.status, 200);
      const corpo = await r.json();
      assert.strictEqual(corpo.resumo.caracteres, 28);
      assert.deepStrictEqual(corpo.erros.map((e) => e.codigo), ["CARACTERE_FORA_DO_ASCII"]);
      assert.strictEqual(corpo.comentarios.length, 1);
    });

    test("aceita Content-Type com charset", async () => {
      const r = await postar(base, { codigo: "int x;" }, { "Content-Type": "application/json; charset=utf-8" });
      assert.strictEqual(r.status, 200);
    });

    test("código no limite de tamanho é respondido", async () => {
      const r = await postar(base, { codigo: "x;".repeat(LIMITE_CARACTERES / 2) });
      assert.strictEqual(r.status, 200);
      assert.strictEqual((await r.json()).resumo.tokens, LIMITE_CARACTERES);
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

// Etapa 4: campo "sintatico" de POST /api/analisar e rota GET /api/gramatica
describe("POST /api/analisar — análise sintática (etapa 4)", () => {
  let servidor;
  let base;
  const analisar = async (codigo) => {
    const r = await postar(base, { codigo });
    assert.strictEqual(r.status, 200);
    return r.json();
  };

  before(async () => ({ servidor, base } = await iniciar(criarApp())));
  after(() => servidor.close());

  test("código válido devolve tokens, AST e sucesso", async () => {
    const corpo = await analisar("int main() {\n    int resultado = 10 + 5 * 2;\n    return 0;\n}");
    assert.strictEqual(corpo.sucesso, true);
    assert.strictEqual(corpo.tokens.length, 18);
    assert.deepStrictEqual(Object.keys(corpo.sintatico), ["executado", "motivo", "sucesso", "tecnica", "erros", "errosOmitidos", "ast", "slr1", "passos"]);
    assert.deepStrictEqual(
      [corpo.sintatico.executado, corpo.sintatico.motivo, corpo.sintatico.sucesso, corpo.sintatico.tecnica, corpo.sintatico.erros],
      [true, null, true, "LL(1)", []],
    );
    const declaracao = corpo.sintatico.ast.filhos[0].filhos[0];
    assert.deepStrictEqual(declaracao.atributos, { tipoDado: "int", nome: "resultado" });
    const soma = declaracao.filhos[0];
    assert.deepStrictEqual([soma.tipo, soma.atributos.operador, soma.filhos[0].atributos.valor], ["OperacaoBinaria", "+", "10"]);
    assert.deepStrictEqual([soma.filhos[1].atributos.operador, soma.filhos[1].filhos.map((f) => f.atributos.valor)], ["*", ["5", "2"]]);
    assert.deepStrictEqual(corpo.sintatico.slr1, { sucesso: true, erro: null, mesmaAst: true });
    assert.ok(Array.isArray(corpo.sintatico.passos.ll1) && Array.isArray(corpo.sintatico.passos.slr1));
    assert.match(corpo.proximaEtapa, /semântica.*etapa 5/);
  });

  test("erro sintático devolve os erros, AST nula e HTTP 200", async () => {
    const corpo = await analisar("int main() {\n    int x = 1\n}");
    assert.strictEqual(corpo.recebido, true);
    assert.strictEqual(corpo.sucesso, true, "sucesso continua sendo o da análise léxica");
    assert.deepStrictEqual(corpo.erros, []);
    assert.strictEqual(corpo.sintatico.sucesso, false);
    assert.strictEqual(corpo.sintatico.ast, null);
    assert.strictEqual(corpo.sintatico.erros.length, 1);
    const erro = corpo.sintatico.erros[0];
    assert.deepStrictEqual(Object.keys(erro), ["tipo", "codigo", "linha", "coluna", "encontrado", "esperado", "regra", "mensagem", "dica"]);
    assert.deepStrictEqual([erro.tipo, erro.linha, erro.coluna, erro.encontrado], ["ERRO_SINTATICO", 3, 1, "}"]);
    assert.ok(erro.esperado.includes("';'"));
  });

  test("erro léxico: tokens e erros léxicos continuam na resposta, e o parser não é executado", async () => {
    const corpo = await analisar("int main() {\n    int x;\n    x = 10 @ 2;\n    return 0;\n}");
    assert.strictEqual(corpo.sucesso, false);
    assert.strictEqual(corpo.erros.length, 1);
    assert.strictEqual(corpo.erros[0].tipo, "ERRO_LEXICO");
    assert.ok(corpo.tokens.length > 0);
    assert.strictEqual(corpo.sintatico.executado, false);
    assert.strictEqual(corpo.sintatico.ast, null);
    assert.deepStrictEqual(corpo.sintatico.erros, []);
    assert.match(corpo.sintatico.motivo, /erro léxico/);
  });

  test("entrada vazia continua sendo tratada como na etapa 2", async () => {
    await esperarErro(await postar(base, { codigo: "" }), 400, "entrada", "CODIGO_VAZIO");
    await esperarErro(await postar(base, { codigo: "  \n\t" }), 400, "entrada", "CODIGO_EM_BRANCO");
  });

  test("a resposta de erro sintático não expõe detalhes internos", async () => {
    const texto = JSON.stringify(await analisar("int main() { x = = 3 }"));
    assert.doesNotMatch(texto, /node_modules|\.js:\d+|at Object\.|\/app\/|stack/i);
  });

  test("GET /api/gramatica devolve a EBNF e as tabelas, sem conflitos", async () => {
    const r = await fetch(`${base}/api/gramatica`);
    assert.strictEqual(r.status, 200);
    const g = await r.json();
    assert.strictEqual(g.ebnf.length, 16);
    assert.match(g.ebnf[0], /^programa = /);
    assert.deepStrictEqual([g.ll1.conflitos, g.slr1.conflitos], [[], []]);
    assert.strictEqual(g.ll1.producoes[0], "Programa → int main ( ) Bloco");
    assert.deepStrictEqual(g.ll1.follow.Itens, ["}"]);
    assert.strictEqual(typeof g.ll1.tabela.Fator.id, "number");
    assert.strictEqual(g.slr1.acao.length, g.slr1.estados.length);
    assert.strictEqual(g.slr1.acao[0].int[0], "e");
    assert.ok(g.slr1.acao.some((linha) => linha.$ === "ac"));
  });
});

// Etapa 5: campo "semantico" (tabela de símbolos e erros semânticos)
describe("POST /api/analisar — análise semântica (etapa 5)", () => {
  let servidor;
  let base;
  before(async () => ({ servidor, base } = await iniciar(criarApp())));
  after(() => servidor.close());

  const analisar = async (codigo) => {
    const r = await postar(base, { codigo });
    assert.strictEqual(r.status, 200);
    return r.json();
  };
  const CAMPOS = ["executado", "motivo", "sucesso", "estrategia", "tabelaSimbolos", "escopos", "erros", "alertas", "anotacoes", "resumo", "passos", "passosOmitidos"];

  test("código válido: tokens, AST, tabela de símbolos e sucesso nas três análises", async () => {
    const corpo = await analisar("int main() {\n    int resultado = 10 + 5 * 2;\n    return resultado;\n}");
    assert.deepStrictEqual([corpo.sucesso, corpo.sintatico.sucesso, corpo.semantico.sucesso], [true, true, true]);
    assert.ok(corpo.tokens.length > 0 && corpo.sintatico.ast);
    assert.deepStrictEqual(Object.keys(corpo.semantico), CAMPOS);
    const r = corpo.semantico.tabelaSimbolos.find((s) => s.nome === "resultado");
    assert.deepStrictEqual([r.tipo, r.escopo, r.linha, r.coluna, r.inicializado], ["int", "main", 2, 9, true]);
    assert.deepStrictEqual([corpo.semantico.erros, corpo.semantico.alertas], [[], []]);
  });

  test("erro semântico: HTTP 200, erros com regra e posição, tabela parcial preservada", async () => {
    const corpo = await analisar("int main() {\n    int x = 10;\n    total = x + 5;\n    return 0;\n}");
    assert.strictEqual(corpo.sucesso, true, "léxico ok");
    assert.strictEqual(corpo.sintatico.sucesso, true, "sintático ok");
    assert.strictEqual(corpo.semantico.sucesso, false);
    const [erro] = corpo.semantico.erros;
    assert.deepStrictEqual([erro.tipo, erro.regra, erro.linha, erro.coluna], ["ERRO_SEMANTICO", "IDENTIFICADOR_NAO_DECLARADO", 3, 5]);
    assert.match(erro.mensagem, /'total'/);
    assert.deepStrictEqual(corpo.semantico.tabelaSimbolos.map((s) => s.nome), ["main", "x"]);
  });

  test("erro sintático: a análise semântica não é executada, e o motivo é informado", async () => {
    const corpo = await analisar("int main() {\n    int x = 1\n}");
    assert.strictEqual(corpo.sintatico.sucesso, false);
    assert.deepStrictEqual(Object.keys(corpo.semantico), CAMPOS);
    assert.deepStrictEqual([corpo.semantico.executado, corpo.semantico.sucesso, corpo.semantico.tabelaSimbolos, corpo.semantico.erros], [false, false, [], []]);
    assert.match(corpo.semantico.motivo, /erro sintático/);
  });

  test("erro léxico: nem a sintática nem a semântica são executadas", async () => {
    const corpo = await analisar("int main() {\n    int x = 10 @ 2;\n}");
    assert.strictEqual(corpo.sucesso, false);
    assert.strictEqual(corpo.sintatico.executado, false);
    assert.strictEqual(corpo.semantico.executado, false);
    assert.match(corpo.semantico.motivo, /erro léxico/);
  });

  test("campos das etapas 3 e 4 continuam com o mesmo formato", async () => {
    const corpo = await analisar("int main() {\n    int x = 10;\n    total = x + 5;\n    return 0;\n}");
    assert.deepStrictEqual(Object.keys(corpo.sintatico), ["executado", "motivo", "sucesso", "tecnica", "erros", "errosOmitidos", "ast", "slr1", "passos"]);
    assert.deepStrictEqual(Object.keys(corpo.tokens[0]), ["tipo", "lexema", "linha", "coluna", "descricao"]);
    assert.deepStrictEqual(Object.keys(corpo.resumo), ["linhas", "caracteres", "tokens", "erros", "errosOmitidos", "comentarios", "porCategoria"]);
  });

  test("entrada vazia continua sendo recusada como na etapa 2", async () => {
    await esperarErro(await postar(base, { codigo: "" }), 400, "entrada", "CODIGO_VAZIO");
  });

  test("a resposta com erros semânticos não expõe detalhes internos", async () => {
    const texto = JSON.stringify(await analisar("int main() {\n    a = b / 0;\n    if (a) { }\n    return 1.5;\n}"));
    assert.doesNotMatch(texto, /node_modules|\.js:\d+|at Object\.|\/app\/|stack/i);
  });
});

// Etapa 5: logs visíveis (opcional) — uma linha por análise, sem o código do estudante
describe("log de cada análise", () => {
  test("registra o resultado das três fases e as regras violadas", async () => {
    const linhas = [];
    const app = criarApp({ registrarAnalise: (linha) => linhas.push(linha) });
    const { servidor, base } = await iniciar(app);
    try {
      await postar(base, { codigo: "int main() {\n    int segredo = 1;\n    total = segredo;\n    return 0;\n}" });
      await postar(base, { codigo: "int main() { int x = 1 }" });
    } finally {
      servidor.close();
    }
    assert.strictEqual(linhas.length, 2);
    assert.match(linhas[0], /^\[analisar\] 5 linha\(s\), \d+ token\(s\) \| léxico: ok \| sintático: ok \| semântico: 1 erro\(s\), 0 alerta\(s\), 2 símbolo\(s\) \[IDENTIFICADOR_NAO_DECLARADO@3:5\] \| \d+ ms$/);
    assert.match(linhas[1], /sintático: 1 erro\(s\) \| semântico: não executado/);
    assert.doesNotMatch(linhas.join("\n"), /segredo/, "o log não copia o código");
  });

  test("uma falha no log não derruba a análise", async () => {
    const app = criarApp({ registrarAnalise: () => { throw new Error("disco cheio"); } });
    const { servidor, base } = await iniciar(app);
    try {
      const r = await postar(base, { codigo: "int main() { return 0; }" });
      assert.strictEqual(r.status, 200);
    } finally {
      servidor.close();
    }
  });
});
