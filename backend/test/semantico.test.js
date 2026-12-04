// Testes do analisador semântico (etapa 5).
//
// Os casos foram escritos a partir das regras de docs/semantica.md e dos casos
// CT-M de docs/casos-de-teste.md, e não a partir da saída do analisador: para cada regra há um programa válido (nenhum
// diagnóstico daquela regra) e um ou mais programas que a violam, com a linha,
// a coluna e o nó da AST esperados conferidos à mão.
const { test, describe } = require("node:test");
const assert = require("node:assert");
const { processarCodigo } = require("../src/processamento");
const { analisarSemantica, REGRAS, MAX_PASSOS_SEMANTICOS } = require("../src/semantico");

const programa = (...linhas) => `int main() {\n${linhas.map((l) => `    ${l}`).join("\n")}\n}`;
const semantico = (codigo) => {
  const resposta = processarCodigo(codigo);
  assert.strictEqual(resposta.sintatico.sucesso, true, `o programa de teste deveria ser sintaticamente válido: ${JSON.stringify(resposta.sintatico.erros)}`);
  return resposta.semantico;
};
const diagnosticos = (s) => [...s.erros, ...s.alertas];
const regras = (s) => diagnosticos(s).map((d) => d.regra).sort();
const daRegra = (s, regra) => diagnosticos(s).filter((d) => d.regra === regra);
const simbolo = (s, nome, escopo) => s.tabelaSimbolos.find((x) => x.nome === nome && (!escopo || x.escopo === escopo));

describe("programas válidos", () => {
  test("programa do enunciado: sem erros, com a tabela de símbolos esperada", () => {
    const s = semantico(programa("int resultado = 10 + 5 * 2;", "return resultado;"));
    assert.deepStrictEqual([s.executado, s.sucesso, s.erros, s.alertas], [true, true, [], []]);
    const r = simbolo(s, "resultado");
    assert.deepStrictEqual(
      [r.nome, r.categoria, r.tipo, r.escopo, r.linha, r.coluna, r.inicializado, r.usado],
      ["resultado", "variável", "int", "main", 2, 9, true, true],
    );
  });

  test("os exemplos válidos da interface não têm erro semântico", async () => {
    const { EXEMPLOS } = await import("../../frontend/public/js/exemplos.js");
    for (const exemplo of EXEMPLOS.filter((e) => !e.comErros && !e.comErrosSemanticos)) {
      const s = processarCodigo(exemplo.codigo).semantico;
      assert.strictEqual(s.executado, true, exemplo.id);
      assert.deepStrictEqual(s.erros, [], `${exemplo.id}: ${s.erros.map((e) => e.mensagem).join(" | ")}`);
    }
  });

  test("main entra no escopo global como função int", () => {
    const s = semantico(programa("return 0;"));
    assert.deepStrictEqual(s.tabelaSimbolos, [
      {
        id: 0, nome: "main", categoria: "função", tipo: "int", escopo: "global", escopoId: 0, nivel: 0,
        linha: 1, coluna: 5, linhaFim: 1, colunaFim: 8, inicializado: true, inicializadoNaDeclaracao: true,
        usado: false, usos: [], atribuicoes: [], sombreia: null,
        no: { tipo: "Programa", rotulo: "Programa", linha: 1, coluna: 1, linhaFim: 3, colunaFim: 1 },
      },
    ]);
    assert.deepStrictEqual(s.escopos.map((e) => [e.nome, e.tipo, e.pai, e.nivel]), [["global", "global", null, 0], ["main", "função", 0, 1]]);
  });

  test("alargamentos permitidos: char → int → float, sem diagnóstico", () => {
    const s = semantico(programa("char c = 'a';", "int i = c;", "float f = i;", "f = c + i * 2;", "return i + c;", "f = f;"));
    assert.deepStrictEqual(s.erros, []);
    assert.deepStrictEqual(regras(s), ["CODIGO_INALCANCAVEL"]);
  });

  test("int constante pequena cabe em char", () => {
    const s = semantico(programa("char c = 65;", "c = 127;", "return c;"));
    assert.deepStrictEqual(diagnosticos(s), []);
  });

  test("valores lógicos podem ser comparados com == e !=", () => {
    const s = semantico(programa("int a = 1;", "if ((a < 2) == (a > 0)) { a = 2; }", "while ((a < 2) != (a > 5)) { a = a + 1; }", "return a;"));
    assert.deepStrictEqual(diagnosticos(s), []);
  });
});

describe("regra IDENTIFICADOR_NAO_DECLARADO", () => {
  test("exemplo do enunciado: 'total' usado sem declaração", () => {
    const s = semantico("int main() {\n    int x = 10;\n    total = x + 5;\n    return 0;\n}");
    assert.strictEqual(s.sucesso, false);
    assert.strictEqual(s.erros.length, 1);
    const e = s.erros[0];
    assert.deepStrictEqual([e.tipo, e.gravidade, e.regra, e.linha, e.coluna, e.linhaFim, e.colunaFim], ["ERRO_SEMANTICO", "erro", "IDENTIFICADOR_NAO_DECLARADO", 3, 5, 3, 9]);
    assert.strictEqual(e.mensagem, "Erro semântico na linha 3, coluna 5: o identificador 'total' foi usado como destino de uma atribuição, mas não foi declarado neste escopo nem em escopos externos.");
    assert.match(e.explicacao, /declarado .* antes de ser usado/);
    assert.match(e.sugestao, /int total;/);
    assert.deepStrictEqual([e.no.tipo, e.no.linha, e.no.coluna], ["Atribuicao", 3, 5]);
  });

  test("uso numa expressão aponta o identificador", () => {
    const e = semantico(programa("int x = y + 1;", "return x;")).erros[0];
    assert.deepStrictEqual([e.regra, e.linha, e.coluna, e.no.tipo], ["IDENTIFICADOR_NAO_DECLARADO", 2, 13, "Identificador"]);
  });

  test("sem cascata: o mesmo nome é apontado uma vez, e as outras ocorrências ficam anotadas", () => {
    const s = semantico(programa("total = 1;", "total = total + 1;", "int x = total * 2.5;", "return x;"));
    assert.deepStrictEqual(regras(s), ["IDENTIFICADOR_NAO_DECLARADO"], "nenhum erro de tipo por causa de 'total'");
    assert.deepStrictEqual(s.erros[0].outrasOcorrencias.map((o) => [o.linha, o.coluna]), [[3, 5], [3, 13], [4, 13]]);
  });

  test("declaração depois do uso é explicada", () => {
    const e = semantico(programa("x = 1;", "int x;", "return x;")).erros[0];
    assert.match(e.mensagem, /declaração de 'x' na linha 3, mas ela vem depois deste uso/);
    assert.match(e.sugestao, /Mova a declaração de 'x' \(linha 3\) para antes da linha 2/);
    assert.deepStrictEqual([e.relacionado.linha, e.relacionado.coluna], [3, 9]);
  });

  test("variável de um bloco já fechado não é visível fora dele", () => {
    const s = semantico(programa("{", "    int y = 1;", "    y = y + 1;", "}", "y = 2;", "return 0;"));
    const e = daRegra(s, "IDENTIFICADOR_NAO_DECLARADO")[0];
    assert.deepStrictEqual([e.linha, e.coluna], [6, 5]);
    assert.match(e.mensagem, /declarada na linha 3, mas dentro de “bloco \(linha 2\)”, que termina na linha 5/);
  });

  test("nome parecido com um visível vira sugestão", () => {
    const e = semantico(programa("int soma = 0;", "somma = soma + 1;", "return soma;")).erros[0];
    assert.match(e.sugestao, /Você quis dizer 'soma'\?/);
  });
});

describe("regra REDECLARACAO", () => {
  test("mesmo nome duas vezes no mesmo escopo", () => {
    const s = semantico(programa("int x;", "float x;", "x = 1;", "return x;"));
    const e = daRegra(s, "REDECLARACAO")[0];
    assert.deepStrictEqual([e.linha, e.coluna, e.no.tipo, e.relacionado.linha, e.relacionado.coluna], [3, 11, "Declaracao", 2, 9]);
    assert.match(e.mensagem, /'x' já foi declarado neste mesmo escopo \(“main”\), na linha 2, coluna 9/);
    assert.strictEqual(s.tabelaSimbolos.filter((x) => x.nome === "x").length, 1, "a segunda declaração não entra na tabela");
    assert.strictEqual(simbolo(s, "x").tipo, "int", "vale a primeira declaração");
  });

  test("declarar 'main' dentro de main não é redeclaração (escopos diferentes), mas sombreia a função", () => {
    const s = semantico(programa("int main = 1;", "return main;"));
    assert.deepStrictEqual(s.erros, []);
    assert.strictEqual(simbolo(s, "main", "main").sombreia.escopo, "global");
  });

  test("blocos irmãos podem declarar o mesmo nome", () => {
    const s = semantico(programa("{ int k = 1; k = k + 1; }", "{ int k = 2; k = k + 1; }", "return 0;"));
    assert.deepStrictEqual(daRegra(s, "REDECLARACAO"), []);
  });
});

describe("escopos e sombreamento", () => {
  test("exemplo do enunciado: x interno sombreia o x global", () => {
    const s = semantico(programa("int x = 10;", "{", "    float y = 2.5;", "    int x = 20;", "    y = y + x;", "}", "return x;"));
    assert.deepStrictEqual(s.erros, []);
    assert.deepStrictEqual(s.escopos.map((e) => [e.nome, e.pai, e.nivel, e.linha, e.linhaFim]), [["global", null, 0, 1, 9], ["main", 0, 1, 1, 9], ["bloco (linha 3)", 1, 2, 3, 7]]);
    const interno = simbolo(s, "x", "bloco (linha 3)");
    assert.deepStrictEqual([interno.linha, interno.coluna, interno.inicializado], [5, 13, true]);
    assert.deepStrictEqual(interno.sombreia, { escopo: "main", simbolo: 1, linha: 2, coluna: 9 });
    assert.deepStrictEqual(interno.usos.map((u) => u.linha), [6], "o uso dentro do bloco é do x interno");
    assert.deepStrictEqual(simbolo(s, "x", "main").usos.map((u) => u.linha), [8], "o uso depois do bloco é do x externo");
  });

  test("blocos de if, else e while recebem escopos próprios e aninhados", () => {
    const s = semantico(programa("int a = 1;", "if (a > 0) {", "    while (a < 5) { a = a + 1; }", "} else {", "    a = 0;", "}", "return a;"));
    assert.deepStrictEqual(
      s.escopos.map((e) => [e.nome, e.tipo, e.pai]),
      [["global", "global", null], ["main", "função", 0], ["bloco do if (linha 3)", "if", 1], ["bloco do while (linha 4)", "while", 2], ["bloco do else (linha 5)", "else", 1]],
    );
  });

  test("variável interna usada no próprio valor inicial refere-se a si mesma (regra do C)", () => {
    const s = semantico(programa("int x = 10;", "{", "    int x = x + 1;", "    x = x * 2;", "}", "return x;"));
    const a = daRegra(s, "VARIAVEL_NAO_INICIALIZADA")[0];
    assert.deepStrictEqual([a.linha, a.coluna], [4, 17]);
    assert.match(a.mensagem, /próprio valor inicial/);
  });
});

describe("tipos (seguindo o C): CONVERSAO_COM_PERDA e COMPARACAO_COMO_NUMERO são alertas", () => {
  test("CT-M04: float em int é alerta, não erro (o C converte sozinho)", () => {
    const s = semantico(programa("int x;", "x = 1.5;", "return x;"));
    assert.strictEqual(s.sucesso, true);
    assert.deepStrictEqual(s.erros, []);
    const a = daRegra(s, "CONVERSAO_COM_PERDA")[0];
    assert.deepStrictEqual([a.tipo, a.gravidade, a.linha, a.coluna, a.colunaFim, a.no.tipo], ["ALERTA_SEMANTICO", "alerta", 3, 9, 11, "Atribuicao"]);
    assert.match(a.mensagem, /'x' foi declarada como 'int', mas recebeu uma expressão do tipo 'float' \(1\.5\)\. O C aceita e converte sozinho, mas descarta a parte fracionária/);
    assert.match(a.sugestao, /declare-a como float/);
  });

  test("float na inicialização de int e de char", () => {
    const s = semantico(programa("int a = 1.5;", "char c = 2.0;", "return a + c;"));
    assert.deepStrictEqual(daRegra(s, "CONVERSAO_COM_PERDA").map((d) => [d.linha, d.no.tipo]), [[2, "Declaracao"], [3, "Declaracao"]]);
    assert.match(daRegra(s, "CONVERSAO_COM_PERDA")[0].mensagem, /foi inicializada com uma expressão do tipo 'float'/);
  });

  test("int calculado ou grande em char é alerta; constante pequena não", () => {
    const s = semantico(programa("int a = 300;", "char c = a;", "c = 200;", "c = 65;", "return c;"));
    assert.strictEqual(s.sucesso, true);
    assert.deepStrictEqual(daRegra(s, "CONVERSAO_COM_PERDA").map((d) => d.linha), [3, 4]);
    assert.match(daRegra(s, "CONVERSAO_COM_PERDA")[0].mensagem, /de -128 a 127/);
  });

  test("resultado de comparação guardado em variável", () => {
    const s = semantico(programa("int a = 1;", "int b = a < 2;", "return b;"));
    assert.deepStrictEqual(s.erros, []);
    const a = daRegra(s, "COMPARACAO_COMO_NUMERO")[0];
    assert.deepStrictEqual([a.linha, a.coluna], [3, 13]);
    assert.match(a.mensagem, /o resultado de uma comparação \(a < 2\)\. Em C isso guarda 1 se a comparação for verdadeira e 0 se for falsa/);
    assert.match(a.sugestao, /if \(a < 2\)/);
  });

  test("comparação como operando de conta aponta a comparação, e a conta continua int", () => {
    const s = semantico(programa("int a = 1;", "int b = (a < 2) + 1;", "return b;"));
    assert.deepStrictEqual(regras(s), ["COMPARACAO_COMO_NUMERO"], "sem alerta extra na declaração: (a < 2) + 1 é int");
    const a = s.alertas[0];
    assert.deepStrictEqual([a.linha, a.coluna, a.colunaFim, a.no.tipo], [3, 14, 18, "OperacaoBinaria"]);
  });
});

describe("regras de expressões: COMPARACAO_SUSPEITA e DIVISAO_POR_ZERO", () => {
  test("número comparado com resultado de comparação (o clássico 1 < x < 5, que no MiniC exige parênteses)", () => {
    const s = semantico(programa("int x = 3;", "if ((1 < x) < 5) { x = 2; }", "return x;"));
    const a = daRegra(s, "COMPARACAO_SUSPEITA")[0];
    assert.deepStrictEqual([a.gravidade, a.linha], ["alerta", 3]);
    assert.match(a.sugestao, /if \(1 < x\) \{ if \(x < 5\)/);
  });

  test("dois resultados de comparação com <", () => {
    const a = semantico(programa("int a = 1;", "while ((a < 2) < (a < 3)) { a = 2; }", "return a;")).alertas[0];
    assert.deepStrictEqual([a.regra, a.linha], ["COMPARACAO_SUSPEITA", 3]);
    assert.match(a.mensagem, /compara dois resultados de comparação/);
  });

  test("divisão inteira pela constante zero é erro; real por 0.0 e variável no divisor não são acusados", () => {
    const s = semantico(programa("int a = 4;", "int z = 0;", "a = a / 0;", "float f = 1.0 / 0.0;", "f = f / 0;", "a = a / z;", "return a;"));
    assert.deepStrictEqual(daRegra(s, "DIVISAO_POR_ZERO").map((d) => [d.gravidade, d.linha, d.coluna]), [["erro", 4, 13]]);
    assert.strictEqual(s.sucesso, false);
  });
});

describe("regra CONDICAO_NAO_LOGICA (alerta)", () => {
  test("if com expressão int", () => {
    const s = semantico(programa("int x = 1;", "if (x) { x = 2; }", "return x;"));
    assert.strictEqual(s.sucesso, true);
    const a = s.alertas[0];
    assert.deepStrictEqual([a.regra, a.linha, a.coluna, a.no.tipo], ["CONDICAO_NAO_LOGICA", 3, 9, "Se"]);
    assert.strictEqual(a.mensagem, "Alerta semântico na linha 3, coluna 9: a condição do 'if' deveria ser uma comparação, mas foi encontrada uma expressão do tipo 'int' (x). Em C ela é aceita: zero conta como falso e qualquer outro valor, como verdadeiro.");
    assert.match(a.sugestao, /if \(x != 0\)/);
  });

  test("while com expressão float", () => {
    const a = semantico(programa("float f = 1.0;", "while (f * 2) { f = f - 1; }", "return 0;")).alertas[0];
    assert.deepStrictEqual([a.regra, a.no.tipo], ["CONDICAO_NAO_LOGICA", "Enquanto"]);
    assert.match(a.mensagem, /'while' .* 'float' \(f \* 2\)/);
  });

  test("condição com comparação não gera alerta", () => {
    assert.deepStrictEqual(daRegra(semantico(programa("int x = 1;", "while (x != 0) { x = x - 1; }", "return x;")), "CONDICAO_NAO_LOGICA"), []);
  });

  test("condição com identificador não declarado não gera diagnóstico extra de condição", () => {
    const s = semantico(programa("if (w) { }", "return 0;"));
    assert.deepStrictEqual(regras(s), ["IDENTIFICADOR_NAO_DECLARADO"]);
  });
});

describe("regras RETORNO_COM_CONVERSAO e USO_INVALIDO_DE_FUNCAO", () => {
  test("return de float é alerta; return de comparação também", () => {
    assert.deepStrictEqual(regras(semantico(programa("return 1.5;"))), ["RETORNO_COM_CONVERSAO"]);
    const a = semantico(programa("int a = 1;", "return a > 0;")).alertas[0];
    assert.deepStrictEqual([a.regra, a.linha, a.coluna, a.no.tipo], ["COMPARACAO_COMO_NUMERO", 3, 12, "Retorno"]);
  });

  test("return de char e de int é aceito", () => {
    assert.deepStrictEqual(diagnosticos(semantico(programa("char c = 'a';", "return c;"))), []);
  });

  test("main usada como valor e como destino é erro (o C recusa)", () => {
    const s = semantico(programa("int a = main + 1;", "main = 2;", "return a;"));
    assert.deepStrictEqual(s.erros.map((e) => [e.regra, e.linha, e.coluna]), [["USO_INVALIDO_DE_FUNCAO", 2, 13], ["USO_INVALIDO_DE_FUNCAO", 3, 5]]);
  });
});

describe("alertas: VARIAVEL_NAO_INICIALIZADA, VARIAVEL_NAO_USADA e CODIGO_INALCANCAVEL", () => {
  test("leitura antes de qualquer atribuição; só o primeiro uso é apontado", () => {
    const s = semantico(programa("int a;", "int b = a + a;", "a = 1;", "b = a;", "return b;"));
    assert.strictEqual(s.sucesso, true, "alerta não reprova o programa");
    assert.deepStrictEqual(daRegra(s, "VARIAVEL_NAO_INICIALIZADA").map((d) => [d.linha, d.coluna]), [[3, 13]]);
    assert.strictEqual(simbolo(s, "a").inicializado, true);
    assert.strictEqual(simbolo(s, "a").inicializadoNaDeclaracao, false);
  });

  test("atribuição antes da leitura não gera alerta", () => {
    assert.deepStrictEqual(daRegra(semantico(programa("int a;", "a = 2;", "return a;")), "VARIAVEL_NAO_INICIALIZADA"), []);
  });

  test("variável nunca lida (atribuir não conta como uso)", () => {
    const s = semantico(programa("int a;", "a = 2;", "int b = 1;", "return b;"));
    const a = daRegra(s, "VARIAVEL_NAO_USADA");
    assert.deepStrictEqual(a.map((d) => [d.linha, d.coluna, d.no.tipo]), [[2, 9, "Declaracao"]]);
  });

  test("comando depois do return: um alerta por bloco", () => {
    const s = semantico(programa("int a = 1;", "return a;", "a = 2;", "a = 3;"));
    assert.deepStrictEqual(daRegra(s, "CODIGO_INALCANCAVEL").map((d) => [d.linha, d.relacionado.linha]), [[4, 3]]);
  });
});

describe("casos de borda", () => {
  test("programa mínimo (corpo vazio)", () => {
    const s = semantico("int main() { }");
    assert.deepStrictEqual([s.sucesso, s.tabelaSimbolos.length, s.escopos.length, diagnosticos(s).length], [true, 1, 2, 0]);
  });

  test("apenas declarações", () => {
    const s = semantico(programa("int a;", "float b;", "char c;"));
    assert.deepStrictEqual([s.sucesso, s.tabelaSimbolos.length], [true, 4]);
    assert.strictEqual(daRegra(s, "VARIAVEL_NAO_USADA").length, 3);
  });

  test("apenas comandos com constantes", () => {
    const s = semantico(programa("return 1 + 2 * 3;"));
    assert.deepStrictEqual([s.sucesso, diagnosticos(s).length], [true, 0]);
    assert.deepStrictEqual(s.anotacoes.map((a) => [a.tipoNo, a.tipo]), [["Literal", "int"], ["Literal", "int"], ["Literal", "int"], ["OperacaoBinaria", "int"], ["OperacaoBinaria", "int"]]);
  });

  test("blocos profundamente aninhados", () => {
    const codigo = `int main() {\n int a = 0;\n${"{\n".repeat(30)}a = a + 1;\n${"}\n".repeat(30)}return a;\n}`;
    const s = semantico(codigo);
    assert.deepStrictEqual([s.sucesso, s.escopos.length, Math.max(...s.escopos.map((e) => e.nivel))], [true, 32, 31]);
  });

  test("programa com erro sintático (fim no meio de uma construção): semântica não executada", () => {
    const r = processarCodigo("int main() {\n    int x = 10;\n    x = x +");
    assert.strictEqual(r.sintatico.sucesso, false);
    assert.deepStrictEqual([r.semantico.executado, r.semantico.sucesso, r.semantico.tabelaSimbolos, r.semantico.erros], [false, false, [], []]);
    assert.match(r.semantico.motivo, /erro sintático/);
  });

  test("programa com erro léxico: semântica não executada", () => {
    const r = processarCodigo("int main() {\n    int x = 10 @ 2;\n}");
    assert.strictEqual(r.semantico.executado, false);
    assert.match(r.semantico.motivo, /erro léxico/);
  });

  test("erro semântico não interrompe a análise: todos os diagnósticos independentes são encontrados", () => {
    const s = semantico(programa("a = 1;", "int b = 1.5;", "int b;", "if (b) { b = b / 0; }", "return 2.5;"));
    assert.deepStrictEqual(s.erros.map((e) => e.regra), ["IDENTIFICADOR_NAO_DECLARADO", "REDECLARACAO", "DIVISAO_POR_ZERO"]);
    assert.deepStrictEqual(s.alertas.map((e) => e.regra), ["CONVERSAO_COM_PERDA", "CONDICAO_NAO_LOGICA", "RETORNO_COM_CONVERSAO"]);
  });
});

describe("coerência dos campos e das mensagens", () => {
  const COM_TUDO = programa(
    "int x = 1;", "int x = 2;", "y = 3;", "float f = 1.5;", "x = f;", "if (x) { }", "int b = (x < 1) + 2;",
    "if ((1 < x) < b) { }", "x = x / 0;", "x = main;", "int u;", "x = u;", "int sobra;", "return f;", "x = 2;",
  );
  const s = semantico(COM_TUDO);

  test("todas as regras do catálogo aparecem neste programa", () => {
    assert.deepStrictEqual([...new Set(regras(s))].sort(), Object.keys(REGRAS).sort());
  });

  test("erros só para o que o C recusa (e divisão inteira por zero); o resto é alerta", () => {
    const erros = Object.entries(REGRAS).filter(([, r]) => r.gravidade === "erro").map(([k]) => k).sort();
    assert.deepStrictEqual(erros, ["DIVISAO_POR_ZERO", "IDENTIFICADOR_NAO_DECLARADO", "REDECLARACAO", "USO_INVALIDO_DE_FUNCAO"]);
  });

  test("cada diagnóstico tem todos os campos, e a mensagem começa pela posição", () => {
    for (const d of diagnosticos(s)) {
      assert.deepStrictEqual(Object.keys(d), ["tipo", "gravidade", "regra", "titulo", "linha", "coluna", "linhaFim", "colunaFim", "mensagem", "explicacao", "sugestao", "no", "relacionado", "outrasOcorrencias"]);
      assert.strictEqual(d.tipo, d.gravidade === "erro" ? "ERRO_SEMANTICO" : "ALERTA_SEMANTICO");
      assert.strictEqual(d.gravidade, REGRAS[d.regra].gravidade);
      assert.ok(d.mensagem.startsWith(`${d.gravidade === "erro" ? "Erro" : "Alerta"} semântico na linha ${d.linha}, coluna ${d.coluna}: `), d.mensagem);
      for (const texto of [d.titulo, d.explicacao, d.sugestao]) assert.ok(typeof texto === "string" && texto.length > 10);
      assert.ok(d.linhaFim > d.linha || (d.linhaFim === d.linha && d.colunaFim >= d.coluna));
    }
  });

  test("erros ordenados por posição; sucesso depende só dos erros", () => {
    const posicoes = s.erros.map((e) => e.linha * 1000 + e.coluna);
    assert.deepStrictEqual(posicoes, [...posicoes].sort((a, b) => a - b));
    assert.strictEqual(s.sucesso, false);
    assert.deepStrictEqual(s.resumo, { simbolos: s.tabelaSimbolos.length, escopos: s.escopos.length, erros: s.erros.length, alertas: s.alertas.length });
  });

  test("nenhuma mensagem expõe detalhes internos", () => {
    assert.doesNotMatch(JSON.stringify(s), /undefined|NaN|\[object|node_modules|\.js:\d+/);
  });
});

describe("consistência com a AST e com os tokens", () => {
  const codigo = programa("int soma = 0;", "int i = 1;", "while (i <= 10) {", "    float media = soma / 2.0;", "    soma = soma + i;", "    i = i + 1;", "}", "return soma + j;");
  const r = processarCodigo(codigo);

  function nos(no, lista = []) {
    lista.push(no);
    no.filhos.forEach((f) => nos(f, lista));
    return lista;
  }
  const todos = nos(r.sintatico.ast);
  const mesmoNo = (a, b) => ["tipo", "linha", "coluna", "linhaFim", "colunaFim"].every((c) => a[c] === b[c]);

  test("cada variável da tabela corresponde a um nó Declaração da AST, e vice-versa", () => {
    const declaracoes = todos.filter((n) => n.tipo === "Declaracao");
    const variaveis = r.semantico.tabelaSimbolos.filter((s) => s.categoria === "variável");
    assert.deepStrictEqual(variaveis.map((v) => v.nome), declaracoes.map((d) => d.atributos.nome));
    for (const v of variaveis) assert.ok(declaracoes.some((d) => mesmoNo(d, v.no) && d.atributos.tipoDado === v.tipo), v.nome);
  });

  test("a posição de cada símbolo é a do token identificador correspondente", () => {
    for (const s of r.semantico.tabelaSimbolos) {
      const token = r.tokens.find((t) => t.linha === s.linha && t.coluna === s.coluna);
      assert.deepStrictEqual([token?.tipo, token?.lexema], ["IDENTIFICADOR", s.nome]);
    }
  });

  test("cada diagnóstico aponta um nó existente da AST, e o trecho fica dentro dele", () => {
    const s = r.semantico;
    assert.ok(diagnosticos(s).length >= 2);
    for (const d of diagnosticos(s)) {
      const no = todos.find((n) => mesmoNo(n, d.no));
      assert.ok(no, `nó de ${d.regra} não encontrado`);
      assert.ok(d.linha > no.linha || (d.linha === no.linha && d.coluna >= no.coluna));
    }
  });

  test("cada expressão da AST recebe uma anotação de tipo", () => {
    const expressoes = todos.filter((n) => ["OperacaoBinaria", "Identificador", "Literal"].includes(n.tipo));
    assert.strictEqual(r.semantico.anotacoes.length, expressoes.length);
    assert.deepStrictEqual(r.semantico.anotacoes.find((a) => a.linha === 5 && a.tipoNo === "OperacaoBinaria").tipo, "float");
  });

  test("a análise usa a AST da etapa 4 sem modificá-la", () => {
    const antes = JSON.stringify(r.sintatico.ast);
    analisarSemantica(r.sintatico.ast, { tokens: r.tokens, codigo });
    assert.strictEqual(JSON.stringify(r.sintatico.ast), antes);
  });
});

describe("passo a passo (modo guiado)", () => {
  test("registra abertura e fechamento de escopos, declarações, consultas e diagnósticos, com a pilha em cada passo", () => {
    const s = semantico(programa("int x = 1;", "{ int x = 2; x = x + 1; }", "y = x;", "return x;"));
    const acoes = s.passos.map((p) => p.acao);
    assert.strictEqual(acoes[0], "abrir-escopo");
    assert.strictEqual(acoes.at(-1), "fim");
    assert.strictEqual(acoes.filter((a) => a === "abrir-escopo").length, acoes.filter((a) => a === "fechar-escopo").length + 1, "o global é fechado no passo final");
    const declaraInterno = s.passos.find((p) => p.acao === "declarar" && p.trecho?.linha === 3);
    assert.match(declaraInterno.descricao, /sombreia/);
    assert.deepStrictEqual(declaraInterno.pilha.map((e) => e.escopo), ["global", "main", "bloco (linha 3)"]);
    const consulta = s.passos.find((p) => p.acao === "consultar" && p.trecho?.linha === 3 && p.trecho.coluna === 22);
    assert.match(consulta.descricao, /encontrada em “bloco \(linha 3\)”/);
    const erro = s.passos.find((p) => p.acao === "diagnostico");
    assert.strictEqual(erro.diagnostico.regra, "IDENTIFICADOR_NAO_DECLARADO");
  });

  test("programas grandes não registram passos, e o limite de passos é respeitado", () => {
    const grande = programa(...Array.from({ length: 120 }, (_, k) => `int v${k} = ${k};`), "return 0;");
    const r = processarCodigo(grande);
    assert.strictEqual(r.semantico.passos, null);
    assert.strictEqual(r.semantico.tabelaSimbolos.length, 121);
    const s = analisarSemantica(r.sintatico.ast, { tokens: r.tokens, codigo: grande });
    assert.ok(s.passos.length <= MAX_PASSOS_SEMANTICOS);
  });
});

// Casos definidos de antemão em docs/casos-de-teste.md (seção 4), antes da etapa 5
describe("casos CT-M de casos-de-teste.md", () => {
  test("CT-M01 variável não declarada: x = 1; → erro na linha 2", () => {
    const e = semantico(programa("x = 1;")).erros[0];
    assert.deepStrictEqual([e.regra, e.linha], ["IDENTIFICADOR_NAO_DECLARADO", 2]);
    assert.match(e.mensagem, /'x'/);
  });

  test("CT-M02 redeclaração: int x; float x; → erro, x já declarado na linha 2", () => {
    const e = semantico(programa("int x;", "float x;")).erros[0];
    assert.deepStrictEqual([e.regra, e.relacionado.linha], ["REDECLARACAO", 2]);
    assert.match(e.mensagem, /já foi declarado .* na linha 2/);
  });

  test("CT-M03 uso fora do escopo: if (1 > 0) { int y; } y = 2; → erro, y não declarado neste escopo", () => {
    const e = semantico(programa("if (1 > 0) { int y; }", "y = 2;")).erros[0];
    assert.deepStrictEqual([e.regra, e.linha], ["IDENTIFICADOR_NAO_DECLARADO", 3]);
    assert.match(e.mensagem, /não foi declarado neste escopo/);
    assert.match(e.mensagem, /dentro de “bloco do if \(linha 2\)”/);
  });

  test("CT-M04 tipos diferentes: int x; x = 1.5; → aviso, não erro", () => {
    const s = semantico(programa("int x;", "x = 1.5;"));
    assert.deepStrictEqual([s.sucesso, s.erros.length, daRegra(s, "CONVERSAO_COM_PERDA")[0].gravidade], [true, 0, "alerta"]);
  });

  test("CT-M05 tabela de símbolos do exemplo “Declaração e atribuição”", async () => {
    const { buscarExemplo } = await import("../../frontend/public/js/exemplos.js");
    const s = semantico(buscarExemplo("declaracao").codigo);
    const variaveis = s.tabelaSimbolos.filter((x) => x.categoria === "variável").map((x) => [x.nome, x.tipo, x.linha]);
    assert.deepStrictEqual(variaveis, [["idade", "int", 2], ["altura", "float", 3], ["inicial", "char", 4]]);
  });

  test("exemplo “Erros semânticos intencionais” produz os diagnósticos que a descrição promete", async () => {
    const { buscarExemplo } = await import("../../frontend/public/js/exemplos.js");
    const s = semantico(buscarExemplo("erros-semanticos").codigo);
    assert.deepStrictEqual(s.erros.map((e) => [e.regra, e.linha]), [["IDENTIFICADOR_NAO_DECLARADO", 3], ["IDENTIFICADOR_NAO_DECLARADO", 8], ["REDECLARACAO", 9]]);
    assert.deepStrictEqual(s.alertas.map((e) => [e.regra, e.linha]), [["CONVERSAO_COM_PERDA", 11], ["CONDICAO_NAO_LOGICA", 12], ["RETORNO_COM_CONVERSAO", 13]]);
  });
});
