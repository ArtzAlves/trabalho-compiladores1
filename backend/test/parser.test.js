// Testes do analisador sintático (etapa 4): gramática e tabelas, AST, precedência,
// erros com posição, recuperação e casos de borda. Os identificadores CT-… são os
// de docs/casos-de-teste.md, definidos antes da implementação.
const { test, describe } = require("node:test");
const assert = require("node:assert");
const { analisarLexico } = require("../src/scanner");
const { GRAMATICA_LL, GRAMATICA_SLR, EBNF } = require("../src/gramatica");
const { construirTabelaLL, construirTabelaSLR } = require("../src/tabelas");
const { analisarLL, analisarSLR, analisarSintaxe, MAX_ERROS_SINTATICOS, MAX_TOKENS_PASSOS } = require("../src/parser");
const { construirAst, TIPOS_DE_NO } = require("../src/ast");
const { processarCodigo } = require("../src/processamento");

const emMain = (trecho) => `int main() {\n${trecho}\n    return 0;\n}`;
const sintaxe = (codigo) => {
  const lexico = analisarLexico(codigo);
  assert.deepStrictEqual(lexico.erros, [], "o caso não deve ter erro léxico");
  return analisarSintaxe(lexico.tokens);
};

// Forma compacta da AST, para comparar com a árvore de referência
function resumo(no) {
  const filhos = no.filhos.map(resumo).join(", ");
  switch (no.tipo) {
    case "Identificador": return no.atributos.nome;
    case "Literal": return no.atributos.valor;
    case "OperacaoBinaria": return `${no.atributos.operador}(${filhos})`;
    case "Declaracao": return `Declaracao[${no.atributos.tipoDado} ${no.atributos.nome}](${filhos})`;
    case "Atribuicao": return `Atribuicao[${no.atributos.nome}](${filhos})`;
    default: return `${no.tipo}(${filhos})`;
  }
}
const corpo = (trecho) => {
  const r = sintaxe(emMain(trecho));
  assert.deepStrictEqual(r.erros, []);
  assert.strictEqual(r.sucesso, true);
  assert.strictEqual(r.slr1.mesmaAst, true, "CT-V14: LL(1) e SLR(1) devem produzir a mesma AST");
  const itens = r.ast.filhos[0].filhos;
  return itens.slice(0, -1).map(resumo); // sem o "return 0;" final
};
const umErro = (codigo) => {
  const r = sintaxe(codigo);
  assert.strictEqual(r.sucesso, false);
  assert.strictEqual(r.ast, null);
  assert.strictEqual(r.erros.length, 1, JSON.stringify(r.erros.map((e) => e.mensagem)));
  assert.strictEqual(r.slr1.sucesso, false, "a SLR(1) também deve rejeitar");
  return r.erros[0];
};

describe("gramática e tabelas", () => {
  const ll = construirTabelaLL(GRAMATICA_LL);
  const slr = construirTabelaSLR(GRAMATICA_SLR);

  test("a gramática LL(1) não tem conflitos", () => assert.deepStrictEqual(ll.conflitos, []));
  test("a gramática SLR(1) não tem conflitos", () => assert.deepStrictEqual(slr.conflitos, []));

  test("as duas gramáticas usam os mesmos terminais, todos produzidos pelo scanner", () => {
    assert.deepStrictEqual([...GRAMATICA_LL.terminais].sort(), [...GRAMATICA_SLR.terminais].sort());
    const lexemas = "int main ( ) { } float char id = ; if else while return == != < <= > >= + - * / inteiro real caractere".split(" ");
    assert.deepStrictEqual([...GRAMATICA_LL.terminais].sort(), lexemas.sort());
  });

  test("FIRST e FOLLOW conferem com o cálculo feito à mão", () => {
    const conj = (s) => [...s].sort().join(" ");
    assert.strictEqual(conj(ll.first.Fator), "( caractere id inteiro real");
    assert.strictEqual(conj(ll.first["Termo'"]), "* / ε");
    assert.strictEqual(conj(ll.first.Item), "char float id if int return while {");
    assert.strictEqual(conj(ll.follow["Termo'"]), "!= ) + - ; < <= == > >=");
    assert.strictEqual(conj(ll.follow.Expressao), ") ;");
    assert.strictEqual(conj(ll.follow.Itens), "}");
    assert.strictEqual(conj(ll.follow.Programa), "$");
    assert.ok(!ll.follow.Condicional.has("else"), "com bloco obrigatório, não há else pendente");
  });

  test("células conhecidas da tabela LL(1)", () => {
    const producao = (a, t) => GRAMATICA_LL.producoes[ll.tabela[a][t]]?.texto;
    assert.strictEqual(producao("Comando", "if"), "Comando → Condicional");
    assert.strictEqual(producao("Aritmetica'", "+"), "Aritmetica' → + Termo Aritmetica'");
    assert.strictEqual(producao("Aritmetica'", ";"), "Aritmetica' → ε");
    assert.strictEqual(producao("Senao", "else"), "Senao → else Bloco");
    assert.strictEqual(producao("Fator", "+"), undefined);
  });

  test("toda regra citada nas mensagens existe na EBNF", () => {
    for (const texto of Object.values(EBNF)) assert.match(texto, /^[a-z_]+ = .+ ;$/);
  });
});

describe("programas válidos e AST", () => {
  test("CT-V01: declaração sem inicialização", () => assert.deepStrictEqual(corpo("    int x;"), ["Declaracao[int x]()"]));

  test("CT-V02: declaração com inicialização nos três tipos", () => {
    assert.deepStrictEqual(corpo("    int x = 10;\n    float y = 1.5;\n    char c = 'a';"), [
      "Declaracao[int x](10)", "Declaracao[float y](1.5)", "Declaracao[char c]('a')",
    ]);
    const literais = sintaxe(emMain("    int x = 10;\n    float y = 1.5;\n    char c = 'a';")).ast.filhos[0].filhos.slice(0, 3).map((d) => d.filhos[0].atributos.tipoDado);
    assert.deepStrictEqual(literais, ["int", "float", "char"]);
  });

  test("CT-V03: atribuição simples", () => assert.deepStrictEqual(corpo("    x = 5;"), ["Atribuicao[x](5)"]));

  test("CT-V04: a multiplicação tem precedência sobre a soma", () => {
    assert.deepStrictEqual(corpo("    r = a + b * 2;"), ["Atribuicao[r](+(a, *(b, 2)))"]);
    assert.deepStrictEqual(corpo("    int resultado = 10 + 5 * 2;"), ["Declaracao[int resultado](+(10, *(5, 2)))"]);
    assert.deepStrictEqual(corpo("    r = 2 + 3 * 4;"), ["Atribuicao[r](+(2, *(3, 4)))"]);
    assert.deepStrictEqual(corpo("    r = 2 * 3 + 4;"), ["Atribuicao[r](+(*(2, 3), 4))"]);
  });

  test("CT-V05: parênteses mudam a árvore e não viram nó", () => {
    assert.deepStrictEqual(corpo("    r = (a + b) * 2;"), ["Atribuicao[r](*(+(a, b), 2))"]);
    assert.deepStrictEqual(corpo("    r = ((a));"), ["Atribuicao[r](a)"]);
  });

  test("CT-V06: operadores de mesma precedência associam à esquerda", () => {
    assert.deepStrictEqual(corpo("    r = a - b - c;"), ["Atribuicao[r](-(-(a, b), c))"]);
    assert.deepStrictEqual(corpo("    r = 20 - 5 - 3;"), ["Atribuicao[r](-(-(20, 5), 3))"]);
    assert.deepStrictEqual(corpo("    r = 8 / 4 / 2 * 3;"), ["Atribuicao[r](*(/(/(8, 4), 2), 3))"]);
  });

  test("CT-V07: a relacional fica acima das aritméticas", () => {
    assert.deepStrictEqual(corpo("    if (a + 1 <= b * 2) { a = b; }"), ["Se(<=(+(a, 1), *(b, 2)), Bloco(Atribuicao[a](b)))"]);
    for (const op of ["==", "!=", "<", "<=", ">", ">="]) assert.deepStrictEqual(corpo(`    x = a ${op} b;`), [`Atribuicao[x](${op}(a, b))`]);
  });

  test("CT-V08 e CT-V09: if sem e com else", () => {
    const [semElse] = sintaxe(emMain("    if (x > 0) { x = 2; }")).ast.filhos[0].filhos;
    assert.strictEqual(semElse.filhos.length, 2);
    assert.strictEqual(semElse.atributos.temSenao, false);
    const [comElse] = sintaxe(emMain("    if (x > 0) { x = 2; } else { x = 0; }")).ast.filhos[0].filhos;
    assert.deepStrictEqual(comElse.filhos.map((f) => f.tipo), ["OperacaoBinaria", "Bloco", "Bloco"]);
    assert.strictEqual(comElse.atributos.temSenao, true);
  });

  test("CT-V10: while", () => {
    assert.deepStrictEqual(corpo("    while (i <= n) { i = i + 1; }"), ["Enquanto(<=(i, n), Bloco(Atribuicao[i](+(i, 1))))"]);
  });

  test("CT-V11: blocos aninhados (while dentro de while, com if e else)", () => {
    const trecho = "    while (i < 3) {\n        while (j < 3) {\n            if (i == j) {\n                j = j + 2;\n            } else {\n                j = j + 1;\n            }\n        }\n        i = i + 1;\n    }";
    assert.deepStrictEqual(corpo(trecho), [
      "Enquanto(<(i, 3), Bloco(Enquanto(<(j, 3), Bloco(Se(==(i, j), Bloco(Atribuicao[j](+(j, 2))), Bloco(Atribuicao[j](+(j, 1)))))), Atribuicao[i](+(i, 1))))",
    ]);
  });

  test("bloco solto, bloco vazio e declaração no meio dos comandos", () => {
    assert.deepStrictEqual(corpo("    { }\n    x = 1;\n    int y;\n    { int z; }"), ["Bloco()", "Atribuicao[x](1)", "Declaracao[int y]()", "Bloco(Declaracao[int z]())"]);
  });

  test("CT-V13: comentários não mudam a AST", () => {
    const sem = sintaxe(emMain("    x = 1;"));
    const com = sintaxe(emMain("    x /* meio */ = 1; // fim"));
    assert.strictEqual(resumo(com.ast), resumo(sem.ast));
  });

  test("um identificador chamado main só é o nome da função na 2.ª posição", () => {
    assert.deepStrictEqual(corpo("    int main;\n    main = 1;"), ["Declaracao[int main]()", "Atribuicao[main](1)"]);
  });

  test("todo tipo de nó da AST é exercitado e segue o mesmo formato", () => {
    const r = sintaxe(emMain("    int a = 1;\n    a = a + 2;\n    if (a > 0) { a = 0; } else { }\n    while (a < 3) { a = a + 1; }"));
    const vistos = new Set();
    (function percorrer(no) {
      vistos.add(no.tipo);
      assert.deepStrictEqual(Object.keys(no), ["tipo", "linha", "coluna", "linhaFim", "colunaFim", "regra", "atributos", "filhos"]);
      assert.match(no.regra, / = .+ ;$/);
      assert.ok(no.linhaFim > no.linha || no.colunaFim >= no.coluna);
      no.filhos.forEach(percorrer);
    })(r.ast);
    assert.deepStrictEqual([...vistos].sort(), [...TIPOS_DE_NO].sort());
  });
});

describe("posições dos nós", () => {
  const codigo = "int main() {\n    int r = 10 + 5 * 2;\n    return 0;\n}";
  const r = sintaxe(codigo);
  const pos = (no) => [no.linha, no.coluna, no.linhaFim, no.colunaFim];
  const trecho = (no) => codigo.split("\n")[no.linha - 1].slice(no.coluna - 1, no.colunaFim);

  test("cada nó cobre do primeiro ao último token da construção", () => {
    const programa = r.ast;
    const [declaracao, retorno] = programa.filhos[0].filhos;
    assert.deepStrictEqual(pos(programa), [1, 1, 4, 1]);
    assert.deepStrictEqual(pos(programa.filhos[0]), [1, 12, 4, 1]);
    assert.strictEqual(trecho(declaracao), "int r = 10 + 5 * 2;");
    assert.strictEqual(trecho(declaracao.filhos[0]), "10 + 5 * 2");
    assert.strictEqual(trecho(declaracao.filhos[0].filhos[1]), "5 * 2");
    assert.strictEqual(trecho(retorno), "return 0;");
    assert.deepStrictEqual([declaracao.filhos[0].atributos.linhaOperador, declaracao.filhos[0].atributos.colunaOperador], [2, 16]);
  });

  test("toda folha da AST está na posição de um token de mesmo lexema (consistência)", () => {
    const { tokens } = analisarLexico(codigo);
    (function percorrer(no) {
      if (!no.filhos.length && ["Identificador", "Literal"].includes(no.tipo)) {
        const token = tokens.find((t) => t.linha === no.linha && t.coluna === no.coluna);
        assert.strictEqual(token.lexema, no.atributos.nome ?? no.atributos.valor);
      }
      no.filhos.forEach(percorrer);
    })(r.ast);
  });
});

describe("erros sintáticos", () => {
  test("CT-S01: falta de ponto e vírgula", () => {
    const e = umErro(emMain("    int x;\n    x = 1"));
    assert.deepStrictEqual([e.tipo, e.codigo, e.linha, e.coluna, e.encontrado], ["ERRO_SINTATICO", "TOKEN_INESPERADO", 4, 5, "return"]);
    assert.ok(e.esperado.includes("';'"));
    assert.match(e.dica, /falta ';' no fim da linha 3/);
    assert.match(e.regra, /^atribuicao = /);
  });

  test("CT-S02: falta de parêntese de fechamento", () => {
    const e = umErro(emMain("    int x;\n    if (x > 0 { x = 1; }"));
    assert.deepStrictEqual([e.linha, e.coluna, e.encontrado], [3, 15, "{"]);
    assert.ok(e.esperado.includes("')'"));
    assert.match(e.regra, /^condicional = /);
  });

  test("CT-S03: falta de chave de fechamento", () => {
    const e = umErro("int main() { return 0;");
    assert.strictEqual(e.codigo, "FIM_INESPERADO");
    assert.strictEqual(e.encontrado, "fim do código");
    assert.ok(e.esperado.includes("'}'"));
    assert.deepStrictEqual([e.linha, e.coluna], [1, 23]);
  });

  test("CT-S04: expressão sem operando", () => {
    const e = umErro(emMain("    int x;\n    if (x > ) { x = 1; }"));
    assert.deepStrictEqual([e.linha, e.coluna, e.encontrado], [3, 13, ")"]);
    assert.deepStrictEqual(e.esperado, ["identificador", "constante", "'('"]);
    assert.match(e.dica, /operando depois do operador '>'/);
  });

  test("CT-S05: else sem if", () => {
    const e = umErro(emMain("    int x;\n    else { x = 1; }"));
    assert.deepStrictEqual([e.linha, e.coluna, e.encontrado], [3, 5, "else"]);
    assert.match(e.dica, /else.*depois do bloco/);
  });

  test("CT-S06: operadores consecutivos", () => {
    const e = umErro(emMain("    int x;\n    x = 1 + * 2;"));
    assert.deepStrictEqual([e.linha, e.coluna, e.encontrado], [3, 13, "*"]);
    assert.match(e.dica, /operando depois do operador '\+'/);
  });

  test("CT-S07: palavra reservada onde se esperava identificador", () => {
    const e = umErro(emMain("    int while;"));
    assert.deepStrictEqual([e.linha, e.coluna, e.encontrado, e.esperado], [2, 9, "while", ["identificador"]]);
    assert.match(e.dica, /palavra reservada/);
  });

  test("CT-S08: fim inesperado no meio de uma construção", () => {
    const e = umErro("int main() { int x; x =");
    assert.strictEqual(e.codigo, "FIM_INESPERADO");
    assert.deepStrictEqual(e.esperado, ["identificador", "constante", "'('"]);
  });

  test("CT-S09: código depois do fim do programa", () => {
    const e = umErro("int main() { return 0; } int x;");
    assert.deepStrictEqual([e.codigo, e.linha, e.coluna, e.encontrado, e.esperado], ["CODIGO_APOS_O_FIM", 1, 26, "int", ["fim do código"]]);
  });

  test("CT-S10: dois erros na mesma análise, sem cascata", () => {
    const r = sintaxe("int main() {\n    int x;\n    x = 10;\n    if (x > ) {\n        x = x + 1\n    }\n    return 0;\n}");
    assert.deepStrictEqual(r.erros.map((e) => [e.linha, e.coluna, e.encontrado]), [[4, 13, ")"], [6, 5, "}"]]);
    assert.strictEqual(r.ast, null);
  });

  test("CT-S11: if sem chaves é C válido, mas não é MiniC", () => {
    const e = umErro(emMain("    int x;\n    if (x > 0) x = 1;"));
    assert.deepStrictEqual([e.linha, e.coluna, e.encontrado, e.esperado], [3, 16, "x", ["'{'"]]);
    assert.match(e.dica, /entre chaves/);
  });

  test("programa sem a função main", () => {
    assert.deepStrictEqual(umErro("int x = 10;").esperado, ["'main'"]);
    assert.strictEqual(umErro("float main() { }").encontrado, "float");
  });

  test("outras construções de C fora da gramática geram um único erro", () => {
    umErro(emMain("    if (a < b < c) { }"));
    umErro(emMain("    x = -1;"));
    umErro(emMain("    ;"));
    umErro(emMain("    x = (1 + 2;"));
    umErro(emMain("    while (x) x = 1;"));
  });

  test("toda mensagem tem tipo, posição, esperado, encontrado, regra e dica", () => {
    const codigos = ["int", "int main", "int main() {", emMain("    x = ;"), emMain("    int = 3;"), emMain("    if x { }"), emMain("    return;"), emMain("    x 1;"), emMain("    } }")];
    for (const codigo of codigos) {
      const r = sintaxe(codigo);
      assert.ok(r.erros.length >= 1, codigo);
      for (const e of r.erros) {
        assert.match(e.mensagem, new RegExp(`^Erro sintático na linha ${e.linha}, coluna ${e.coluna}: ao analisar .+, esperava .+, mas encontrou .+\\.$`));
        assert.ok(e.esperado.length > 0 && e.encontrado.length > 0 && e.dica.length > 0 && e.regra.length > 0);
        assert.doesNotMatch(e.mensagem + e.dica, /undefined|\bat \w+ \(|\.js/);
      }
    }
  });

  test("o número de erros relatados é limitado", () => {
    const r = sintaxe(emMain("    x = ;\n    y = 1;\n".repeat(MAX_ERROS_SINTATICOS + 5)));
    assert.strictEqual(r.erros.length, MAX_ERROS_SINTATICOS);
    assert.strictEqual(r.errosOmitidos, 5);
  });

  test("entradas arbitrárias nunca lançam exceção nem travam", () => {
    const pecas = "int main ( ) { } x = 1 ; if else while return + * < == 2.5 'a' float".split(" ");
    let semente = 7;
    const sorteio = () => (semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let n = 0; n < 300; n++) {
      const codigo = Array.from({ length: 1 + Math.floor(sorteio() * 25) }, () => pecas[Math.floor(sorteio() * pecas.length)]).join(" ");
      const r = sintaxe(codigo);
      assert.strictEqual(r.sucesso, r.erros.length === 0);
      assert.strictEqual(r.slr1.sucesso, r.sucesso, `LL(1) e SLR(1) discordam em: ${codigo}`);
      if (r.sucesso) assert.strictEqual(r.slr1.mesmaAst, true);
      else if (r.slr1.erro) assert.deepStrictEqual([r.slr1.erro.linha, r.slr1.erro.coluna], [r.erros[0].linha, r.erros[0].coluna], codigo);
    }
  });
});

describe("casos de borda e integração com o scanner", () => {
  test("CT-B03: só comentários", () => {
    const r = processarCodigo("// apenas um comentário\n/* e outro */");
    assert.strictEqual(r.tokens.length, 0);
    assert.strictEqual(r.comentarios.length, 2);
    assert.strictEqual(r.sintatico.erros.length, 1);
    assert.deepStrictEqual([r.sintatico.erros[0].esperado, r.sintatico.erros[0].encontrado], [["'int'"], "fim do código"]);
  });

  test("CT-B04: programa com um único comando", () => {
    const r = processarCodigo("int main() { return 0; }");
    assert.strictEqual(r.tokens.length, 9);
    assert.strictEqual(resumo(r.sintatico.ast), "Programa(Bloco(Retorno(0)))");
  });

  test("CT-B05: vinte ifs aninhados", () => {
    const codigo = `int main() {\n${"if (1 > 0) {\n".repeat(20)}x = 1;\n${"}\n".repeat(20)}return 0;\n}`;
    const inicio = Date.now();
    const r = processarCodigo(codigo);
    assert.ok(Date.now() - inicio < 1000);
    let no = r.sintatico.ast.filhos[0].filhos[0];
    let profundidade = 0;
    while (no.tipo === "Se") {
      profundidade += 1;
      no = no.filhos[1].filhos[0];
    }
    assert.strictEqual(profundidade, 20);
    assert.strictEqual(no.tipo, "Atribuicao");
  });

  test("CT-B07: programa no limite de 20 000 caracteres", () => {
    const linha = "    x = x + 1;\n";
    const base = "int main() {\n\n    return 0;\n}";
    const n = Math.floor((20000 - base.length) / linha.length);
    const codigo = `int main() {\n${linha.repeat(n)}${" ".repeat(20000 - base.length - n * linha.length)}\n    return 0;\n}`;
    assert.strictEqual(codigo.length, 20000);
    const r = processarCodigo(codigo);
    assert.strictEqual(r.sintatico.sucesso, true);
    assert.strictEqual(r.sintatico.ast.filhos[0].filhos.length, n + 1);
    assert.ok(r.tokens.length > MAX_TOKENS_PASSOS);
    assert.strictEqual(r.sintatico.passos.ll1, null);
    assert.match(r.sintatico.passos.motivo, /até 400 tokens/);
  });

  test("CT-B08: com erro léxico, o parser não é executado", () => {
    const r = processarCodigo("int main() {\n    int x;\n    x = 1 $ 2;\n    x = x + 1;\n    return 0;\n}");
    assert.strictEqual(r.tokens.length, 23);
    assert.deepStrictEqual(r.erros.map((e) => [e.codigo, e.linha, e.coluna]), [["CARACTERE_INVALIDO", 3, 11]]);
    assert.deepStrictEqual([r.sintatico.executado, r.sintatico.sucesso, r.sintatico.ast, r.sintatico.erros], [false, false, null, []]);
    assert.match(r.sintatico.motivo, /não foi executada: corrija o erro léxico/);
  });

  test("CT-L01 a CT-L07: todo erro léxico bloqueia o parser e continua sendo relatado", () => {
    for (const trecho of ["x = 10 @ 2;", "nota = 7.;", "idade = 018;", "c = 'ab';", "int x; /* fim", "x++;", 'x = "oi";']) {
      const r = processarCodigo(emMain(`    ${trecho}`));
      assert.ok(r.erros.length >= 1, trecho);
      assert.strictEqual(r.sucesso, false);
      assert.strictEqual(r.sintatico.executado, false);
    }
  });

  test("os campos da etapa 3 não mudam de significado quando há erro sintático", () => {
    const r = processarCodigo("int numero = 10;");
    assert.strictEqual(r.sucesso, true); // sucesso continua sendo o da análise léxica
    assert.match(r.mensagem, /^Análise léxica concluída: 5 tokens/);
    assert.deepStrictEqual(r.erros, []);
    assert.strictEqual(r.sintatico.sucesso, false);
  });

  test("os passos mostram a pilha, a entrada e a ação das duas técnicas", () => {
    const { passos } = sintaxe("int main() { return 0; }");
    assert.deepStrictEqual(passos.ll1[0], { pilha: "Programa $", entrada: "int main ( ) { return …", acao: "Expande Programa → int main ( ) Bloco", tipo: "expande", no: 0 });
    assert.strictEqual(passos.ll1.at(-1).acao, "Aceita: a entrada pertence à linguagem");
    assert.deepStrictEqual(passos.slr1[0], { pilha: "0", entrada: "int main ( ) { return …", acao: passos.slr1[0].acao, tipo: "empilha", no: 0 });
    assert.match(passos.slr1[0].acao, /^Empilha 'int' e vai para o estado \d+$/);
    assert.ok(passos.slr1.some((p) => p.acao.startsWith("Reduz por Fator → inteiro")));
    assert.strictEqual(passos.slr1.at(-1).acao, "Aceita: a entrada pertence à linguagem");
  });

  test("árvore de derivação do passo a passo: cada nó sabe o passo em que surge", () => {
    const codigo = emMain("    x = 1 + 2 * 3;");
    const { passos } = sintaxe(codigo);
    const { ll1, slr1 } = passos.derivacao;
    const todos = (no, lista = []) => (lista.push(no), no.filhos.forEach((f) => todos(f, lista)), lista);
    const lexemas = (raiz) => todos(raiz).filter((n) => n.lexema !== undefined).map((n) => n.lexema);
    const esperado = analisarLexico(codigo).tokens.map((t) => t.lexema);
    assert.deepStrictEqual(lexemas(ll1), esperado);
    assert.deepStrictEqual(lexemas(slr1), esperado);

    // LL(1), de cima para baixo: a raiz existe desde o início; cada nó surge quando o pai é expandido
    assert.deepStrictEqual([ll1.simbolo, ll1.passo, ll1.expandido], ["Programa", -1, 0]);
    for (const no of todos(ll1)) {
      for (const filho of no.filhos) {
        assert.strictEqual(filho.passo, no.expandido);
        assert.strictEqual(passos.ll1[filho.passo].tipo, "expande");
        assert.strictEqual(passos.ll1[filho.passo].no, no.id);
      }
      if (no.lexema !== undefined) assert.deepStrictEqual([passos.ll1[no.casado].tipo, passos.ll1[no.casado].no], ["casa", no.id]);
    }
    assert.ok(todos(ll1).some((n) => n.simbolo === "Termo'" && n.filhos.length === 0 && n.expandido >= 0), "há não terminais que derivam ε");

    // SLR(1), de baixo para cima: as folhas surgem ao empilhar; o pai, na redução, depois dos filhos
    assert.strictEqual(slr1.simbolo, "Programa");
    for (const no of todos(slr1)) {
      assert.strictEqual(passos.slr1[no.passo].no, no.id);
      assert.strictEqual(passos.slr1[no.passo].tipo, no.lexema !== undefined ? "empilha" : "reduz");
      for (const filho of no.filhos) assert.ok(filho.passo < no.passo);
    }
    assert.strictEqual(new Set(todos(ll1).map((n) => n.id)).size, todos(ll1).length);
    assert.strictEqual(new Set(todos(slr1).map((n) => n.id)).size, todos(slr1).length);
  });

  test("com erro sintático ou programa grande, não há árvore de derivação", () => {
    assert.strictEqual(sintaxe("int main() { x = ; }").passos.derivacao, null);
    assert.strictEqual(processarCodigo(`int main() {\n${"x = x + 1;\n".repeat(120)}return 0;\n}`).sintatico.passos.derivacao, null);
  });

  test("as árvores de derivação das duas técnicas têm os tokens como folhas, na ordem", () => {
    const { tokens } = analisarLexico(emMain("    x = (a + 1) * 2;"));
    const folhas = (a, l = []) => (a.token ? l.push(a.token.lexema) : a.filhos.forEach((f) => folhas(f, l)), l);
    const esperado = tokens.map((t) => t.lexema);
    assert.deepStrictEqual(folhas(analisarLL(tokens).arvore), esperado);
    assert.deepStrictEqual(folhas(analisarSLR(tokens).arvore), esperado);
    assert.strictEqual(JSON.stringify(construirAst(analisarLL(tokens).arvore)), JSON.stringify(construirAst(analisarSLR(tokens).arvore)));
  });
});
